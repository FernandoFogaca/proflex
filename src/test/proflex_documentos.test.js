// @vitest-environment node
// Regression tests: all patient records, authentication and cloud storage are simulated.
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { File } from 'node:buffer';
import { jsPDF } from 'jspdf';

const state = vi.hoisted(() => ({ records: new Map(), assets: new Map(), user: null, calls: [] }));
vi.mock('../services/firebase.js', () => ({ auth: { get currentUser() { return state.user; } } }));
vi.mock('firebase-admin/app', () => ({ getApps: () => [{}], getApp: () => ({}), cert: vi.fn(), initializeApp: vi.fn() }));
vi.mock('firebase-admin/auth', () => ({ getAuth: () => ({
  async verifyIdToken(token, checkRevoked) {
    if (!checkRevoked || !['a', 'b', 'unverified'].includes(token)) throw Object.assign(new Error('Invalid test token'), { code: 'auth/invalid-id-token' });
    return { uid: token, email_verified: token !== 'unverified', email: 'test@example.invalid', auth_time: state.archiveAuthTime ?? Math.floor(Date.now()/1000) };
  }
}) }));
vi.mock('firebase-admin/firestore', () => {
  const timestamp = () => ({ toDate: () => new Date('2026-12-09T12:00:00Z') });
  const snapshot = path => ({ id: path.split('/').pop(), exists: state.records.has(path), data: () => state.records.get(path) });
  const ref = path => ({
    path, collection: name => ref(`${path}/${name}`), doc: name => ref(`${path}/${name}`),
    get: async () => snapshot(path),
    async create(data) { if (state.records.has(path)) throw Object.assign(new Error('Duplicate'), {code: 6}); state.records.set(path, data); },
    async set(data, options) { state.records.set(path, options?.merge ? {...state.records.get(path), ...data} : data); },
    async update(data) { state.records.set(path, {...state.records.get(path), ...data}); },
    async delete() { state.records.delete(path); },
    where(key, op, value) {
      if (op !== '==') throw new Error('Unsupported mock query');
      const query = { limit: () => query, select: () => query, async get() {
        return { docs: [...state.records.keys()].filter(p => p.startsWith(path + '/') && p.slice(path.length + 1).split('/').length === 1 && state.records.get(p)[key] === value).map(snapshot) };
      } };
      return query;
    }
  });
  return { FieldValue: { serverTimestamp: timestamp }, getFirestore: () => ({ collection: name => ref(name), async runTransaction(fn) {
    return fn({ get: r => r.get(), update: (r, data) => r.update(data), create: (r,data) => r.create(data) });
  } }) };
});
vi.mock('cloudinary', () => ({ v2: {
  config: vi.fn(), utils: {
    api_sign_request: () => 'test-signature',
    private_download_url: (id, format, options) => {
      if (options.type !== 'authenticated' || options.expires_at <= Date.now()/1000 || options.expires_at > Date.now()/1000 + 121) throw new Error('Invalid signed URL options');
      return `https://api.cloudinary.com/test/download/${encodeURIComponent(id)}?format=${format}&signature=test`;
    }
  }, api: { async resource(id) { const asset = state.assets.get(id); if (!asset) throw new Error('Asset not found'); return asset.metadata; } },
  uploader: { async destroy(id) { state.assets.delete(id); return { result: 'ok' }; } }
} }));

import arquivo from '../../api/exames/arquivo.js';
import assinar from '../../api/exames/assinar-upload.js';
import { guardarDocumentoClinicoPF, listarDocumentosClinicosPF, abrirDocumentoClinicoPF, cancelarDocumentoClinicoPF, listarExames, contarAnexosPaciente, salvarExame, lerPerfilDocumentosPF, salvarPerfilDocumentosPF, guardarFotoPerfilPF, abrirFotoPerfilPF } from '../services/exames.js';
import { conflitoAgendamentoPF, situacaoCompromissoPF, proximosPF } from '../services/compromissosHorario.js';

