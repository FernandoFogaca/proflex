// Sem armazenar tokens ou senhas: cada chamada recebe o token em memória.
export async function consultarPausaPF(token, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const r = await fetch('/api/admin/pausa', {
      method: 'POST', cache: 'no-store', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) {
      const e = new Error(d?.erro || 'Serviço de pausas indisponível.');
      e.codigo = d?.codigo;
      e.status = r.status;
      throw e;
    }
    return d;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('O servidor demorou a responder. A operação não foi confirmada.');
    throw e;
  } finally { clearTimeout(timer); }
}
