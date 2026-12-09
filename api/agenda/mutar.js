import { randomUUID } from 'node:crypto';
import { cert,getApp,getApps,initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { alterarAgendaAtomicaPF, ErroAgendaPF } from '../../src/services/agendaAtomica.js';
function adminApp(){
  if(getApps().length)return getApp();
  if(!process.env.FIREBASE_SERVICE_ACCOUNT_JSON)throw new Error('Firebase Admin não configurado.');
  return initializeApp({credential:cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON))});
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({erro:'Método não permitido.'});}
  const token=String(req.headers.authorization||'');
  if(!token.startsWith('Bearer '))return res.status(401).json({erro:'É necessário iniciar sessão.'});
  try{
    const app=adminApp();let usuario;
    try{usuario=await getAuth(app).verifyIdToken(token.slice(7).trim(),true);}catch{return res.status(401).json({erro:'Sessão inválida. Entre novamente.'});}
    if(!usuario.email_verified)return res.status(403).json({erro:'E-mail não verificado.'});
    const resultado=await alterarAgendaAtomicaPF(getFirestore(app),usuario.uid,req.body,randomUUID());
    return res.status(200).json(resultado);
  }catch(erro){
    if(erro instanceof ErroAgendaPF)return res.status(erro.status).json({erro:erro.message,code:erro.code});
    console.error('[PROFLEX-AGENDA]',erro?.code||'indisponivel');
    return res.status(503).json({erro:'Não foi possível guardar a agenda. Confira a conexão e tente novamente.'});
  }
}
