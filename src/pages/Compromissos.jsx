import { lerContaPF } from "../authentication/escopoConta.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { CalendarDays, Clock3, Plus, Bell, MessageCircle, CheckCircle2, Pencil, Trash2, ChevronDown, X } from "lucide-react";
import { useApp } from "../context/AppContext.jsx";
import { situacaoCompromissoPF, proximosPF, conflitoAgendamentoPF, mensagemConflitoPF } from "../services/compromissosHorario.js";
// PF_COMPROMISSOS_CORES_V1

// PF_COMPROMISSOS_SIMPLES
const categorias = [{ value: "pessoal", label: "Pessoal" }, { value: "profissional", label: "Profissional" }, { value: "ligacao", label: "Ligação" }, { value: "tarefa", label: "Tarefa" }];
const inativos = new Set(["cancelado", "cancelada", "concluido", "concluído", "realizado"]);
const ativo = item => !inativos.has(String(item.status || "").toLowerCase().trim());
const concluido = item => ["concluido", "concluído", "realizado"].includes(String(item.status || "").toLowerCase().trim());
const pessoal = item => ["pessoal", "compromisso"].includes(String(item.tipo || "").toLowerCase().trim());
const tituloItem = item => String(item.clienteNome || item.titulo || "Compromisso").replace(/^Compromisso:\s*/i, "");
const horaValida = h => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(h || "");
function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function dataValida(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return false;
  const [a,m,d] = s.split("-").map(Number), dt = new Date(a,m-1,d);
  return dt.getFullYear() === a && dt.getMonth() === m-1 && dt.getDate() === d;
}
const formatarData = d => dataValida(d) ? d.split("-").reverse().join("/") : "Data não informada";
const minutos = h => horaValida(h) ? Number(h.slice(0,2))*60 + Number(h.slice(3)) : NaN;
function fimPadrao(h) {
  const m = Math.min(minutos(h)+30,1439);
  return Number.isFinite(m) ? `${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}` : "09:30";
}
const mensagemPadrao = item => `Lembrete: ${tituloItem(item)} em ${formatarData(item.data)} às ${item.hora || ""}`;
const antecedencias = [0,10,15,30,60,1440];
// Somente recuperação de preferências antigas de um compromisso que pertence à conta actual.
// Não dispara mensagens ou migra dados automaticamente.
function legado(item, contaUid) {
  try {
    const lista = lerContaPF(contaUid, "reminders", []);
    return Array.isArray(lista) ? lista.find(r => r.appointmentId === item.id && r.date === item.data && r.time === item.hora) : null;
  } catch { return null; }
}
function formulario(data=hojeISO(), hora="09:00") {
  return { titulo:"", data, hora, horaFim:fimPadrao(hora), categoria:"pessoal", anotacoes:"", status:"confirmado", lembreteAtivo:true, lembreteMinutosAntes:"0", whatsappTelefone:"", whatsappMensagem:"" };
}
function carregarItem(item, contaUid) {
  const antigo = item.lembreteAtivo === undefined ? legado(item, contaUid) : null;
  const hora = horaValida(item.hora) ? item.hora : "09:00";
  const antes = Number(item.lembreteMinutosAntes ?? antigo?.minutosAntes ?? 0);
  return { ...formulario(dataValida(item.data) ? item.data : hojeISO(),hora), titulo:tituloItem(item),
    horaFim:horaValida(item.horaFim) ? item.horaFim : fimPadrao(hora), categoria:item.categoria || "pessoal", anotacoes:item.observacoes || "", status:item.status || "confirmado",
    lembreteAtivo:item.lembreteAtivo === true || Boolean(antigo), lembreteMinutosAntes:String(antecedencias.includes(antes) ? antes : 0),
    whatsappTelefone:String(item.whatsappTelefone || antigo?.whats || ""), whatsappMensagem:String(item.whatsappMensagem || antigo?.message || "") };
}