const patient = 'paciente-ficticio';
const patientPath = `usuarios/a/pacientes/${patient}`;
const docPath = id => `${patientPath}/exames/${id}`;
const user = token => ({ emailVerified: token !== 'unverified', getIdToken: async () => token });
function pdf() {
  const doc = new jsPDF();
  doc.text('TESTE AUTOMATIZADO - SEM VALOR CLINICO', 10, 20);
  return doc.output('blob');
}
async function call(handler, body, token = 'a', method = 'POST') {
  let status = 200, json;
  const headers = {};
  const res = { setHeader: (k,v) => { headers[k] = v; }, status: n => { status = n; return res; }, json: value => { json = value; return res; } };
  await handler({ method, headers: token === null ? {} : { authorization: `Bearer ${token}` }, body }, res);
  return { status, json, headers };
}
const operation = (acao, extra = {}) => ({ acao, pacienteId: patient, ...extra });

beforeEach(() => {
  state.records.clear(); state.assets.clear(); state.calls.length = 0; state.archiveAuthTime = undefined; state.pdfDownloadStatus = undefined;
  state.records.set(patientPath, { nome: 'Paciente ficticio' });
  state.user = user('a');
  vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'test-cloud');
  vi.stubEnv('CLOUDINARY_API_KEY', 'not-a-real-key');
  vi.stubEnv('CLOUDINARY_API_SECRET', 'not-a-real-secret');
  vi.stubGlobal('File', File);
  vi.stubGlobal('fetch', async (url, opts = {}) => {
    state.calls.push(String(url));
    if (url === '/api/exames/arquivo' || url === '/api/exames/assinar-upload') {
      const r = await call(url.endsWith('arquivo') ? arquivo : assinar, JSON.parse(opts.body), opts.headers.Authorization.slice(7));
      return new Response(JSON.stringify(r.json), { status: r.status, headers: { 'content-type': 'application/json' } });
    }
    if (['https://api.cloudinary.com/v1_1/test-cloud/raw/upload','https://api.cloudinary.com/v1_1/test-cloud/image/upload'].includes(url)) {
      const form = opts.body;
      expect(form.get('signature')).toBe('test-signature');
      expect(form.get('type')).toBe('authenticated');
      expect(form.get('overwrite')).toBe('false');
      const id = form.get('public_id');
      const bytes = new Uint8Array(await form.get('file').arrayBuffer());
      // Raw PDFs may have no format attribute in Cloudinary metadata.
      const image = url.includes('/image/');
      const metadata = { public_id: id, type: 'authenticated', resource_type: image?'image':'raw', bytes: bytes.length, ...(image?{format:'png'}:{}) };
      state.assets.set(id, { bytes, metadata });
      return new Response(JSON.stringify(metadata), { status: 200 });
    }
    if (String(url).startsWith('https://api.cloudinary.com/test/download/')) {
      expect(opts.redirect).toBe('error');
      const id = decodeURIComponent(new URL(url).pathname.split('/').pop());
      const asset = state.assets.get(id);
      if (!asset || state.pdfDownloadStatus) return new Response(null,{status:state.pdfDownloadStatus || 404});
      return new Response(asset.bytes,{status:200,headers:{'content-type':'application/pdf'}});
    }
    throw new Error('Unexpected request: network disabled by test');
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('ProFlex | document regression (simulated integrations)', () => {
  it.each(['Relatório clínico', 'Declaração de comparecimento', 'Atestado de afastamento', 'Receita'])('generates, stores and lists %s', async tipo => {
    const blob = pdf();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0,5))).toBe('%PDF-');
    const id = await guardarDocumentoClinicoPF(patient, blob, tipo);
    expect(state.records.get(docPath(id))).toMatchObject({ categoria: 'documento', estado: 'documento', statusDocumento: 'rascunho', autorDocumentoUid: 'a', tipoExame: tipo });
    const asset = state.assets.get(state.records.get(docPath(id)).cloudPublicId);
    expect(asset.bytes).toEqual(bytes);
    const list = await listarDocumentosClinicosPF(patient);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id, tipo, status: 'rascunho' });
    expect(await abrirDocumentoClinicoPF(patient,id)).toMatch(/^https:\/\/api\.cloudinary\.com\//);
  });
  it('does not count documents as exams or photos', async () => {
    await guardarDocumentoClinicoPF(patient,pdf(),'Receita');
    expect(await listarExames(patient)).toEqual([]);
    expect(await contarAnexosPaciente(patient)).toEqual({fotos:0,exames:0});
  });
  it('cancels without deleting the original and keeps the reason', async () => {
    const id = await guardarDocumentoClinicoPF(patient,pdf(),'Receita');
    await cancelarDocumentoClinicoPF(patient,id,'Teste de cancelamento');
    const list = await listarDocumentosClinicosPF(patient);
    expect(list[0]).toMatchObject({ id, status:'cancelado', motivoCancelamento:'Teste de cancelamento' });
    expect(state.assets.size).toBe(1);
    expect(await abrirDocumentoClinicoPF(patient,id)).toContain('signature=test');
    await cancelarDocumentoClinicoPF(patient,id,'Outro motivo');
    expect((await listarDocumentosClinicosPF(patient))[0].motivoCancelamento).toBe('Teste de cancelamento');
  });
  it('rejects empty cancellation reasons', async () => {
    const id = await guardarDocumentoClinicoPF(patient,pdf(),'Receita');
    await expect(cancelarDocumentoClinicoPF(patient,id,' ')).rejects.toThrow();
    expect((await listarDocumentosClinicosPF(patient))[0].status).toBe('rascunho');
  });
  it('denies access from a different account and patient', async () => {
    const id = await guardarDocumentoClinicoPF(patient,pdf(),'Receita');
    state.user = user('b');
    await expect(listarDocumentosClinicosPF(patient)).rejects.toThrow();
    await expect(abrirDocumentoClinicoPF(patient,id)).rejects.toThrow();
    await expect(cancelarDocumentoClinicoPF(patient,id,'teste')).rejects.toThrow();
    state.records.set(`usuarios/b/pacientes/${patient}`,{nome:'Another fake patient'});
    expect(await listarDocumentosClinicosPF(patient)).toEqual([]);
    await expect(abrirDocumentoClinicoPF(patient,id)).rejects.toThrow();
    state.user = user('a');
    await expect(abrirDocumentoClinicoPF('outro-paciente',id)).rejects.toThrow();
    expect((await listarDocumentosClinicosPF(patient))[0].status).toBe('rascunho');
  });
  it('requires authentication and verified email', async () => {
    for (const handler of [arquivo,assinar]) {
      expect((await call(handler, operation('listar-documentos'),null)).status).toBe(401);
      expect((await call(handler, operation('listar-documentos'),'invalid')).status).toBe(401);
      expect((await call(handler, operation('listar-documentos'),'unverified')).status).toBe(403);
      expect((await call(handler, {},null,'GET')).status).toBe(405);
    }
  });
  it('rejects wrong formats before signing and unsupported document types at confirmation', async () => {
    const before = state.calls.length;
    await expect(guardarDocumentoClinicoPF(patient,new Blob(['not pdf']),'Receita')).rejects.toThrow();
    expect(state.calls.length).toBe(before);
    const signed = await call(assinar,{pacienteId:patient,tipoArquivo:'application/zip'});
    expect(signed.status).toBe(400);
    await expect(guardarDocumentoClinicoPF(patient,pdf(),'Tipo inválido')).rejects.toThrow();
    expect(await listarDocumentosClinicosPF(patient)).toEqual([]);
  });
  it('rejects a foreign cloud path and prevents exam actions on documents', async () => {
    const id = await guardarDocumentoClinicoPF(patient,pdf(),'Receita');
    for (const acao of ['abrir','excluir','vincular']) expect((await call(arquivo,operation(acao,{exameId:id}))).status).toBe(403);
    const d = state.records.get(docPath(id));
    state.records.set(docPath(id),{...d,cloudPublicId:d.cloudPublicId.replace('/a/','/b/')});
    await expect(abrirDocumentoClinicoPF(patient,id)).rejects.toThrow();
  });
  it('stores the professional document profile per account', async () => {
    const perfil = {nome:'Profissional fictício',registro:'TESTE',email:'',telefone:'',endereco:''};
    expect(await salvarPerfilDocumentosPF(perfil)).toEqual(perfil);
    expect(await lerPerfilDocumentosPF()).toEqual(perfil);
    state.user = user('b');
    expect((await lerPerfilDocumentosPF()).nome).toBe('');
    await expect(salvarPerfilDocumentosPF({...perfil,nome:''})).rejects.toThrow();
  });
});

