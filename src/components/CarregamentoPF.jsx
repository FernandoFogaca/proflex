import { useEffect, useRef, useState } from "react";

// PF_CARREGAMENTO_CLINICO_V1 — tempo real, sem percentagem inventada.
export default function CarregamentoPF({ texto = "Carregando informações", detalhe = "", compacto = false }) {
  const [segundos, setSegundos] = useState(0);
  useEffect(() => {
    const inicio = performance.now();
    const timer = window.setInterval(() => setSegundos(Math.floor((performance.now() - inicio) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <div role="status" aria-live="polite" style={{display:"flex",alignItems:"center",gap:12,padding:compacto?10:17,margin:"8px 0",border:"1px solid rgba(15,150,136,.34)",borderRadius:12,background:"rgba(15,150,136,.07)",color:"inherit",minWidth:0}}>
    <span className="spinner-border" aria-hidden="true" style={{width:compacto?20:30,height:compacto?20:30,color:"#0f9688",flexShrink:0,borderWidth:3}} />
    <div style={{flex:1,minWidth:0}}>
      <strong style={{display:"block",fontSize:compacto?13:15,color:"inherit"}}>{texto}...</strong>
      {detalhe && <small style={{display:"block",opacity:.85,overflowWrap:"anywhere"}}>{detalhe}</small>}
      <small aria-hidden="true" style={{display:"block",opacity:.75}}>Tempo decorrido: {segundos}s</small>
      {segundos >= 20 && <small style={{display:"block",opacity:.85}}>A resposta ainda não chegou. Você pode aguardar.</small>}
    </div>
  </div>;
}

// onLoad/onError informam a transferencia real da imagem, inclusive no cache.
export function FotoCarregandoPF({ src, alt, className }) {
  return <FotoIndividualPF key={src} src={src} alt={alt} className={className}/>;
}
function FotoIndividualPF({ src, alt, className }) {
  const [estado,setEstado] = useState("carregando");
  const ref = useRef(null);
  useEffect(() => {
    const img = ref.current;
    if (img?.complete) setEstado(img.naturalWidth > 0 ? "pronto" : "erro");
  }, []);
  return <div style={{minWidth:0}}>
    {estado === "carregando" && <CarregamentoPF compacto texto="Carregando fotografia"/>}
    {estado === "erro" && <p role="alert" style={{fontSize:13,color:"inherit",margin:"10px 0"}}>Não foi possível carregar esta fotografia. Use Atualizar fotos para tentar novamente.</p>}
    <img ref={ref} className={className} src={src} alt={alt} onLoad={()=>setEstado("pronto")} onError={()=>setEstado("erro")} style={estado === "pronto" ? undefined : {position:"absolute",width:1,height:1,opacity:0,pointerEvents:"none"}}/>
  </div>;
}

// A janela nasce no clique para evitar bloqueio de pop-ups. Nunca mostra dados do paciente.
// Apos autorizacao, a transferencia final continua no visualizador/download nativo.
export function prepararJanelaPF(texto) {
  const janela = window.open("about:blank", "_blank");
  if (!janela) throw new Error("O navegador bloqueou a nova janela. Permita pop-ups para abrir o arquivo.");
  try {
    janela.opener = null;
    janela.document.title = "ProFlex — Carregando arquivo";
    const body = janela.document.body;
    body.style.cssText = "margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f8f8;color:#193440;font:16px system-ui,sans-serif;";
    const card = janela.document.createElement("main");
    card.style.cssText = "padding:26px;border:1px solid #dce7eb;border-radius:16px;background:white;max-width:380px;margin:20px;";
    card.setAttribute("role", "status");
    const titulo = janela.document.createElement("h2");
    titulo.textContent = "ProFlex";
    titulo.style.cssText = "font-size:21px;margin:0 0 12px;color:#0f766e;";
    const progress = janela.document.createElement("progress");
    progress.setAttribute("aria-label", "Preparando arquivo");
    progress.style.cssText = "width:100%;accent-color:#0f9688;";
    const mensagem = janela.document.createElement("p");
    mensagem.textContent = texto;
    const nota = janela.document.createElement("small");
    nota.textContent = "Aguarde a autorização e a preparação do arquivo. O navegador continuará a abertura ou o download.";
    card.append(titulo, progress, mensagem, nota);
    body.replaceChildren(card);
  } catch (erro) {
    janela.close();
    throw erro;
  }
  return janela;
}
