import { pacienteArquivadoPF } from "../services/arquivoClinicoEstado.js";
import { getDocFromServer as pfCampaignGetServer, runTransaction as pfCampaignTransaction, serverTimestamp as pfCampaignTimestamp } from "firebase/firestore";
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext.jsx";
import { auth, db } from "../services/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Cake,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Clock3,
  HeartPulse,
  Mail,
  Megaphone,
  MessageCircle,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UsersRound,
  UserRound,
  UserRoundCheck,
  ClipboardList,
  UserRoundPlus,
  X,
  ChartNoAxesCombined,
} from "lucide-react";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";

// ======================================================
// PROFLEX DESIGN SYSTEM
// ======================================================

const COLORS = {
  primary: "#0F766E",
  primaryDark: "#115E59",
  primaryLight: "#ECFDF5",
  navy: "#142D3A",
  text: "#253746",
  muted: "#718096",
  border: "#E5EDF1",
  background: "#F6F9FB",
  white: "#FFFFFF",
  blue: "#2563EB",
  amber: "#B45309",
  pink: "#BE185D",
  red: "#B91C1C",
};

const STATUS_COLORS = {
  Agendadas: "#6366F1",
  Confirmadas: "#0F766E",
  Concluídas: "#38BDF8",
  Canceladas: "#94A3B8",
  Outros: "#F59E0B",
};

const DEFAULT_MESSAGE =
  "Olá! Preparamos uma condição especial para novos agendamentos neste mês. " +
  "Se tiver interesse em conhecer nossa oferta, entre em contato conosco. " +
  "Caso prefira não receber novas comunicações promocionais, basta nos informar.";

const formatDateKey = (date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");

function parseDate(value) {
  if (!value) return null;

  const text = String(value).trim();
  let year;
  let month;
  let day;

  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    year = Number(text.slice(0, 4));
    month = Number(text.slice(5, 7));
    day = Number(text.slice(8, 10));
  } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(text)) {
    day = Number(text.slice(0, 2));
    month = Number(text.slice(3, 5));
    year = Number(text.slice(6, 10));
  } else {
    return null;
  }

  const result = new Date(year, month - 1, day);

  if (
    result.getFullYear() !== year ||
    result.getMonth() !== month - 1 ||
    result.getDate() !== day
  ) {
    return null;
  }

  return result;
}

function daysBetween(start, end) {
  const a = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());

  const b = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());

  return Math.floor((b - a) / 86400000);
}

function normalize(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s-]+/g, "_");
}

function getSituation(client) {
  return normalize(
    client.situacaoCadastro ||
      client.situacao ||
      client.statusCadastro ||
      client.statusPaciente ||
      "",
  );
}

function isBlocked(client) {
  if (pacienteArquivadoPF(client)) return true;
  const blocked = [
    "falecido",
    "falecida",
    "obito",
    "hospitalizado",
    "hospitalizada",
    "internado",
    "internada",
    "nao_contactar",
    "nao_contatar",
    "bloqueado",
    "bloqueada",
    "tratamento_encerrado",
  ];

  return (
    client.falecido === true ||
    client.hospitalizado === true ||
    client.naoContactar === true ||
    client.naoContatar === true ||
    client.bloquearContato === true ||
    blocked.includes(getSituation(client))
  );
}

function getLastAttendance(client) {
  const registros = Array.isArray(client.consultas) ? client.consultas : [];
  const datas = registros.map(r => parseDate(r.dataISO || r.data)).filter(Boolean);
  if (client.avaliacaoInicialConcluida === true) {
    const inicial = parseDate(client.avaliacaoInicialData || client.avaliacaoInicial?.dataISO);
    if (inicial) datas.push(inicial);
  }
  return datas.sort((a,b) => b.getTime()-a.getTime())[0] || null;
}

function getConsent(client, channel) {
  if (channel === "email") {
    return client.consentimentoEmailMarketing === true;
  }

  if (channel === "whatsapp") {
    return client.consentimentoWhatsappMarketing === true;
  }

  return false;
}

function getEmail(client) {
  return String(client.email || "").trim();
}

function getPhone(client) {
  return String(client.whatsapp || client.telefone || "").trim();
}

function formatTime(value) {
  return value ? String(value).slice(0, 5) : "—";
}

function formatDateBR(value) {
  const date = parseDate(value);

  return date ? date.toLocaleDateString("pt-BR") : String(value || "—");
}

function sortByTime(items) {
  return [...items].sort((a, b) =>
    String(a.hora || "").localeCompare(String(b.hora || "")),
  );
}

// ======================================================
// PREMIUM METRIC CARD
// ======================================================

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  accent,
  iconBackground,
  onClick,
  active,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`pf-metric ${active ? "pf-metric-active" : ""}`}
      style={{ "--pf-accent": accent }}
      aria-expanded={active || undefined}
    >
      <div className="pf-metric-top">
        <div className="pf-metric-icon" style={{ background: iconBackground }}>
          <Icon size={23} strokeWidth={1.8} color={accent} />
        </div>

        <ArrowUpRight size={18} strokeWidth={1.8} color="#94A3B8" />
      </div>

      <div className="pf-metric-value">{value}</div>
      <div className="pf-metric-title">{title}</div>
      <div className="pf-metric-description">{description}</div>
    </button>
  );
}

function SectionHeading({ icon: Icon, title, subtitle, action }) {
  return (
    <div className="pf-section-heading">
      <div className="pf-section-heading-main">
        <div className="pf-section-icon">
          <Icon size={19} strokeWidth={1.8} />
        </div>

        <div>
          <h5 className="pf-section-title">{title}</h5>
          {subtitle && <p className="pf-section-subtitle">{subtitle}</p>}
        </div>
      </div>

      {action}
    </div>
  );
}

function TimeRow({ time, title, subtitle, icon: Icon = CalendarCheck2 }) {
  return (
    <div className="pf-time-row">
      <div className="pf-time">{time}</div>

      <div className="pf-time-info">
        <div className="pf-time-title">{title}</div>
        <div className="pf-time-subtitle">{subtitle}</div>
      </div>

      <Icon size={17} color="#94A3B8" />
    </div>
  );
}