export default function Compromissos() {
  const { appointments, addAppointment, updateAppointment, deleteAppointment, contaUid } = useApp();
  const [params,setParams] = useSearchParams();
  const [filtro,setFiltro] = useState("proximos");
  const [dia,setDia] = useState(hojeISO);
  const [busca,setBusca] = useState("");
  const [aberto,setAberto] = useState(false);
  const [editando,setEditando] = useState(null);
  const [dados,setDados] = useState(() => formulario());
  const [extras,setExtras] = useState(false);
  const [salvando,setSalvando] = useState(false);
  const [erro,setErro] = useState("");
  const [mensagem,setMensagem] = useState("");
  const [ocupados,setOcupados] = useState([]);
  const lock = useRef(false), locks = useRef(new Set()), rota = useRef(""), refForm = useRef(null), refTitulo = useRef(null);
  const [agora,setAgora] = useState(Date.now);
  useEffect(() => {
    const atualizar = () => setAgora(Date.now());
    const timer = window.setInterval(atualizar, 1000);
    window.addEventListener("focus", atualizar);
    document.addEventListener("visibilitychange", atualizar);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", atualizar); document.removeEventListener("visibilitychange", atualizar); };
  }, []);
  const hoje = hojeISO();
  const todos = useMemo(() => (appointments || []).filter(pessoal).sort((a,b) => `${a.data || ""} ${a.hora || ""}`.localeCompare(`${b.data || ""} ${b.hora || ""}`)), [appointments]);
  const lista = todos.filter(item => {
    if (filtro === "proximos" && !proximosPF(item,agora)) return false;
    if (filtro === "atrasados" && situacaoCompromissoPF(item,agora).key !== "atrasado") return false;
    if (filtro === "hoje" && item.data !== hoje) return false;
    if (filtro === "dia" && item.data !== dia) return false;
    if (filtro === "concluidos" && !concluido(item)) return false;
    return tituloItem(item).toLocaleLowerCase("pt-BR").includes(busca.trim().toLocaleLowerCase("pt-BR"));
  });
  if (filtro === "todos" || filtro === "concluidos") lista.reverse();
  const alterar = (chave,valor) => setDados(prev => ({...prev,[chave]:valor}));
  function abrirNovo(data=hojeISO(),hora="09:00") {
    setDados(formulario(data,hora)); setEditando(null); setExtras(false); setErro(""); setMensagem(""); setAberto(true);
  }
  function abrirEdicao(item) {
    setDados(carregarItem(item, contaUid)); setEditando(item.id); setExtras(false); setErro(""); setMensagem(""); setAberto(true);
  }
  useEffect(() => {
    const chave = params.toString();
    if (!chave) { rota.current = ""; return; }
    if (rota.current === chave) return;
    const id = params.get("appointmentId");
    if (id) {
      const item = todos.find(c => String(c.id) === id);
      if (!item) return;
      abrirEdicao(item);
    } else if (params.get("novo") || params.get("data") || params.get("hora")) {
      abrirNovo(dataValida(params.get("data")) ? params.get("data") : hojeISO(), horaValida(params.get("hora")) ? params.get("hora") : "09:00");
    }
    rota.current = chave;
  }, [params,todos]);
  useEffect(() => {
    if (aberto) { refForm.current?.scrollIntoView({block:"start",behavior:"auto"}); refTitulo.current?.focus({preventScroll:true}); }
  }, [aberto,editando]);
  function fechar() {
    if (lock.current) return;
    setAberto(false); setEditando(null); setErro("");
    if (params.toString()) setParams({}, {replace:true});
  }
  async function salvar(e) {
    e.preventDefault();
    if (lock.current) return;
    setErro("");
    const duracao = minutos(dados.horaFim)-minutos(dados.hora);
    const numero = dados.whatsappTelefone.replace(/\D/g, "");
    if (!dados.titulo.trim()) { setErro("Informe o que precisa fazer."); return; }
    if (!dataValida(dados.data) || !Number.isFinite(duracao) || duracao <= 0) { setErro("Confira a data e os horários. O término deve ser depois do início."); setExtras(true); return; }
    if (numero && !/^[1-9]\d{7,14}$/.test(numero)) { setErro("Confira o telefone com código do país."); setExtras(true); return; }
    if (editando && !todos.some(c => c.id === editando)) { setErro("Este compromisso já não está na lista. Feche e tente novamente."); return; }
    lock.current=true; setSalvando(true);
    try {
      const registro = { data:dados.data, hora:dados.hora, horaFim:dados.horaFim, duracaoMin:duracao, clienteId:null, clienteNome:`Compromisso: ${dados.titulo.trim()}`, observacoes:dados.anotacoes.trim(), tipo:"pessoal", categoria:dados.categoria, status:dados.status,
        lembreteAtivo:dados.lembreteAtivo, lembreteMinutosAntes:Number(dados.lembreteMinutosAntes), whatsappTelefone:numero, whatsappMensagem:dados.whatsappMensagem.trim() };
      const conflito = conflitoAgendamentoPF(appointments,registro,editando);
      if (conflito) { setErro(mensagemConflitoPF(conflito)); return; }
      if (editando) await updateAppointment(editando,registro); else await addAppointment(registro);
      setMensagem(editando ? "Alterações salvas." : "Compromisso criado.");
      setFiltro("dia"); setDia(dados.data); setBusca(""); setAberto(false); setEditando(null);
      if (params.toString()) setParams({}, {replace:true});
    } catch (erro) { setErro(erro?.code === "proflex/horario-ocupado" ? erro.message : "Não foi possível salvar. Confira a conexão e tente novamente."); }
    finally { lock.current=false; setSalvando(false); }
  }
  async function acao(item,tipo) {
    if (locks.current.has(item.id) || editando === item.id) return;
    if (tipo === "excluir" && !window.confirm(`Excluir "${tituloItem(item)}"?`)) return;
    locks.current.add(item.id); setOcupados(prev => [...prev,item.id]); setMensagem("");
    try {
      if (tipo === "excluir") await deleteAppointment(item.id);
      else await updateAppointment(item.id,{status:tipo});
      setMensagem(tipo === "excluir" ? "Compromisso excluído." : tipo === "concluido" ? "Compromisso concluído." : "Compromisso atualizado.");
    } catch (erro) { setMensagem(erro?.code === "proflex/horario-ocupado" ? erro.message : "Não foi possível atualizar o compromisso. Tente novamente."); }
    finally { locks.current.delete(item.id); setOcupados(prev => prev.filter(id => id !== item.id)); }
  }
  function abrirWhats(item) {
    const n = String(item.whatsappTelefone || "").replace(/\D/g, "");
    if (!/^[1-9]\d{7,14}$/.test(n)) { setMensagem("Edite o compromisso e confira o telefone com código do país."); return; }
    window.open(`https://wa.me/${n}?text=${encodeURIComponent(item.whatsappMensagem || mensagemPadrao(item))}`,"_blank","noopener,noreferrer");
  }
  const campos = (id,label,conteudo) => <div><label htmlFor={id}>{label}</label>{conteudo}</div>;
  return <main className="pfc-simple container py-4">
    <style>{`
      .pfc-simple {--pf-card:#fff;--pf-ink:#193440;--pf-muted:#64748b;--pf-line:#dce7eb;--pf-soft:#edf7f5;--pf-accent:#0f766e;max-width:1120px;color:var(--pf-ink);padding-bottom:100px!important}
      :root[data-proflex-theme="dark"] .pfc-simple {--pf-card:#172b34;--pf-ink:#e7f2f5;--pf-muted:#b2c5ce;--pf-line:#39505b;--pf-soft:#203e40;--pf-accent:#0f766e}
      .pfc-simple h1,.pfc-simple h2,.pfc-simple h3,.pfc-simple label,.pfc-simple strong {color:var(--pf-ink)}
      .pfc-simple h1{font-size:clamp(23px,3vw,30px);font-weight:750;margin:0}.pfc-simple h2{font-size:20px;margin:0;font-weight:700}
      .pfc-simple .pfc-muted{color:var(--pf-muted);font-size:14px}.pfc-simple .pfc-panel{background:var(--pf-card);border:1px solid var(--pf-line);border-radius:16px;padding:20px;margin:16px 0;scroll-margin-top:85px}
      .pfc-simple button,.pfc-simple .pfc-link{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:42px;border-radius:9px;padding:8px 13px;border:1px solid var(--pf-line);background:var(--pf-card);color:var(--pf-ink);font-weight:600;text-decoration:none;cursor:pointer}
      .pfc-simple .pfc-primary{background:var(--pf-accent);color:#fff;border-color:var(--pf-accent)}.pfc-simple button:disabled{opacity:.5;cursor:not-allowed}.pfc-simple button:focus-visible,.pfc-simple a:focus-visible{outline:3px solid #5eead4;outline-offset:2px}
      .pfc-simple .pfc-danger{color:#c84b55}.pfc-simple .pfc-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.pfc-simple .pfc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.pfc-simple label{display:block;font-weight:650;font-size:14px;margin-bottom:6px}
      .pfc-simple .pfc-input{width:100%;min-height:44px;background:var(--pf-card);color:var(--pf-ink);border:1px solid var(--pf-line);border-radius:9px;padding:10px;font:inherit;min-width:0}.pfc-simple .pfc-input:focus{outline:2px solid #14b8a6;outline-offset:1px}
      .pfc-simple .pfc-choice{display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:var(--pf-soft);padding:12px;border-radius:10px}.pfc-simple .pfc-choice label{margin:0;display:inline-flex;gap:9px;align-items:center}.pfc-simple .pfc-choice select{width:auto;max-width:100%}.pfc-simple input[type=checkbox]{width:19px;height:19px;accent-color:#0f766e}
      .pfc-simple .pfc-item{padding:16px;border:1px solid var(--pf-line);border-left:5px solid var(--pfc-state);border-radius:11px;margin:10px 0;background:color-mix(in srgb,var(--pf-card) 92%,var(--pfc-state))}.pfc-simple .pfc-status{border:1px solid var(--pfc-state);padding:4px 9px;border-radius:20px}.pfc-simple .pfc-item[data-situacao="aviso"],.pfc-simple .pfc-item[data-situacao="andamento"]{background:color-mix(in srgb,var(--pf-card) 82%,var(--pfc-state))}.pfc-simple .pfc-item h3{font-size:17px;margin:0 0 5px;overflow-wrap:anywhere}.pfc-simple .pfc-date{font-size:13px;font-weight:700;color:var(--pf-muted);margin-bottom:5px}.pfc-simple .pfc-note{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0}.pfc-simple .pfc-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:12px}.pfc-simple .pfc-status{font-size:13px;font-weight:600;color:var(--pf-muted)}
      @media(max-width:600px){.pfc-simple .pfc-panel{padding:15px}.pfc-simple .pfc-grid{grid-template-columns:1fr}.pfc-simple .pfc-row{align-items:flex-start}.pfc-simple .pfc-actions button{flex:1 1 auto}.pfc-simple .pfc-head button{width:100%}}
    `}</style>
    <div className="pfc-row pfc-head"><div><h1>Compromissos</h1><div className="pfc-muted">Organize suas tarefas e compromissos.</div></div><button type="button" className="pfc-primary" disabled={aberto} onClick={() => abrirNovo()}><Plus size={19}/> Novo compromisso</button></div>
    {aberto && <section className="pfc-panel" ref={refForm}>
      <div className="pfc-row mb-3"><h2>{editando ? "Editar compromisso" : "Novo compromisso"}</h2><button type="button" disabled={salvando} onClick={fechar} aria-label="Fechar formulário"><X size={18}/></button></div>
      <form onSubmit={salvar}>
        <fieldset disabled={salvando} style={{border:0,padding:0,margin:0,minWidth:0}}>
          <label htmlFor="pfcs-titulo">O que precisa fazer?</label><input id="pfcs-titulo" ref={refTitulo} className="pfc-input mb-3" required maxLength={200} value={dados.titulo} onChange={e=>alterar("titulo",e.target.value)} placeholder="Ex.: Reunião, ligar para fornecedor..."/>
          <div className="pfc-grid mb-3">
            {campos("pfcs-data","Data",<input id="pfcs-data" className="pfc-input" type="date" required value={dados.data} onChange={e=>alterar("data",e.target.value)}/>)}
            {campos("pfcs-hora","Horário",<input id="pfcs-hora" className="pfc-input" type="time" required value={dados.hora} onChange={e=>setDados(prev=>({...prev,hora:e.target.value,horaFim:fimPadrao(e.target.value)}))}/>)}
          </div>
          <div className="pfc-choice"><label><input type="checkbox" checked={dados.lembreteAtivo} onChange={e=>alterar("lembreteAtivo",e.target.checked)}/><Bell size={17}/> Lembrar-me</label>{dados.lembreteAtivo && <select aria-label="Quando lembrar" className="pfc-input" value={dados.lembreteMinutosAntes} onChange={e=>alterar("lembreteMinutosAntes",e.target.value)}>{antecedencias.map(n=><option key={n} value={n}>{n===0?"No horário":n===1440?"1 dia antes":n===60?"1 hora antes":`${n} min antes`}</option>)}</select>}</div>
          {dados.lembreteAtivo && <div className="pfc-muted mt-2">O aviso aparece no ProFlex aberto, em qualquer página interna.</div>}
          <button type="button" className="mt-3" aria-expanded={extras} onClick={()=>setExtras(v=>!v)}><ChevronDown size={17}/> {extras ? "Ocultar opções" : "Mais opções"}</button>
          {extras && <div className="pfc-grid mt-3">
            {campos("pfcs-fim","Horário de término",<input id="pfcs-fim" className="pfc-input" type="time" required value={dados.horaFim} onChange={e=>alterar("horaFim",e.target.value)}/>)}
            {campos("pfcs-cat","Categoria",<select id="pfcs-cat" className="pfc-input" value={dados.categoria} onChange={e=>alterar("categoria",e.target.value)}>{categorias.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}</select>)}
            {campos("pfcs-nota","Anotações (opcional)",<textarea id="pfcs-nota" className="pfc-input" rows={3} value={dados.anotacoes} onChange={e=>alterar("anotacoes",e.target.value)}/>)}
            {campos("pfcs-tel","WhatsApp (opcional)",<input id="pfcs-tel" className="pfc-input" type="tel" placeholder="Número com código do país" value={dados.whatsappTelefone} onChange={e=>alterar("whatsappTelefone",e.target.value)}/>)}
            {campos("pfcs-msg","Mensagem do WhatsApp (opcional)",<textarea id="pfcs-msg" className="pfc-input" rows={2} value={dados.whatsappMensagem} onChange={e=>alterar("whatsappMensagem",e.target.value)}/>)}
          </div>}
          {erro && <p role="alert" className="text-danger mt-3 mb-0">{erro}</p>}
          <div className="pfc-actions mt-3"><button className="pfc-primary" type="submit">{salvando?"Salvando...":editando?"Salvar alterações":"Salvar compromisso"}</button><button type="button" onClick={fechar}>Cancelar</button></div>
        </fieldset>
      </form>
    </section>}
    <section className="pfc-panel">
      <div className="pfc-row mb-3"><h2>Minha lista</h2><Link className="pfc-link" to="/agenda"><CalendarDays size={17}/> Agenda</Link></div>
      <div className="pfc-actions mb-3">{[["proximos","Próximos"],["hoje","Hoje"],["atrasados","Atrasados"],["todos","Todos"],["concluidos","Concluídos"],["dia","Por data"]].map(([v,l])=><button key={v} type="button" className={filtro===v?"pfc-primary":""} aria-pressed={filtro===v} onClick={()=>setFiltro(v)}>{l}</button>)}</div>
      <div className="pfc-grid mb-3"><input aria-label="Buscar compromisso" placeholder="Buscar compromisso" className="pfc-input" value={busca} onChange={e=>setBusca(e.target.value)}/>{filtro==="dia" && <input aria-label="Data dos compromissos" className="pfc-input" type="date" value={dia} onChange={e=>setDia(e.target.value)}/>}</div>
      {mensagem && <p role="status" className="pfc-muted mb-3">{mensagem}</p>}
      {!lista.length && <div className="pfc-muted text-center py-4">Nenhum compromisso neste período.</div>}
      {lista.map(item=>{
        const bloqueado=ocupados.includes(item.id)||editando===item.id;
        const avisoAntigo = ativo(item) && item.lembreteAtivo === undefined && Boolean(legado(item));
        const visual = situacaoCompromissoPF(item,agora);
        return <article className="pfc-item" data-situacao={visual.key} style={{"--pfc-state":visual.color}} key={item.id}>
          <div className="pfc-row"><div className="pfc-date"><Clock3 size={15}/> {formatarData(item.data)} · {item.hora || "--:--"}{item.horaFim?` – ${item.horaFim}`:""}</div><span className="pfc-status">{visual.label}</span></div>
          <h3>{tituloItem(item)}</h3>
          {item.observacoes && <p className="pfc-note pfc-muted">{item.observacoes}</p>}
          {ativo(item)&&item.lembreteAtivo===true && <span className="pfc-muted"><Bell size={14}/> Aviso {Number(item.lembreteMinutosAntes)===0?"no horário":Number(item.lembreteMinutosAntes)===1440?"1 dia antes":`${Number(item.lembreteMinutosAntes)} min antes`}</span>}
          {avisoAntigo && <div className="pfc-muted"><Bell size={14}/> Aviso antigo: edite e salve para ativá-lo.</div>}
          <div className="pfc-actions">
            <button type="button" disabled={bloqueado||aberto} onClick={()=>abrirEdicao(item)}><Pencil size={16}/> Editar</button>
            {ativo(item)?<><button type="button" disabled={bloqueado} onClick={()=>acao(item,"concluido")}><CheckCircle2 size={16}/> Concluir</button><button type="button" disabled={bloqueado} onClick={()=>acao(item,"cancelado")}>Cancelar</button></>:<button type="button" disabled={bloqueado} onClick={()=>acao(item,"confirmado")}>Reabrir</button>}
            {item.whatsappTelefone && <button type="button" disabled={bloqueado} onClick={()=>abrirWhats(item)}><MessageCircle size={16}/> WhatsApp</button>}
            <button type="button" className="pfc-danger" disabled={bloqueado} onClick={()=>acao(item,"excluir")}><Trash2 size={16}/> Excluir</button>
          </div>
        </article>;
      })}
    </section>
  </main>;
}
