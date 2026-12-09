// PF_ISOLAMENTO_CONTA_V1. Chaves locais são isolamento funcional, não criptografia.
export function uidVerificadoPF(user) {
  return user?.emailVerified === true && typeof user.uid === 'string' && user.uid ? user.uid : null;
}
export function exigirContaPF(auth, uid) {
  const user = auth.currentUser;
  if (!uid || uidVerificadoPF(user) !== uid) throw new Error('Sessão alterada. Entre novamente.');
  return user;
}
export function chaveContaPF(uid, chave) {
  return typeof uid === 'string' && uid && typeof chave === 'string' && chave
    ? `proflex-conta-v1:${encodeURIComponent(uid)}:${encodeURIComponent(chave)}` : null;
}
export function lerContaPF(uid, chave, padrao, storage) {
  try {
    const k = chaveContaPF(uid, chave);
    if (!k) return padrao;
    const valor = (storage ?? localStorage).getItem(k);
    return valor === null ? padrao : JSON.parse(valor);
  } catch { return padrao; }
}
export function gravarContaPF(auth, uid, chave, valor, storage) {
  try {
    exigirContaPF(auth, uid);
    const k = chaveContaPF(uid, chave);
    if (!k) return false;
    (storage ?? localStorage).setItem(k, JSON.stringify(valor));
    return true;
  } catch { return false; }
}