describe('ProFlex | scheduling regression', () => {
  const compromisso = {id:'c1',tipo:'pessoal',data:'2026-12-10',hora:'14:00',horaFim:'15:00',status:'confirmado',lembreteAtivo:true,lembreteMinutosAntes:15};
  const consulta = {id:'a1',tipo:'rapido',data:'2026-12-10',hora:'14:30',duracaoMin:30,professionalId:'p1',status:'agendado'};
  it('rejects overlaps and permits adjacent slots', () => {
    expect(conflitoAgendamentoPF([compromisso],consulta)).toBe(compromisso);
    expect(conflitoAgendamentoPF([compromisso],{...consulta,hora:'15:00'})).toBeNull();
  });
  it('ignores itself, cancelled and completed events', () => {
    expect(conflitoAgendamentoPF([compromisso],compromisso,'c1')).toBeNull();
    for (const status of ['cancelado','concluido']) expect(conflitoAgendamentoPF([{...compromisso,status}],consulta)).toBeNull();
  });
  it('permits different assigned professionals', () => {
    expect(conflitoAgendamentoPF([consulta],{...consulta,id:'a2',professionalId:'p2'})).toBeNull();
    expect(conflitoAgendamentoPF([consulta],{...consulta,id:'a2'})).toBe(consulta);
  });
  it('changes reminder colours and removes expired events from upcoming', () => {
    const at = h => new Date(`2026-12-10T${h}:00`).getTime();
    expect(situacaoCompromissoPF(compromisso,at('13:44')).key).toBe('agendado');
    expect(situacaoCompromissoPF(compromisso,at('13:45')).key).toBe('aviso');
    expect(situacaoCompromissoPF(compromisso,at('14:00')).key).toBe('andamento');
    expect(situacaoCompromissoPF(compromisso,at('15:00')).key).toBe('atrasado');
    expect(proximosPF(compromisso,at('15:00'))).toBe(false);
  });
});


