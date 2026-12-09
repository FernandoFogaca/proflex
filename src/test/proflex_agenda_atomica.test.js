// @vitest-environment node
// In-memory serial transaction model; real Firestore concurrency still requires emulator tests.
import {describe,it,expect,beforeEach,vi} from 'vitest';
import {alterarAgendaAtomicaPF,intervaloAgendaPF,validarPedidoAgendaPF} from '../services/agendaAtomica.js';
const estado=vi.hoisted(()=>({db:null}));
vi.mock('firebase-admin/app',()=>({getApps:()=>[{}],getApp:()=>({}),cert:vi.fn(),initializeApp:vi.fn()}));
vi.mock('firebase-admin/auth',()=>({getAuth:()=>({verifyIdToken:async(t,revogado)=>{if(!revogado||!['a','b','unverified'].includes(t))throw Error('invalid');return {uid:t,email_verified:t!=='unverified'};}})}));
vi.mock('firebase-admin/firestore',()=>({getFirestore:()=>estado.db}));
import handler from '../../api/agenda/mutar.js';
function banco(){
  const dados=new Map();let fila=Promise.resolve();
  function ref(path){return {path,collection:k=>ref(path+'/'+k),doc:k=>ref(path+'/'+k),where(k,op,v){return consulta(path,[[k,op,v]]);}};}
  function consulta(path,filtros){return {path,filtros,where:(k,o,v)=>consulta(path,[...filtros,[k,o,v]])};}
  function snapshot(path){return {id:path.split('/').pop(),exists:dados.has(path),data:()=>structuredClone(dados.get(path))};}
  const db={dados,collection:k=>ref(k),runTransaction(fn){
    const executar=async()=>{const escritas=[];let leuTrava=false;
      const tx={get:async r=>{if(escritas.length)throw Error('Read after write');if(r.path.endsWith('/controles/agenda'))leuTrava=true;
        if(r.filtros)return {docs:[...dados.keys()].filter(p=>p.startsWith(r.path+'/')&&p.slice(r.path.length+1).split('/').length===1&&r.filtros.every(([k,o,v])=>o==='>='?dados.get(p)[k]>=v:dados.get(p)[k]<=v)).map(snapshot)};
        return snapshot(r.path);},
        create:(r,v)=>escritas.push(()=>{if(dados.has(r.path))throw Error('duplicate');dados.set(r.path,structuredClone(v));}),
        update:(r,v)=>escritas.push(()=>dados.set(r.path,{...dados.get(r.path),...structuredClone(v)})),
        set:(r,v)=>escritas.push(()=>dados.set(r.path,structuredClone(v))),delete:r=>escritas.push(()=>dados.delete(r.path))};
      const resultado=await fn(tx);if(!leuTrava)throw Error('Missing account lock read');for(const gravar of escritas)gravar();return resultado;};
    const resultado=fila.then(executar);fila=resultado.catch(()=>{});return resultado;
  }};return db;
}
const base={data:'2026-12-10',hora:'09:00',duracaoMin:60,tipo:'rapido',professionalId:'p1',clienteId:'paciente',clienteNome:'Fictício'};
const criar=(id,dados={})=>({acao:'criar',id,dados:{...base,...dados}});
const alterar=(id,dados)=>({acao:'atualizar',id,dados});
let db,versao;
const executar=(pedido,uid='a')=>alterarAgendaAtomicaPF(db,uid,pedido,String(++versao));
const path=(id,uid='a')=>`usuarios/${uid}/agendamentos/${id}`;
beforeEach(()=>{db=banco();estado.db=db;versao=0;db.dados.set('usuarios/a/pacientes/paciente',{nome:'Fictício'});db.dados.set('usuarios/b/pacientes/paciente',{nome:'Fictício B'});});
async function call(body,token,method='POST'){let code=200,json;const res={setHeader(){},status(n){code=n;return this;},json(v){json=v;return this;}};await handler({method,headers:token?{authorization:`Bearer ${token}`}:{},body},res);return {code,json};}
describe('ProFlex | atomic scheduling (simulated transactions)',()=>{
  it('only accepts one of two overlapping requests in the serial transaction model',async()=>{const r=await Promise.allSettled([executar(criar('a1')),executar(criar('a2'))]);expect(r.filter(x=>x.status==='fulfilled')).toHaveLength(1);expect(r.find(x=>x.status==='rejected').reason.code).toBe('proflex/horario-ocupado');expect(db.dados.has('usuarios/a/controles/agenda')).toBe(true);});
  it('allows adjacent appointments',async()=>{await executar(criar('a1'));await executar(criar('a2',{hora:'10:00'}));expect(db.dados.has(path('a2'))).toBe(true);});
  it('allows different professionals',async()=>{await executar(criar('a1'));await executar(criar('a2',{professionalId:'p2'}));});
  it('treats a commitment without professional as account-wide',async()=>{await executar(criar('a1'));await expect(executar(criar('a2',{tipo:'pessoal',professionalId:null,clienteId:null}))).rejects.toMatchObject({code:'proflex/horario-ocupado'});});
  it('ignores the appointment being edited but rejects a conflicting move',async()=>{await executar(criar('a1'));await executar(criar('a2',{hora:'10:00'}));await executar(alterar('a1',{status:'confirmado'}));await expect(executar(alterar('a2',{hora:'09:30'}))).rejects.toMatchObject({status:409});expect(db.dados.get(path('a2')).hora).toBe('10:00');});
  it('releases cancelled appointments and rejects a conflicting reopening',async()=>{await executar(criar('a1'));await executar(alterar('a1',{status:'cancelado'}));await executar(criar('a2'));await expect(executar(alterar('a1',{status:'agendado'}))).rejects.toMatchObject({status:409});});
  it('releases deleted appointments and leaves the other account intact',async()=>{await executar(criar('a1'));await executar(criar('a1'),'b');await executar({acao:'excluir',id:'a1'});expect(db.dados.has(path('a1','b'))).toBe(true);await executar(criar('a2'));});
  it('detects an overnight overlap with the preceding calendar day',async()=>{await executar(criar('a1',{data:'2026-12-09',hora:'23:30',duracaoMin:120}));await expect(executar(criar('a2',{hora:'00:30'}))).rejects.toMatchObject({status:409});});
  it('does not allow new appointments for archived or missing patients',async()=>{db.dados.set('usuarios/a/pacientes/paciente',{arquivoClinicoPF:{arquivado:true}});await expect(executar(criar('a1'))).rejects.toMatchObject({status:409});await expect(executar(criar('a2',{clienteId:'inexistente'}))).rejects.toMatchObject({status:409});});
  it('keeps calendars isolated and rejects injected account fields',async()=>{await executar(criar('a1'));await executar(criar('a1'),'b');expect(validarPedidoAgendaPF({...criar('a2'),uid:'b'})).toBe(false);expect(validarPedidoAgendaPF(criar('a2',{uid:'b'}))).toBe(false);});
  it('validates dates and uses calendar labels independent of host timezone',()=>{expect(validarPedidoAgendaPF(criar('a1',{data:'2026-02-30'}))).toBe(false);expect(intervaloAgendaPF({...base,data:'2026-10-25',hora:'02:30'}).inicio).toBe(Date.parse('2026-10-25T02:30:00Z'));});
  it('requires a verified token and rejects requests for an unknown appointment',async()=>{expect((await call(criar('a1'),null)).code).toBe(401);expect((await call(criar('a1'),'invalid')).code).toBe(401);expect((await call(criar('a1'),'unverified')).code).toBe(403);expect((await call(criar('a1'),'a','GET')).code).toBe(405);expect((await call(alterar('inexistente',{status:'confirmado'}),'a')).code).toBe(404);expect((await call(criar('a1'),'a')).code).toBe(200);});
});
