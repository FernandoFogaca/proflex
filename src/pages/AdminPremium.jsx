import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LayoutDashboard, UsersRound, ChartNoAxesCombined, History, ShieldCheck, Building2, Settings, ArrowLeft, Crown } from 'lucide-react';
import { auth } from '../services/firebase.js';
import CarregamentoPF from '../components/CarregamentoPF.jsx';
import './AdminPremium.css';

const menuItems = [
  {id:'overview',label:'Visão geral',icon:LayoutDashboard},
  {id:'team',label:'Contas cadastradas',icon:UsersRound},
  {id:'performance',label:'Indicadores',icon:ChartNoAxesCombined},
  {id:'history',label:'Histórico de cadastros',icon:History},
  {id:'access',label:'Acessos e permissões',icon:ShieldCheck},
  {id:'units',label:'Clínicas cadastradas',icon:Building2},
  {id:'settings',label:'Configurações',icon:Settings},
];
const labels = {autonomo:'Autônomo',clinica:'Clínica',hibrido:'Híbrido',outro:'Não classificado'};
const dataBR = v => v ? new Date(v).toLocaleString('pt-BR') : 'Não informada';

export default function AdminPremium() {
  const navigate = useNavigate();
  const [activeTab,setActiveTab] = useState('overview');
  const [resultado,setResultado] = useState(null);
  const [erro,setErro] = useState('');
  const [carregando,setCarregando] = useState(true);
  const [versao,setVersao] = useState(0);
  const [cursores,setCursores] = useState([null]);
  const [busca,setBusca] = useState('');
  const cursor = cursores.at(-1);
  const currentItem = menuItems.find(i=>i.id===activeTab);
  useEffect(()=>{
    let ativo = true;
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(), 45000);
    setCarregando(true); setErro(''); setResultado(null);
    const consultar = async()=>{
      try {
        const user = auth.currentUser;
        if (!user?.emailVerified) throw new Error('Inicie sessão com e-mail verificado.');
        const token = await user.getIdToken();
        const r = await fetch('/api/admin/resumo',{method:'POST',cache:'no-store',signal:controller.signal,headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({cursor})});
        const d = await r.json().catch(()=>null);
        if (!r.ok || !d || !Array.isArray(d.contas)) throw new Error(d?.erro || 'API administrativa indisponível.');
        if (ativo && auth.currentUser?.uid===user.uid) setResultado(d);
      } catch(e) { if(ativo) setErro(e.name==='AbortError'?'O servidor demorou a responder. Tente novamente.':e.message || 'Falha ao consultar informações.'); }
      finally { clearTimeout(timer); if(ativo) setCarregando(false); }
    };
    void consultar();
    return ()=>{ativo=false;clearTimeout(timer);controller.abort();};
  },[cursor,versao]);
  const contas = resultado?.contas || [];
  const filtradas = contas.filter(c=>`${c.nome} ${c.clinica} ${labels[c.tipo]}`.toLocaleLowerCase('pt-BR').includes(busca.toLocaleLowerCase('pt-BR').trim()));
  const historico = [...contas].sort((a,b)=>String(b.criadoEm||'').localeCompare(String(a.criadoEm||'')));
  const clinicas = contas.filter(c=>c.tipo==='clinica' || c.clinica);
  const trocar = id=>{setActiveTab(id);setBusca('');};
  const atualizar = ()=>setVersao(v=>v+1);
  const paginacao = <div className="d-flex gap-2 flex-wrap align-items-center mt-3"><button className="btn btn-outline-secondary" disabled={cursores.length===1||carregando} onClick={()=>setCursores(c=>c.slice(0,-1))}>Anterior</button><span>Página {cursores.length}</span><button className="btn btn-outline-secondary" disabled={!resultado?.proximo||carregando} onClick={()=>setCursores(c=>[...c,resultado.proximo])}>Próxima</button></div>;
  return <div className="admin-premium">
    <aside className="admin-premium-sidebar">
      <div className="admin-premium-brand"><Crown size={22}/><div><strong>ProFlex Premium</strong><small>Proprietário da plataforma</small></div></div>
      <nav aria-label="Menu da administração Premium">{menuItems.map(({id,label,icon:Icon})=><button key={id} type="button" className={`admin-premium-nav ${activeTab===id?'active':''}`} aria-current={activeTab===id?'page':undefined} onClick={()=>trocar(id)}><Icon size={19}/><span>{label}</span></button>)}</nav>
      <button type="button" className="admin-premium-nav" onClick={()=>navigate('/admin-premium')}>Minha administração</button>
      <button type="button" className="admin-premium-back" onClick={()=>navigate('/dashboard')}><ArrowLeft size={18}/>Voltar ao Dashboard</button>
    </aside>
    <main className="admin-premium-content" aria-busy={carregando}>
      <div className="admin-premium-heading"><small>PROFLEX / ADMINISTRAÇÃO GERAL</small><h1>{currentItem.label}</h1><p>Gestão de cadastros da plataforma. Sem acesso a prontuários de terceiros.</p><button type="button" className="btn btn-outline-secondary" disabled={carregando} onClick={atualizar}>Atualizar informações</button></div>
      {carregando && <CarregamentoPF texto="Carregando administração" detalhe="Verificando permissão e consultando cadastros no Firebase."/>}
      {erro && <div className="admin-premium-panel" role="alert"><p>{erro}</p><button className="btn btn-outline-secondary" onClick={atualizar}>Tentar novamente</button></div>}
      {!carregando && !erro && resultado && <>
        {['overview','performance'].includes(activeTab) && <>
          <div className="admin-premium-grid">{[['Contas cadastradas',resultado.total],['Autônomos',resultado.contagens.autonomo],['Clínicas',resultado.contagens.clinica],['Híbridos',resultado.contagens.hibrido]].map(([label,n])=><article key={label}><h3>{label}</h3><strong style={{fontSize:32,color:'#0f9688'}}>{n}</strong></article>)}</div>
          <p className="mt-3">Contagens de perfis cadastrados no Firebase, não de assinaturas ativas ou atendimentos realizados. Indicadores clínicos de outras contas não são coletados.</p>
          {activeTab==='overview' && <div className="admin-premium-grid mt-3">{menuItems.filter(i=>['team','history','access','units'].includes(i.id)).map(({id,label,icon:Icon})=><article key={id}><Icon/><h3>{label}</h3><button onClick={()=>trocar(id)}>Consultar</button></article>)}</div>}
        </>}
        {activeTab==='team' && <section className="admin-premium-panel"><h2>Contas cadastradas</h2><p>Consulta de perfis registrados, não de funcionários. Pesquisa nesta página.</p><input className="form-control mb-3" placeholder="Pesquisar nesta página" aria-label="Pesquisar contas" value={busca} onChange={e=>setBusca(e.target.value)}/><div className="table-responsive"><table className="table"><thead><tr><th>Nome</th><th>Perfil</th><th>Clínica</th><th>Cadastro</th></tr></thead><tbody>{filtradas.map(c=><tr key={c.id}><td>{c.nome}</td><td>{labels[c.tipo]}</td><td>{c.clinica||'—'}</td><td>{dataBR(c.criadoEm)}</td></tr>)}</tbody></table></div>{!filtradas.length&&<p>Nenhuma conta encontrada nesta página.</p>}{paginacao}<p className="mt-3">Cadastro de funcionários e autenticação por PIN não estão habilitados.</p></section>}
        {activeTab==='history' && <section className="admin-premium-panel"><h2>Datas de cadastro</h2><p>Registros de criação existentes, ordenados nesta página. Não é um log de auditoria ou de acessos.</p>{historico.map(c=><div key={c.id} className="border-bottom py-2"><strong>{c.nome}</strong><div>{dataBR(c.criadoEm)}</div></div>)}{!historico.length&&<p>Não há registros nesta página.</p>}{paginacao}</section>}
        {activeTab==='access' && <section className="admin-premium-panel"><h2>Acesso administrativo</h2><p>Permissão confirmada pelo servidor nesta consulta.</p><strong>{resultado.proprietario.nome} — Proprietário</strong><p className="mt-2">A API verifica a sessão, o e-mail confirmado e a permissão owner armazenada no Firebase. Este painel não concede permissões nem altera contas. Gestão de operadores e histórico de sessões ainda não disponíveis.</p></section>}
        {activeTab==='units' && <section className="admin-premium-panel"><h2>Clínicas cadastradas</h2><p>Perfis de clínica encontrados nesta página. Não representa filiais ou unidades vinculadas.</p>{clinicas.map(c=><div key={c.id} className="border-bottom py-2"><strong>{c.clinica||'Nome da clínica não informado'}</strong><div>{c.nome} · {labels[c.tipo]}</div></div>)}{!clinicas.length&&<p>Nenhuma clínica cadastrada nesta página.</p>}{paginacao}</section>}
        {activeTab==='settings' && <section className="admin-premium-panel"><h2>Conta administrativa</h2><p>Nome: {resultado.proprietario.nome}</p><p>Permissão: proprietário da plataforma.</p><p>O tema claro/escuro pode ser alterado no cabeçalho. As configurações de acesso são administradas de forma segura fora deste painel; não há edição de privilégios aqui.</p></section>}
      </>}
    </main>
  </div>;
}
