import React, { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(()=>({auth:{currentUser:null},listeners:new Set()}));
vi.mock('../services/firebase.js',()=>({auth:m.auth}));
vi.mock('firebase/auth',()=>({onAuthStateChanged:(_auth,cb)=>{m.listeners.add(cb);return()=>m.listeners.delete(cb);}}));
import EscopoContaPF from '../authentication/EscopoContaPF.jsx';
function Conteudo({uid}){const [valor,setValor]=useState('');return <><p>{uid||'publico'}</p><label>Rascunho<input value={valor} onChange={e=>setValor(e.target.value)}/></label></>;}
function show(){return render(<EscopoContaPF>{uid=><Conteudo uid={uid}/>}</EscopoContaPF>);}
async function emit(user){await act(async()=>{m.auth.currentUser=user;for(const cb of m.listeners)cb(user);});}
beforeEach(()=>{m.auth.currentUser=null;m.listeners.clear();});
afterEach(cleanup);
describe('ProFlex | account lifecycle',()=>{
  it('keeps content unmounted until authentication is resolved',async()=>{show();expect(screen.queryByLabelText('Rascunho')).not.toBeInTheDocument();await emit(null);expect(screen.getByText('publico')).toBeInTheDocument();});
  it('discards the previous account component state when switching directly',async()=>{show();await emit({uid:'A',emailVerified:true});fireEvent.change(screen.getByLabelText('Rascunho'),{target:{value:'dados de A'}});await emit({uid:'B',emailVerified:true});expect(screen.getByText('B')).toBeInTheDocument();expect(screen.getByLabelText('Rascunho')).toHaveValue('');});
  it('discards private drafts on sign-out and does not restore them on sign-in',async()=>{show();await emit({uid:'A',emailVerified:true});fireEvent.change(screen.getByLabelText('Rascunho'),{target:{value:'dados de A'}});await emit(null);expect(screen.getByLabelText('Rascunho')).toHaveValue('');await emit({uid:'A',emailVerified:true});expect(screen.getByLabelText('Rascunho')).toHaveValue('');});
});
