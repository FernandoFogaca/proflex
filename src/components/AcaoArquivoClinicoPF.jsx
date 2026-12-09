import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { auth } from '../services/firebase.js';
import { alterarArquivoClinicoPF } from '../services/exames.js';

// A senha fica apenas no formulário, nunca no armazenamento, logs ou API própria.
export default function AcaoArquivoClinicoPF({pacienteId, ids=[], alvo='paciente', arquivado=false, disabled=false, onConcluido, className='btn btn-sm btn-outline-secondary', label}) {
  const [pedido,setPedido]=useState(null), [motivo,setMotivo]=useState(''), [senha,setSenha]=useState(''), [ocupado,setOcupado]=useState(false), [erro,setErro]=useState('');
  const bloqueio=useRef(false), ativo=useRef(true), gatilho=useRef(null), id=useId();
  useEffect(()=>{ativo.current=true;return()=>{ativo.current=false;};},[]);
  const fechar=()=>{if(bloqueio.current)return;setPedido(null);setSenha('');setMotivo('');setErro('');gatilho.current?.focus();};
  useEffect(()=>{
    if(!pedido)return;
    const tecla=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();fechar();}};
    document.addEventListener('keydown',tecla,true);
    return()=>document.removeEventListener('keydown',tecla,true);
  },[pedido]);
  const abrir=()=>{
    if(disabled || !pacienteId || !auth.currentUser?.emailVerified)return;
    setPedido({pacienteId,alvo,ids:[...ids],operacao:arquivado?'restaurar':'arquivar',usuario:auth.currentUser});setErro('');setSenha('');setMotivo('');
  };
  async function confirmar(e){
    e.preventDefault();e.stopPropagation();
    if(bloqueio.current || !pedido || motivo.trim().length<3 || !senha)return;
    bloqueio.current=true;setOcupado(true);setErro('');
    try{
      const u=pedido.usuario;
      if(auth.currentUser!==u || !u.email || !u.emailVerified)throw new Error('Sessão alterada. Entre novamente.');
      try{await reauthenticateWithCredential(u,EmailAuthProvider.credential(u.email,senha));}
      catch{throw new Error('Não foi possível confirmar a senha. Nenhum registro foi alterado.');}
      if(auth.currentUser!==u || !ativo.current)throw new Error('Sessão alterada.');
      await u.getIdToken(true);
      if(auth.currentUser!==u || !ativo.current)throw new Error('Sessão alterada.');
      await alterarArquivoClinicoPF({pacienteId:pedido.pacienteId,alvo:pedido.alvo,operacao:pedido.operacao,ids:pedido.ids,motivo:motivo.trim()},u);
      if(ativo.current){setPedido(null);setMotivo('');onConcluido?.();}
    }catch(e){if(ativo.current)setErro(e?.message||'Não foi possível confirmar. Confira o estado antes de repetir.');}
    finally{bloqueio.current=false;if(ativo.current){setSenha('');setOcupado(false);}}
  }
  const texto=label || `${arquivado?'Restaurar':'Arquivar'} ${alvo==='paciente'?'paciente':ids.length>1?'consultas':'consulta'}`;
  return <>
    <button ref={gatilho} type="button" className={className} disabled={disabled||!pacienteId||(alvo==='consultas'&&!ids.length)} onClick={abrir}>{texto}</button>
    {pedido && createPortal(<div role="presentation" onClick={e=>e.stopPropagation()} style={{position:'fixed',inset:0,zIndex:3000,display:'grid',placeItems:'center',padding:16,background:'rgba(15,23,42,.65)'}}>
      <section role="dialog" aria-modal="true" aria-labelledby={id+'-titulo'} style={{background:document.documentElement.dataset.proflexTheme==='dark'?'#17232d':'#fff',color:document.documentElement.dataset.proflexTheme==='dark'?'#e7edf1':'#17243b',borderRadius:16,padding:22,width:'min(100%, 460px)',maxHeight:'90vh',overflowY:'auto',boxShadow:'0 10px 40px #0004'}}>
        <h3 id={id+'-titulo'} style={{fontSize:19}}>{pedido.operacao==='arquivar'?'Arquivar':'Restaurar'} {pedido.alvo==='paciente'?'paciente':`${pedido.ids.length} consulta(s)`}</h3>
        <p>O conteúdo clínico e os anexos serão preservados. Nenhum arquivo será excluído.</p>
        {pedido.alvo==='paciente'&&<p className="small">Agendamentos anteriores permanecem na agenda. Revise os compromissos futuros separadamente.</p>}
        <form onSubmit={confirmar}>
          <label htmlFor={id+'-motivo'} className="form-label">Motivo (obrigatório)</label>
          <textarea id={id+'-motivo'} className="form-control mb-3" rows={3} maxLength={300} minLength={3} required value={motivo} disabled={ocupado} onChange={e=>setMotivo(e.target.value)} placeholder="Informe o motivo administrativo, sem dados clínicos." autoFocus/>
          <label htmlFor={id+'-senha'} className="form-label">Confirme sua senha</label>
          <input id={id+'-senha'} className="form-control mb-3" type="password" autoComplete="current-password" required value={senha} disabled={ocupado} onChange={e=>setSenha(e.target.value)}/>
          {erro&&<p role="alert" className="text-danger">{erro}</p>}
          {ocupado&&<p role="status">Confirmando identidade e registrando a alteração...</p>}
          <div className="d-flex gap-2 flex-wrap justify-content-end">
            <button type="button" className="btn btn-outline-secondary" disabled={ocupado} onClick={fechar}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={ocupado||motivo.trim().length<3||!senha}>{ocupado?'Salvando...':'Confirmar'}</button>
          </div>
        </form>
      </section>
    </div>,document.body)}
  </>;
}
