import { auth } from './firebase.js';
export async function mutarAgendaPF(usuario,pedido){
  const confirmar=()=>{if(!usuario?.emailVerified||auth.currentUser!==usuario)throw new Error('Sessão alterada. Entre novamente.');};
  confirmar();const token=await usuario.getIdToken();confirmar();
  const resposta=await fetch('/api/agenda/mutar',{method:'POST',cache:'no-store',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(pedido)});
  confirmar();
  if(!resposta.headers.get('content-type')?.includes('application/json'))throw new Error('API da agenda indisponível. Reinicie o servidor Vercel.');
  const dados=await resposta.json();confirmar();
  if(!resposta.ok||dados.ok!==true){const erro=new Error(dados.erro||'Não foi possível guardar a agenda.');erro.code=dados.code;throw erro;}
  return dados.registro;
}
