// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
const m = vi.hoisted(() => ({ user: null, perfil: null, time: 0, registros: new Map(), paths: [], writes: [], verify: vi.fn() }));
vi.mock('firebase-admin/app', () => ({ cert: vi.fn(), getApp: () => ({}), getApps: () => [{}], initializeApp: vi.fn() }));
vi.mock('firebase-admin/auth', () => ({ getAuth: () => ({ verifyIdToken: m.verify }) }));
vi.mock('firebase-admin/firestore', () => ({
  Timestamp: { now: () => { const ms = m.time; return { toMillis: () => ms }; } },
  getFirestore: () => ({
    collection(name) {
      return { doc(uid) {
        const prefix = `${name}/${uid}`;
        m.paths.push(prefix);
        return {
          get: async () => ({ exists: !!m.perfil, data: () => m.perfil }),
          collection(sub) {
            const path = `${prefix}/${sub}`;
            m.paths.push(path);
            const q = { doc: id => ({ path: `${path}/${id}` }), orderBy: () => q, limit: () => q,
              get: async () => ({ docs: [...m.registros].filter(([key]) => key.startsWith(path + '/')).map(([key, value]) => ({ id: key.split('/').pop(), data: () => value })) }) };
            return q;
          },
        };
      } };
    },
    runTransaction: async cb => cb({
      get: async ref => ({ exists: m.registros.has(ref.path), data: () => m.registros.get(ref.path) }),
      create: (ref, d) => { m.writes.push(['create', ref.path]); m.registros.set(ref.path, d); },
      update: (ref, d) => { m.writes.push(['update', ref.path]); m.registros.set(ref.path, { ...m.registros.get(ref.path), ...d }); },
    }),
  }),
}));
import handler from '../../api/admin/pausa.js';
const id = 'c3fa2531-3c7f-4dcf-9f31-1c9a4a7b2e31';
const start = 1000000;
function conta(uid = 'contaA') {
  m.user = { uid, email: `${uid}@example.test`, email_verified: true, auth_time: 900 };
  m.perfil = { uid, email: m.user.email, tipoPerfil: 'autonomo' };
}
async function call(body, authorization = 'Bearer test', method = 'POST') {
  let status, payload;
  const res = { setHeader: vi.fn(), status(s) { status = s; return this; }, json(d) { payload = d; return this; } };
  await handler({ method, headers: { authorization }, body }, res);
  return { status, payload, res };
}
beforeEach(() => {
  conta(); m.time = start; m.registros.clear(); m.paths = []; m.writes = [];
  m.verify.mockReset().mockImplementation(async () => m.user);
});
describe('ProFlex | session pause (mocked Firebase)', () => {
  it('rejects unauthenticated requests and unsupported methods', async () => {
    expect((await call({ acao: 'listar' }, '')).status).toBe(401);
    expect((await call({}, 'Bearer test', 'GET')).status).toBe(405);
    expect(m.paths).toEqual([]);
  });
  it('rejects revoked tokens and unverified emails', async () => {
    m.verify.mockRejectedValueOnce({ code: 'auth/id-token-revoked' });
    expect((await call({ acao: 'listar' })).status).toBe(401);
    m.user.email_verified = false;
    expect((await call({ acao: 'listar' })).status).toBe(403);
    expect(m.paths).toEqual([]);
  });
  it('rejects mismatched profiles and supplied foreign account identifiers', async () => {
    expect((await call({ acao: 'pausar', id, uid: 'contaB' })).status).toBe(400);
    m.perfil.uid = 'contaB';
    expect((await call({ acao: 'listar' })).status).toBe(403);
    expect(m.writes).toEqual([]);
  });
  it('rejects invalid IDs, unknown actions and client-supplied timestamps', async () => {
    expect((await call({ acao: 'pausar', id: '../contaB' })).status).toBe(400);
    expect((await call({ acao: 'excluir', id })).status).toBe(400);
    expect((await call({ acao: 'pausar', id, inicio: 1 })).status).toBe(400);
    expect(m.writes).toEqual([]);
  });
  it('registers the server start once and keeps it on retry', async () => {
    const a = await call({ acao: 'pausar', id });
    expect(a.status).toBe(200); expect(a.payload.pausa).toEqual({ id, inicio: start, fim: null, duracaoMs: null });
    m.time += 9000;
    expect((await call({ acao: 'pausar', id })).payload).toEqual(a.payload);
    expect(m.writes).toEqual([['create', `usuarios/contaA/pausasSessao/${id}`]]);
    expect(m.verify).toHaveBeenCalledWith('test', true);
  });
  it('rejects resuming with authentication predating the pause', async () => {
    await call({ acao: 'pausar', id });
    m.user.auth_time = 1000;
    expect((await call({ acao: 'retomar', id })).status).toBe(403);
    expect(m.writes.length).toBe(1);
  });
  it('records the end after new authentication and does not change it on retry', async () => {
    await call({ acao: 'pausar', id });
    m.time = start + 65000; m.user.auth_time = 1060;
    const r = await call({ acao: 'retomar', id });
    expect(r.status).toBe(200);
    expect(r.payload.pausa).toEqual({ id, inicio: start, fim: start + 65000, duracaoMs: 65000 });
    m.time += 5000;
    expect((await call({ acao: 'retomar', id })).payload).toEqual(r.payload);
    expect(m.writes.length).toBe(2);
  });
  it('isolates history and resuming by account UID', async () => {
    await call({ acao: 'pausar', id });
    conta('contaB'); m.user.auth_time = 1100;
    expect((await call({ acao: 'listar' })).payload.pausas).toEqual([]);
    const denied = await call({ acao: 'retomar', id });
    expect(denied.status).toBe(404);
    expect(denied.payload.codigo).toBe('pausa-nao-encontrada');
    expect(m.writes.length).toBe(1);
    conta('contaA');
    const list = await call({ acao: 'listar' });
    expect(list.payload.pausas).toEqual([{ id, inicio: start, fim: null, duracaoMs: null }]);
    expect(list.res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  });
});
