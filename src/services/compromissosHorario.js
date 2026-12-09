// PF_COMPROMISSOS_CORES_V1
const MIN = 60000;
export const compromissoPF = item => ["pessoal","compromisso"].includes(String(item?.tipo || "").toLowerCase().trim());
const statusPF = item => String(item?.status || "").toLowerCase().trim();
const finalizados = new Set(["concluido","concluído","realizado"]);
const cancelados = new Set(["cancelado","cancelada"]);
export const ativoPF = item => !finalizados.has(statusPF(item)) && !cancelados.has(statusPF(item));
function instante(data,hora) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data || "") || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hora || "")) return null;
  const [a,m,d] = data.split("-").map(Number), [h,n] = hora.split(":").map(Number);
  const dt = new Date(a,m-1,d,h,n);
  return dt.getFullYear()===a && dt.getMonth()===m-1 && dt.getDate()===d && dt.getHours()===h && dt.getMinutes()===n ? dt.getTime() : null;
}
export function intervaloPF(item) {
  const inicio = instante(item?.data,item?.hora);
  if (inicio === null) return null;
  const fimInformado = instante(item.data,item.horaFim);
  const duracao = Number(item.duracaoMin);
  const fim = fimInformado !== null && fimInformado > inicio ? fimInformado : inicio + (Number.isFinite(duracao) && duracao>0 && duracao<=1440 ? duracao : compromissoPF(item)?30:60)*MIN;
  return {inicio,fim};
}
export function instanteAvisoPF(item) {
  if (!compromissoPF(item) || !ativoPF(item) || item.lembreteAtivo!==true) return null;
  const i=intervaloPF(item), antes=Number(item.lembreteMinutosAntes);
  return i && [0,10,15,30,60,1440].includes(antes) ? i.inicio-antes*MIN : null;
}
const CORES = {
  agendado:{key:"agendado",label:"Agendado",color:"#2563eb",background:"#eff6ff"},
  aviso:{key:"aviso",label:"Lembrete",color:"#b45309",background:"#fff7e6"},
  andamento:{key:"andamento",label:"Em andamento",color:"#b45309",background:"#fff7e6"},
  atrasado:{key:"atrasado",label:"Atrasado",color:"#dc2626",background:"#fff1f2"},
  concluido:{key:"concluido",label:"Concluído",color:"#15803d",background:"#ecfdf5"},
  cancelado:{key:"cancelado",label:"Cancelado",color:"#64748b",background:"#f1f5f9"},
};
export function situacaoCompromissoPF(item, agora=Date.now()) {
  if (cancelados.has(statusPF(item))) return CORES.cancelado;
  if (finalizados.has(statusPF(item))) return CORES.concluido;
  const i=intervaloPF(item), aviso=instanteAvisoPF(item);
  if (!i) return CORES.agendado;
  if (agora>=i.fim) return CORES.atrasado;
  if (agora>=i.inicio) return CORES.andamento;
  if (aviso!==null && agora>=aviso) return CORES.aviso;
  return CORES.agendado;
}
export function proximosPF(item, agora=Date.now()) {
  const i=intervaloPF(item);
  return ativoPF(item) && Boolean(i && i.fim>agora);
}
export function conflitosIntervaloPF(lista,data,hora,duracao) {
  const inicio=instante(data,hora), d=Number(duracao);
  if (inicio===null || !Number.isFinite(d) || d<=0) return [];
  const fim=inicio+d*MIN;
  return (lista||[]).filter(item=>{
    if (!ativoPF(item)) return false;
    const i=intervaloPF(item);
    return Boolean(i && i.inicio<fim && inicio<i.fim);
  });
}
export function diaLocalPF(ms) {
  const d=new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

// PF_CONFLITOS_AGENDA_V1
// Intervalos [inicio,fim): horarios adjacentes nao conflitam.
// Sem profissional identificado, o evento reserva a agenda da conta.
export function conflitoAgendamentoPF(lista, novo, ignorarId = null) {
  if (!ativoPF(novo)) return null;
  const intervalo = intervaloPF(novo);
  if (!intervalo) return null;
  const profissional = String(novo.professionalId || "").trim();
  return (lista || []).find(item => {
    if (!ativoPF(item) || (ignorarId != null && String(item.id) === String(ignorarId))) return false;
    const outro = String(item.professionalId || "").trim();
    if (profissional && outro && profissional !== outro) return false;
    const i = intervaloPF(item);
    return Boolean(i && intervalo.inicio < i.fim && i.inicio < intervalo.fim);
  }) || null;
}
export function mensagemConflitoPF(item) {
  const intervalo = intervaloPF(item);
  const fim = intervalo ? new Date(intervalo.fim).toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"}) : "";
  const data = String(item.data || "").split("-").reverse().join("/");
  return `Horário ocupado: ${compromissoPF(item) ? "compromisso" : "consulta"} em ${data}, ${item.hora || ""}${fim ? " – " + fim : ""}. Escolha outro horário.`;
}
