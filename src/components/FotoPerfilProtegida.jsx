import { useEffect, useRef, useState } from 'react';
import { auth } from '../services/firebase.js';
import { abrirFotoPerfilPF } from '../services/exames.js';

// A URL assinada nunca é guardada no Firestore, localStorage ou sessionStorage.
// A foto só é solicitada quando se aproxima da área visível.
export default function FotoPerfilProtegida({ paciente, fallback, alt = '' }) {
  const uid=auth.currentUser?.uid;
  if (!uid || !paciente?.id || !paciente?.fotoPerfilId) return fallback;
  return <FotoIndividual key={`${uid}:${paciente.id}:${paciente.fotoPerfilId}`} pacienteId={paciente.id} fotoId={paciente.fotoPerfilId} uid={uid} fallback={fallback} alt={alt}/>;
}
function FotoIndividual({pacienteId,fotoId,uid,fallback,alt}) {
  const ref=useRef(null);
  const [url,setUrl]=useState(''),[visivel,setVisivel]=useState(false),[falha,setFalha]=useState(false),[tentativa,setTentativa]=useState(0);
  useEffect(()=>{
    if(typeof IntersectionObserver==='undefined'){setVisivel(true);return;}
    const o=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisivel(true);o.disconnect();}},{rootMargin:'150px'});
    if(ref.current)o.observe(ref.current);
    return()=>o.disconnect();
  },[]);
  useEffect(()=>{
    if(!visivel)return;
    let ativo=true;
    setFalha(false);setUrl('');
    abrirFotoPerfilPF(pacienteId,fotoId).then(v=>{if(ativo&&auth.currentUser?.uid===uid)setUrl(v);}).catch(()=>{if(ativo)setFalha(true);});
    return()=>{ativo=false;};
  },[visivel,pacienteId,fotoId,uid,tentativa]);
  if(auth.currentUser?.uid!==uid)return fallback;
  if(url&&!falha)return <img src={url} alt={alt} referrerPolicy="no-referrer" onError={()=>{if(tentativa===0)setTentativa(1);else setFalha(true);}}/>;
  return <span ref={ref} title={falha?'Não foi possível carregar a foto protegida.':undefined} style={{display:'inline-flex',alignItems:'center',justifyContent:'center',width:'100%',height:'100%'}}>{fallback}</span>;
}
