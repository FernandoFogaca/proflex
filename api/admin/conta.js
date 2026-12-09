import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

// A conta é determinada exclusivamente pelo token verificado, nunca pelo cliente.
const PERFIS = ['autonomo', 'clinica', 'hibrido'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const texto = (v, max=160) => typeof v === 'string' ? v.trim().slice(0,max) : '';
const dataISO = v => { try { const d = v?.toDate?.() || (typeof v==='string' ? new Date(v):null); return d && Number.isFinite(d.getTime()) ? d.toISOString():null; } catch { return null; } };
const valido = (v,max,obrigatorio=false) => typeof v==='string' && v.trim().length<=max && (!obrigatorio||v.trim().length>0);
const campos = (obj, permitidos) => obj && typeof obj==='object' && !Array.isArray(obj) && Object.keys(obj).every(k=>permitidos.includes(k));
function appAdmin(){return getApps().length?getApp():initializeApp({credential:cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '{}'))});}
const LIMITE_LISTA=100;
export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({erro:'Método não permitido.'});}
  const bearer=req.headers.authorization||'';
  if(!bearer.startsWith('Bearer ')||!bearer.slice(7).trim())return res.status(401).json({erro:'Inicie sessão.'});
  try{
    const app=appAdmin(), user=await getAuth(app).verifyIdToken(bearer.slice(7).trim(),true);
    if(!user.email_verified)return res.status(403).json({erro:'Confirme seu e-mail.'});
    const db=getFirestore(app), conta=db.collection('usuarios').doc(user.uid);
    const snap=await conta.get(), p=snap.data();
    if(!snap.exists||p?.uid!==user.uid||p?.email!==user.email||!PERFIS.includes(p.tipoPerfil))return res.status(403).json({erro:'Perfil da conta não autorizado.'});
    const entrada=req.body||{}, acao=entrada.acao||'resumo';
    // Coleções administrativas isoladas. Não são contas de autenticação ou permissões.
    const equipe=conta.collection('equipeAdministrativa'), unidades=conta.collection('unidadesAdministrativas');
    if(acao==='resumo'){
      if(!campos(entrada,['acao']))return res.status(400).json({erro:'Parâmetros inválidos.'});
      const agenda=conta.collection('agendamentos');
      const [pac,ag,recentes,eq,un]=await Promise.all([
        conta.collection('pacientes').count().get(), agenda.count().get(),
        agenda.orderBy('data','desc').select('data','hora','tipo','status').limit(30).get(),
        equipe.limit(LIMITE_LISTA+1).get(),unidades.limit(LIMITE_LISTA+1).get()
      ]);
      const lista=(s,extra)=>s.docs.slice(0,LIMITE_LISTA).map(d=>{const x=d.data();return {id:d.id,nome:texto(x.nome),[extra]:texto(x[extra]),ativo:x.ativo!==false};});
      return res.status(200).json({perfil:{nome:texto(p.nome),tipo:p.tipoPerfil,clinica:texto(p.nomeClinica),criadoEm:dataISO(p.criadoEm)},
        indicadores:{pacientes:pac.data().count,agenda:ag.data().count},
        agenda:recentes.docs.map(d=>{const x=d.data();return {id:d.id,data:texto(x.data,10),hora:texto(x.hora,5),tipo:['pessoal','compromisso'].includes(x.tipo)?'Compromisso':'Agendamento',status:texto(x.status,40)||'Não informado'};}),
        equipe:lista(eq,'funcao'),unidades:lista(un,'cidade'),
        limiteEquipe:eq.docs.length>LIMITE_LISTA,limiteUnidades:un.docs.length>LIMITE_LISTA});
    }
    if(['salvar-equipe','salvar-unidade'].includes(acao)){
      const membro=acao==='salvar-equipe', chave=membro?'funcao':'cidade', item=entrada.item;
      if(!campos(entrada,['acao','item'])||!campos(item,['id','nome',chave,'ativo'])||!UUID.test(String(item.id||''))||!valido(item.nome,120,true)||!valido(item[chave],100,true)||typeof item.ativo!=='boolean')return res.status(400).json({erro:'Confira os dados do cadastro.'});
      const colecao=membro?equipe:unidades;
      // O mesmo identificador é usado em uma nova tentativa, evitando duplicações.
      await colecao.doc(item.id).set({nome:item.nome.trim(),[chave]:item[chave].trim(),ativo:item.ativo,atualizadoEm:FieldValue.serverTimestamp()});
      return res.status(200).json({salvo:true});
    }
    return res.status(400).json({erro:'Operação inválida.'});
  }catch(e){
    if(String(e?.code||'').startsWith('auth/'))return res.status(401).json({erro:'Sessão inválida ou expirada.'});
    console.error('[PROFLEX-CONTA] falha administrativa', /^[\w/-]{1,60}$/.test(String(e?.code||''))?String(e.code):'server-error');
    return res.status(500).json({erro:'Não foi possível concluir a operação. Tente novamente.'});
  }
}
