import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDocFromServer } from 'firebase/firestore';
import { auth, db } from '../services/firebase.js';
import CarregamentoPF from '../components/CarregamentoPF.jsx';

export default function OwnerRoute({children}) {
  const [estado,setEstado] = useState({status:'loading',uid:null});
  const [versao,setVersao] = useState(0);
  useEffect(()=>{
    let ativo=true, geracao=0;
    setEstado({status:'loading',uid:null});
    const unsub=onAuthStateChanged(auth,async user=>{
      const atual=++geracao;
      if(!ativo)return;
      if(!user?.emailVerified){setEstado({status:'unauthenticated',uid:null});return;}
      setEstado({status:'loading',uid:user.uid});
      try{
        const [perfil,permissao]=await Promise.all([getDocFromServer(doc(db,'usuarios',user.uid)),getDocFromServer(doc(db,'permissoes',user.uid))]);
        if(!ativo||atual!==geracao||auth.currentUser?.uid!==user.uid)return;
        const d=perfil.data();
        setEstado({status:perfil.exists()&&d?.uid===user.uid&&d?.email===user.email&&permissao.data()?.role==='owner'?'authorized':'forbidden',uid:user.uid});
      }catch{if(ativo&&atual===geracao)setEstado({status:'error',uid:user.uid});}
    });
    return()=>{ativo=false;geracao++;unsub();};
  },[versao]);
  if(estado.status==='unauthenticated')return <Navigate to="/login" replace/>;
  if(estado.status==='forbidden')return <Navigate to="/dashboard" replace/>;
  if(estado.status==='error')return <div className="container py-4" role="alert"><p>Não foi possível verificar a permissão administrativa.</p><button className="btn btn-outline-secondary" onClick={()=>setVersao(v=>v+1)}>Tentar novamente</button></div>;
  if(estado.status!=='authorized'||auth.currentUser?.uid!==estado.uid)return <div className="container py-4"><CarregamentoPF texto="Verificando acesso administrativo"/></div>;
  return children;
}
