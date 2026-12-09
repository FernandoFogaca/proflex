// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
const m = vi.hoisted(()=>({user:null,role:'owner',profile:true,queries:0,verify:vi.fn()}));
vi.mock('firebase-admin/app',()=>({cert:vi.fn(),getApp:()=>({}),getApps:()=>[{}],initializeApp:vi.fn()}));
vi.mock('firebase-admin/auth',()=>({getAuth:()=>({verifyIdToken:m.verify})}));
vi.mock('firebase-admin/firestore',()=>({FieldPath:{documentId:()=> '__name__'},getFirestore:()=>({collection:(name)=>{
  const q = {doc:()=>({get:async()=>name==='usuarios'?{exists:m.profile,data:()=>({uid:'owner1',email:'owner@example.test',nome:'Owner'})}:{data:()=>({role:m.role})}}),
    orderBy:()=>{m.queries++;return q;},select:()=>q,startAfter:()=>q,limit:()=>q,where:()=>q,count:()=>({get:async()=>({data:()=>({count:1})})}),get:async()=>({docs:[{id:'fake1',data:()=>({nome:'Teste',tipoPerfil:'hibrido',email:'do-not-return@example.test',cpf:'private',criadoEm:'2026-12-09T12:00:00Z'})}]})};
  return q;
}})}));
import handler from '../../api/admin/resumo.js';
async function call({method='POST',authorization='Bearer test',body={}}={}){
  let status, payload; const res={setHeader:vi.fn(),status(n){status=n;return this;},json(d){payload=d;return this;}};
  await handler({method,headers:{authorization},body},res);return {status,payload,res};
}
beforeEach(()=>{m.user={uid:'owner1',email:'owner@example.test',email_verified:true};m.role='owner';m.profile=true;m.queries=0;m.verify.mockReset().mockImplementation(async()=>m.user);});
describe('ProFlex | platform administration (mocked Firebase)',()=>{
  it('rejects unauthenticated requests before accessing the database',async()=>{expect((await call({authorization:''})).status).toBe(401);expect(m.verify).not.toHaveBeenCalled();expect(m.queries).toBe(0);});
  it('rejects ordinary accounts without owner permission',async()=>{m.role='user';expect((await call()).status).toBe(403);expect(m.queries).toBe(0);});
  it('rejects unverified accounts',async()=>{m.user.email_verified=false;expect((await call()).status).toBe(403);expect(m.queries).toBe(0);});
  it('rejects revoked or invalid tokens',async()=>{m.verify.mockRejectedValueOnce({code:'auth/id-token-revoked'});expect((await call()).status).toBe(401);expect(m.queries).toBe(0);});
  it('rejects mismatched owner profile',async()=>{m.user.email='different@example.test';expect((await call()).status).toBe(403);expect(m.queries).toBe(0);});
  it('returns only selected account metadata to the owner',async()=>{const r=await call();expect(r.status).toBe(200);expect(m.verify).toHaveBeenCalledWith('test',true);expect(r.payload.contas[0]).toEqual({id:'fake1',nome:'Teste',tipo:'hibrido',clinica:'',criadoEm:'2026-12-09T12:00:00.000Z'});expect(r.res.setHeader).toHaveBeenCalledWith('Cache-Control','private, no-store');});
  it('rejects malformed pagination cursors',async()=>{expect((await call({body:{cursor:'../private'}})).status).toBe(400);expect(m.queries).toBe(0);});
});
