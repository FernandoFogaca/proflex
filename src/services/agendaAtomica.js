// PF_AGENDA_ATOMICA: compare local calendar labels consistently across server timezones.
import { ativoPF, compromissoPF } from './compromissosHorario.js';
import { pacienteArquivadoPF } from './arquivoClinicoEstado.js';
const MIN = 60000, DIA = 1440 * MIN;
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const idValido = x => typeof x === 'string' && ID.test(x) && !['__proto__','constructor','prototype'].includes(x);
const textos = {data:10,hora:5,horaFim:5,clienteNome:300,observacoes:20000,tipo:80,profissionalNome:300,status:80,categoria:80,whatsappTelefone:30,whatsappMensagem:4000};
const campos = [...Object.keys(textos),'clienteId','professionalId','duracaoMin','lembreteAtivo','lembreteMinutosAntes'];
const mudarHorario = ['data','hora','horaFim','duracaoMin','professionalId','tipo','clienteId'];
export class ErroAgendaPF extends Error {
  constructor(status, mensagem, code='proflex/agenda-invalida') { super(mensagem); this.status=status; this.code=code; }
}
function instante(data,hora) {
  if (typeof data!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(data)||typeof hora!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return null;
  const ms=Date.parse(`${data}T${hora}:00Z`);
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,16)===`${data}T${hora}` ? ms : null;
}
export function intervaloAgendaPF(item) {
  const inicio=instante(item?.data,item?.hora);
  if(inicio===null)return null;
  const informado=instante(item.data,item.horaFim), duracao=Number(item.duracaoMin);
  const fim=informado!==null&&informado>inicio?informado:inicio+(Number.isFinite(duracao)&&duracao>0&&duracao<=1440?duracao:compromissoPF(item)?30:60)*MIN;
  return {inicio,fim};
}
const dia = ms=>new Date(ms).toISOString().slice(0,10);
const hora = ms=>new Date(ms).toISOString().slice(11,16);
export function conflitoAgendaServidorPF(lista, novo, ignorarId) {
  const i=intervaloAgendaPF(novo);
  if(!i||!ativoPF(novo))return null;
  const profissional=String(novo.professionalId||'').trim();
  return lista.find(item=>{
    if(item.id===ignorarId||!ativoPF(item))return false;
    const outro=String(item.professionalId||'').trim();
    if(profissional&&outro&&profissional!==outro)return false;
    const j=intervaloAgendaPF(item);
    return !!j&&i.inicio<j.fim&&j.inicio<i.fim;
  })||null;
}
export function validarPedidoAgendaPF(pedido) {
  if(!pedido||typeof pedido!=='object'||Array.isArray(pedido)||Object.keys(pedido).some(k=>!['acao','id','dados'].includes(k))||!idValido(pedido.id)||!['criar','atualizar','excluir'].includes(pedido.acao))return false;
  if(pedido.acao==='excluir')return pedido.dados===undefined;
  const d=pedido.dados;
  if(!d||typeof d!=='object'||Array.isArray(d)||!Object.keys(d).length||Object.keys(d).some(k=>!campos.includes(k)))return false;
  for(const [k,v] of Object.entries(d)) {
    if(k in textos && (typeof v!=='string'||v.length>textos[k]))return false;
    if(['clienteId','professionalId'].includes(k)&&v!==null&&v!==''&&!idValido(v))return false;
    if(k==='duracaoMin'&&(!Number.isInteger(v)||v<1||v>1440))return false;
    if(k==='lembreteAtivo'&&typeof v!=='boolean')return false;
    if(k==='lembreteMinutosAntes'&&![0,10,15,30,60,1440].includes(v))return false;
  }
  if('data' in d&&instante(d.data,'00:00')===null)return false;
  if('hora' in d&&instante('2000-01-01',d.hora)===null)return false;
  if('horaFim' in d&&d.horaFim!==''&&instante('2000-01-01',d.horaFim)===null)return false;
  if(pedido.acao==='criar'&&(!d.data||!d.hora||!d.tipo))return false;
  return true;
}
export async function alterarAgendaAtomicaPF(db,uid,pedido,versao,agora=new Date().toISOString()) {
  if(!idValido(uid)||!validarPedidoAgendaPF(pedido))throw new ErroAgendaPF(400,'Dados do agendamento inválidos.');
  const conta=db.collection('usuarios').doc(uid), agenda=conta.collection('agendamentos');
  const trava=conta.collection('controles').doc('agenda'), ref=agenda.doc(pedido.id);
  return db.runTransaction(async tx=>{
    // All mutations share this document. Firestore retries when a concurrent mutation wins.
    await tx.get(trava);
    const atual=await tx.get(ref);
    if(pedido.acao==='excluir') {
      if(atual.exists){tx.delete(ref);tx.set(trava,{versao,atualizadoEm:agora},{merge:true});}
      return {ok:true};
    }
    if(pedido.acao==='criar'&&atual.exists)throw new ErroAgendaPF(409,'Agendamento já existe. Atualize a agenda.');
    if(pedido.acao==='atualizar'&&!atual.exists)throw new ErroAgendaPF(404,'Agendamento não encontrado.');
    const anterior=atual.exists?atual.data():null;
    const novo={...(anterior||{status:'confirmado',createdAt:agora}),...pedido.dados,id:pedido.id};
    const exige=ativoPF(novo)&&(!anterior||!ativoPF(anterior)||mudarHorario.some(k=>novo[k]!==anterior[k]));
    if(exige) {
      const i=intervaloAgendaPF(novo);
      if(!i)throw new ErroAgendaPF(400,'Informe uma data e horário válidos.');
      if(novo.clienteId) {
        if(!idValido(novo.clienteId))throw new ErroAgendaPF(400,'Paciente inválido.');
        const paciente=await tx.get(conta.collection('pacientes').doc(novo.clienteId));
        if(!paciente.exists||pacienteArquivadoPF(paciente.data()))throw new ErroAgendaPF(409,'Paciente indisponível ou arquivado. Reative o cadastro para agendar.');
      }
      // Maximum interval is 24h. Include previous day for overnight legacy appointments.
      const registros=await tx.get(agenda.where('data','>=',dia(i.inicio-DIA)).where('data','<=',dia(i.fim)));
      const lista=registros.docs.map(s=>({...s.data(),id:s.id}));
      const conflito=conflitoAgendaServidorPF(lista,novo,pedido.id);
      if(conflito){const j=intervaloAgendaPF(conflito);throw new ErroAgendaPF(409,`Horário ocupado: ${compromissoPF(conflito)?'compromisso':'consulta'} em ${conflito.data.split('-').reverse().join('/')}, ${conflito.hora} – ${hora(j.fim)}. Escolha outro horário.`,'proflex/horario-ocupado');}
    }
    if(anterior)tx.update(ref,{...pedido.dados,id:pedido.id});else tx.create(ref,novo);
    tx.set(trava,{versao,atualizadoEm:agora},{merge:true});
    return {ok:true,registro:novo};
  });
}
