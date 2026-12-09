// Apenas a preferencia de sessao. Nunca armazenar senha, token ou email aqui.
const CHAVE = 'proflex-manter-conectado-v1';
export function lerPreferenciaSessaoPF(storage) {
  try { return (storage ?? globalThis.localStorage).getItem(CHAVE) === '1'; }
  catch { return false; }
}
export function guardarPreferenciaSessaoPF(valor, storage) {
  try { (storage ?? globalThis.localStorage).setItem(CHAVE, valor === true ? '1' : '0'); }
  catch { /* A autenticacao Firebase continua independente da preferencia. */ }
}