describe('ProFlex | private profile photos (simulated integrations)',()=>{
  const photo=()=>new File([Uint8Array.from([137,80,78,71,13,10,26,10,0])],'test.png',{type:'image/png'});
  it('stores the photo in the protected collection and updates only the patient reference',async()=>{
    const id=await guardarFotoPerfilPF(patient,photo());
    expect(state.records.get(patientPath)).toMatchObject({fotoPerfilId:id});
    expect(state.records.get(docPath(id))).toMatchObject({estado:'perfil',categoria:'foto_perfil',cloudResourceType:'image'});
    expect(state.records.get(patientPath).fotoPerfilUrl).toBeUndefined();
    expect(await abrirFotoPerfilPF(patient,id)).toContain('signature=test');
  });
  it('excludes profile photos from clinical lists and counts',async()=>{
    await guardarFotoPerfilPF(patient,photo());
    expect(await listarExames(patient)).toEqual([]);
    expect(await contarAnexosPaciente(patient)).toEqual({fotos:0,exames:0});
  });
  it('denies access from a foreign account even if patient ids match',async()=>{
    const id=await guardarFotoPerfilPF(patient,photo());
    state.records.set(`usuarios/b/pacientes/${patient}`,{fotoPerfilId:id});
    state.user=user('b');await expect(abrirFotoPerfilPF(patient,id)).rejects.toThrow();
  });
  it('preserves the previous image but only authorises the active profile photo',async()=>{
    const old=await guardarFotoPerfilPF(patient,photo());const current=await guardarFotoPerfilPF(patient,photo());
    expect(state.assets.size).toBe(2);expect(state.records.has(docPath(old))).toBe(true);
    await expect(abrirFotoPerfilPF(patient,old)).rejects.toThrow();
    expect(await abrirFotoPerfilPF(patient,current)).toContain('signature=test');
  });
  it('rejects generic exam operations on profile photos',async()=>{
    const id=await guardarFotoPerfilPF(patient,photo());
    for(const acao of ['abrir','excluir','vincular'])expect((await call(arquivo,operation(acao,{exameId:id}))).status).toBe(403);
    expect(state.assets.size).toBe(1);
  });
  it('rejects non-image files and spoofed PNG contents before upload',async()=>{
    await expect(guardarFotoPerfilPF(patient,new File(['%PDF-'],'test.pdf',{type:'application/pdf'}))).rejects.toThrow();
    await expect(guardarFotoPerfilPF(patient,new File(['fake'],'test.png',{type:'image/png'}))).rejects.toThrow();
    expect(state.calls).toHaveLength(0);
  });
  it('does not continue the upload under a different authenticated session',async()=>{
    const u=user('a');u.getIdToken=async()=>{state.user=user('b');return 'a';};state.user=u;
    await expect(guardarFotoPerfilPF(patient,photo())).rejects.toThrow();
    expect(state.calls).toHaveLength(0);
  });
});


