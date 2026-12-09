import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LayoutDashboard, UsersRound, ChartNoAxesCombined, History, ShieldCheck, Building2, Settings, ArrowLeft, Crown } from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../services/firebase.js';
import CarregamentoPF from '../components/CarregamentoPF.jsx';
import HistoricoPausasPF from '../components/HistoricoPausasPF.jsx';
import './AdminPremium.css';

const menu=[['overview','Visão geral',LayoutDashboard],['team','Equipe',UsersRound],['performance','Indicadores',ChartNoAxesCombined],['history','Histórico da agenda',History],['pausas','Histórico de pausas',History],['access','Acessos e permissões',ShieldCheck],['units','Unidades',Building2],['settings','Configurações',Settings]];
const perfilLabel={autonomo:'Autônomo',clinica:'Clínica',hibrido:'Híbrido'};
async function consultar(user,body,controller){
  const token=await user.getIdToken();
  if(controller.signal.aborted||auth.currentUser?.uid!==user.uid)throw new Error('Sessão alterada.');
  const r=await fetch('/api/admin/conta',{method:'POST',cache:'no-store',signal:controller.signal,headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify(body)});
  const d=await r.json().catch(()=>null);
  if(!r.ok||!d)throw new Error(d?.erro||'API administrativa indisponível.');
  return d;
}
export default function ContaPremium(){
  const [user,setUser]=useState(null);
  useEffect(()=>onAuthStateChanged(auth,setUser),[]);
  if(!user?.emailVerified||auth.currentUser?.uid!==user.uid)return <div className="container py-4"><CarregamentoPF texto="Verificando sua conta"/></div>;
  return <Painel key={user.uid} user={user}/>;
}
function Painel({user}){
  const navigate=useNavigate(), [tab,setTab]=useState('overview'),[versao,setVersao]=useState(0);
  const [dados,setDados]=useState(null),[carregando,setCarregando]=useState(true),[erro,setErro]=useState('');
  const [editor,setEditor]=useState(null),[salvando,setSalvando]=useState(false),[erroSalvar,setErroSalvar]=useState(''),[aviso,setAviso]=useState('');
  const lock=useRef(false), envio=useRef(null), ativo=useRef(true);
  useEffect(()=>{ativo.current=true;return()=>{ativo.current=false;envio.current?.abort();};},[]);
  useEffect(()=>{
    let vigente=true;const c=new AbortController();const timer=setTimeout(()=>c.abort(),45000);
    setCarregando(true);setErro('');setDados(null);
    consultar(user,{acao:'resumo'},c).then(d=>{if(vigente&&auth.currentUser?.uid===user.uid)setDados(d);}).catch(e=>{if(vigente)setErro(e.name==='AbortError'?'O servidor demorou a responder. Tente novamente.':e.message);}).finally(()=>{clearTimeout(timer);if(vigente)setCarregando(false);});
    return()=>{vigente=false;clearTimeout(timer);c.abort();};
  },[user,versao]);
  const trocar=id=>{if(salvando)return;setEditor(null);setErroSalvar('');setAviso('');setTab(id);};
  const editar=(tipo,item)=>{setErroSalvar('');setAviso('');setEditor({tipo,item:item?{...item}:{id:crypto.randomUUID(),nome:'',[tipo==='team'?'funcao':'cidade']:'',ativo:true}});};
  const salvar=async e=>{
    e.preventDefault();if(!editor||lock.current)return;
    lock.current=true;setSalvando(true);setErroSalvar('');setAviso('');
    const c=new AbortController();envio.current=c;const timer=setTimeout(()=>c.abort(),45000);
    try{const r=await consultar(user,{acao:editor.tipo==='team'?'salvar-equipe':'salvar-unidade',item:editor.item},c);if(!r.salvo)throw new Error('Salvamento não confirmado.');if(ativo.current&&auth.currentUser?.uid===user.uid){setEditor(null);setAviso('Cadastro guardado.');setVersao(v=>v+1);}}
    catch(e){if(ativo.current)setErroSalvar(e.name==='AbortError'?'Não foi possível confirmar o salvamento. Tente novamente com este mesmo cadastro.':e.message);}
    finally{clearTimeout(timer);lock.current=false;envio.current=null;if(ativo.current)setSalvando(false);}
  };
  const diretorio=(tipo)=>{
    const team=tipo==='team',chave=team?'funcao':'cidade',lista=team?dados.equipe:dados.unidades,limite=team?dados.limiteEquipe:dados.limiteUnidades;
    return <section className="admin-premium-panel"><h2>{team?'Cadastro administrativo de equipe':'Cadastro administrativo de unidades'}</h2>
      <p>{team?'Registre os profissionais e colaboradores da sua conta. Este cadastro não cria logins, PIN, permissões nem integra os profissionais à agenda.':'Registre as unidades da sua conta. Este cadastro não vincula prontuários ou agendas a unidades.'}</p>
      {team&&<p>Titular da conta: <strong>{dados.perfil.nome||'Nome não informado'}</strong></p>}
      {!team&&dados.perfil.clinica&&<p>Clínica informada no cadastro: <strong>{dados.perfil.clinica}</strong></p>}
      <button type="button" className="btn btn-primary mb-3" disabled={salvando||!!editor||limite||lista.length>=100} onClick={()=>editar(tipo)}>+ {team?'Adicionar colaborador':'Adicionar unidade'}</button>
      {(limite||lista.length>=100)&&<p role="status">Limite de exibição desta versão: 100 registros. Novos cadastros pela interface estão indisponíveis.</p>}
      {editor?.tipo===tipo&&<form onSubmit={salvar} className="border rounded p-3 mb-3"><h3>{team?'Dados do colaborador':'Dados da unidade'}</h3>{salvando&&<CarregamentoPF texto="Salvando cadastro administrativo" detalhe="Aguarde a confirmação do servidor."/>}{erroSalvar&&<p role="alert" className="text-danger">{erroSalvar}</p>}<fieldset disabled={salvando}><label className="form-label w-100">Nome<input required maxLength={120} className="form-control" value={editor.item.nome} onChange={e=>setEditor(v=>({...v,item:{...v.item,nome:e.target.value}}))}/></label><label className="form-label w-100">{team?'Função':'Cidade'}<input required maxLength={100} className="form-control" value={editor.item[chave]} onChange={e=>setEditor(v=>({...v,item:{...v.item,[chave]:e.target.value}}))}/></label><label className="form-check mb-3"><input type="checkbox" className="form-check-input" checked={editor.item.ativo} onChange={e=>setEditor(v=>({...v,item:{...v.item,ativo:e.target.checked}}))}/> Ativo no cadastro administrativo</label><div className="d-flex gap-2"><button className="btn btn-primary" type="submit">Salvar</button><button type="button" className="btn btn-outline-secondary" onClick={()=>{setEditor(null);setErroSalvar('');}}>Cancelar</button></div></fieldset></form>}
      {!lista.length?<p>Nenhum cadastro administrativo encontrado.</p>:<div className="table-responsive"><table className="table"><thead><tr><th>Nome</th><th>{team?'Função':'Cidade'}</th><th>Situação</th><th>Ação</th></tr></thead><tbody>{lista.map(item=><tr key={item.id}><td>{item.nome}</td><td>{item[chave]}</td><td>{item.ativo?'Ativo':'Inativo'}</td><td><button type="button" className="btn btn-outline-secondary btn-sm" disabled={salvando||!!editor} onClick={()=>editar(tipo,item)}>Editar</button></td></tr>)}</tbody></table></div>}
    </section>;
  };
  return <div className="admin-premium"><aside className="admin-premium-sidebar"><div className="admin-premium-brand"><Crown size={22}/><div><strong>ProFlex Premium</strong><small>Administração da minha conta</small></div></div><nav aria-label="Administração da conta">{menu.map(([id,label,Icon])=><button type="button" key={id} disabled={salvando} aria-current={tab===id?'page':undefined} className={`admin-premium-nav ${tab===id?'active':''}`} onClick={()=>trocar(id)}><Icon size={19}/><span>{label}</span></button>)}</nav><button type="button" className="admin-premium-back" disabled={salvando} onClick={()=>navigate('/dashboard')}><ArrowLeft size={18}/>Voltar ao Dashboard</button></aside>
    <main className="admin-premium-content" aria-busy={carregando||salvando}><div className="admin-premium-heading"><small>PROFLEX / MINHA ADMINISTRAÇÃO</small><h1>{menu.find(i=>i[0]===tab)[1]}</h1><p>Dados exclusivos desta conta.</p><button className="btn btn-outline-secondary" type="button" disabled={carregando||salvando||!!editor} onClick={()=>{setAviso('');setVersao(v=>v+1);}}>Atualizar informações</button></div>
      {carregando&&<CarregamentoPF texto="Carregando sua administração" detalhe="Consultando os dados da sua conta no Firebase."/>}{erro&&<div role="alert" className="admin-premium-panel"><p>{erro}</p><button className="btn btn-outline-secondary" onClick={()=>setVersao(v=>v+1)}>Tentar novamente</button></div>}{aviso&&<p role="status" className="text-success">{aviso}</p>}
      {!carregando&&!erro&&dados&&<>
        {['overview','performance'].includes(tab)&&<><div className="admin-premium-grid">{[['Pacientes cadastrados',dados.indicadores.pacientes],['Registros na agenda',dados.indicadores.agenda],['Colaboradores cadastrados',`${dados.equipe.length}${dados.limiteEquipe?'+':''}`],['Unidades cadastradas',`${dados.unidades.length}${dados.limiteUnidades?'+':''}`]].map(([label,n])=><article key={label}><h3>{label}</h3><strong style={{fontSize:32,color:'#0f9688'}}>{n}</strong></article>)}</div><p className="mt-3">A agenda inclui compromissos e agendamentos, inclusive cancelados. Estes números não medem consultas realizadas nem produtividade individual.</p>{tab==='overview'&&<div className="admin-premium-grid mt-3">{menu.filter(i=>['team','history','access','units'].includes(i[0])).map(([id,label,Icon])=><article key={id}><Icon/><h3>{label}</h3><button onClick={()=>trocar(id)}>Consultar</button></article>)}</div>}</>}
        {tab==='team'&&diretorio('team')}{tab==='units'&&diretorio('units')}
        {tab==='history'&&<section className="admin-premium-panel"><h2>Registros da agenda</h2><p>Até 30 registros ordenados por data de agendamento, do mais recente ao mais antigo. Não é um registro de auditoria.</p>{!dados.agenda.length?<p>Nenhum registro encontrado.</p>:<div className="table-responsive"><table className="table"><thead><tr><th>Data</th><th>Hora</th><th>Tipo</th><th>Situação</th></tr></thead><tbody>{dados.agenda.map(a=><tr key={a.id}><td>{a.data.split('-').reverse().join('/')||'—'}</td><td>{a.hora||'—'}</td><td>{a.tipo}</td><td>{a.status}</td></tr>)}</tbody></table></div>}<button className="btn btn-outline-secondary" onClick={()=>navigate('/agenda')}>Abrir agenda</button></section>}
        {tab==='pausas'&&<HistoricoPausasPF user={user}/>}
        {tab==='access'&&<section className="admin-premium-panel"><h2>Acesso à própria conta</h2><p>Titular: {dados.perfil.nome||'Não informado'}</p><p>Perfil: {perfilLabel[dados.perfil.tipo]}. E-mail verificado na sessão consultada.</p><p>A API utiliza exclusivamente a identidade autenticada. Os cadastros de equipe não concedem acesso ao sistema. PIN, contas de operadores e permissões delegadas ainda não estão habilitados.</p></section>}
        {tab==='settings'&&<section className="admin-premium-panel"><h2>Perfil cadastrado</h2><p>Nome: {dados.perfil.nome||'Não informado'}</p><p>Tipo: {perfilLabel[dados.perfil.tipo]}</p><p>Clínica: {dados.perfil.clinica||'Não informada'}</p><p>Cadastro: {dados.perfil.criadoEm?new Date(dados.perfil.criadoEm).toLocaleString('pt-BR'):'Não informado'}</p><p>Altere o tema no cabeçalho. Planos, cobrança e alterações de permissões não estão disponíveis neste painel.</p></section>}
      </>}
    </main></div>;
}
