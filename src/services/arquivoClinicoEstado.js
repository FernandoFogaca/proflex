// Shared, non-destructive archive status and server-side validation.
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const chaveValida = id => typeof id === 'string' && ID.test(id) && !['__proto__','prototype','constructor'].includes(id);
export const pacienteArquivadoPF = p => p?.arquivoClinicoPF?.arquivado === true;
export const consultaArquivadaPF = (p,id) => Boolean(chaveValida(id) && Object.hasOwn(p?.consultasArquivadasPF || {},id) && p.consultasArquivadasPF[id]?.arquivado === true);
export const consultaInicialPF = c => Number(c?.numero) === 1 || c?.id === 'avaliacao-inicial';
export const arquivoClinicoRecentePF = (usuario, agora = Math.floor(Date.now()/1000)) => Number.isInteger(usuario?.auth_time) && usuario.auth_time > 0 && usuario.auth_time <= agora && agora - usuario.auth_time <= 300;
export function validarPedidoArquivoPF(entrada) {
  const campos = ['acao','pacienteId','alvo','operacao','ids','motivo'];
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada) || Object.keys(entrada).some(k=>!campos.includes(k)) || entrada.acao !== 'arquivo-clinico' || !chaveValida(entrada.pacienteId)) return false;
  if (!['paciente','consultas'].includes(entrada.alvo) || !['arquivar','restaurar'].includes(entrada.operacao)) return false;
  if (typeof entrada.motivo !== 'string' || entrada.motivo.trim().length < 3 || entrada.motivo.length > 300) return false;
  if (!Array.isArray(entrada.ids) || entrada.ids.length > 50 || entrada.ids.some(id=>!chaveValida(id)) || new Set(entrada.ids).size !== entrada.ids.length) return false;
  return entrada.alvo === 'paciente' ? entrada.ids.length === 0 : entrada.ids.length > 0;
}
export function planearArquivoPF(paciente, entrada, uid, agora) {
  if (!validarPedidoArquivoPF(entrada)) return {status:400,erro:'Pedido de arquivamento inválido.'};
  if (!paciente) return {status:403,erro:'Acesso não autorizado.'};
  const arquivado = entrada.operacao === 'arquivar';
  const estado = {arquivado, motivo:entrada.motivo.trim(), alteradoPor:uid, alteradoEm:agora};
  if (entrada.alvo === 'paciente') {
    if (pacienteArquivadoPF(paciente) === arquivado) return {status:200,alterados:0};
    return {status:200,alterados:1,alteracoes:{arquivoClinicoPF:estado}};
  }
  if (pacienteArquivadoPF(paciente)) return {status:409,erro:'Reative o paciente antes de alterar o estado das consultas.'};
  const consultas = Array.isArray(paciente.consultas) ? paciente.consultas : [];
  const registros = entrada.ids.map(id=>consultas.find(c=>c?.id===id));
  if (registros.some(c=>!c || consultaInicialPF(c))) return {status:400,erro:'Selecione somente consultas posteriores existentes. A avaliação inicial é protegida.'};
  const ids = entrada.ids.filter(id=>consultaArquivadaPF(paciente,id)!==arquivado);
  if (!ids.length) return {status:200,alterados:0};
  const anteriores = paciente.consultasArquivadasPF;
  if (anteriores != null && (typeof anteriores !== 'object' || Array.isArray(anteriores))) return {status:409,erro:'Estado de arquivamento inconsistente.'};
  const mapa = {...(anteriores||{}), ...Object.fromEntries(ids.map(id=>[id,estado]))};
  return {status:200,alterados:ids.length,ids,alteracoes:{consultasArquivadasPF:mapa}};
}
