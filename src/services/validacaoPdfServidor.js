// Server-only structural checks. This is not a full PDF parser or malware scanner.
const LIMITE = 10 * 1024 * 1024;
export function estruturaPdfPF(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 30 || bytes.length > LIMITE) return false;
  if (!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(bytes.subarray(0,16).toString('latin1'))) return false;
  const final = bytes.subarray(Math.max(0,bytes.length-4096)).toString('latin1');
  const m = /startxref[\x00\t\n\f\r ]+(\d{1,10})[\x00\t\n\f\r ]+%%EOF[\x00\t\n\f\r ]*$/.exec(final);
  if (!m) return false;
  const offset = Number(m[1]);
  if (!Number.isSafeInteger(offset) || offset < 9 || offset >= bytes.length - 15) return false;
  const xref = bytes.subarray(offset, Math.min(offset+4096,bytes.length)).toString('latin1');
  return /^xref[\x00\t\n\f\r ]+\d+\s+\d+/.test(xref) || /^\d+\s+\d+\s+obj\s*<<[\s\S]*?\/Type\s*\/XRef\b/.test(xref);
}
export async function verificarPdfRemotoPF(cloudinary, publicId, tamanho) {
  if (!Number.isSafeInteger(tamanho) || tamanho < 1 || tamanho > LIMITE) return false;
  const url = new URL(cloudinary.utils.private_download_url(publicId,'pdf',{resource_type:'raw',type:'authenticated',expires_at:Math.floor(Date.now()/1000)+120}));
  if (url.protocol !== 'https:' || url.hostname !== 'api.cloudinary.com' || url.port || url.username || url.password) throw new Error('Destino de validação inválido.');
  const resposta = await fetch(url.href,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  if (resposta.status !== 200 || !resposta.body) throw new Error('Download protegido indisponível.');
  const reader = resposta.body.getReader();
  const partes=[]; let total=0;
  try {
    while(true) {
      const {done,value}=await reader.read(); if(done) break;
      total+=value.byteLength;
      if(total > LIMITE || total > tamanho) { await reader.cancel(); return false; }
      partes.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  return total===tamanho && estruturaPdfPF(Buffer.concat(partes,total));
}
