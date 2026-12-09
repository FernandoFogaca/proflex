import { useEffect, useState } from 'react';
import { auth } from '../services/firebase.js';
import { consultarPausaPF } from '../services/pausa.js';
import CarregamentoPF from './CarregamentoPF.jsx';
const data = ms => Number.isFinite(ms) ? new Date(ms).toLocaleString('pt-BR') : '—';
function duracao(ms) {
  if (!Number.isFinite(ms)) return 'Em aberto';
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s/3600)}h ${String(Math.floor(s%3600/60)).padStart(2,'0')}m ${String(s%60).padStart(2,'0')}s`;
}
export default function HistoricoPausasPF({ user }) {
  const [versao, setVersao] = useState(0);
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    let ativo = true;
    setLista(null); setErro('');
    user.getIdToken().then(token => consultarPausaPF(token, { acao: 'listar' })).then(d => {
      if (!Array.isArray(d.pausas)) throw new Error('Histórico não confirmado.');
      if (ativo && auth.currentUser?.uid === user.uid) setLista(d.pausas);
    }).catch(e => { if (ativo) setErro(e.message || 'Histórico indisponível.'); });
    return () => { ativo = false; };
  }, [user, versao]);
  return <section className="admin-premium-panel"><h2>Histórico de pausas</h2><p>Últimos 50 intervalos registrados desta conta. Os horários são registrados no servidor e exibidos no fuso do dispositivo. Este histórico ainda não calcula a jornada completa nem identifica funcionários.</p>
    {erro ? <div role="alert"><p>{erro}</p><button className="btn btn-outline-secondary" onClick={()=>setVersao(v=>v+1)}>Tentar novamente</button></div> : lista===null ? <CarregamentoPF texto="Carregando histórico de pausas"/> : <>
      <button className="btn btn-outline-secondary mb-3" onClick={()=>setVersao(v=>v+1)}>Atualizar pausas</button>
      {lista.length===0 ? <p>Nenhuma pausa registrada.</p> : <div className="table-responsive"><table className="table"><thead><tr><th>Início</th><th>Retorno</th><th>Duração</th></tr></thead><tbody>{lista.map(p=><tr key={p.id}><td>{data(p.inicio)}</td><td>{data(p.fim)}</td><td>{duracao(p.duracaoMs)}</td></tr>)}</tbody></table></div>}
    </>}
  </section>;
}
