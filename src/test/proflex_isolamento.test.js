// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest';
import { uidVerificadoPF, exigirContaPF, chaveContaPF, lerContaPF, gravarContaPF } from '../authentication/escopoConta.js';
let storage, auth;
const usuario = uid => ({uid, emailVerified:true});
beforeEach(()=>{
  const mapa=new Map();
  storage={getItem:k=>mapa.get(k)??null,setItem:(k,v)=>mapa.set(k,v)};
  auth={currentUser:usuario('A')};
});
describe('ProFlex | account-scoped browser data',()=>{
  it('does not expose unverified or anonymous identities',()=>{expect(uidVerificadoPF(null)).toBeNull();expect(uidVerificadoPF({uid:'A',emailVerified:false})).toBeNull();});
  it('isolates two accounts using the same browser',()=>{expect(gravarContaPF(auth,'A','profissionais',[{nome:'A'}],storage)).toBe(true);auth.currentUser=usuario('B');expect(lerContaPF('B','profissionais',[],storage)).toEqual([]);gravarContaPF(auth,'B','profissionais',[{nome:'B'}],storage);expect(lerContaPF('A','profissionais',[],storage)).toEqual([{nome:'A'}]);expect(lerContaPF('B','profissionais',[],storage)).toEqual([{nome:'B'}]);});
  it('does not automatically attribute legacy global records to an account',()=>{storage.setItem('profissionais','[1]');expect(lerContaPF('A','profissionais',[],storage)).toEqual([]);expect(storage.getItem('profissionais')).toBe('[1]');});
  it('rejects late writes from a previous account',()=>{auth.currentUser=usuario('B');expect(gravarContaPF(auth,'A','horarios',[1],storage)).toBe(false);expect(lerContaPF('A','horarios',[],storage)).toEqual([]);});
  it('rejects anonymous and unverified writes',()=>{auth.currentUser=null;expect(gravarContaPF(auth,null,'horarios',[1],storage)).toBe(false);auth.currentUser={uid:'A',emailVerified:false};expect(gravarContaPF(auth,'A','horarios',[1],storage)).toBe(false);});
  it('rejects operations for stale account closures',()=>{expect(exigirContaPF(auth,'A')).toBe(auth.currentUser);auth.currentUser=usuario('B');expect(()=>exigirContaPF(auth,'A')).toThrow('Sessão alterada');});
  it('handles malformed JSON and unavailable storage without reading global records',()=>{storage.setItem(chaveContaPF('A','dados'),'{');expect(lerContaPF('A','dados',[],storage)).toEqual([]);expect(lerContaPF('A','dados',[],{getItem(){throw Error('disabled')}})).toEqual([]);});
  it('uses unambiguous keys',()=>{expect(chaveContaPF('a:b','c')).not.toBe(chaveContaPF('a','b:c'));});
});
