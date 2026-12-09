import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { browserLocalPersistence, browserSessionPersistence, onAuthStateChanged, setPersistence, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../services/firebase.js';
import { login, logout } from './session.jsx';
import { lerPreferenciaSessaoPF, guardarPreferenciaSessaoPF } from './preferenciaSessao.js';
import { consultarPausaPF } from '../services/pausa.js';
import CarregamentoPF from '../components/CarregamentoPF.jsx';
import { LockKeyhole } from 'lucide-react';

const CHAVE = 'proflex-pausa-v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const Contexto = createContext(null);
export function usePausaPF() { return useContext(Contexto); }
function lerMarcador() {
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE) || 'null');
    return p && UUID.test(p.id) && typeof p.uid === 'string' && p.uid && Number.isFinite(p.inicio) ? p : null;
  } catch { return null; }
}
function tempo(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(n => String(n).padStart(2, '0')).join(':');
}

// O gate fica FORA do AppProvider: desmonta prontuários, avisos e listeners.
// A autenticação Firebase é encerrada durante a pausa; não é só um overlay.
export default function PausaGate({ children }) {
  const navigate = useNavigate();
  const [pausa, setPausa] = useState(lerMarcador);
  const marcador = useRef(pausa);
  const lock = useRef(false);
  const executarRef = useRef(null);
  const [ocupado, setOcupado] = useState('');
  const [erro, setErro] = useState('');
  const [pronto, setPronto] = useState(false);
  const [autenticado, setAutenticado] = useState(Boolean(auth.currentUser));
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [manterConectado, setManterConectado] = useState(lerPreferenciaSessaoPF);
  const [agora, setAgora] = useState(Date.now);
  function atualizar(p) { marcador.current = p; setPausa(p); }
  function guardar(p) { localStorage.setItem(CHAVE, JSON.stringify(p)); atualizar(p); }
  async function fecharAutenticacao() {
    await signOut(auth);
    logout();
    setAutenticado(false);
  }
  async function bloquear(p, usuario) {
    if (lock.current || !p || !usuario) return;
    lock.current = true;
    setErro(''); setOcupado('Protegendo a sessão');
    let token = '';
    try {
      if (usuario.uid === p.uid && !p.confirmado) {
        try { token = await usuario.getIdToken(); } catch { /* A pausa local ainda deve acontecer. */ }
      }
      await fecharAutenticacao();
      if (!p.confirmado && token) {
        setOcupado('Registrando início da pausa');
        try {
          const d = await consultarPausaPF(token, { acao: 'pausar', id: p.id });
          if (!Number.isFinite(d.pausa?.inicio)) throw new Error('Registro não confirmado.');
          // Não ressuscita marcador removido por outra aba.
          if (lerMarcador()?.id === p.id) guardar({ ...p, confirmado: true, inicio: d.pausa.inicio });
        } catch { setErro('A sessão foi protegida, mas o início da pausa não foi confirmado no servidor.'); }
      } else if (!p.confirmado) {
        setErro('A sessão foi protegida, mas o início da pausa ainda não foi confirmado.');
      }
    } catch { setErro('Não foi possível encerrar a autenticação local. A tela permanece bloqueada. Tente novamente.'); }
    finally { lock.current = false; setOcupado(''); }
  }
  executarRef.current = bloquear;
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, u => {
      setPronto(true); setAutenticado(Boolean(u));
      // Consulte o marcador atual, evitando encerrar o login propagado por outra aba depois da retomada.
      const p = lerMarcador();
      if (u && p && !lock.current) { atualizar(p); void executarRef.current(p, u); }
    });
    const sincronizar = () => {
      const p = lerMarcador();
      atualizar(p);
      if (p && auth.currentUser && !lock.current) void executarRef.current(p, auth.currentUser);
    };
    const storage = e => { if (e.key === CHAVE || e.key === null) sincronizar(); };
    window.addEventListener('storage', storage);
    window.addEventListener('pageshow', sincronizar);
    return () => { unsub(); window.removeEventListener('storage', storage); window.removeEventListener('pageshow', sincronizar); };
  }, []);
  useEffect(() => {
    if (!pausa) return;
    setAgora(Date.now());
    const timer = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [pausa?.id]);

  function pausar() {
    const u = auth.currentUser;
    if (!u?.emailVerified || lock.current || marcador.current) return;
    if (!window.confirm('Antes de pausar, guarde os formulários em edição e feche PDFs abertos. O ProFlex será bloqueado neste navegador e será necessário entrar novamente com a mesma conta. Continuar?')) return;
    try {
      const p = { id: crypto.randomUUID(), uid: u.uid, inicio: Date.now(), confirmado: false };
      guardar(p);
      void bloquear(p, u);
      navigate('/pausa', { replace: true });
    } catch { window.alert('Não foi possível preparar a pausa neste navegador. Nenhuma pausa foi iniciada.'); }
  }
  async function retomar(event) {
    event.preventDefault();
    const p = marcador.current;
    if (!p || lock.current || !pronto || auth.currentUser || !email.trim() || !senha) return;
    lock.current = true; setOcupado('Autenticando para retomar'); setErro('');
    let liberado = false;
    try {
      // A retomada não propaga login persistente a outras abas bloqueadas.
      await setPersistence(auth, browserSessionPersistence);
      const { user } = await signInWithEmailAndPassword(auth, email.trim(), senha);
      if (user.uid !== p.uid || !user.emailVerified) throw new Error('Entre com a mesma conta verificada que iniciou a pausa.');
      setOcupado('Registrando retorno da pausa');
      const token = await user.getIdToken(true);
      try {
        const d = await consultarPausaPF(token, { acao: 'retomar', id: p.id });
        if (!Number.isFinite(d.pausa?.fim)) throw new Error('Retorno não confirmado.');
      } catch (e) {
        // Nunca inventa horário de início se o servidor não o confirmou.
        const ausente = e.status === 404 && e.codigo === 'pausa-nao-encontrada';
        const indisponivel = !e.status || e.status >= 500 || (e.status === 404 && !e.codigo);
        if (!ausente && !indisponivel) throw e;
        // A autenticação da mesma conta já foi confirmada. Em caso de falha do
        // histórico, não impeça indefinidamente o acesso legítimo à aplicação.
        if (!window.confirm('O registro do retorno não foi confirmado no servidor. Retomar a conta mesmo assim? O histórico poderá ficar incompleto.')) throw new Error('Retorno cancelado. Tente novamente.');
      }
      if (lerMarcador()?.id !== p.id) throw new Error('A pausa foi alterada em outra aba.');
      login({ role: 'user' });
      localStorage.removeItem(CHAVE);
      atualizar(null);
      liberado = true;
      // Só restaura a persistência depois de autenticar a mesma conta e remover o bloqueio.
      // Durante a verificação, o login permanece restrito à aba atual.
      guardarPreferenciaSessaoPF(manterConectado);
      if (manterConectado) {
        setOcupado('Restaurando preferência de sessão');
        try { await setPersistence(auth, browserLocalPersistence); }
        catch { window.alert('Sessão retomada, mas não foi possível mantê-la conectada ao fechar o navegador.'); }
      }
      setEmail(''); navigate('/dashboard', { replace: true });
    } catch (e) {
      setErro(String(e?.code || '').startsWith('auth/') ? 'Não foi possível autenticar. Confira suas credenciais ou tente novamente.' : (e.message || 'Não foi possível retomar.'));
    } finally {
      setSenha('');
      if (!liberado) {
        try { await fecharAutenticacao(); } catch { setErro('Não foi possível encerrar a autenticação. A tela continua bloqueada.'); }
      }
      lock.current = false; setOcupado('');
    }
  }
  if (!pausa && !ocupado) return <Contexto.Provider value={pausar}>{children}</Contexto.Provider>;
  return <main className="min-vh-100 d-flex align-items-center justify-content-center p-3" style={{background:'linear-gradient(145deg,#102f3c,#0d766e)',color:'#17333e'}}>
    <section className="bg-white shadow rounded-4 p-4 w-100" style={{maxWidth:460}} aria-label="Sessão pausada">
      <div className="text-center mb-3"><LockKeyhole size={42} color="#0f9688" aria-hidden="true"/><h1 className="h3 mt-2">ProFlex</h1><h2 className="h5">Sessão pausada</h2><p>O ambiente clínico deste navegador está fechado.</p></div>
      {pausa && <div className="text-center rounded p-3 mb-3" style={{background:'#e7f6f3'}}><small>{pausa.confirmado ? 'Tempo em pausa' : 'Tempo local desde o bloqueio'}</small><div style={{fontSize:32,fontVariantNumeric:'tabular-nums'}}>{tempo(agora-pausa.inicio)}</div><small>{pausa.confirmado ? 'Início registrado no Firebase' : 'Registro do início ainda não confirmado'}</small></div>}
      {ocupado && <CarregamentoPF texto={ocupado} detalhe="O acesso permanece bloqueado durante a operação."/>}
      {!pronto && !ocupado && <CarregamentoPF texto="Verificando sessão"/>}
      {erro && <p role="alert" className="text-danger">{erro}</p>}
      {pausa && pronto && !ocupado && autenticado && <button className="btn btn-warning w-100" onClick={()=>bloquear(pausa,auth.currentUser)}>Tentar bloquear novamente</button>}
      {pausa && pronto && !autenticado && !ocupado && <form onSubmit={retomar}>
        <p>Entre com o e-mail e a senha da mesma conta para retomar.</p>
        <label className="form-label w-100">E-mail<input className="form-control" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <label className="form-label w-100">Senha<input className="form-control" type="password" autoComplete="current-password" required value={senha} onChange={e=>setSenha(e.target.value)}/></label>
        <label className="form-check mb-2"><input className="form-check-input" type="checkbox" checked={manterConectado} onChange={e=>setManterConectado(e.target.checked)}/> Manter-me conectado neste dispositivo</label>
        <p className="small text-muted">Use esta opção apenas num dispositivo de confiança.</p>
        <button className="btn btn-primary w-100 mt-2" type="submit">Retomar minha sessão</button>
      </form>}
      <p className="small text-muted mt-3 mb-0">A pausa não cancela compromissos nem a assinatura. O acesso em outros dispositivos e PDFs já abertos não são bloqueados por este recurso.</p>
    </section>
  </main>;
}
