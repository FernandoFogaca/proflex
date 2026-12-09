import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { Timestamp, getFirestore } from 'firebase-admin/firestore';

// A pausa é um registro administrativo da conta, não uma permissão clínica.
// A identidade vem exclusivamente do token Firebase verificado no servidor.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PERFIS = ['autonomo', 'clinica', 'hibrido'];
function adminApp() {
  return getApps().length ? getApp() : initializeApp({
    credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '{}')),
  });
}
function serializar(id, d) {
  const inicio = d.inicio.toMillis();
  const fim = d.fim?.toMillis() ?? null;
  return { id, inicio, fim, duracaoMs: fim === null ? null : Math.max(0, fim - inicio) };
}
function entradaValida(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (body.acao === 'listar') return Object.keys(body).length === 1;
  return ['pausar', 'retomar'].includes(body.acao) &&
    Object.keys(body).length === 2 && typeof body.id === 'string' && UUID.test(body.id);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ erro: 'Método não permitido.' });
  }
  const bearer = req.headers.authorization || '';
  if (!bearer.startsWith('Bearer ') || !bearer.slice(7).trim()) {
    return res.status(401).json({ erro: 'Inicie sessão.' });
  }
  try {
    const app = adminApp();
    const user = await getAuth(app).verifyIdToken(bearer.slice(7).trim(), true);
    if (!user.email_verified) return res.status(403).json({ erro: 'Confirme seu e-mail.' });
    const body = req.body;
    if (!entradaValida(body)) return res.status(400).json({ erro: 'Dados da pausa inválidos.' });
    const db = getFirestore(app);
    const conta = db.collection('usuarios').doc(user.uid);
    const perfil = await conta.get();
    const p = perfil.data();
    if (!perfil.exists || p?.uid !== user.uid || p?.email !== user.email || !PERFIS.includes(p.tipoPerfil)) {
      return res.status(403).json({ erro: 'Conta não autorizada.' });
    }
    const pausas = conta.collection('pausasSessao');
    if (body.acao === 'listar') {
      const snap = await pausas.orderBy('inicio', 'desc').limit(50).get();
      return res.status(200).json({ pausas: snap.docs.map(d => serializar(d.id, d.data())) });
    }
    const ref = pausas.doc(body.id);
    const resultado = await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (body.acao === 'pausar') {
        // Repetições e duas abas não criam um novo intervalo para o mesmo ID.
        if (snap.exists) return { status: 200, pausa: serializar(body.id, snap.data()) };
        const d = { inicio: Timestamp.now(), fim: null };
        tx.create(ref, d);
        return { status: 200, pausa: serializar(body.id, d) };
      }
      if (!snap.exists) return { status: 404, codigo: 'pausa-nao-encontrada', erro: 'Início da pausa não localizado.' };
      const d = snap.data();
      // Firebase auth_time é em segundos. Exigimos um login posterior ao início.
      // Um simples refresh de token não modifica auth_time.
      if (!Number.isSafeInteger(user.auth_time) || user.auth_time <= Math.floor(d.inicio.toMillis() / 1000)) {
        return { status: 403, erro: 'Faça uma nova autenticação para retomar a pausa.' };
      }
      if (d.fim) return { status: 200, pausa: serializar(body.id, d) };
      const fim = Timestamp.now();
      tx.update(ref, { fim });
      return { status: 200, pausa: serializar(body.id, { ...d, fim }) };
    });
    const { status, ...payload } = resultado;
    return res.status(status).json(payload);
  } catch (e) {
    if (String(e?.code || '').startsWith('auth/')) return res.status(401).json({ erro: 'Sessão inválida ou expirada.' });
    console.error('[PROFLEX-PAUSA] falha', /^[\w/-]{1,60}$/.test(String(e?.code || '')) ? String(e.code) : 'server-error');
    return res.status(500).json({ erro: 'Não foi possível confirmar a operação.' });
  }
}