describe('ProFlex | non-destructive clinical archive (simulated integrations)', () => {
  const c1={id:'con_01',numero:'01',texto:'initial'},c2={id:'con_02',numero:'02',texto:'clinical history',fotos:['legacy-photo']},c3={id:'con_03',numero:'03',texto:'other history'};
  const seed=()=>{state.records.set(patientPath,{nome:'Fictício',consultas:[c1,c2,c3],fotoPerfilId:'test-photo'});state.records.set(docPath('attachment'),{consultaId:c2.id,categoria:'foto_clinica'});};
  const pedido=(alvo,operacao,ids=[],motivo='Correção administrativa')=>operation('arquivo-clinico',{alvo,operacao,ids,motivo});
  const eventos=()=>[...state.records.entries()].filter(([k])=>k.startsWith(patientPath+'/historicoArquivamento/')).map(([,v])=>v);
  it('archives and restores a patient without deleting records or attachments',async()=>{
    seed();const original=state.records.get(patientPath).consultas;
    expect((await call(arquivo,pedido('paciente','arquivar'))).status).toBe(200);
    expect(state.records.get(patientPath).arquivoClinicoPF).toMatchObject({arquivado:true,alteradoPor:'a'});
    expect(state.records.get(patientPath).consultas).toEqual(original);expect(state.records.has(docPath('attachment'))).toBe(true);
    expect((await call(arquivo,pedido('paciente','restaurar'))).json.alterados).toBe(1);
    expect(state.records.get(patientPath).arquivoClinicoPF.arquivado).toBe(false);expect(eventos()).toHaveLength(2);
  });
  it('archives selected consultations without changing their text, sequence or attachments',async()=>{
    seed();const original=state.records.get(patientPath).consultas;
    expect((await call(arquivo,pedido('consultas','arquivar',[c2.id,c3.id]))).json.alterados).toBe(2);
    const p=state.records.get(patientPath);expect(p.consultas).toEqual(original);expect(p.consultasArquivadasPF[c2.id].arquivado).toBe(true);expect(p.consultasArquivadasPF[c3.id].arquivado).toBe(true);expect(state.records.has(docPath('attachment'))).toBe(true);
    expect((await call(arquivo,pedido('consultas','restaurar',[c2.id]))).json.alterados).toBe(1);
    expect(state.records.get(patientPath).consultasArquivadasPF[c2.id].arquivado).toBe(false);expect(state.records.get(patientPath).consultasArquivadasPF[c3.id].arquivado).toBe(true);
  });
  it('rejects initial assessment and missing consultation ids without partial writes',async()=>{
    seed();for(const id of [c1.id,'missing','avaliacao-inicial'])expect((await call(arquivo,pedido('consultas','arquivar',[c2.id,id]))).status).toBe(400);
    expect(state.records.get(patientPath).consultasArquivadasPF).toBeUndefined();expect(eventos()).toHaveLength(0);
  });
  it('requires a valid verified session and recent authentication',async()=>{
    seed();const p=pedido('paciente','arquivar');expect((await call(arquivo,p,null)).status).toBe(401);expect((await call(arquivo,p,'unverified')).status).toBe(403);
    state.archiveAuthTime=Math.floor(Date.now()/1000)-301;expect((await call(arquivo,p)).status).toBe(403);
    state.archiveAuthTime=Math.floor(Date.now()/1000)+100;expect((await call(arquivo,p)).status).toBe(403);
    expect(eventos()).toHaveLength(0);
  });
  it('rejects another account and refuses a supplied owner identifier',async()=>{
    seed();const p=pedido('paciente','arquivar');expect((await call(arquivo,p,'b')).status).toBe(403);expect((await call(arquivo,{...p,uid:'b'})).status).toBe(400);expect(eventos()).toHaveLength(0);
    const other=`usuarios/b/pacientes/${patient}`;state.records.set(other,{nome:'Another fake patient'});expect((await call(arquivo,p,'b')).status).toBe(200);expect(state.records.get(patientPath).arquivoClinicoPF).toBeUndefined();expect(state.records.get(other).arquivoClinicoPF.alteradoPor).toBe('b');
  });
  it('requires a reason and valid unique bounded selection',async()=>{
    seed();for(const p of [pedido('paciente','arquivar',[],' '),pedido('consultas','arquivar',[c2.id,c2.id]),pedido('consultas','arquivar',['__proto__']),pedido('paciente','arquivar',[c2.id])])expect((await call(arquivo,p)).status).toBe(400);
    expect(eventos()).toHaveLength(0);
  });
  it('does not duplicate history when an identical state transition is retried',async()=>{
    seed();const p=pedido('paciente','arquivar');expect((await call(arquivo,p)).json.alterados).toBe(1);expect((await call(arquivo,p)).json.alterados).toBe(0);expect(eventos()).toHaveLength(1);
  });
  it('requires reactivation of an archived patient before changing consultation status',async()=>{
    seed();await call(arquivo,pedido('paciente','arquivar'));expect((await call(arquivo,pedido('consultas','arquivar',[c2.id]))).status).toBe(409);expect(state.records.get(patientPath).consultasArquivadasPF).toBeUndefined();expect(eventos()).toHaveLength(1);
  });
});

