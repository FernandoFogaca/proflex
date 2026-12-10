import AcaoArquivoClinicoPF from "../components/AcaoArquivoClinicoPF.jsx";
import { pacienteArquivadoPF, consultaArquivadaPF, consultaInicialPF } from "../services/arquivoClinicoEstado.js";
import FotoPerfilProtegida from "../components/FotoPerfilProtegida.jsx";
import CarregamentoPF, { FotoCarregandoPF, prepararJanelaPF } from "../components/CarregamentoPF.jsx";
// PF_CARREGAMENTO_CLINICO_V1
import { auth as authPerfilPF } from "../services/firebase.js";
import { lerPerfilDocumentosPF, salvarPerfilDocumentosPF } from "../services/exames.js";
import { useRef as useDocumentoRefPF } from "react";
import { guardarDocumentoClinicoPF, listarDocumentosClinicosPF, abrirDocumentoClinicoPF, cancelarDocumentoClinicoPF } from "../services/exames.js";
import { contarAnexosPaciente } from "../services/exames.js";
import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext.jsx";
import { jsPDF } from "jspdf";
import ExamesPacienteCloud from "../components/ExamesPacienteCloud.jsx";
import { listarExames, obterUrlExame } from "../services/exames.js";

const ICONS = {
  search: <path d="m21 21-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" />,
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  heart: (
    <>
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
      <path d="M3 12h5l2-3 3 6 2-3h6" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4M17 3v4M3 10h18m-12 6 2 2 4-4" />
    </>
  ),
  chart: (
    <>
      <path d="M3 3v18h18M6 16l5-5 4 3 6-7" />
    </>
  ),
  images: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="m3 17 5-5 4 4 3-3 6 6" />
    </>
  ),
  file: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6M8 13h8M8 17h8" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  camera: (
    <>
      <path d="M14 4H9L7 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-4Z" />
      <circle cx="12" cy="14" r="4" />
    </>
  ),
  clipboard: (
    <>
      <rect x="5" y="4" width="14" height="18" rx="2" />
      <rect x="9" y="2" width="6" height="4" rx="1" />
      <path d="M9 12h6m-6 4h6" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  chevron: <path d="m7 10 5 5 5-5" />,
  phone: (
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2A19 19 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 3a2 2 0 0 1-.6 1.8L7 10.5a16 16 0 0 0 6.5 6.5l2-2a2 2 0 0 1 1.8-.6l3 .5a2 2 0 0 1 1.7 2Z" />
  ),
  mail: (
    <>
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m2 6 10 7 10-7" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
};

function Icon({ name, size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}


const MENU = [
  { key: "resumo", label: "Resumo", icon: "dashboard" },
  { key: "clinico", label: "Avaliação", icon: "heart" },
  { key: "consultas", label: "Consultas", icon: "calendar" },
  { key: "evolucao", label: "Evolução", icon: "chart" },
  { key: "fotos", label: "Fotos", icon: "images" },
  { key: "exames", label: "Exames", icon: "file" },
  { key: "documentos", label: "Documentos", icon: "file" },
];


const gruposClinicosPF = [
  { titulo: "Visão geral", chaves: ["resumo", "clinico"] },
  { titulo: "Atendimentos", chaves: ["consultas", "evolucao"] },
  { titulo: "Arquivos clínicos", chaves: ["exames", "fotos", "documentos"] },
];

const premiumCSS = `
.pfp {
  --pf-bg:#f7f8f7;
  --pf-card:#ffffff;
  --pf-text:#17302e;
  --pf-muted:#71817f;
  --pf-border:#e5ebe8;
 --pf-sidebar:#10343e;
  --pf-sidebar-text:#d7e8e2;
  --pf-accent:#c7a76c;
 --pf-turquoise:#19b9b0;
  --pf-input:#ffffff;
  --pf-shadow:0 12px 36px rgba(18,55,50,.06);
  color:var(--pf-text);
  background:var(--pf-bg);
  border-radius:20px;
  padding:28px;
  min-height:75vh;
}
.pfp.dark {
  --pf-bg:#0d1828;
  --pf-card:#16263b;
  --pf-text:#edf6f6;
  --pf-muted:#a0b4c3;
  --pf-border:#2b4055;
  --pf-sidebar:#102136;
  --pf-sidebar-text:#c4d9e3;
  --pf-accent:#d6b778;
  --pf-turquoise:#45dcca;
  --pf-input:#1b3045;
  --pf-shadow:0 15px 45px rgba(0,0,0,.17);
}
.pfp, .pfp * { box-sizing:border-box; }
.pfp .pfp-header {
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:20px;
  margin-bottom:24px;
}
.pfp .pfp-title {
  display:flex;
  align-items:center;
  gap:14px;
}
.pfp .pfp-title-icon {
  width:52px;
  height:52px;
  border-radius:15px;
  display:grid;
  place-items:center;
  color:var(--pf-accent);
  background:var(--pf-card);
  border:1px solid var(--pf-border);
}
.pfp h1 {
  font-size:27px;
  font-weight:750;
  letter-spacing:-.8px;
  margin:0;
  color:var(--pf-text);
}
.pfp .pfp-subtitle {
  color:var(--pf-muted);
  font-size:13px;
  margin:5px 0 0;
}
.pfp .pfp-theme {
  border:1px solid var(--pf-border);
  background:var(--pf-card);
  color:var(--pf-text);
  border-radius:30px;
  padding:10px 15px;
  display:flex;
  align-items:center;
  gap:9px;
  cursor:pointer;
  font-weight:600;
  font-size:13px;
}
.pfp .pfp-searchbox {
  background:var(--pf-card);
  border:1px solid var(--pf-border);
  border-radius:17px;
  box-shadow:var(--pf-shadow);
  padding:18px 22px;
  margin-bottom:22px;
  position:relative;
  z-index:3;
}
.pfp .pfp-search-label {
  display:block;
  color:var(--pf-muted);
  font-size:12px;
  font-weight:700;
  text-transform:uppercase;
  letter-spacing:1px;
  margin-bottom:10px;
}
.pfp .pfp-search-field {
  display:flex;
  align-items:center;
  gap:12px;
  border:1px solid var(--pf-border);
  border-radius:11px;
  background:var(--pf-input);
  color:var(--pf-muted);
  padding:0 14px;
}
.pfp .pfp-search-field:focus-within {
  border-color:var(--pf-turquoise);
  box-shadow:0 0 0 3px rgba(23,183,166,.12);
}
.pfp .pfp-search-field input {
  width:100%;
  padding:13px 0;
  border:0;
  outline:0;
  background:transparent;
  color:var(--pf-text);
  font-size:14px;
}
.pfp .pfp-search-field input::placeholder {
  color:var(--pf-muted);
}
.pfp .pfp-results {
  margin-top:10px;
  border:1px solid var(--pf-border);
  border-radius:12px;
  overflow:hidden;
  background:var(--pf-card);
}
.pfp .pfp-result {
  width:100%;
  background:transparent;
  border:0;
  border-bottom:1px solid var(--pf-border);
  color:var(--pf-text);
  display:flex;
  align-items:center;
  gap:12px;
  padding:12px 15px;
  text-align:left;
  cursor:pointer;
}
.pfp .pfp-result:last-child { border-bottom:0; }
.pfp .pfp-result:hover { background:rgba(23,183,166,.08); }
.pfp .pfp-result-photo {
  width:39px;
  height:39px;
  flex-shrink:0;
  border-radius:50%;
  overflow:hidden;
  display:grid;
  place-items:center;
  background:rgba(23,183,166,.12);
  color:var(--pf-turquoise);
  font-weight:700;
}
.pfp .pfp-result-photo img {
  width:100%;
  height:100%;
  object-fit:cover;
}
.pfp .pfp-result small {
  display:block;
  color:var(--pf-muted);
  margin-top:3px;
}
.pfp .pfp-patient {
  background:var(--pf-card);
  border:1px solid var(--pf-border);
  box-shadow:var(--pf-shadow);
  border-radius:19px;
  padding:23px 25px;
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:20px;
  margin-bottom:24px;
}
.pfp .pfp-profile {
  display:flex;
  align-items:center;
  gap:17px;
  min-width:0;
}
.pfp .pfp-photo {
  width:80px;
  height:80px;
  flex-shrink:0;
  border-radius:50%;
  overflow:hidden;
  border:3px solid var(--pf-accent);
  background:var(--pf-bg);
  display:grid;
  place-items:center;
  color:var(--pf-muted);
}
.pfp .pfp-photo img {
  width:100%;
  height:100%;
  object-fit:cover;
}
.pfp .pfp-profile h2 {
  font-size:22px;
  font-weight:750;
  color:var(--pf-text);
  margin:0 0 5px;
}
.pfp .pfp-profile p {
  color:var(--pf-muted);
  font-size:13px;
  margin:0;
}
.pfp .pfp-photo-edit {
  color:var(--pf-turquoise);
  font-size:12px;
  cursor:pointer;
  margin-top:8px;
  display:inline-flex;
  align-items:center;
  gap:6px;
}
.pfp .pfp-actions {
  display:flex;
  flex-wrap:wrap;
  justify-content:flex-end;
  gap:10px;
}
.pfp .pfp-primary, .pfp .pfp-secondary {
  border-radius:10px;
  padding:12px 16px;
  font-size:13px;
  font-weight:700;
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:8px;
  cursor:pointer;
  transition:transform .15s ease,opacity .15s ease;
}
.pfp .pfp-primary:hover,.pfp .pfp-secondary:hover {
  transform:translateY(-1px);
}
.pfp .pfp-primary {
  background:linear-gradient(110deg,#10313d,#18565b);
  border:1px solid #18565b;
  color:white;
}
.pfp.dark .pfp-primary {
  background:linear-gradient(135deg,#16b5a6,#0b827e);
}
.pfp .pfp-secondary {
  color:var(--pf-text);
  border:1px solid var(--pf-accent);
  background:var(--pf-card);
}
.pfp .pfp-layout {
  display:grid;
  grid-template-columns:210px minmax(0,1fr);
  gap:23px;
  align-items:start;
}
.pfp .pfp-sidebar {
  background:linear-gradient(120deg,#10313d,#174e52);
  border-radius:18px;
  padding:18px 11px;
  box-shadow:var(--pf-shadow);
}
.pfp .pfp-sidebar-label {
  color:var(--pf-accent);
  font-size:10px;
  letter-spacing:1.5px;
  text-transform:uppercase;
  padding:6px 14px 17px;
  font-weight:700;
}
.pfp .pfp-menu-button {
  width:100%;
  display:flex;
  align-items:center;
  gap:12px;
  text-align:left;
  border:0;
  border-radius:11px;
  background:transparent;
  color:var(--pf-sidebar-text);
  padding:14px 13px;
  margin-bottom:4px;
  cursor:pointer;
  font-size:14px;
  font-weight:550;
}
.pfp .pfp-menu-button:hover {
  background:rgba(255,255,255,.07);
}
.pfp .pfp-menu-button.active {
  color:#ffffff;
  background:rgba(69,220,202,.15);
  box-shadow:inset 3px 0 0 var(--pf-turquoise);
}
.pfp .pfp-menu-button.active svg {
  color:var(--pf-turquoise);
}
.pfp .pfp-main { min-width:0; }
.pfp .pfp-panel {
  border:1px solid var(--pf-border);
  border-radius:17px;
  background:var(--pf-card);
  padding:24px;
  box-shadow:var(--pf-shadow);
  min-width:0;
}
.pfp .pfp-section-title {
  font-size:20px;
  color:var(--pf-text);
  font-weight:750;
  margin:0 0 8px;
}
.pfp .pfp-section-subtitle {
  color:var(--pf-muted);
  font-size:13px;
  margin:0 0 20px;
}
.pfp .pfp-grid {
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  gap:14px;
}
.pfp .pfp-stat {
  background:var(--pf-card);
  border:1px solid var(--pf-border);
  border-radius:13px;
  padding:18px;
  min-width:0;
}
.pfp .pfp-stat-label {
  display:flex;
  align-items:center;
  gap:8px;
  color:var(--pf-muted);
  font-size:12px;
  margin-bottom:11px;
}
.pfp .pfp-stat-label svg { color:var(--pf-accent); }
.pfp .pfp-stat-value {
  font-weight:700;
  color:var(--pf-text);
  font-size:15px;
  overflow-wrap:anywhere;
}
.pfp .pfp-span-3 { grid-column:span 3; }
.pfp .pfp-muted { color:var(--pf-muted); }
.pfp .pfp-count {
  color:var(--pf-turquoise);
  font-size:30px;
  font-weight:800;
}
.pfp .pfp-divider {
  height:1px;
  background:var(--pf-border);
  margin:20px 0;
}
.pfp .pfp-chip {
  display:inline-block;
  padding:6px 10px;
  border:1px solid var(--pf-border);
  border-radius:20px;
  margin:4px 5px 4px 0;
  font-size:12px;
  background:rgba(23,183,166,.07);
  color:var(--pf-text);
}
.pfp .pfp-record {
  border:1px solid var(--pf-border);
  border-radius:12px;
  padding:16px;
  margin-bottom:12px;
  background:var(--pf-card);
  color:var(--pf-text);
}
.pfp .pfp-record-button {
  width:100%;
  text-align:left;
  cursor:pointer;
}
.pfp .pfp-record-button:hover {
  border-color:var(--pf-turquoise);
}
.pfp .pfp-photo-grid {
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  gap:14px;
}
.pfp .pfp-clinical-photo {
  width:100%;
  height:170px;
  object-fit:cover;
  border-radius:9px;
}
.pfp .pfp-document-grid {
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  gap:14px;
}
.pfp .pfp-document {
  border:1px solid var(--pf-border);
  border-radius:13px;
  padding:18px;
  display:flex;
  flex-direction:column;
  align-items:flex-start;
  gap:10px;
}
.pfp .pfp-document h3 {
  font-size:16px;
  font-weight:700;
  margin:0;
  color:var(--pf-text);
}
.pfp .pfp-document p {
  font-size:13px;
  color:var(--pf-muted);
  flex:1;
  margin:0;
}
.pfp .pfp-document button {
  border:0;
  background:var(--pf-sidebar);
  color:white;
  border-radius:8px;
  padding:10px 13px;
  cursor:pointer;
  font-size:12px;
  font-weight:700;
}
.pfp .pfp-modal {
  position:fixed;
  inset:0;
  z-index:1055;
  background:rgba(0,0,0,.65);
  display:flex;
  align-items:center;
  justify-content:center;
  padding:20px;
}
.pfp .pfp-modal-box {
  width:min(650px,100%);
  max-height:90vh;
  overflow:auto;
  background:var(--pf-card);
  color:var(--pf-text);
  border:1px solid var(--pf-border);
  border-radius:18px;
  padding:24px;
}
.pfp .pfp-modal-box h3 {
  font-size:20px;
  margin:0 0 16px;
}
.pfp .pfp-modal-box h4 {
  font-size:14px;
  margin:18px 0 6px;
}
.pfp .pfp-modal-box p { white-space:pre-wrap; }
.pfp .pfp-modal-actions {
  display:flex;
  justify-content:flex-end;
  gap:10px;
  margin-top:20px;
}
.pfp .pfp-modal-box input,
.pfp .pfp-modal-box select,
.pfp .pfp-modal-box textarea {
  width:100%;
  background:var(--pf-input);
  color:var(--pf-text);
  border:1px solid var(--pf-border);
  border-radius:8px;
  padding:10px;
  margin:6px 0 15px;
}
.pfp .pfp-modal-box label {
  font-size:13px;
  font-weight:650;
}
@media(max-width:950px) {
  .pfp .pfp-patient {
    flex-direction:column;
    align-items:stretch;
  }
  .pfp .pfp-actions { justify-content:flex-start; }
  .pfp .pfp-layout { grid-template-columns:155px minmax(0,1fr); }
  .pfp .pfp-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .pfp .pfp-span-3 { grid-column:span 2; }
  .pfp .pfp-document-grid { grid-template-columns:1fr; }
}
@media(max-width:650px) {
  .pfp { padding:15px; border-radius:12px; }
  .pfp h1 { font-size:21px; }
  .pfp .pfp-layout { grid-template-columns:1fr; }
  .pfp .pfp-sidebar {
    display:flex;
    overflow-x:auto;
    gap:5px;
    padding:9px;
  }
  .pfp .pfp-sidebar-label { display:none; }
  .pfp .pfp-menu-button {
    flex:0 0 auto;
    flex-direction:column;
    gap:5px;
    font-size:11px;
    padding:10px;
  }
  .pfp .pfp-menu-button.active {
    box-shadow:inset 0 -3px 0 var(--pf-turquoise);
  }
  .pfp .pfp-panel { padding:16px; }
  .pfp .pfp-grid { grid-template-columns:1fr; }
  .pfp .pfp-span-3 { grid-column:span 1; }
  .pfp .pfp-photo-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .pfp .pfp-header { align-items:flex-start; }
  .pfp .pfp-profile h2 { font-size:19px; }
}
`;

export default function Prontuario() {
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const { clients, clientsLoading, clientsError, getClient, salvarFotoPerfil } =
    useApp();

  const clienteId = params.get("clienteId");
  const paciente = clienteId ? getClient(clienteId) : null;

  const [aba, setAba] = useState("resumo");
  const [busca, setBusca] = useState("");
  const [mostrarResultados, setMostrarResultados] = useState(false);
  const [salvandoFoto, setSalvandoFoto] = useState(false);
  const [consultaSelecionada, setConsultaSelecionada] = useState(null);
  const [fotosCloud, setFotosCloud] = useState([]);
  const [carregandoFotosCloud, setCarregandoFotosCloud] = useState(false);
  const [erroFotosCloud, setErroFotosCloud] = useState("");
  const [versaoFotosPF, setVersaoFotosPF] = useState(0);
  const [fotosEscopoPF, setFotosEscopoPF] = useState(null);
  const chaveFotosPF = `${paciente?.id || ""}:${versaoFotosPF}`;
  const buscandoFotosPF = carregandoFotosCloud || fotosEscopoPF !== chaveFotosPF;
  const [mostrarAvisoAvaliacao, setMostrarAvisoAvaliacao] = useState(false);
  const [mostrarAtestado, setMostrarAtestado] = useState(false);
  const [dataAtestado, setDataAtestado] = useState(
    new Date().toLocaleDateString("en-CA"),
  );
  const [tipoAtestado, setTipoAtestado] = useState("comparecimento");
  const [observacoesAtestado, setObservacoesAtestado] = useState("");

  const [tema, setTema] = useState(() => {
    try {
      return localStorage.getItem("proflex-tema") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });

  useEffect(() => {
    const sincronizarTema = (event) => {
      const novoTema = event.detail?.tema;

      if (novoTema === "dark" || novoTema === "light") {
        setTema(novoTema);
      }
    };

    window.addEventListener("proflex-theme-change", sincronizarTema);

    return () => {
      window.removeEventListener("proflex-theme-change", sincronizarTema);
    };
  }, []);

  useEffect(() => {
    setBusca("");
    setMostrarResultados(false);
    setConsultaSelecionada(null);
    setFotosCloud([]);
    setErroFotosCloud("");
    setAba("resumo");
  }, [clienteId]);

  const [resumoAnexosPF, setResumoAnexosPF] = useState(null);
  const resumoPacienteIdPF = paciente?.id;

  useEffect(() => {
    if (!resumoPacienteIdPF || aba !== "resumo") return;
    let ativo = true;
    setResumoAnexosPF({ id: resumoPacienteIdPF, estado: "carregando" });
    contarAnexosPaciente(resumoPacienteIdPF)
      .then(dados => {
        if (ativo) setResumoAnexosPF({ id: resumoPacienteIdPF, estado: "pronto", ...dados });
      })
      .catch(() => {
        if (ativo) setResumoAnexosPF({ id: resumoPacienteIdPF, estado: "erro" });
      });
    return () => { ativo = false; };
  }, [resumoPacienteIdPF, aba]);

  const contagemResumoPF = (tipo) => {
    if (resumoAnexosPF?.id !== resumoPacienteIdPF || resumoAnexosPF?.estado === "carregando") return "…";
    if (resumoAnexosPF?.estado !== "pronto") return "—";
    // Fotografias antigas, guardadas nas consultas antes da integracao Cloudinary.
    const antigas = tipo === "fotos" ? (paciente?.consultas || []).reduce(
      (total, consulta) => total + (Array.isArray(consulta.fotos) ? consulta.fotos.length : 0), 0
    ) : 0;
    return resumoAnexosPF[tipo] + antigas;
  };

  useEffect(() => {
    let ativo = true;
    if (!paciente?.id || aba !== "fotos") {
      return () => { ativo = false; };
    }

    setFotosCloud([]);
    setFotosEscopoPF(null);
    setCarregandoFotosCloud(true);
    setErroFotosCloud("");

    listarExames(paciente.id, { incluirFotos: true })
      .then((itens) => {
        const fotos = itens.filter((item) => item.categoria === "foto_clinica").map((item) => {
          const url = typeof item.url === "string" && item.url.startsWith("https://api.cloudinary.com/") ? item.url : "";
          return { ...item, url, erroUrl: url ? "" : (item.erroUrl || "Fotografia indisponível.") };
        });
        if (ativo) setFotosCloud(fotos);
      })
      .catch((error) => {
        if (ativo) setErroFotosCloud(error.message || "Não foi possível carregar as fotografias.");
      })
      .finally(() => {
        if (ativo) { setFotosEscopoPF(chaveFotosPF); setCarregandoFotosCloud(false); }
      });

    return () => { ativo = false; };
  }, [paciente?.id, aba, versaoFotosPF]);

  const pacientesFiltrados = (clients || []).filter((item) => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return true;

    return [item.nome, item.telefone, item.email, item.cpf]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(termo);
  });

  const selecionarPaciente = (item) => {
    setBusca("");
    setMostrarResultados(false);
    navigate(`/prontuario?clienteId=${encodeURIComponent(item.id)}`);
  };

  const atualizarFoto = async (event) => {
    const arquivo = event.target.files?.[0];

    if (!arquivo || !clienteId) return;

    if (!arquivo.type.startsWith("image/")) {
      alert("Selecione uma imagem válida.");
      return;
    }

    setSalvandoFoto(true);

    try {
      await salvarFotoPerfil(clienteId, arquivo);
      alert("Foto do paciente salva com sucesso!");
    } catch (error) {
      console.error("Erro ao salvar foto:", error);
      alert("Não foi possível salvar a foto.");
    } finally {
      setSalvandoFoto(false);
      event.target.value = "";
    }
  };

  const formatarDataBR = (valor) => {
    if (!valor) return "-";

    const texto = String(valor);
    const partes = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);

    if (!partes) return texto;

    return `${partes[3]}/${partes[2]}/${partes[1]}`;
  };

  const formatarDataHoraBR = (valor) => {
    if (!valor) return "Data não informada";

    const data = new Date(valor);

    if (Number.isNaN(data.getTime())) {
      return formatarDataBR(valor);
    }

    return data
      .toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
      .replace(",", "");
  };

  const gerarProntuarioPDF = () => {
    if (!paciente) return;

    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const margin = 45;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const contentWidth = pageWidth - margin * 2;
    let y = 50;

    const checkPage = (space = 40) => {
      if (y + space > pageHeight - 50) {
        doc.addPage();
        y = 50;
      }
    };

    const addTitle = (value) => {
      checkPage(45);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text(value, margin, y);
      y += 22;
    };

    const addText = (label, value) => {
      const lines = doc.splitTextToSize(
        String(value || "Não informado"),
        contentWidth - 120,
      );

      checkPage(lines.length * 13 + 15);
      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      doc.text(`${label}:`, margin, y);
      doc.setFont("helvetica", "normal");
      doc.text(lines, margin + 120, y);
      y += Math.max(18, lines.length * 13);
    };

    const formatList = (items) =>
      Array.isArray(items) && items.length
        ? items.join(", ")
        : "Nenhuma registrada";

    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.text("ProFlex", margin, y);
    y += 20;

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text("PRONTUÁRIO DO PACIENTE", margin, y);
    y += 12;

    doc.setDrawColor(180);
    doc.line(margin, y, pageWidth - margin, y);
    y += 28;

    addTitle("Identificação do paciente");
    addText("Nome", paciente.nome);
    addText("Nascimento", paciente.nascimento);
    addText("Telefone", paciente.telefone);
    addText("E-mail", paciente.email);
    addText("Endereço", paciente.endereco);

    y += 15;

    addTitle("Dados clínicos");
    addText("Peso", paciente.peso ? `${paciente.peso} kg` : "");
    addText("Altura", paciente.altura ? `${paciente.altura} cm` : "");
    addText("Gênero", paciente.genero);
    addText("Comorbidades", formatList(paciente.comorbidades));
    addText("Musculoesqueléticas", formatList(paciente.doencasExtras));
    addText("Neurológicas", formatList(paciente.doencasNeurologicas));
    addText("Síndrome", paciente.sindromeDescricao);
    addText("Medicamentos", paciente.remedios);
    addText("Diagnósticos", paciente.outrosDiagnosticos);
    addText("Histórico geral", paciente.anotacoesPaciente);

    y += 15;
    addTitle("Histórico de consultas");

    const consultas = paciente.consultas || [];

    const avaliacao = paciente.avaliacaoInicial;

    const incluirAvaliacaoInicial =
      paciente.avaliacaoInicialConcluida === true &&
      avaliacao &&
      !consultas.some(
        (consulta) =>
          consulta.tipo === "avaliacao-inicial" ||
          String(consulta.numero).padStart(2, "0") === "01",
      );

    if (incluirAvaliacaoInicial) {
      checkPage(130);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);

      doc.text(
        `Consulta 01 - Avaliação Inicial - ${formatarDataBR(paciente.avaliacaoInicialData)}`,

        margin,
        y,
      );

      y += 20;

      addText("Queixa", avaliacao.queixa);
      addText("Avaliação", avaliacao.avaliacao);
      addText("Procedimentos", avaliacao.procedimentos);
      addText("Evolução", avaliacao.evolucao);
      addText("Conduta / Plano", avaliacao.conduta);

      y += 12;
    }

    if (!consultas.length && !incluirAvaliacaoInicial) {
      addText("Consultas", "Nenhuma consulta registrada");
    } else {
      [...consultas]
        .sort((a, b) => Number(a.numero) - Number(b.numero))
        .forEach((consulta, index) => {
          checkPage(130);
          doc.setFont("helvetica", "bold");
          doc.setFontSize(11);
          doc.text(
            `Consulta ${consulta.numero || index + 1} - ${formatarDataBR(consulta.dataISO)} ${consulta.hora || ""}`,

            margin,
            y,
          );

          y += 20;
          addText("Queixa", consulta.queixa);
          addText("Avaliação", consulta.avaliacao);
          addText("Procedimentos", consulta.procedimentos);
          addText("Evolução", consulta.evolucao);
          addText("Conduta / Plano", consulta.conduta);
          y += 12;
        });
    }

    checkPage(50);
    y += 10;
    doc.setDrawColor(180);
    doc.line(margin, y, pageWidth - margin, y);
    y += 18;

    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(
      `Prontuário gerado pelo ProFlex em ${new Date().toLocaleString("pt-BR")}`,
      margin,
      y,
    );

    window.open(doc.output("bloburl"), "_blank");
  };

  const gerarConsultaPDF = (consulta) => {
    if (!paciente || !consulta) return;

    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const margin = 45;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const contentWidth = pageWidth - margin * 2;
    let y = 50;

    const addField = (label, value) => {
      const lines = doc.splitTextToSize(
        String(value || "Não informado"),
        contentWidth,
      );

      if (y + lines.length * 14 + 45 > pageHeight - 50) {
        doc.addPage();
        y = 50;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(label, margin, y);
      y += 16;

      doc.setFont("helvetica", "normal");
      doc.text(lines, margin, y);
      y += lines.length * 14 + 22;
    };

    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.text("ProFlex", margin, y);
    y += 20;

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text("REGISTRO DE CONSULTA", margin, y);
    y += 15;

    doc.setDrawColor(180);
    doc.line(margin, y, pageWidth - margin, y);
    y += 30;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(String(paciente.nome || ""), margin, y);
    y += 20;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`${consulta.dataISO || "-"} ${consulta.hora || ""}`, margin, y);
    y += 35;

    addField("Queixa principal", consulta.queixa);
    addField("Avaliação", consulta.avaliacao);
    addField("Procedimentos realizados", consulta.procedimentos);
    addField("Evolução", consulta.evolucao);
    addField("Conduta / Plano", consulta.conduta);

    if (y + 50 > pageHeight - 50) {
      doc.addPage();
      y = 50;
    }

    y += 10;
    doc.setDrawColor(180);
    doc.line(margin, y, pageWidth - margin, y);
    y += 18;

    doc.setFontSize(8);
    doc.text(
      `Documento gerado pelo ProFlex em ${new Date().toLocaleString("pt-BR")}`,
      margin,
      y,
    );

    window.open(doc.output("bloburl"), "_blank");
  };

  // PF_DOCUMENTOS_CENTRALIZADOS
  const uidPerfilPF = authPerfilPF.currentUser?.uid || "";
  const camposPerfilPF = [["Nome", "nome",160],["Registro profissional", "registro",80],["E-mail", "email",160],["Telefone", "telefone",60],["Endereço", "endereco",300]];
  const [perfilDocPF, setPerfilDocPF] = useState({ uid: "", dados: null, salvo: null, erro: "" });
  const [versaoPerfilPF, setVersaoPerfilPF] = useState(0);
  const [salvandoPerfilPF, setSalvandoPerfilPF] = useState(false);
  const [editorDocPF, setEditorDocPF] = useState({ pacienteId: "", receita: false, texto: "", destinatario: "" });
  useEffect(() => {
    if (aba !== "documentos" || !uidPerfilPF) return;
    let ativo = true;
    setPerfilDocPF({ uid: uidPerfilPF, dados: null, salvo: null, erro: "" });
    lerPerfilDocumentosPF().then(dados => {
      if (ativo && authPerfilPF.currentUser?.uid === uidPerfilPF) setPerfilDocPF({ uid: uidPerfilPF, dados, salvo: dados, erro: "" });
    }).catch(() => { if (ativo) setPerfilDocPF({ uid: uidPerfilPF, dados: null, salvo: null, erro: "Não foi possível carregar os dados profissionais." }); });
    return () => { ativo = false; };
  }, [aba, uidPerfilPF, versaoPerfilPF]);
  useEffect(() => {
    setEditorDocPF({ pacienteId: paciente?.id || "", receita: false, texto: "", destinatario: "" });
    setObservacoesAtestado("");
    setMostrarAtestado(false);
  }, [paciente?.id, uidPerfilPF]);
  const perfilAtualPF = perfilDocPF.uid === uidPerfilPF ? perfilDocPF.dados : null;
  const perfilSalvoPF = perfilDocPF.uid === uidPerfilPF ? perfilDocPF.salvo : null;
  const perfilAlteradoPF = JSON.stringify(perfilAtualPF) !== JSON.stringify(perfilSalvoPF);
  const perfilProntoPF = Boolean(uidPerfilPF && perfilSalvoPF?.nome?.trim() && perfilSalvoPF?.registro?.trim() && !perfilAlteradoPF && !salvandoPerfilPF);
  const editorAtualPF = editorDocPF.pacienteId === paciente?.id ? editorDocPF : { receita: false, texto: "", destinatario: "" };
  const editarDocPF = (campos) => setEditorDocPF(prev => ({ ...(prev.pacienteId === paciente?.id ? prev : { receita: false, texto: "", destinatario: "" }), pacienteId: paciente?.id, ...campos }));
  const gravarPerfilPF = async () => {
    if (!perfilAtualPF || salvandoPerfilPF || !perfilAtualPF.nome.trim() || !perfilAtualPF.registro.trim()) return;
    const uid = uidPerfilPF;
    setSalvandoPerfilPF(true);
    try {
      const dados = await salvarPerfilDocumentosPF(perfilAtualPF);
      if (authPerfilPF.currentUser?.uid === uid) setPerfilDocPF({ uid, dados, salvo: dados, erro: "", aviso: "Dados profissionais salvos para esta conta." });
    } catch { setPerfilDocPF(prev => prev.uid === uid ? { ...prev, erro: "Não foi possível confirmar o salvamento.", aviso: "" } : prev); }
    finally { setSalvandoPerfilPF(false); }
  };
  const dadosEmissorPF = () => {
    if (!perfilProntoPF) return null;
    const p = perfilSalvoPF;
    return [p.nome, `Registro: ${p.registro}`, p.email, p.telefone, p.endereco].filter(Boolean).join(" | ");
  };
  const montarDocumentoPF = (titulo, texto, destinatario = "", data = "") => {
    const doc = new jsPDF({unit: "pt", format: "a4"});
    const largura = doc.internal.pageSize.getWidth() - 80;
    const altura = doc.internal.pageSize.getHeight();
    let y = 42;
    const linhas = (valor, negrito = false) => {
      doc.setFont("helvetica", negrito ? "bold" : "normal");
      doc.setFontSize(11);
      for (const linha of doc.splitTextToSize(String(valor || ""), largura)) {
        if (y > altura - 58) { doc.addPage(); y = 42; }
        doc.text(linha, 40, y); y += 16;
      }
      y += 8;
    };
    doc.setFont("helvetica", "bold"); doc.setFontSize(19); doc.text("ProFlex",40,y); y+=28;
    linhas(titulo + " — RASCUNHO", true);
    linhas(`Paciente: ${paciente.nome || ""}`);
    if (paciente.nascimento) linhas(`Nascimento: ${String(paciente.nascimento).split("-").reverse().join("/")}`);
    if (destinatario.trim()) linhas(`Destinatário: ${destinatario.trim()}`);
    if (data) linhas(`Data do atendimento: ${data.split("-").reverse().join("/")}`);
    linhas(`Gerado em: ${new Date().toLocaleString("pt-BR")}`);
    linhas(texto);
    linhas("Dados profissionais informados:", true);
    linhas(dadosEmissorPF());
    linhas("Rascunho. Requer revisão, validação e assinatura do profissional habilitado. Não constitui documento assinado.");
    return doc;
  };
  const historicoLegadoPF = [
    ...(Array.isArray(paciente?.receitas) ? paciente.receitas.map(r => ({...r, tipo: "Receita"})) : []),
    ...(Array.isArray(paciente?.atestados) ? paciente.atestados.map(r => ({...r, tipo: "Atestado"})) : []),
  ].sort((a,b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

  // PF_DOCUMENTOS_HISTORICO
  const [historicoDocPF, setHistoricoDocPF] = useState({ pacienteId: null, lista: null, erro: "" });
  const [versaoDocPF, setVersaoDocPF] = useState(0);
  const [operacaoDocPF, setOperacaoDocPF] = useState(null);
  const [mensagemDocPF, setMensagemDocPF] = useState(null);
  const lockDocPF = useDocumentoRefPF(false);
  const idDocPF = paciente?.id;
  useEffect(() => {
    if (!idDocPF || aba !== "documentos") return;
    let ativo = true;
    setHistoricoDocPF({ pacienteId: idDocPF, lista: null, erro: "" });
    listarDocumentosClinicosPF(idDocPF)
      .then(lista => { if (ativo) setHistoricoDocPF({ pacienteId: idDocPF, lista, erro: "" }); })
      .catch(() => { if (ativo) setHistoricoDocPF({ pacienteId: idDocPF, lista: null, erro: "Não foi possível carregar o histórico." }); });
    return () => { ativo = false; };
  }, [idDocPF, aba, versaoDocPF]);

  const guardarPdfDocPF = async (doc, tipo, fecharAtestado = false) => {
    if (!idDocPF || lockDocPF.current) return;
    const id = idDocPF;
    lockDocPF.current = true;
    setOperacaoDocPF({ pacienteId: id, texto: "Salvando documento..." });
    setMensagemDocPF(null);
    // Gerar uma única cópia e guardar os mesmos bytes apresentados ao usuário.
    let janela = null;
    let confirmado = false;
    try {
      // Se o pop-up for bloqueado, o documento continua sendo salvo no histórico.
      try { janela = prepararJanelaPF("Gerando e guardando o documento..."); } catch { janela = null; }
      const blob = doc.output("blob");
      await guardarDocumentoClinicoPF(id, blob, tipo);
      confirmado = true;
      if (tipo === "Receita") setEditorDocPF(prev => prev.pacienteId === id ? {...prev, receita:false, texto:""} : prev);
      setVersaoDocPF(v => v + 1);
      setMensagemDocPF({ pacienteId: id, erro: false, texto: "Documento guardado no histórico como rascunho." });
      if (fecharAtestado) setMostrarAtestado(false);
      if (janela && !janela.closed) {
        const url = URL.createObjectURL(blob);
        janela.location.replace(url);
        setTimeout(() => URL.revokeObjectURL(url), 300000);
      }
    } catch (erro) {
      if (janela && !janela.closed) janela.close();
      setMensagemDocPF({ pacienteId: id, erro: true, texto: confirmado ? "Documento guardado. Abra pelo histórico." : "Não foi possível confirmar o salvamento. Confira o histórico antes de repetir." });
      setVersaoDocPF(v => v + 1);
    } finally { lockDocPF.current = false; setOperacaoDocPF(null); }
  };

  const consultarDocPF = async (item) => {
    if (!idDocPF || lockDocPF.current) return;
    if (item.status === "cancelado" && !window.confirm("Este documento está cancelado. Abrir somente para consulta histórica?")) return;
    lockDocPF.current = true;
    setOperacaoDocPF({ pacienteId: idDocPF, texto: "Abrindo documento..." });
    setMensagemDocPF(null);
    let janela = null;
    try {
      const uidAberturaPF = authPerfilPF.currentUser?.uid;
      janela = prepararJanelaPF("Autorizando abertura do PDF...");
      const url = await abrirDocumentoClinicoPF(idDocPF, item.id);
      if (janela.closed || authPerfilPF.currentUser?.uid !== uidAberturaPF) { if (!janela.closed) janela.close(); return; }
      janela.location.replace(url);
      setMensagemDocPF({ pacienteId: idDocPF, erro: false, texto: "PDF autorizado. Acompanhe a abertura ou download no navegador." });
    } catch (erro) {
      if (janela && !janela.closed) janela.close();
      setMensagemDocPF({ pacienteId: idDocPF, erro: true, texto: "Não foi possível abrir o PDF. Verifique a conexão e os pop-ups." });
    } finally { lockDocPF.current = false; setOperacaoDocPF(null); }
  };

  const cancelarDocPF = async (item) => {
    if (!idDocPF || lockDocPF.current || item.status === "cancelado") return;
    const motivo = window.prompt("Motivo do cancelamento (o PDF original permanecerá guardado):");
    if (motivo === null || !motivo.trim()) return;
    if (motivo.trim().length > 300) { alert("O motivo deve ter até 300 caracteres."); return; }
    lockDocPF.current = true;
    setOperacaoDocPF({ pacienteId: idDocPF, texto: "Registrando cancelamento..." });
    setMensagemDocPF(null);
    try {
      await cancelarDocumentoClinicoPF(idDocPF, item.id, motivo.trim());
      setMensagemDocPF({ pacienteId: idDocPF, erro: false, texto: "Cancelamento registrado. PDF original preservado." });
    } catch { setMensagemDocPF({ pacienteId: idDocPF, erro: true, texto: "Não foi possível confirmar o cancelamento." }); }
    finally { lockDocPF.current = false; setOperacaoDocPF(null); setVersaoDocPF(v => v + 1); }
  };
  const ocupadoDocPF = Boolean(operacaoDocPF);
  const listaDocPF = historicoDocPF.pacienteId === idDocPF ? historicoDocPF.lista : null;
  const erroDocPF = historicoDocPF.pacienteId === idDocPF ? historicoDocPF.erro : "";
  const dataDocPF = valor => valor ? new Date(valor).toLocaleString("pt-BR") : "—";

  const gerarRelatorioClinicoPDF = () => {
    if (!perfilProntoPF) return;
    if (!paciente) return;

    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const margem = 45;
    const largura = doc.internal.pageSize.getWidth() - margem * 2;
    const altura = doc.internal.pageSize.getHeight();
    let y = 50;

    const adicionarCampo = (titulo, conteudo) => {
      const linhas = doc.splitTextToSize(
        String(conteudo || "Não informado"),
        largura,
      );

      if (y + linhas.length * 14 + 45 > altura - 50) {
        doc.addPage();
        y = 50;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(titulo, margem, y);
      y += 18;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text(linhas, margem, y);
      y += linhas.length * 14 + 22;
    };

    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.text("ProFlex", margem, y);
    y += 30;

    doc.setFontSize(14);
    doc.text("RELATÓRIO CLÍNICO", margem, y);
    y += 35;

    adicionarCampo("Paciente", paciente.nome);
    adicionarCampo("Data de emissão", new Date().toLocaleDateString("pt-BR"));

    const consultas = paciente.consultas || [];
    const avaliacao = paciente.avaliacaoInicial;

    const incluirAvaliacaoInicial =
      paciente.avaliacaoInicialConcluida === true &&
      avaliacao &&
      !consultas.some(
        (consulta) =>
          consulta.tipo === "avaliacao-inicial" ||
          Number(consulta.numero) === 1,
      );

    if (!consultas.length && !incluirAvaliacaoInicial) {
      adicionarCampo("Histórico clínico", "Nenhuma consulta registrada.");
    } else {
      if (incluirAvaliacaoInicial) {
        adicionarCampo(
          `Consulta 01 - Avaliação Inicial - ${formatarDataBR(paciente.avaliacaoInicialData)}`,
          [
            `Queixa: ${avaliacao.queixa || "Não informada"}`,
            `Avaliação: ${avaliacao.avaliacao || "Não informada"}`,
            `Procedimentos: ${avaliacao.procedimentos || "Não informados"}`,
            `Evolução: ${avaliacao.evolucao || "Não informada"}`,
            `Conduta: ${avaliacao.conduta || "Não informada"}`,
          ].join("\n"),
        );
      }

      [...consultas]
        .sort((a, b) => Number(a.numero) - Number(b.numero))
        .forEach((consulta, index) => {
          adicionarCampo(
            `Consulta ${consulta.numero || index + 1} - ${formatarDataBR(consulta.dataISO)}`,
            [
              `Avaliação: ${consulta.avaliacao || "Não informada"}`,
              `Evolução: ${consulta.evolucao || "Não informada"}`,
              `Conduta: ${consulta.conduta || "Não informada"}`,
            ].join("\n"),
          );
        });
    }

    adicionarCampo(
      "Observação",
      "Documento gerado a partir dos registros clínicos disponíveis no ProFlex. Requer revisão e validação do profissional responsável.",
    );

    adicionarCampo("Dados profissionais informados", dadosEmissorPF());
    void guardarPdfDocPF(doc, "Relatório clínico", false);
  };

  const gerarAtestadoPDF = () => {
    if (!paciente || !perfilProntoPF || !dataAtestado) return;
    const tipo = tipoAtestado === "comparecimento" ? "Declaração de comparecimento" : "Atestado de afastamento";
    const texto = tipoAtestado === "comparecimento" ? "Minuta de declaração de comparecimento referente ao atendimento informado." : "Minuta de atestado referente ao atendimento informado. O afastamento depende de avaliação profissional.";
    const doc = montarDocumentoPF(tipo, texto + (observacoesAtestado.trim() ? "\n\n" + observacoesAtestado.trim() : ""), editorAtualPF.destinatario, dataAtestado);
    void guardarPdfDocPF(doc, tipo, true);
  };

  const gerarReceitaPDF = () => {
    if (!paciente || !perfilProntoPF || !editorAtualPF.texto.trim()) return;
    const doc = montarDocumentoPF("Receita", editorAtualPF.texto.trim());
    void guardarPdfDocPF(doc, "Receita", false);
  };

  // CONTINUA NA PARTE 2, SEM FECHAR O COMPONENTE AQUI.
  const consultas = paciente?.consultas || [];

  const avaliacaoInicial = paciente?.avaliacaoInicial || null;

  const avaliacaoInicialConcluida =
    paciente?.avaliacaoInicialConcluida === true;

  // PF_AVALIACAO_UNICA_V1: mesma regra de inclusao usada pelos relatorios PDF.
  // Nao oculta registros antigos sem identificacao explicita de avaliacao inicial.
  const incluirAvaliacaoInicialPF = Boolean(
    avaliacaoInicialConcluida && avaliacaoInicial &&
    !consultas.some(consulta => consulta.tipo === "avaliacao-inicial" || Number(consulta.numero) === 1)
  );
  const totalConsultas = consultas.length + (incluirAvaliacaoInicialPF ? 1 : 0);
  const evolucoesPF = [
    ...consultas,
    ...(incluirAvaliacaoInicialPF ? [{
      ...avaliacaoInicial,
      id: "avaliacao-inicial",
      numero: "01",
      dataISO: String(paciente?.avaliacaoInicialData || "").slice(0, 10),
      tipo: "avaliacao-inicial",
    }] : []),
  ];

  const fotosClinicasLegadas = consultas.flatMap((consulta, index) =>
    (consulta.fotos || []).map((foto, fotoIndex) => ({
      id: `${consulta.id || index}-${fotoIndex}`,
      url:
        typeof foto === "string"
          ? foto
          : foto?.url || foto?.downloadURL || foto?.src || "",
      consulta: `Consulta ${consulta.numero || index + 1}`,
      data: consulta.dataISO || "Sem data",
    })),
  );

  const fotosClinicas = [
    ...fotosClinicasLegadas,
    ...(fotosEscopoPF === chaveFotosPF ? fotosCloud : []).map((foto) => {
      const consultaRelacionada = consultas.find((consulta) => consulta.id === foto.consultaId);
      return {
        id: foto.id,
        url: foto.url || "",
        consulta: foto.consultaId === "avaliacao-inicial"
          ? "Consulta 01 — Avaliação inicial"
          : foto.consultaId
          ? consultaRelacionada?.numero
            ? `Consulta ${consultaRelacionada.numero}`
            : "Consulta vinculada"
          : "Avaliação inicial",
        data: foto.dataExame || "Sem data",
        tipoExame: foto.tipoExame || "Fotografia clínica",
      };
    }),
  ];

  const selecionarAba = (chave) => {
    setAba(chave);
    setConsultaSelecionada(null);
  };

  const buscarPaciente = (
    <div className="pfp-searchbox">
      <label className="pfp-search-label" htmlFor="pfp-patient-search">
        Localizar paciente
      </label>

      <div className="pfp-search-field">
        <Icon name="search" size={20} />

        <input
          id="pfp-patient-search"
          type="text"
          autoComplete="off"
          placeholder="Digite o nome, telefone, e-mail ou CPF..."
          value={busca}
          onFocus={() => setMostrarResultados(true)}
          onChange={(event) => {
            setBusca(event.target.value);
            setMostrarResultados(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setMostrarResultados(false);
            }
          }}
        />
      </div>

      {mostrarResultados && (
        <div className="pfp-results">
          {clientsLoading && (
            <div className="pfp-result pfp-muted" role="status">
              Carregando pacientes...
            </div>
          )}

          {!clientsLoading && clientsError && (
            <div className="pfp-result" role="alert">
              Não foi possível carregar os pacientes.
            </div>
          )}

          {!clientsLoading &&
            !clientsError &&
            pacientesFiltrados.length === 0 && (
              <div className="pfp-result pfp-muted">
                Nenhum paciente encontrado.
              </div>
            )}

          {!clientsLoading &&
            !clientsError &&
            pacientesFiltrados.map((item) => {
              const iniciais = (item.nome || "")
                .trim()
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((parte) => parte[0].toUpperCase())
                .join("");

              return (
                <button
                  key={item.id}
                  type="button"
                  className="pfp-result"
                  onClick={() => selecionarPaciente(item)}
                >
                  <span className="pfp-result-photo">
                    <FotoPerfilProtegida paciente={item} fallback={iniciais || <Icon name="user" />} />
                  </span>

                  <span style={{ flex: 1 }}>
                    <strong>{item.nome}{pacienteArquivadoPF(item) && " · Arquivado"}</strong>
                    <small>{item.telefone || "Sem telefone"}</small>
                  </span>

                  <Icon name="chevron" size={17} />
                </button>
              );
            })}
        </div>
      )}
    </div>
  );

  return (
    <div
      className={`pf-page pf-record-page pfp ${tema === "dark" ? "dark" : ""}`}
    >
      <style>{premiumCSS}</style>
      <style>{`
        /* PF_PRONTUARIO_REFINADO_V1: existing theme variables only */
        .pfp .pfp-searchbox {padding:14px 18px;margin-bottom:16px;}
        .pfp .pfp-patient {padding:20px;margin-bottom:18px;flex-wrap:wrap;}
        .pfp .pfp-profile {flex:1 1 270px;}
        .pfp .pfp-profile > div:last-child {min-width:0;overflow-wrap:anywhere;}
        .pfp .pfp-actions {gap:8px;align-items:center;}
        .pfp .pfp-actions button:disabled,.pfp .pfp-document button:disabled {opacity:.5;cursor:not-allowed;transform:none;}
        .pfp .pfp-layout {grid-template-columns:220px minmax(0,1fr);gap:18px;}
        .pfp .pfp-sidebar {padding:12px;}
        .pfp .pfp-sidebar-group + .pfp-sidebar-group {border-top:1px solid rgba(255,255,255,.12);padding-top:8px;margin-top:8px;}
        .pfp .pfp-sidebar-group .pfp-sidebar-label {display:block;padding:9px 10px 6px;letter-spacing:1px;}
        .pfp .pfp-menu-button {padding:12px 10px;margin-bottom:3px;}
        .pfp .pfp-menu-button svg {flex-shrink:0;}
        .pfp .pfp-panel {padding:22px;}
        .pfp .pfp-section-title {font-size:clamp(18px,2.2vw,22px);}
        .pfp .pfp-summary-title {font-size:15px;font-weight:700;margin:0 0 12px;color:var(--pf-text);}
        .pfp .pfp-summary-grid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;}
        .pfp .pfp-summary-metric {text-align:left;display:flex;flex-direction:column;justify-content:space-between;gap:8px;width:100%;cursor:pointer;color:var(--pf-text);background:var(--pf-card);}
        .pfp .pfp-summary-metric:hover,.pfp .pfp-record-button:hover {border-color:var(--pf-turquoise);box-shadow:var(--pf-shadow);}
        .pfp .pfp-summary-metric .pfp-stat-label {margin-bottom:0;}
        .pfp .pfp-summary-metric .pfp-count {font-size:26px;line-height:1.2;color:var(--pf-text);}
        .pfp .pfp-summary-metric .pfp-metric-link {font-size:12px;color:var(--pf-muted);display:flex;align-items:center;gap:6px;}
        .pfp .pfp-summary-metric:focus-visible,.pfp .pfp-menu-button:focus-visible,.pfp .pfp-record-button:focus-visible {outline:3px solid var(--pf-turquoise);outline-offset:2px;}
        .pfp .pfp-record {overflow-wrap:anywhere;}
        .pfp .pfp-document {background:var(--pf-card);box-shadow:var(--pf-shadow);}
        .pfp .pfp-document > svg {color:var(--pf-accent);}
        .pfp .pfp-document button {min-height:42px;width:100%;}
        @media(max-width:950px){.pfp .pfp-layout{grid-template-columns:180px minmax(0,1fr);gap:14px;}.pfp .pfp-panel{padding:18px;}}
        @media(max-width:720px){
          .pfp .pfp-layout{grid-template-columns:minmax(0,1fr);}
          .pfp .pfp-sidebar{display:grid;grid-template-columns:minmax(0,1fr);gap:5px;overflow:visible;}
          .pfp .pfp-sidebar-group{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;}
          .pfp .pfp-sidebar-group .pfp-sidebar-label{grid-column:1/-1;}
          .pfp .pfp-menu-button{flex-direction:row;gap:7px;min-height:44px;font-size:12px;margin:0;white-space:normal;}
          .pfp .pfp-menu-button.active{box-shadow:inset 3px 0 0 var(--pf-turquoise);}
          .pfp .pfp-actions{justify-content:flex-start;width:100%;}
          .pfp .pfp-patient{padding:14px;gap:14px;}
          .pfp .pfp-profile{flex:auto;}
          .pfp .pfp-photo{width:64px;height:64px;}
          .pfp .pfp-panel{padding:15px;}
          .pfp .pfp-summary-grid{gap:8px;}
          .pfp .pfp-summary-grid .pfp-stat{padding:12px;}
        }
        @media(max-width:360px){.pfp .pfp-summary-grid{grid-template-columns:1fr;}}
      `}</style>

      {/* BUSCA PERMANENTE DE PACIENTES */}
      {buscarPaciente}

      {!paciente ? (
        <section className="pfp-panel">
          <h2 className="pfp-section-title">Selecione um paciente</h2>

          <p className="pfp-section-subtitle">
            Utilize a busca acima para localizar um paciente e acessar seu
            prontuário clínico.
          </p>

          <div
            style={{
              padding: "45px 20px",
              textAlign: "center",
              color: "var(--pf-muted)",
            }}
          >
            <Icon name="user" size={45} />

            {clienteId && clientsLoading ? <CarregamentoPF texto="Carregando prontuário"/> : clienteId && clientsError ? <p role="alert">Não foi possível carregar o prontuário. Confira a conexão.</p> : <p style={{ marginTop: 15 }}>{clienteId ? "Paciente não encontrado nesta conta." : "Nenhum paciente selecionado."}</p>}
          </div>
        </section>
      ) : (
        <>
          {/* IDENTIFICAÇÃO DO PACIENTE */}
          <section className="pfp-patient">
            <div className="pfp-profile">
              <div className="pfp-photo">
                <FotoPerfilProtegida paciente={paciente} fallback={<Icon name="user" size={39} />} alt="Foto de perfil do paciente" />
              </div>

              <div>
                <h2>{paciente.nome}</h2>
                {pacienteArquivadoPF(paciente) && <p className="small text-muted">Paciente arquivado. Histórico preservado. Reative para novos atendimentos.</p>}
                {paciente.fotoPerfilUrl && !paciente.fotoPerfilId && <small className="text-muted d-block">Foto antiga preservada. Envie uma nova foto JPG ou PNG para usar o acesso protegido.</small>}

                <p>
                  {paciente.telefone || "Sem telefone"}
                  {paciente.email ? ` · ${paciente.email}` : ""}
                </p>

                <label className="pfp-photo-edit">
                  <Icon name="camera" size={15} />

                  {salvandoFoto
                    ? "Salvando foto..."
                    : "Adicionar / trocar foto"}

                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={atualizarFoto}
                    disabled={salvandoFoto}
                    style={{ display: "none" }}
                  />
                </label>
              </div>
            </div>

            <div className="pfp-actions">
              <AcaoArquivoClinicoPF key={paciente.id} pacienteId={paciente.id} arquivado={pacienteArquivadoPF(paciente)} className="pfp-secondary" label={pacienteArquivadoPF(paciente)?"Reativar paciente":"Arquivar paciente"}/>
              <button
                type="button"
                className="pfp-primary"
                disabled={pacienteArquivadoPF(paciente)}
                onClick={() =>
                  navigate(
                    `/agendar?clienteId=${paciente.id}&tipo=completo&origem=prontuario`,
                  )
                }
              >
                <Icon name="clipboard" size={18} />
                Avaliação inicial
              </button>

              <button
                type="button"
                className="pfp-secondary"
                disabled={pacienteArquivadoPF(paciente)}
                onClick={() => navigate(`/consulta?clienteId=${paciente.id}`)}
              >
                <Icon name="plus" size={19} />
                Nova consulta
              </button>
            </div>
          </section>

          {salvandoFoto && <CarregamentoPF texto="Salvando fotografia de perfil"/>}
          {/* MENU LATERAL E CONTEÚDO */}
          <div className="pfp-layout">
            <nav className="pfp-sidebar" aria-label="Seções do prontuário">
              {gruposClinicosPF.map(grupo => (
                <div className="pfp-sidebar-group" key={grupo.titulo}>
                  <div className="pfp-sidebar-label">{grupo.titulo}</div>
                  {grupo.chaves.map(chave => MENU.find(item => item.key === chave)).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`pfp-menu-button ${
                    aba === item.key ? "active" : ""
                  }`}
                  onClick={() => selecionarAba(item.key)}
                  aria-current={aba === item.key ? "page" : undefined}
                >
                  <Icon name={item.icon} size={20} />
                  <span>{item.label}</span>
                </button>
              ))}
                </div>
              ))}
            </nav>

            <main className="pfp-main">
              {/* RESUMO */}
              {aba === "resumo" && (
                <section className="pfp-panel">
                  <h2 className="pfp-section-title">Resumo clínico</h2>

                  <p className="pfp-section-subtitle">
                    Informações gerais e histórico do paciente.
                  </p>

                  <h3 className="pfp-summary-title">Histórico e arquivos</h3>
                  <div className="pfp-summary-grid">
                    {[
                      { chave: "consultas", icone: "calendar", rotulo: "Consultas registradas", valor: totalConsultas },
                      { chave: "evolucao", icone: "chart", rotulo: "Evoluções registradas", valor: evolucoesPF.filter(consulta => consulta.evolucao?.trim()).length },
                      { chave: "exames", icone: "file", rotulo: "Exames registrados", valor: contagemResumoPF("exames") },
                      { chave: "fotos", icone: "images", rotulo: "Fotos clínicas", valor: contagemResumoPF("fotos") },
                    ].map(item => (
                      <button key={item.chave} type="button" className="pfp-stat pfp-summary-metric" onClick={() => selecionarAba(item.chave)}>
                        <span className="pfp-stat-label"><Icon name={item.icone} size={17}/>{item.rotulo}</span>
                        <span className="pfp-count">{item.valor}</span>
                        <span className="pfp-metric-link">Visualizar <Icon name="chevron" size={14}/></span>
                      </button>
                    ))}
                  </div>
                  {(resumoAnexosPF?.id !== resumoPacienteIdPF || resumoAnexosPF?.estado === "carregando") && <CarregamentoPF compacto texto="Atualizando contagem de fotos e exames"/>}
                  {resumoAnexosPF?.id === resumoPacienteIdPF && resumoAnexosPF?.estado === "erro" && (
                    <p className="pfp-muted" role="status">Não foi possível consultar a quantidade de anexos. Atualize a página para tentar novamente.</p>
                  )}
                  <div className="pfp-divider" />
                  <h3 className="pfp-summary-title">Dados de contato</h3>
                  <div className="pfp-grid">
                    {[
                      { icone: "phone", rotulo: "Telefone", valor: paciente.telefone },
                      { icone: "mail", rotulo: "E-mail", valor: paciente.email },
                      { icone: "pin", rotulo: "Endereço", valor: paciente.endereco },
                    ].map(item => <div key={item.icone} className="pfp-stat">
                      <div className="pfp-stat-label"><Icon name={item.icone} size={17}/>{item.rotulo}</div>
                      <div className="pfp-stat-value">{item.valor || "Não informado"}</div>
                    </div>)}
                  </div>

                  <div style={{ marginTop: 20 }}>
                    <button
                      type="button"
                      className="pfp-secondary"
                      onClick={gerarProntuarioPDF}
                    >
                      <Icon name="file" size={17} />
                      Visualizar prontuário em PDF
                    </button>
                  </div>
                </section>
              )}

              {/* AVALIAÇÃO */}
              {aba === "clinico" && (
                <section className="pfp-panel">
                  <h2 className="pfp-section-title">Avaliação clínica</h2>

                  <p className="pfp-section-subtitle">
                    Dados e condições clínicas registrados para este paciente.
                  </p>

                  <div style={{ marginBottom: 20 }}>
                    <button
                      type="button"
                      className="pfp-primary"
                      onClick={() => {
                        if (paciente.avaliacaoInicialConcluida) {
                          setMostrarAvisoAvaliacao(true);
                        } else {
                          navigate(
                            `/agendar?clienteId=${paciente.id}&tipo=completo&origem=prontuario`,
                          );
                        }
                      }}
                    >
                      <Icon name="clipboard" size={18} />
                      Abrir avaliação inicial
                    </button>
                  </div>

                  <div className="pfp-grid">
                    {[
                      ["Nascimento", paciente.nascimento],
                      ["Peso", paciente.peso ? `${paciente.peso} kg` : ""],
                      [
                        "Altura",
                        paciente.altura ? `${paciente.altura} cm` : "",
                      ],
                      ["Gênero", paciente.genero],
                    ].map(([titulo, valor]) => (
                      <div className="pfp-stat" key={titulo}>
                        <div className="pfp-stat-label">{titulo}</div>

                        <div className="pfp-stat-value">
                          {valor || "Não informado"}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pfp-divider" />

                  {[
                    ["Comorbidades", paciente.comorbidades],
                    ["Condições musculoesqueléticas", paciente.doencasExtras],
                    ["Condições neurológicas", paciente.doencasNeurologicas],
                  ].map(([titulo, valores]) => (
                    <div className="pfp-record" key={titulo}>
                      <h3
                        style={{
                          fontSize: 15,
                          fontWeight: 700,
                        }}
                      >
                        {titulo}
                      </h3>

                      {Array.isArray(valores) && valores.length ? (
                        <div>
                          {valores.map((valor) => (
                            <span className="pfp-chip" key={valor}>
                              {valor}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="pfp-muted">Nenhuma registrada.</p>
                      )}

                      {titulo === "Condições neurológicas" &&
                        paciente.sindromeDescricao && (
                          <p>
                            <strong>Síndrome:</strong>{" "}
                            {paciente.sindromeDescricao}
                          </p>
                        )}
                    </div>
                  ))}

                  <div className="pfp-record">
                    <h3 style={{ fontSize: 15 }}>Medicamentos</h3>

                    <p>{paciente.remedios || "Nenhum registrado."}</p>
                  </div>

                  <div className="pfp-record">
                    <h3 style={{ fontSize: 15 }}>Outros diagnósticos</h3>

                    <p>
                      {paciente.outrosDiagnosticos ||
                        "Nenhum diagnóstico adicional registrado."}
                    </p>
                  </div>

                  {paciente.anotacoesPaciente && (
                    <div className="pfp-record">
                      <h3 style={{ fontSize: 15 }}>Histórico geral</h3>

                      <p>{paciente.anotacoesPaciente}</p>
                    </div>
                  )}
                </section>
              )}

              {/* CONSULTAS */}
              {aba === "consultas" && (
                <section className="pfp-panel">
                  <h2 className="pfp-section-title">Histórico de consultas</h2>

                  <p className="pfp-section-subtitle">
                    Consulte os atendimentos realizados.
                  </p>

                  {incluirAvaliacaoInicialPF && (
                    <button
                      type="button"
                      className="pfp-record pfp-record-button"
                      onClick={() =>
                        setConsultaSelecionada({
                          ...avaliacaoInicial,
                          id: "avaliacao-inicial",
                          numero: "01",
                          dataISO: paciente.avaliacaoInicialData || "",
                          tipo: "avaliacao-inicial",
                        })
                      }
                    >
                      <strong>Consulta 01 — Avaliação Inicial</strong>

                      <div className="pfp-muted" style={{ marginTop: 5 }}>
                        {formatarDataHoraBR(paciente.avaliacaoInicialData)}
                      </div>
                    </button>
                  )}

                  {!consultas.length ? (
                    incluirAvaliacaoInicialPF ? null : <p className="pfp-muted">Nenhuma consulta registrada.</p>
                  ) : (
                    [...consultas].reverse().map((consulta, index) => (
                      <button
                        key={consulta.id || index}
                        type="button"
                        className="pfp-record pfp-record-button"
                        onClick={() => setConsultaSelecionada(consulta)}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 12,
                          }}
                        >
                          <div>
                            <strong>
                              Consulta{" "}
                              {consulta.numero || consultas.length - index}{consultaArquivadaPF(paciente,consulta.id) && " — Arquivada"}
                            </strong>

                            <div
                              className="pfp-muted"
                              style={{
                                fontSize: 12,
                                marginTop: 5,
                              }}
                            >
                              {formatarDataBR(consulta.dataISO)}{" "}
                              {consulta.hora || ""}
                            </div>
                          </div>

                          <span
                            style={{
                              color: "var(--pf-turquoise)",
                              fontSize: 13,
                            }}
                          >
                            Visualizar →
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </section>
              )}

              {/* EVOLUÇÃO */}
              {aba === "evolucao" && (
                <section className="pfp-panel">
                  <h2 className="pfp-section-title">Evolução clínica</h2>

                  <p className="pfp-section-subtitle">
                    Histórico da evolução registrada nas consultas do paciente.
                  </p>

                  {!evolucoesPF.some((consulta) => consulta.evolucao?.trim()) ? (
                    <p className="pfp-muted">
                      Nenhuma evolução clínica registrada.
                    </p>
                  ) : (
                    [...evolucoesPF].reverse().map((consulta, index) =>
                      consulta.evolucao?.trim() ? (
                        <div className="pfp-record" key={consulta.id || index}>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: 12,
                              marginBottom: 10,
                            }}
                          >
                            <strong>
                              Consulta{" "}
                              {consulta.numero || consultas.length - index}{consultaArquivadaPF(paciente,consulta.id) && " — Arquivada"}
                            </strong>

                            <small className="pfp-muted">
                              {formatarDataBR(consulta.dataISO)}{" "}
                              {consulta.hora || ""}
                            </small>
                          </div>

                          <p style={{ marginBottom: 0 }}>{consulta.evolucao}</p>
                        </div>
                      ) : null,
                    )
                  )}
                </section>
              )}

              {/* FOTOS */}
              {aba === "fotos" && (
                <section className="pfp-panel">
                  <h2 className="pfp-section-title">Fotos clínicas</h2>

                  <p className="pfp-section-subtitle">
                    Fotografias vinculadas aos atendimentos deste paciente.
                  </p>

                  <button type="button" className="pfp-secondary mb-2" disabled={buscandoFotosPF} onClick={()=>setVersaoFotosPF(v=>v+1)}>Atualizar fotos</button>
                  {buscandoFotosPF && <CarregamentoPF texto="Carregando fotografias clínicas" detalhe="Consultando e autorizando os arquivos."/>}
                  {!buscandoFotosPF && erroFotosCloud && (
                    <p className="text-danger" role="alert">{erroFotosCloud}</p>
                  )}
                {!buscandoFotosPF && !erroFotosCloud && !fotosClinicas.length ? (
                    <p className="pfp-muted">
                      Nenhuma fotografia clínica registrada.
                    </p>
                  ) : fotosClinicas.length ? (
                    <div className="pfp-photo-grid">
                      {fotosClinicas.map((foto) => (
                        <div
                          className="pfp-record"
                          key={foto.id}
                          style={{ marginBottom: 0 }}
                        >
                          {foto.url ? (
                            <a href={foto.url} target="_blank" rel="noreferrer">
                              <FotoCarregandoPF className="pfp-clinical-photo" src={foto.url} alt={`Foto da consulta ${foto.consulta}`}/>
                            </a>
                          ) : (
                            <p className="pfp-muted">
                              Foto sem endereço disponível.
                            </p>
                          )}

                          <div
                            className="pfp-muted"
                            style={{
                              fontSize: 12,
                              marginTop: 10,
                            }}
                          >
                            <strong>{foto.consulta}</strong>
                            {foto.tipoExame && <div>{foto.tipoExame}</div>}
                            <div>{formatarDataBR(foto.data)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
               ) : null}
                </section>
              )}

              {/* EXAMES E LAUDOS — exibidos no menu clínico "Exames" */}
              {aba === "exames" && (
                <section className="pfp-panel">
                  <h2 className="pfp-section-title">Exames do paciente</h2>
                  <p className="pfp-section-subtitle">
                    Consulte, acrescente ou elimine exames e laudos deste paciente.
                  </p>
                  {paciente && <ExamesPacienteCloud key={paciente.id} pacienteId={paciente.id} />}
                </section>
              )}

              {/* DOCUMENTOS */}
              {aba === "documentos" && (
                <section className="pfp-panel">
                  <h2 className="pfp-section-title">Documentos do paciente</h2>

                  <p className="pfp-section-subtitle">
                    Consulte e gere documentos relacionados ao atendimento.
                  </p>

                  <div className="pfp-document-grid">
                    <div className="pfp-document">
                      <Icon name="file" size={25} />

                      <h3>Relatório clínico</h3>

                      <p>Resumo da avaliação e da evolução do paciente.</p>

                      <button type="button" disabled={ocupadoDocPF || !perfilProntoPF} onClick={gerarRelatorioClinicoPDF}>
                        Gerar relatório
                      </button>
                    </div>

                    <div className="pfp-document">
                      <Icon name="clipboard" size={25} />

                      <h3>Atestado</h3>

                      <p>Documento referente ao atendimento realizado.</p>

                      <button
                        type="button"
                        disabled={ocupadoDocPF || !perfilProntoPF} onClick={() => { editarDocPF({destinatario:""}); setMostrarAtestado(true); }}
                      >
                        Gerar atestado
                      </button>
                    </div>

                    <div className="pfp-document">
                      <Icon name="file" size={25} />

                      <h3>Receita</h3>

                      <p>Espaço para documentos de prescrição autorizados.</p>

                      <button type="button" disabled={ocupadoDocPF} onClick={()=>editarDocPF({receita:true})}>
                        Gerar receita
                      </button>
                    </div>
                  </div>


                  <details className="pfp-record" style={{marginTop: 16}}>
                    <summary style={{cursor:"pointer",fontWeight:700}}>Dados profissionais para documentos</summary>
                    <p className="pfp-muted mt-2">Configuração única desta conta, utilizada nos novos PDFs de todos os pacientes. O registro informado não é uma validação de habilitação profissional.</p>
                    {!perfilAtualPF ? <p role="status">{perfilDocPF.erro || "Carregando dados profissionais..."} {perfilDocPF.erro && <button type="button" className="pfp-secondary" onClick={() => setVersaoPerfilPF(v=>v+1)}>Tentar novamente</button>}</p> : <>
                      <div className="row g-2">
                        {camposPerfilPF.map(([rotulo,chave,max]) => <label key={chave} className="col-md-6 form-label">{rotulo}<input className="form-control" maxLength={max} disabled={salvandoPerfilPF || ocupadoDocPF} value={perfilAtualPF[chave] || ""} onChange={e => setPerfilDocPF(prev=>({...prev, dados:{...prev.dados,[chave]:e.target.value}, erro:"",aviso:""}))}/></label>)}
                      </div>
                      <button type="button" className="pfp-primary mt-2" disabled={salvandoPerfilPF || ocupadoDocPF || !perfilAtualPF.nome.trim() || !perfilAtualPF.registro.trim()} onClick={gravarPerfilPF}>{salvandoPerfilPF ? "Salvando..." : "Salvar dados profissionais"}</button>
                      {perfilDocPF.erro && <p className="text-danger" role="alert">{perfilDocPF.erro}</p>}
                      {perfilDocPF.aviso && <p className="text-success" role="status">{perfilDocPF.aviso}</p>}
                    </>}
                  </details>
                  {!perfilProntoPF && <p className="pfp-muted" role="status">Preencha e salve os dados profissionais acima para gerar documentos.</p>}
                  {editorAtualPF.receita && <div className="pfp-record mt-3">
                    <h3>Nova receita — rascunho</h3>
                    <label className="form-label w-100">Texto da receita<textarea className="form-control" rows={5} maxLength={12000} disabled={ocupadoDocPF} value={editorAtualPF.texto} onChange={e=>editarDocPF({texto:e.target.value})}/></label>
                    <div className="d-flex gap-2 flex-wrap">
                      <button type="button" className="pfp-primary" disabled={ocupadoDocPF || !perfilProntoPF || !editorAtualPF.texto.trim()} onClick={gerarReceitaPDF}>Gerar e salvar PDF</button>
                      <button type="button" className="pfp-secondary" disabled={ocupadoDocPF} onClick={()=>editarDocPF({receita:false})}>Fechar</button>
                    </div>
                  </div>}

                  <div className="pfp-divider" />
                  <h3 className="pfp-section-title" style={{fontSize: 20}}>Histórico de documentos</h3>
                  <p className="pfp-section-subtitle">Consulte os PDFs originais gerados para este paciente. Rascunhos requerem revisão e assinatura profissional.</p>
                  {operacaoDocPF?.pacienteId === idDocPF && <CarregamentoPF key={operacaoDocPF.texto} texto={operacaoDocPF.texto.replace(/\.+$/, "")} detalhe="Aguarde a conclusão da operação."/>}
                  {mensagemDocPF?.pacienteId === idDocPF && <p role={mensagemDocPF.erro ? "alert" : "status"} className={mensagemDocPF.erro ? "text-danger" : "text-success"}>{mensagemDocPF.texto}</p>}
                  {erroDocPF ? (
                    <div className="pfp-record" role="alert">{erroDocPF} <button type="button" className="pfp-secondary" disabled={ocupadoDocPF} onClick={() => setVersaoDocPF(v => v + 1)}>Tentar novamente</button></div>
                  ) : listaDocPF === null ? (
                    <CarregamentoPF texto="Carregando histórico de documentos"/>
                  ) : listaDocPF.length === 0 ? (
                    <p className="pfp-muted">Nenhum documento registrado.</p>
                  ) : listaDocPF.map(item => (
                    <div className="pfp-record" key={item.id}>
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                        <div style={{minWidth: 0}}>
                          <strong>{item.tipo}</strong>
                          <div className="pfp-muted">Gerado em {dataDocPF(item.criadoEm)}</div>
                          <div className="pfp-muted" style={{overflowWrap: "anywhere"}}>Conta responsável: {item.autor}</div>
                          <div className={item.status === "cancelado" ? "text-danger" : "pfp-muted"}>{item.status === "cancelado" ? "Cancelado" : "Rascunho"}</div>
                        </div>
                        <div className="d-flex flex-wrap gap-2">
                          <button type="button" className="pfp-secondary" disabled={ocupadoDocPF} onClick={() => consultarDocPF(item)}>Visualizar PDF</button>
                          {item.status !== "cancelado" && <button type="button" className="btn btn-outline-danger" disabled={ocupadoDocPF} onClick={() => cancelarDocPF(item)}>Cancelar documento</button>}
                        </div>
                      </div>
                      {item.status === "cancelado" && <div className="pfp-muted mt-2" style={{overflowWrap: "anywhere"}}>Cancelado em {dataDocPF(item.canceladoEm)} por {item.canceladoPor}. Motivo: {item.motivoCancelamento}</div>}
                    </div>
                  ))}

                  {historicoLegadoPF.length > 0 && <div className="mt-3">
                    <h3 className="pfp-section-title" style={{fontSize:18}}>Registros anteriores</h3>
                    <p className="pfp-muted">Textos guardados pela versão antiga. O PDF original não está disponível nesta lista.</p>
                    {historicoLegadoPF.map((item,i)=><details key={`${item.tipo}-${item.id || i}`} className="pfp-record">
                      <summary style={{cursor:"pointer"}}>{item.tipo} · {dataDocPF(item.createdAt)}</summary>
                      {item.para && <p>Destinatário: {item.para}</p>}
                      <p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{item.texto || "Sem texto registrado."}</p>
                    </details>)}
                  </div>}
                </section>
              )}
            </main>
          </div>

          {/* AVISO DE AVALIAÇÃO INICIAL */}
          {mostrarAvisoAvaliacao && paciente && (
            <div
              className="pfp-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Avaliação inicial já realizada"
              onClick={() => setMostrarAvisoAvaliacao(false)}
            >
              <div
                className="pfp-modal-content"
                onClick={(e) => e.stopPropagation()}
              >
                <h3>📋 Avaliação inicial já realizada</h3>

                <p>
                  Este paciente já possui uma avaliação inicial registrada. Você
                  pode consultar ou atualizar as informações existentes.
                </p>

                <p>
                  Para registrar um novo atendimento, selecione{" "}
                  <strong>Nova consulta</strong>.
                </p>

                <div className="d-flex gap-2 flex-wrap mt-3">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setMostrarAvisoAvaliacao(false);
                      navigate(
                        `/agendar?clienteId=${paciente.id}&tipo=completo&origem=prontuario`,
                      );
                    }}
                  >
                    Visualizar / editar avaliação
                  </button>

                  <button
                    type="button"
                    className="btn btn-outline-primary"
                    onClick={() => {
                      setMostrarAvisoAvaliacao(false);
                      navigate(`/consulta?clienteId=${paciente.id}`);
                    }}
                  >
                    Nova consulta
                  </button>

                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setMostrarAvisoAvaliacao(false)}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODAL DE CONSULTA */}
          {consultaSelecionada && (
            <div
              className="pfp-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Detalhes da consulta"
              onClick={() => setConsultaSelecionada(null)}
            >
              <div
                className="pfp-modal-box"
                onClick={(event) => event.stopPropagation()}
              >
                <h3>Consulta {consultaSelecionada.numero || ""}{consultaArquivadaPF(paciente,consultaSelecionada.id) && " — Arquivada"}</h3>

                <p className="pfp-muted">
                  {consultaSelecionada.dataISO || "-"}{" "}
                  {consultaSelecionada.hora || ""}
                </p>

                {[
                  ["Queixa principal", consultaSelecionada.queixa],
                  ["Avaliação", consultaSelecionada.avaliacao],
                  [
                    "Procedimentos realizados",
                    consultaSelecionada.procedimentos,
                  ],
                  ["Evolução", consultaSelecionada.evolucao],
                  ["Conduta / Plano", consultaSelecionada.conduta],
                ].map(([titulo, valor]) => (
                  <div key={titulo}>
                    <h4>{titulo}</h4>
                    <p>{valor || "Não informado"}</p>
                  </div>
                ))}

                <div className="pfp-modal-actions">
                  {!consultaInicialPF(consultaSelecionada) && consultaSelecionada.id && <AcaoArquivoClinicoPF key={`${paciente.id}:${consultaSelecionada.id}`} pacienteId={paciente.id} alvo="consultas" ids={[consultaSelecionada.id]} arquivado={consultaArquivadaPF(paciente,consultaSelecionada.id)} disabled={pacienteArquivadoPF(paciente)} className="pfp-secondary" onConcluido={()=>setConsultaSelecionada(null)}/>}
                  <button
                    type="button"
                    className="pfp-secondary"
                    onClick={() => gerarConsultaPDF(consultaSelecionada)}
                  >
                    Imprimir consulta
                  </button>

                  <button
                    type="button"
                    className="pfp-primary"
                    onClick={() => setConsultaSelecionada(null)}
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODAL DO ATESTADO */}
          {mostrarAtestado && (
            <div
              className="pfp-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Novo atestado"
              onClick={() => setMostrarAtestado(false)}
            >
              <div
                className="pfp-modal-box"
                onClick={(event) => event.stopPropagation()}
              >
                <h3>Novo atestado</h3>
                {operacaoDocPF?.pacienteId === idDocPF && <CarregamentoPF texto="Preparando e salvando documento"/>}

                <p className="pfp-muted">Paciente: {paciente.nome}</p>

                <label htmlFor="pfp-data-atestado">Data do atendimento</label>

                <input
                  id="pfp-data-atestado"
                  type="date"
                  value={dataAtestado}
                  onChange={(event) => setDataAtestado(event.target.value)}
                />

                <label htmlFor="pfp-tipo-atestado">Tipo de documento</label>

                <select
                  id="pfp-tipo-atestado"
                  value={tipoAtestado}
                  onChange={(event) => setTipoAtestado(event.target.value)}
                >
                  <option value="comparecimento">
                    Declaração de comparecimento
                  </option>

                  <option value="afastamento">Atestado de afastamento</option>
                </select>

                <label htmlFor="pfp-destinatario-atestado">Destinatário (opcional)</label>
                <input id="pfp-destinatario-atestado" maxLength={200} disabled={ocupadoDocPF} value={editorAtualPF.destinatario} onChange={e=>editarDocPF({destinatario:e.target.value})}/>
                <label htmlFor="pfp-observacoes-atestado">Observações</label>

                <textarea
                  id="pfp-observacoes-atestado"
                  rows={3}
                  placeholder="Informações que serão incluídas no documento..."
                  value={observacoesAtestado}
                  onChange={(event) =>
                    setObservacoesAtestado(event.target.value)
                  }
                />

                <div className="pfp-modal-actions">
                  <button
                    type="button"
                    className="pfp-secondary"
                    onClick={() => setMostrarAtestado(false)}
                  >
                    Cancelar
                  </button>

                  <button
                    type="button"
                    className="pfp-primary"
                    disabled={!dataAtestado || ocupadoDocPF || !perfilProntoPF}
                    onClick={gerarAtestadoPDF}
                  >
                    Gerar PDF
                  </button>
                  {operacaoDocPF?.pacienteId === idDocPF && <small role="status">{operacaoDocPF.texto}</small>}
                  {mensagemDocPF?.pacienteId === idDocPF && mensagemDocPF.erro && <small role="alert" className="text-danger">{mensagemDocPF.texto}</small>}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