// ======================================================
// DASHBOARD
// ======================================================





// PF_CAMPANHA_ASSISTIDA_V4
function CampanhasAssistidasPF({ clients }) {
  const [uid,setUid] = useState(null);
  const [canal,setCanal] = useState("whatsapp");
  const [modelo,setModelo] = useState("horarios");
  const modelos = {horarios:"Olá! Temos horários disponíveis para novos atendimentos. Caso tenha interesse, entre em contato para agendar.", oferta:"Olá! Temos uma condição especial para novos agendamentos. Entre em contato para saber mais.", retorno:"Olá! Gostaríamos de convidar você a retornar ao consultório. Temos novos horários disponíveis.", livre:""};
  const [mensagem,setMensagem] = useState(modelos.horarios);
  const [busca,setBusca] = useState("");
  const [filtro,setFiltro] = useState("todos");
  const [mostrarOutros,setMostrarOutros] = useState(true);
  const [limite,setLimite] = useState(12);
  const [editores,setEditores] = useState({});
  const [pendentes,setPendentes] = useState({});
  const [avisos,setAvisos] = useState({});
  const locks = React.useRef(new Set());
  const sessao = React.useRef(null);
  useEffect(() => onAuthStateChanged(auth,u=>{
    const id=u?.emailVerified?u.uid:null;
    sessao.current=id;setUid(id);setEditores({});setPendentes({});setAvisos({});setBusca("");setMensagem(modelos.horarios);setModelo("horarios");setCanal("whatsapp");setFiltro("todos");setMostrarOutros(true);setLimite(12);
  }),[]);
  const texto=v=>typeof v==="string"?v.trim():"";
  const email=c=>/^[^\s@,;?&#]+@[^\s@,;?&#]+\.[^\s@,;?&#]+$/.test(texto(c.email))?texto(c.email):"";
  const telefone=c=>{
    const v=(texto(c.whatsapp)||texto(c.telefone)).replace(/[\s().-]/g,"");
    const n=v.startsWith("00")?"+"+v.slice(2):v;
    return /^\+[1-9]\d{7,14}$/.test(n)?n.slice(1):"";
  };
  const bloqueado=c=>isBlocked(c)||[c.situacao,c.statusCadastro,c.statusPaciente].some(v=>isBlocked({situacaoCadastro:v}));
  const dias=c=>{const d=getLastAttendance(c);return d?daysBetween(d,new Date()):null;};
  const motivo=(c,via=canal)=>bloqueado(c)?"Contato bloqueado":getSituation(c)!=="ativo"?"Confirme a situação":!getConsent(c,via)?"Falta autorização":via==="email"&&!email(c)?"E-mail inválido ou ausente":via==="whatsapp"&&!telefone(c)?"Telefone sem código do país (+DDI)":"";
  const assinatura=c=>JSON.stringify([getSituation(c),getConsent(c,"email"),getConsent(c,"whatsapp"),bloqueado(c),email(c),telefone(c)]);
  const refPaciente=id=>{
    if(!uid||sessao.current!==uid||auth.currentUser?.uid!==uid||!auth.currentUser?.emailVerified||!/^[A-Za-z0-9_-]{1,128}$/.test(id))throw new Error("Sessão inválida.");
    return doc(db,"usuarios",uid,"pacientes",id);
  };
  const leitura=async id=>{
    let timer;
    try {
      const snap=await Promise.race([pfCampaignGetServer(refPaciente(id)),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("Tempo de conexão excedido.")),12000);})]);
      if(!snap.exists()||sessao.current!==uid||auth.currentUser?.uid!==uid)throw new Error("Cadastro indisponível.");
      return snap.data();
    } finally {clearTimeout(timer);}
  };
  const aviso=(id,msg)=>{if(sessao.current===uid)setAvisos(a=>({...a,[id]:msg}));};
  const iniciar=(id,acao)=>{const chave=`${uid}:${id}`;if(locks.current.has(chave))return false;locks.current.add(chave);setPendentes(p=>({...p,[id]:acao}));aviso(id,"");return true;};
  const terminar=id=>{locks.current.delete(`${uid}:${id}`);if(sessao.current===uid)setPendentes(p=>{const n={...p};delete n[id];return n;});};
  const fechar=id=>setEditores(e=>{const n={...e};delete n[id];return n;});
  const editar=c=>{
    const id=String(c.id);if(bloqueado(c)||pendentes[id])return;
    setEditores(e=>({...e,[id]:{original:assinatura(c),situacao:getSituation(c)==="ativo",email:getConsent(c,"email"),whatsapp:getConsent(c,"whatsapp"),origem:""}}));aviso(id,"");
  };
  const campo=(id,k,v)=>setEditores(e=>({...e,[id]:{...e[id],[k]:v}}));
  async function salvar(c){
    const id=String(c.id),e=editores[id];if(!e||!e.origem.trim()||!iniciar(id,"Salvando…"))return;
    try {
      await leitura(id);
      await pfCampaignTransaction(db,async tx=>{
        const ref=refPaciente(id),snap=await tx.get(ref),atual=snap.data();
        if(!snap.exists()||sessao.current!==uid||auth.currentUser?.uid!==uid||assinatura(atual)!==e.original||bloqueado(atual))throw new Error("Cadastro alterado ou bloqueado.");
        tx.update(ref,{situacaoCadastro:e.situacao?"ativo":"nao_confirmada",consentimentoEmailMarketing:e.email,consentimentoWhatsappMarketing:e.whatsapp,revisaoContatoCampanha:{origem:e.origem.trim().slice(0,300),revisadoPor:uid,revisadoEm:pfCampaignTimestamp()}});
      });
      if(sessao.current===uid){fechar(id);aviso(id,"Cadastro atualizado. Aguarde a lista refletir a alteração.");}
    } catch {aviso(id,"Não foi possível confirmar a gravação. Confira o cadastro atualizado antes de tentar novamente.");}
    finally {terminar(id);}
  }
  async function abrir(c){
    const id=String(c.id),via=canal,corpo=mensagem.trim();
    if(!corpo||motivo(c,via)||!iniciar(id,"Conferindo…"))return;
    let janela=null;
    try {
      if(via==="whatsapp"){janela=window.open("about:blank","_blank");if(janela)janela.opener=null;}
      const atual=await leitura(id);
      if(motivo(atual,via)||assinatura(atual)!==assinatura(c))throw new Error("Cadastro alterado.");
      if(sessao.current!==uid||auth.currentUser?.uid!==uid)throw new Error("Sessão inválida.");
      if(via==="whatsapp"){
        if(!janela||janela.closed)throw new Error("Permita novas abas.");
        janela.location.replace(`https://wa.me/${telefone(atual)}?text=${encodeURIComponent(corpo)}`);
      } else window.location.href=`mailto:${encodeURIComponent(email(atual)).replace(/%40/g,"@")}?subject=${encodeURIComponent("Mensagem do consultório")}&body=${encodeURIComponent(corpo)}`;
      aviso(id,"Mensagem preparada. Confirme o envio no aplicativo.");
    } catch {if(janela&&!janela.closed)janela.close();aviso(id,"Não foi possível abrir. Confira o cadastro, a conexão e a permissão de novas abas.");}
    finally {terminar(id);}
  }
  const lista=useMemo(()=>clients.map(c=>({c,d:dias(c)})).filter(({c,d})=>(!busca||normalize(c.nome).includes(normalize(busca)))&&(filtro==="todos"||(d!==null&&d>=90))).sort((a,b)=>(b.d??-1)-(a.d??-1)||String(a.c.nome||"").localeCompare(String(b.c.nome||""))),[clients,busca,filtro]);
  const aptos=lista.filter(({c})=>!motivo(c)),outros=lista.filter(({c})=>motivo(c));
  const exibidos=(mostrarOutros||busca?[...aptos,...outros]:aptos).slice(0,limite);
  const total=mostrarOutros||busca?lista.length:aptos.length;
  const botao="pf-button pf-button-primary",sec="pf-button pf-button-light";
  if(!uid)return <section className="pf-card">Entre com uma conta verificada para usar as promoções.</section>;
  return <section className="pf-card" style={{overflow:"visible"}}>
    <h2 className="pf-section-title">Enviar promoção</h2>
    <div style={{marginTop:16}}>
      <label className="pf-field-label" htmlFor="pf-modelo-v4">Escolha uma mensagem</label>
      <select id="pf-modelo-v4" className="pf-input" value={modelo} onChange={e=>{setModelo(e.target.value);setMensagem(modelos[e.target.value]);}}><option value="horarios">Horários disponíveis</option><option value="oferta">Condição especial</option><option value="retorno">Convite para retornar</option><option value="livre">Escrever minha mensagem</option></select>
      <label className="pf-field-label mt-3" htmlFor="pf-mensagem-v4">Mensagem</label>
      <textarea id="pf-mensagem-v4" className="pf-input" rows={4} maxLength={1500} value={mensagem} onChange={e=>setMensagem(e.target.value)} style={{width:"100%",resize:"vertical"}}/>
      <div className="d-flex gap-2 flex-wrap mt-3" aria-label="Canal"><button type="button" className={canal==="whatsapp"?botao:sec} aria-pressed={canal==="whatsapp"} onClick={()=>{setCanal("whatsapp");setLimite(12);}}><MessageCircle size={17}/> WhatsApp</button><button type="button" className={canal==="email"?botao:sec} aria-pressed={canal==="email"} onClick={()=>{setCanal("email");setLimite(12);}}><Mail size={17}/> E-mail</button></div>
    </div>
    <hr/>
    <h3 className="pf-section-title">Pacientes ({aptos.length} autorizados)</h3>
    <p className="pf-section-subtitle">Abra a mensagem pelo botão do paciente autorizado. Nos demais, confira a autorização ou edite o cadastro.</p>
    <div className="d-flex gap-2 flex-wrap mb-3"><input type="search" aria-label="Buscar paciente" placeholder="Buscar pelo nome" className="pf-input" style={{flex:"1 1 190px",width:"auto"}} value={busca} onChange={e=>{setBusca(e.target.value);setLimite(12);}}/><button type="button" className={filtro==="todos"?botao:sec} onClick={()=>{setFiltro("todos");setLimite(12);}}>Todos</button><button type="button" className={filtro==="retorno"?botao:sec} onClick={()=>{setFiltro("retorno");setLimite(12);}}>Sugerir retornos (90 dias)</button></div>
    <button type="button" className={sec} onClick={()=>{setMostrarOutros(v=>!v);setLimite(12);}}>{mostrarOutros?"Mostrar somente autorizados":`Mostrar todos os cadastros (${outros.length} outros)`}</button>
    {!exibidos.length&&<p className="pf-section-subtitle mt-3">{lista.length?"Nenhum autorizado para este canal. Confira os outros cadastros acima.":"Nenhum paciente encontrado."}</p>}
    <div style={{display:"grid",gap:10,marginTop:12}}>
      {exibidos.map(({c,d})=>{const id=String(c.id),m=motivo(c),e=editores[id],ocupado=Boolean(pendentes[id]);return <div key={id} style={{padding:14,border:"1px solid var(--pf-border, #dce5e8)",borderRadius:10,minWidth:0}}>
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-2"><div style={{minWidth:0,overflowWrap:"anywhere"}}><strong>{c.nome||"Paciente"}</strong><div className="pf-section-subtitle">{d===null?"Sem atendimento registrado":d<0?"Data de atendimento futura":`Último atendimento há ${d} dia(s)`}</div><small style={{color:m?"inherit":"#16805a"}}>{m||"Autorizado"}</small></div><div className="d-flex gap-2 flex-wrap">{!m&&<button type="button" className={botao} disabled={ocupado||!mensagem.trim()} onClick={()=>abrir(c)}>{pendentes[id]|| (canal==="whatsapp"?"Abrir WhatsApp":"Abrir e-mail")}</button>}{!bloqueado(c)&&<button type="button" className={sec} disabled={ocupado} onClick={()=>e?fechar(id):editar(c)}>{e?"Fechar":m?"Conferir autorização":"Editar autorização"}</button>}<a className={sec} href={`/agendar?clienteId=${encodeURIComponent(id)}&tipo=completo&origem=prontuario`} target="_blank" rel="noopener noreferrer">Editar cadastro</a></div></div>
        {e&&<div className="mt-3 pt-3" style={{borderTop:"1px solid var(--pf-border, #dce5e8)"}}><p className="pf-section-subtitle">Registre somente autorizações que o paciente realmente concedeu.</p><label className="d-flex gap-2 mb-2"><input type="checkbox" checked={e.situacao} disabled={ocupado} onChange={v=>campo(id,"situacao",v.target.checked)}/> Paciente ativo, sem restrições de contato</label><label className="d-flex gap-2 mb-2"><input type="checkbox" checked={e.whatsapp} disabled={ocupado} onChange={v=>campo(id,"whatsapp",v.target.checked)}/> Autorizou promoções por WhatsApp</label><label className="d-flex gap-2 mb-2"><input type="checkbox" checked={e.email} disabled={ocupado} onChange={v=>campo(id,"email",v.target.checked)}/> Autorizou promoções por e-mail</label><label className="pf-field-label">Onde ou quando o paciente autorizou?<input className="pf-input" maxLength={300} placeholder="Ex.: autorização presencial, data" value={e.origem} disabled={ocupado} onChange={v=>campo(id,"origem",v.target.value)}/></label><div className="d-flex gap-2 mt-2"><button type="button" className={botao} disabled={ocupado||!e.origem.trim()} onClick={()=>salvar(c)}>{pendentes[id]||"Salvar autorização"}</button><button type="button" className={sec} onClick={()=>fechar(id)}>Fechar</button></div></div>}
        {avisos[id]&&<p role="status" className="pf-section-subtitle mt-2 mb-0">{avisos[id]}</p>}
      </div>;})}
    </div>
    {total>limite&&<button type="button" className={sec+" mt-3"} onClick={()=>setLimite(n=>n+12)}>Mostrar mais pacientes ({total-limite})</button>}
    <p className="pf-section-subtitle mt-3 mb-0">Confirme o envio no WhatsApp ou no e-mail. Não inclua dados clínicos na mensagem.</p>
  </section>;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [isOwner, setIsOwner] = useState(false);

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setIsOwner(false);

      if (!user || !user.emailVerified) return;

      try {
        const [snapshot, permissao] = await Promise.all([
          pfCampaignGetServer(doc(db, "usuarios", user.uid)),
          pfCampaignGetServer(doc(db, "permissoes", user.uid)),
        ]);
        const data = snapshot.data();

        if (active && auth.currentUser?.uid === user.uid) {
          setIsOwner(
            snapshot.exists() &&
              data.uid === user.uid &&
              data.email === user.email && permissao.data()?.role === "owner",
          );
        }
      } catch (error) {
        console.error("Erro ao verificar proprietário:", error);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  const { clients = [], appointments = [] } = useApp();
  const pacientesAtivosPF = clients.filter(p => !pacienteArquivadoPF(p));

  const [chartView, setChartView] = useState("days");
  const [painelSimplesPF, setPainelSimplesPF] = useState("hoje");
  const [activePanel, setActivePanel] = useState(null);



  const now = new Date();
  const today = formatDateKey(now);

  // ====================================================
  // APPOINTMENTS
  // ====================================================

  const consultations = appointments.filter(
    (item) => item.tipo !== "pessoal" && item.tipo !== "compromisso",
  );

  const todayConsultations = sortByTime(
    consultations.filter(
      (item) => item.data === today && normalize(item.status) !== "cancelado",
    ),
  );

  const personalToday = sortByTime(
    appointments.filter(
      (item) =>
        ["pessoal", "compromisso"].includes(item.tipo) &&
        item.data === today &&
        normalize(item.status) !== "cancelado",
    ),
  );

  const upcomingConsultations = consultations
    .filter(
      (item) =>
        typeof item.data === "string" &&
        item.data > today &&
        !["cancelado", "cancelada", "concluido", "realizado"].includes(normalize(item.status)),
    )
    .sort(
      (a, b) =>
        String(a.data).localeCompare(String(b.data)) ||
        String(a.hora || "").localeCompare(String(b.hora || "")),
    )
    .slice(0, 5);

  const birthdays = clients.filter((client) => {
    const birth = parseDate(client.nascimento);

    if (!birth || isBlocked(client)) return false;

    return (
      birth.getDate() === now.getDate() && birth.getMonth() === now.getMonth()
    );
  });

  const getPatientName = (appointment) => {
    const direct =
      appointment.clienteNome ||
      appointment.nomePaciente ||
      appointment.pacienteNome ||
      appointment.nome ||
      appointment.paciente;

    if (typeof direct === "string" && direct.trim()) {
      return direct;
    }

    const clientId =
      appointment.clienteId || appointment.clientId || appointment.pacienteId;

    const client = clients.find((item) => String(item.id) === String(clientId));

    return client?.nome || "Paciente não identificado";
  };

  const getCommitmentTitle = (item) =>
    item.titulo ||
    item.descricao ||
    item.nome ||
    item.observacoes ||
    "Compromisso pessoal";

  // ====================================================
  // CAMPAIGN ELIGIBILITY
  // ====================================================

  // ====================================================
  // CHART DATA
  // ====================================================

  const validAppointments = consultations.filter(
    (item) =>
      normalize(item.status) !== "cancelado" &&
      typeof item.data === "string" &&
      typeof item.hora === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(item.data) &&
      /^\d{2}:\d{2}/.test(item.hora),
  );

  const weekdayData = [
    { day: "Dom", total: 0 },
    { day: "Seg", total: 0 },
    { day: "Ter", total: 0 },
    { day: "Qua", total: 0 },
    { day: "Qui", total: 0 },
    { day: "Sex", total: 0 },
    { day: "Sáb", total: 0 },
  ];

  validAppointments.forEach((item) => {
    const date = parseDate(item.data);

    if (date) {
      weekdayData[date.getDay()].total += 1;
    }
  });

  const hourlyData = [];

  validAppointments.forEach((item) => {
    const hour = item.hora.slice(0, 2) + "h";
    const existing = hourlyData.find((entry) => entry.hour === hour);

    if (existing) {
      existing.total += 1;
    } else {
      hourlyData.push({ hour, total: 1 });
    }
  });

  hourlyData.sort((a, b) => a.hour.localeCompare(b.hour));

  const statusData = [
    {
      name: "Agendadas",
      value: consultations.filter(
        (item) => !item.status || normalize(item.status) === "agendado",
      ).length,
    },
    {
      name: "Confirmadas",
      value: consultations.filter(
        (item) => normalize(item.status) === "confirmado",
      ).length,
    },
    {
      name: "Concluídas",
      value: consultations.filter(
        (item) => normalize(item.status) === "concluido",
      ).length,
    },
    {
      name: "Canceladas",
      value: consultations.filter(
        (item) => normalize(item.status) === "cancelado",
      ).length,
    },
    {
      name: "Outros",
      value: consultations.filter(
        (item) =>
          item.status &&
          !["agendado", "confirmado", "concluido", "cancelado"].includes(
            normalize(item.status),
          ),
      ).length,
    },
  ];

  const totalStatus = statusData.reduce((sum, item) => sum + item.value, 0);

  const completedConsultations = clients.flatMap(
    (client) => client.consultas || [],
  );

  const monthlyData = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");

    const key = `${year}-${month}`;

    return {
      month: date.toLocaleDateString("pt-BR", {
        month: "short",
        year: "2-digit",
      }),
      total: completedConsultations.filter(
        (consultation) =>
          typeof consultation.dataISO === "string" &&
          consultation.dataISO.startsWith(key),
      ).length,
    };
  });

  const activityData = chartView === "days" ? weekdayData : hourlyData;

  // ====================================================
  // INTERFACE
  // ====================================================

  return (
    <div className="pf-dashboard">
      <style>
        {`

          /* PF_DASH_SIMPLES_V3 */
          .pf-simple-header {display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 16px;}
          .pf-dashboard .pf-atalhos-refinados{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:0 0 20px;}
          .pf-dashboard .pf-atalho-refinado{display:flex;align-items:center;text-align:left;gap:12px;padding:18px 14px;min-height:96px;border:1px solid var(--pf-border);border-radius:16px;background:var(--pf-surface,#fff);color:var(--pf-text);transition:transform .15s,border-color .15s;}
          .pf-dashboard .pf-atalho-refinado:hover{transform:translateY(-2px);border-color:#0F766E;}
          .pf-dashboard .pf-atalho-refinado:focus-visible{outline:2px solid #0F766E;outline-offset:2px;}
          .pf-dashboard .pf-atalho-refinado strong{display:block;font-size:15px;line-height:1.35;}
          .pf-dashboard .pf-atalho-refinado small{display:block;color:var(--pf-muted);font-size:12px;margin-top:3px;}
          .pf-dashboard .pf-atalho-icon{display:grid;place-items:center;flex-shrink:0;width:42px;height:42px;border-radius:12px;background:#ECFDF5;color:#0F766E;}
          :root[data-proflex-theme="dark"] .pf-dashboard .pf-atalho-refinado{background:#22394a;color:#edf5fa;border-color:#355166;}
          :root[data-proflex-theme="dark"] .pf-dashboard .pf-atalho-refinado small{color:#b3c6d4;}
          :root[data-proflex-theme="dark"] .pf-dashboard .pf-atalho-icon{background:#164D55;color:#99F6E4;}
          @media(max-width:900px){.pf-dashboard .pf-atalhos-refinados{grid-template-columns:repeat(2,minmax(0,1fr));}}
          @media(max-width:420px){.pf-dashboard .pf-atalho-refinado{padding:12px 10px;gap:8px;min-height:92px;}.pf-dashboard .pf-atalho-icon{width:32px;height:32px;}.pf-dashboard .pf-atalho-refinado strong{font-size:13px;}.pf-dashboard .pf-atalho-refinado small{font-size:11px;}}
          .pf-simple-header h1 {font-size:clamp(23px,3vw,30px);font-weight:750;margin:0 0 4px;color:var(--pf-text);}
          .pf-simple-header p {color:var(--pf-muted);margin:0;text-transform:capitalize;}
          .pf-simple-nav,.pf-simple-quick {display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;}
          .pf-simple-nav .pf-tab {display:inline-flex;align-items:center;justify-content:center;gap:7px;flex:1;min-width:100px;}
          .pf-simple-title {font-size:20px;font-weight:700;margin:0;color:var(--pf-text);}
          .pf-simple-summary {font-weight:650;cursor:pointer;list-style-position:inside;}
          .pf-simple-summary svg {vertical-align:middle;margin-right:6px;}
          .pf-simple-steps {display:flex;gap:8px;}
          .pf-simple-steps span {flex:1;text-align:center;padding:9px;border-radius:8px;background:#F1F5F9;color:#475569;font-size:14px;}
          .pf-simple-steps .active {background:#0F766E;color:white;font-weight:700;}
          .pf-simple-campaign .pf-field-label {display:block;}
          .pf-simple-campaign .pf-field-label .pf-input {display:block;width:100%;margin-top:5px;}
          .pf-simple-list {display:grid;gap:8px;max-height:420px;overflow:auto;overscroll-behavior:contain;}
          .pf-simple-footer {display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-top:1px solid var(--pf-border);padding-top:14px;margin-top:16px;}
          @media(max-width:480px){.pf-simple-nav .pf-tab{min-width:85px;font-size:12px;padding:10px 6px;}.pf-simple-title{font-size:18px;}.pf-simple-quick .pf-button{flex:1;}.pf-simple-list{max-height:360px;}}
.pf-dashboard {
            --pf-primary: #0F766E;
            --pf-border: #E5EDF1;
            --pf-text: #253746;
            --pf-muted: #718096;
            max-width: 1480px;
            margin: 0 auto;
            padding: 30px 20px 50px;
            color: var(--pf-text);
          }

          .pf-dashboard * {
            box-sizing: border-box;
          }

          .pf-hero {
            background: linear-gradient(
              115deg,
              #102E3B 0%,
              #164D55 55%,
              #0F766E 100%
            );
            border-radius: 22px;
            padding: 30px 34px;
            color: white;
            margin-bottom: 24px;
            position: relative;
            overflow: hidden;
          }

          .pf-hero::after {
            content: "";
            position: absolute;
            width: 240px;
            height: 240px;
            border-radius: 50%;
            background: rgba(255,255,255,0.035);
            right: -60px;
            top: -130px;
            pointer-events: none;
          }

          .pf-hero-eyebrow {
            font-size: 11px;
            letter-spacing: 2px;
            text-transform: uppercase;
            font-weight: 700;
            color: #99F6E4;
            display: flex;
            align-items: center;
            gap: 8px;
            margin-bottom: 12px;
          }

          .pf-hero-title {
            font-size: clamp(25px, 3vw, 34px);
            font-weight: 750;
            letter-spacing: -1px;
            margin: 0 0 8px;
            color: #fff;
          }

          .pf-hero-subtitle {
            color: #C6DEE1;
            font-size: 14px;
            margin: 0;
          }

          .pf-hero-date {
            display: flex;
            align-items: center;
            gap: 9px;
            padding: 10px 14px;
            border: 1px solid rgba(255,255,255,0.2);
            background: rgba(255,255,255,0.08);
            border-radius: 11px;
            font-size: 13px;
            color: #E0F2F1;
          }

          .pf-metric {
            display: block;
            width: 100%;
            height: 100%;
            border: 1px solid var(--pf-border);
            background: white;
            border-radius: 18px;
            padding: 22px;
            text-align: left;
            cursor: pointer;
            box-shadow: 0 5px 25px rgba(20,45,58,0.04);
            transition:
              transform 0.2s ease,
              box-shadow 0.2s ease,
              border-color 0.2s ease;
          }

          .pf-metric:hover {
            transform: translateY(-4px);
            box-shadow: 0 15px 35px rgba(20,45,58,0.09);
            border-color: var(--pf-accent);
          }

          .pf-metric-active {
            border-color: var(--pf-accent);
            box-shadow: 0 8px 28px rgba(20,45,58,0.08);
          }

          .pf-metric:focus-visible,
          .pf-button:focus-visible,
          .pf-tab:focus-visible {
            outline: 3px solid #5EEAD4;
            outline-offset: 3px;
          }

          .pf-metric-top {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            margin-bottom: 20px;
          }

          .pf-metric-icon {
            width: 49px;
            height: 49px;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 14px;
          }

          .pf-metric-value {
            font-size: 34px;
            font-weight: 780;
            letter-spacing: -1.4px;
            color: #142D3A;
            line-height: 1.1;
          }

          .pf-metric-title {
            font-size: 14px;
            font-weight: 700;
            margin-top: 12px;
          }

          .pf-metric-description {
            font-size: 12px;
            color: var(--pf-muted);
            margin-top: 5px;
          }

          .pf-card {
            background: white;
            border: 1px solid var(--pf-border);
            border-radius: 18px;
            box-shadow: 0 5px 25px rgba(20,45,58,0.04);
            padding: 25px;
            height: 100%;
          }

          .pf-section-heading {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 15px;
            margin-bottom: 20px;
          }

          .pf-section-heading-main {
            display: flex;
            align-items: flex-start;
            gap: 12px;
          }

          .pf-section-icon {
            width: 38px;
            height: 38px;
            border-radius: 11px;
            background: #ECFDF5;
            color: #0F766E;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
          }

          .pf-section-title {
            font-size: 16px;
            font-weight: 750;
            color: #142D3A;
            margin: 2px 0 5px;
          }

          .pf-section-subtitle {
            font-size: 12px;
            color: var(--pf-muted);
            margin: 0;
          }

          .pf-time-row {
            display: flex;
            align-items: center;
            gap: 15px;
            padding: 14px 0;
            border-bottom: 1px solid #EDF2F5;
          }

          .pf-time-row:last-child {
            border-bottom: none;
          }

          .pf-time {
            background: #ECFDF5;
            color: #0F766E;
            font-size: 13px;
            font-weight: 750;
            padding: 9px 11px;
            border-radius: 9px;
            min-width: 65px;
            text-align: center;
            font-variant-numeric: tabular-nums;
          }

          .pf-time-info {
            flex: 1;
            min-width: 0;
          }

          .pf-time-title {
            font-size: 13px;
            font-weight: 700;
            color: #253746;
          }

          .pf-time-subtitle {
            font-size: 12px;
            color: #718096;
            margin-top: 3px;
          }

          .pf-button {
            border: none;
            border-radius: 10px;
            padding: 11px 17px;
            font-size: 13px;
            font-weight: 700;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 9px;
            cursor: pointer;
            transition: opacity 0.2s ease;
          }

          .pf-button:hover:not(:disabled) {
            opacity: 0.88;
          }

          .pf-button:disabled {
            opacity: 0.45;
            cursor: not-allowed;
          }

          .pf-button-primary {
            background: #0F766E;
            color: white;
          }

          .pf-button-light {
            background: #F1F5F9;
            color: #334155;
          }

          .pf-button-outline {
            border: 1px solid #DCE6EA;
            background: white;
            color: #475569;
          }

          .pf-tab {
            border: 1px solid #E2E8F0;
            background: white;
            border-radius: 9px;
            padding: 9px 15px;
            font-size: 12px;
            font-weight: 700;
            color: #64748B;
            cursor: pointer;
          }

          .pf-tab.active {
            background: #0F766E;
            color: white;
            border-color: #0F766E;
          }

          .pf-chart {
            width: 100%;
            height: 250px;
            min-width: 0;
          }

          .pf-legend {
            display: flex;
            flex-wrap: wrap;
            justify-content: center;
            gap: 12px 18px;
            margin-top: 16px;
          }

          .pf-legend-item {
            display: flex;
            align-items: center;
            gap: 7px;
            font-size: 12px;
            color: #64748B;
          }

          .pf-legend-dot {
            width: 9px;
            height: 9px;
            border-radius: 50%;
            flex-shrink: 0;
          }

          .pf-campaign-header {
            background: linear-gradient(
              110deg,
              #F0FDFA,
              #FFFFFF 75%
            );
            border-radius: 14px;
            padding: 20px;
            border: 1px solid #CCFBF1;
          }

          .pf-input {
            width: 100%;
            border: 1px solid #DCE6EA;
            background: white;
            border-radius: 10px;
            padding: 11px 13px;
            color: #253746;
            font-size: 13px;
          }

          .pf-input:focus {
            outline: 2px solid #99F6E4;
            border-color: #0F766E;
          }

          .pf-field-label {
            display: block;
            font-size: 12px;
            font-weight: 750;
            color: #334155;
            margin-bottom: 8px;
          }

          .pf-mini-stat {
            border-radius: 12px;
            padding: 18px;
            background: #F8FAFC;
            height: 100%;
          }

          .pf-mini-stat-value {
            font-size: 26px;
            font-weight: 800;
            letter-spacing: -1px;
          }

          .pf-mini-stat-label {
            font-size: 12px;
            color: #718096;
            margin-top: 5px;
          }

          .pf-candidate-list {
            border: 1px solid #E5EDF1;
            border-radius: 12px;
            padding: 0 16px;
            max-height: 380px;
            overflow-y: auto;
          }

          .pf-candidate {
            padding: 16px 0;
            border-bottom: 1px solid #EDF2F5;
          }

          .pf-candidate:last-child {
            border-bottom: none;
          }

          .pf-candidate-name {
            font-size: 13px;
            font-weight: 750;
            color: #253746;
          }

          .pf-candidate-detail {
            font-size: 12px;
            color: #718096;
            margin-top: 4px;
          }

          .pf-notice {
            display: flex;
            align-items: flex-start;
            gap: 11px;
            padding: 15px;
            border-radius: 11px;
            font-size: 12px;
            line-height: 1.6;
          }

          .pf-notice-info {
            background: #F0FDFA;
            border: 1px solid #CCFBF1;
            color: #115E59;
          }

          .pf-notice-warning {
            background: #FFFBEB;
            border: 1px solid #FDE68A;
            color: #92400E;
          }

          .pf-notice-error {
            background: #FEF2F2;
            border: 1px solid #FECACA;
            color: #991B1B;
          }

         .pf-empty {
  text-align: center;
  padding: 16px 15px;
  color: #94A3B8;
  font-size: 13px;
}

          .pf-empty svg {
            display: block;
            margin: 0 auto 12px;
          }

          @media (max-width: 768px) {
            .pf-dashboard {
              padding: 16px 12px 35px;
            }

            .pf-hero {
              padding: 24px 20px;
            }

            .pf-card {
              padding: 19px;
            }

            .pf-chart {
              height: 210px;
            }
          }

          @media (prefers-reduced-motion: reduce) {
            .pf-metric,
            .pf-button {
              transition: none;
            }

            .pf-metric:hover {
              transform: none;
            }
          }



/* PROFLEX — DASHBOARD DARK MODE */

:root[data-proflex-theme="dark"] .pf-dashboard {
  --pf-border: #355166;
  --pf-text: #edf5fa;
  --pf-muted: #b3c6d4;
}

:root[data-proflex-theme="dark"] .pf-dashboard .pf-card,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-metric {
  background: #192c3d;
  color: #edf5fa;
  border-color: #355166;
}

:root[data-proflex-theme="dark"] .pf-dashboard .pf-metric-value,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-metric-title,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-section-title,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-time-title,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-candidate-name,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-field-label {
  color: #edf5fa;
}

:root[data-proflex-theme="dark"] .pf-dashboard .pf-metric-description,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-section-subtitle,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-time-subtitle,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-candidate-detail,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-legend-item {
  color: #b3c6d4;
}

:root[data-proflex-theme="dark"] .pf-dashboard .pf-mini-stat,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-campaign-header {
  background: #22394a;
  border-color: #355166;
}

:root[data-proflex-theme="dark"] .pf-dashboard .pf-input,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-tab,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-button-outline {
  background: #22394a;
  color: #edf5fa;
  border-color: #426071;
}

:root[data-proflex-theme="dark"] .pf-dashboard .pf-tab.active {
  background: #0f766e;
  color: #ffffff;
}

:root[data-proflex-theme="dark"] .pf-dashboard .pf-button-light {
  background: #305064;
  color: #edf5fa;
}

:root[data-proflex-theme="dark"] .pf-dashboard .pf-time-row,
:root[data-proflex-theme="dark"] .pf-dashboard .pf-candidate {
  border-color: #355166;
}

:root[data-proflex-theme="dark"] .pf-dashboard .pf-candidate-list {
  border-color: #355166;
}

        `}
      </style>

      {/* ============================================= */}
      {/* HERO */}
      {/* ============================================= */}


      <header className="pf-simple-header">
        <div><h1>Meu consultório</h1><p>{now.toLocaleDateString("pt-BR", {weekday:"long", day:"numeric",month:"long",year:"numeric"})}</p></div>
        <div className="d-flex gap-2 flex-wrap"><button type="button" className="pf-button pf-button-light" onClick={()=>navigate("/admin-premium")}>Minha administração</button>{isOwner && <button type="button" className="pf-button pf-button-light" onClick={()=>navigate("/owner-admin")}>Administração geral</button>}</div>
      </header>
      <nav className="pf-simple-nav" aria-label="Painel do consultório">
        {[{id:"hoje",label:"Hoje",Icon:CalendarDays},{id:"estatisticas",label:"Estatísticas",Icon:ChartNoAxesCombined},{id:"promocoes",label:"Promoções",Icon:Megaphone}].map(({id,label,Icon})=><button type="button" key={id} className={`pf-tab ${painelSimplesPF===id?"active":""}`} aria-pressed={painelSimplesPF===id} onClick={()=>setPainelSimplesPF(id)}><Icon size={17}/>{label}</button>)}
      </nav>
      <div hidden={painelSimplesPF!=="hoje"}>
        <div className="pf-atalhos-refinados" aria-label="Ações rápidas">
          {[
            {titulo:"Novo agendamento",detalhe:"Reservar um horário",Icon:CalendarPlus,rota:"/agendar?tipo=rapido"},
            {titulo:"Novo paciente",detalhe:"Cadastrar paciente",Icon:UserRoundPlus,rota:"/clientes?novo=1"},
            {titulo:"Pacientes e prontuários",detalhe:`${pacientesAtivosPF.length} paciente(s) ativo(s)`,Icon:ClipboardList,rota:"/clientes"},
            {titulo:"Novo compromisso",detalhe:"Criar tarefa ou lembrete",Icon:CalendarClock,rota:"/compromissos?novo=1"},
          ].map(({titulo,detalhe,Icon,rota})=><button type="button" key={rota} className="pf-atalho-refinado" onClick={()=>navigate(rota)}><span className="pf-atalho-icon"><Icon size={22}/></span><span><strong>{titulo}</strong><small>{detalhe}</small></span></button>)}
        </div>
        <section className="pf-card mb-3">
          <div className="d-flex justify-content-between align-items-center gap-2 flex-wrap mb-3"><h2 className="pf-simple-title">Agenda de hoje</h2><span className="pf-section-subtitle">{todayConsultations.length} consulta(s) · {personalToday.length} compromisso(s)</span></div>
          {todayConsultations.length || personalToday.length ? [...todayConsultations.map(item=>({item,pessoal:false})),...personalToday.map(item=>({item,pessoal:true}))].sort((a,b)=>String(a.item.hora||"").localeCompare(String(b.item.hora||""))).map(({item,pessoal})=><TimeRow key={`${pessoal?"p":"c"}-${item.id}`} time={formatTime(item.hora)} title={pessoal?getCommitmentTitle(item):getPatientName(item)} subtitle={pessoal?"Compromisso pessoal":item.status||"Agendado"} icon={pessoal?Clock3:CalendarCheck2}/>) : <p className="pf-empty">Nenhum atendimento ou compromisso para hoje.</p>}
        </section>
        <section className="pf-card mb-3">
          <h2 className="pf-simple-title mb-3">Próximas consultas</h2>
          {upcomingConsultations.length?upcomingConsultations.map(item=><TimeRow key={item.id} time={formatTime(item.hora)} title={getPatientName(item)} subtitle={formatDateBR(item.data)} icon={CalendarPlus}/>):<p className="pf-section-subtitle">Nenhuma consulta futura registrada.</p>}
        </section>
        <details className="pf-card mb-3"><summary className="pf-simple-summary"><Cake size={18}/> Aniversariantes de hoje ({birthdays.length})</summary>{birthdays.length?birthdays.map(client=><TimeRow key={client.id} time="Hoje" title={client.nome} subtitle="Aniversário" icon={Cake}/>):<p className="pf-section-subtitle mt-2">Nenhum aniversário hoje.</p>}</details>
      </div>
      {painelSimplesPF === "estatisticas" && <>
<div className="row g-3 mb-3">
        <div className="col-12 col-lg-6">
          <div className="pf-card">
            <SectionHeading
              icon={HeartPulse}
              title="Situação dos agendamentos"
              subtitle="Distribuição das consultas por situação"
            />

            {totalStatus > 0 ? (
              <div className="pf-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={83}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {statusData.map((item) => (
                        <Cell key={item.name} fill={STATUS_COLORS[item.name]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="pf-empty">
                <CalendarDays size={29} />
                Nenhum agendamento registrado.
              </div>
            )}

            <div className="pf-legend">
              {statusData.map((item) => (
                <div key={item.name} className="pf-legend-item">
                  <span
                    className="pf-legend-dot"
                    style={{
                      background: STATUS_COLORS[item.name],
                    }}
                  />
                  {item.name}: <strong>{item.value}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>


<div className="col-12 col-lg-6">
  <div className="pf-card">
    <SectionHeading
      icon={ChartNoAxesCombined}
      title="Evolução dos atendimentos"
      subtitle="Consultas registradas nos últimos seis meses"
    />

    {monthlyData.some((item) => item.total > 0) ? (
      <div className="pf-chart">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={monthlyData}
            margin={{
              top: 15,
              right: 20,
              left: 0,
              bottom: 5,
            }}
          >
            <CartesianGrid
              stroke="#EDF2F5"
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="month"
              tick={{
                fontSize: 12,
                fill: "#718096",
              }}
            />
            <YAxis
              allowDecimals={false}
              tick={{
                fontSize: 12,
                fill: "#718096",
              }}
            />
            <Tooltip />
            <Line
              type="monotone"
              dataKey="total"
              name="Consultas registradas"
              stroke={COLORS.primary}
              strokeWidth={3}
              dot={{
                r: 4,
                fill: COLORS.primary,
              }}
              activeDot={{ r: 7 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    ) : (
      <div className="pf-empty">
        <ChartNoAxesCombined size={29} />
        Nenhum atendimento registrado nos últimos seis meses.
      </div>
    )}
  </div>
</div>

      </div>

      <div className="row g-3 mb-4">
        <div className="col-12">
          <div className="pf-card">
            <SectionHeading
              icon={Clock3}
              title="Dias e horários mais movimentados"
              subtitle="Distribuição dos agendamentos por dia da semana ou horário"
            />

            <div className="d-flex gap-2 mb-3">
              <button
                type="button"
                className={`pf-tab ${chartView === "days" ? "active" : ""}`}
                onClick={() => setChartView("days")}
              >
                Por dia
              </button>

              <button
                type="button"
                className={`pf-tab ${chartView === "hours" ? "active" : ""}`}
                onClick={() => setChartView("hours")}
              >
                Por horário
              </button>
            </div>

            {validAppointments.length ? (
              <div className="pf-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={activityData}
                    margin={{
                      top: 10,
                      right: 20,
                      left: 0,
                      bottom: 5,
                    }}
                  >
                    <CartesianGrid stroke="#EDF2F5" strokeDasharray="3 3" />
                    <XAxis
                      dataKey={chartView === "days" ? "day" : "hour"}
                      tick={{
                        fontSize: 12,
                        fill: "#718096",
                      }}
                    />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar
                      dataKey="total"
                      name="Consultas"
                      fill={COLORS.primary}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={55}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="pf-empty">
                <Clock3 size={29} />
                Nenhuma consulta com data e horário.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ============================================= */}
      {/* REACTIVATION CAMPAIGNS */}
      {/* ============================================= */}


      </>}
      <div hidden={painelSimplesPF!=="promocoes"}>
        <CampanhasAssistidasPF clients={clients} />
      </div>
    </div>
  );
}