// Files below deliberately bypass browser-side checks to exercise the server.
describe('ProFlex | server-side PDF validation (simulated protected download)',()=>{
  const fakeId='2f4d781e-2f2a-4cf2-8b2a-102030405060';
  const path=`proflex-exames/a/${patient}/${fakeId}.pdf`;
  const req=()=>operation('confirmar',{publicId:path,resourceType:'raw',categoria:'exame',tipoExame:'Exame fictício',dataExame:'2026-12-09',nomeArquivo:'test.pdf'});
  function seed(bytes,metadata={}) {state.assets.set(path,{bytes,metadata:{public_id:path,resource_type:'raw',type:'authenticated',bytes:bytes.length,...metadata}});}
  it('accepts a structurally valid PDF with no Cloudinary format metadata',async()=>{
    seed(new Uint8Array(await pdf().arrayBuffer()));expect((await call(arquivo,req())).status).toBe(200);expect(state.records.has(docPath(fakeId))).toBe(true);
  });
  it.each(['not a PDF','%PDF-1.7\ntruncated','%PDF-1.7\nfake\nstartxref\n9\n%%EOF','%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\nstartxref\n999999\n%%EOF'])('rejects spoofed or truncated contents: %s',async raw=>{
    seed(new TextEncoder().encode(raw));expect((await call(arquivo,req())).status).toBe(400);expect(state.records.has(docPath(fakeId))).toBe(false);
  });
  it('rejects a mismatch between downloaded bytes and metadata size',async()=>{
    const bytes=new Uint8Array(await pdf().arrayBuffer());seed(bytes,{bytes:bytes.length-1});expect((await call(arquivo,req())).status).toBe(400);expect(state.records.has(docPath(fakeId))).toBe(false);
  });
  it('rejects metadata over the maximum before downloading',async()=>{
    seed(new Uint8Array([0]),{bytes:10485761});const before=state.calls.length;expect((await call(arquivo,req())).status).toBe(400);expect(state.calls.length).toBe(before);
  });
  it('fails closed when the protected download is unavailable',async()=>{
    seed(new Uint8Array(await pdf().arrayBuffer()));state.pdfDownloadStatus=503;expect((await call(arquivo,req())).status).toBe(500);expect(state.records.has(docPath(fakeId))).toBe(false);
  });
  it('denies a foreign account before requesting the PDF bytes',async()=>{
    seed(new Uint8Array(await pdf().arrayBuffer()));const before=state.calls.length;expect((await call(arquivo,req(),'b')).status).toBe(403);expect(state.calls.length).toBe(before);
  });
});
