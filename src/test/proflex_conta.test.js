// @vitest-environment node
import { describe,it,expect,vi,beforeEach } from 'vitest';
const m=vi.hoisted(()=>({user:null,perfil:null,paths:[],writes:[],verify:vi.fn()}));
vi.mock('firebase-admin/app',()=>({cert:vi.fn(),getApp:()=>({}),getApps:()=>[{}],initializeApp:vi.fn()}));
vi.mock('firebase-admin/auth',()=>({getAuth:()=>({verifyIdToken:m.verify})}));
vi.mock('firebase-admin/firestore',()=>({FieldValue:{serverTimestamp:()=> 'timestamp'},getFirestore:()=>({collection(name){
  m.paths.push(name);
  return {doc(uid){const prefix=`${name}/${uid}`;m.paths.push(prefix);return {get:async()=>({exists:!!m.perfil,data:()=>m.perfil}),collection(sub){const path=`${prefix}/${sub}`;m.paths.push(path);const q={count:()=>({get:async()=>({data:()=>({count:2})})}),orderBy:()=>q,select:()=>q,limit:()=>q,get:async()=>({docs:[]}),doc(id){return {set:async d=>m.writes.push({path:`${path}/${id}`,dados:d})};}};return q;}};}};
}})}));
import handler from '../../api/admin/conta.js';
const id='c3fa2531-3c7f-4dcf-9f31-1c9a4a7b2e31';
const member={id,nome:'Colaborador fictício',funcao:'Recepção',ativo:true};
async function call(body={},authorization='Bearer test',method='POST'){
 let status,payload;const res={setHeader:vi.fn(),status(n){status=n;return this;},json(d){payload=d;return this;}};
 await handler({method,headers:{authorization},body},res);return {status,payload,res};
}
beforeEach(()=>{m.user={uid:'assinanteA',email:'a@example.test',email_verified:true};m.perfil={uid:'assinanteA',email:'a@example.test',nome:'Teste A',tipoPerfil:'hibrido',cpf:'private'};m.paths=[];m.writes=[];m.verify.mockReset().mockImplementation(async()=>m.user);});
describe('ProFlex | account administration (mocked Firebase)',()=>{
 it('rejects unauthenticated requests',async()=>{expect((await call({},'')).status).toBe(401);expect(m.paths).toEqual([]);});
 it('rejects revoked tokens and unverified emails',async()=>{m.verify.mockRejectedValueOnce({code:'auth/id-token-revoked'});expect((await call()).status).toBe(401);m.user.email_verified=false;expect((await call()).status).toBe(403);expect(m.paths).toEqual([]);});
 it('rejects a mismatched account profile',async()=>{m.perfil.uid='assinanteB';expect((await call()).status).toBe(403);expect(m.paths).toEqual(['usuarios','usuarios/assinanteA']);});
 it('reads only the authenticated subscriber data and returns minimal profile fields',async()=>{const r=await call({acao:'resumo'});expect(r.status).toBe(200);expect(r.payload.indicadores).toEqual({pacientes:2,agenda:2});expect(r.payload.perfil).toEqual({nome:'Teste A',tipo:'hibrido',clinica:'',criadoEm:null});expect(m.paths.every(p=>p==='usuarios'||p.startsWith('usuarios/assinanteA'))).toBe(true);expect(m.paths).not.toContain('permissoes');expect(m.verify).toHaveBeenCalledWith('test',true);expect(r.res.setHeader).toHaveBeenCalledWith('Cache-Control','private, no-store');});
 it('rejects supplied foreign account identifiers',async()=>{expect((await call({acao:'resumo',uid:'assinanteB'})).status).toBe(400);expect((await call({acao:'salvar-equipe',uid:'assinanteB',item:member})).status).toBe(400);expect(m.writes).toEqual([]);});
 it('saves and updates a directory member only in the authenticated account',async()=>{expect((await call({acao:'salvar-equipe',item:member})).status).toBe(200);expect((await call({acao:'salvar-equipe',item:{...member,ativo:false}})).status).toBe(200);expect(m.writes.map(w=>w.path)).toEqual([`usuarios/assinanteA/equipeAdministrativa/${id}`,`usuarios/assinanteA/equipeAdministrativa/${id}`]);expect(m.writes[1].dados.ativo).toBe(false);});
 it('stores units in a separate account-scoped collection',async()=>{expect((await call({acao:'salvar-unidade',item:{id,nome:'Unidade teste',cidade:'Cidade teste',ativo:true}})).status).toBe(200);expect(m.writes[0].path).toBe(`usuarios/assinanteA/unidadesAdministrativas/${id}`);});
 it('rejects privilege injection and invalid identifiers',async()=>{expect((await call({acao:'salvar-equipe',item:{...member,role:'owner'}})).status).toBe(400);expect((await call({acao:'salvar-equipe',item:{...member,id:'../assinanteB'}})).status).toBe(400);expect((await call({acao:'salvar-unidade',item:{id,nome:'',cidade:'Teste',ativo:true}})).status).toBe(400);expect(m.writes).toEqual([]);});
 it('allows a different valid account only its own namespace',async()=>{m.user={uid:'assinanteB',email:'b@example.test',email_verified:true};m.perfil={...m.perfil,uid:'assinanteB',email:'b@example.test'};expect((await call({acao:'salvar-equipe',item:member})).status).toBe(200);expect(m.writes[0].path).toBe(`usuarios/assinanteB/equipeAdministrativa/${id}`);});
});
