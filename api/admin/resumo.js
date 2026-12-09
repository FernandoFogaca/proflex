import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldPath, getFirestore } from 'firebase-admin/firestore';

const PAGE = 50;
const PERFIS = ['autonomo', 'clinica', 'hibrido'];
const texto = (v, max = 160) => typeof v === 'string' ? v.trim().slice(0, max) : '';
function dataISO(v) {
  try { const d = v?.toDate?.() || (typeof v === 'string' ? new Date(v) : null); return d && Number.isFinite(d.getTime()) ? d.toISOString() : null; }
  catch { return null; }
}
function appAdmin() {
  if (getApps().length) return getApp();
  return initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '{}')) });
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({erro:'Método não permitido.'}); }
  const bearer = req.headers.authorization || '';
  if (!bearer.startsWith('Bearer ') || !bearer.slice(7).trim()) return res.status(401).json({erro:'Inicie sessão.'});
  try {
    const app = appAdmin();
    const user = await getAuth(app).verifyIdToken(bearer.slice(7).trim(), true);
    if (!user.email_verified) return res.status(403).json({erro:'Acesso não autorizado.'});
    const db = getFirestore(app);
    const usuarios = db.collection('usuarios');
    const [perfil, permissao] = await Promise.all([usuarios.doc(user.uid).get(), db.collection('permissoes').doc(user.uid).get()]);
    const p = perfil.data();
    if (!perfil.exists || p?.uid !== user.uid || p?.email !== user.email || permissao.data()?.role !== 'owner') return res.status(403).json({erro:'Acesso não autorizado.'});
    const cursor = req.body?.cursor ?? null;
    if (cursor !== null && (typeof cursor !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(cursor))) return res.status(400).json({erro:'Página inválida.'});
    let query = usuarios.orderBy(FieldPath.documentId()).select('nome','tipoPerfil','nomeClinica','criadoEm');
    if (cursor) query = query.startAfter(cursor);
    const [lista, total, ...tipos] = await Promise.all([
      query.limit(PAGE + 1).get(), usuarios.count().get(), ...PERFIS.map(tipo => usuarios.where('tipoPerfil','==',tipo).count().get())
    ]);
    const docs = lista.docs.slice(0, PAGE);
    const contas = docs.map(d => { const x = d.data(); return {id:d.id, nome:texto(x.nome) || 'Nome não informado', tipo:PERFIS.includes(x.tipoPerfil)?x.tipoPerfil:'outro', clinica:texto(x.nomeClinica), criadoEm:dataISO(x.criadoEm)}; });
    const contagens = Object.fromEntries(PERFIS.map((tipo,i)=>[tipo, tipos[i].data().count]));
    return res.status(200).json({contas, total:total.data().count, contagens, proximo:lista.docs.length>PAGE?docs.at(-1).id:null, proprietario:{nome:texto(p.nome)||'Proprietário', role:'owner'}});
  } catch (e) {
    if (String(e?.code||'').startsWith('auth/')) return res.status(401).json({erro:'Sessão inválida ou expirada.'});
    console.error('[PROFLEX-ADMIN] falha na consulta', /^[\w/-]{1,60}$/.test(String(e?.code||''))?String(e.code):'server-error');
    return res.status(500).json({erro:'Não foi possível carregar a administração. Tente novamente.'});
  }
}
