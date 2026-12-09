import { lerContaPF, gravarContaPF } from "../authentication/escopoConta.js";
import { auth as authContaPF } from "../services/firebase.js";
import { conflitoAgendamentoPF, mensagemConflitoPF } from "../services/compromissosHorario.js";
// PF_CONFLITOS_AGENDA_V1
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { jsPDF } from "jspdf";
import { useApp } from "../context/AppContext.jsx";
import { salvarExame } from "../services/exames.js";
import AnexosAtendimento from "./AnexosAtendimento.jsx";



// =====================================================
// FUNÇÕES AUXILIARES
// =====================================================

function calcIdade(yyyy_mm_dd) {
  if (!yyyy_mm_dd) return "";

  const [y, m, d] = yyyy_mm_dd.split("-").map(Number);
  const nasc = new Date(y, (m || 1) - 1, d || 1);
  const hoje = new Date();

  let idade = hoje.getFullYear() - nasc.getFullYear();

  const antes =
    hoje.getMonth() < nasc.getMonth() ||
    (hoje.getMonth() === nasc.getMonth() && hoje.getDate() < nasc.getDate());

  if (antes) idade--;

  return idade >= 0 ? idade : "";
}
function formatarNascimentoBR(valor) {
  if (!valor) return "";

  const partes = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!partes) return String(valor);

  return `${partes[3]}/${partes[2]}/${partes[1]}`;
}

function converterNascimentoISO(texto) {
  if (!texto.trim()) return "";

  const partes = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);

  if (!partes) return null;

  const [, dia, mes, ano] = partes;
  if (Number(ano) < 1) return null;

  const iso = `${ano}-${mes}-${dia}`;
  const data = new Date(`${iso}T12:00:00Z`);

  if (
    Number.isNaN(data.getTime()) ||
    data.getUTCDate() !== Number(dia) ||
    data.getUTCMonth() + 1 !== Number(mes) ||
    data.getUTCFullYear() !== Number(ano)
  ) {
    return null;
  }

  return iso;
}

// =====================================================
// LISTAS CLÍNICAS
// =====================================================

const DOENCAS_MUSCULOESQUELETICAS = [
  "Artrite",
  "Artrose",
  "Tendinite",
  "Bursite",
  "Hérnia de disco",
  "Lombalgia",
  "Cervicalgia",
  "Escoliose",
  "Osteoporose",
  "Fibromialgia",
];

const OUTRAS_CONDICOES = [
  "Enxaqueca",
  "Sinusite",
  "Refluxo",
  "Hipotireoidismo",
  "Hipertireoidismo",
  "Ansiedade",
  "Depressão",
  "Insônia",
  "Dermatite",
  "Varizes",
];

const DOENCAS_NEUROLOGICAS = [
  "AVC",
  "Parkinson",
  "Esclerose",
  "Traumatismo medular",
  "Traumatismo encefálico",
  "Epilepsia",
  "Síndrome",
];

const AREAS = {
  "Membros inferiores": [
    "Pés",
    "Dedos dos pés",
    "Tornozelos",
    "Panturrilhas",
    "Joelhos",
    "Coxas",
    "Quadris",
  ],
  "Membros superiores": [
    "Mãos",
    "Dedos das mãos",
    "Punhos",
    "Antebraços",
    "Cotovelos",
    "Braços",
    "Ombros",
  ],
  Tronco: [
    "Coluna cervical",
    "Coluna torácica",
    "Coluna lombar",
    "Tórax",
    "Abdome",
    "Sacro/Quadril",
  ],
  "Cabeça / Face": [
    "Crânio",
    "Face",
    "Mandíbula",
    "Olhos",
    "Ouvidos",
    "Nariz",
    "Boca",
  ],
  Neurológico: [
    "Sensibilidade",
    "Força",
    "Equilíbrio",
    "Coordenação",
    "Reflexos",
    "Marcha",
  ],
};

// =====================================================
// ARMAZENAMENTO LOCAL
// =====================================================

// =====================================================
// ESTILOS DA AVALIAÇÃO PREMIUM
// =====================================================

const premiumStyles = `
.pf-premium {
  --bg: #eef6f8;
  --surface: #ffffff;
  --ink: #102a43;
  --muted: #64788b;
  --line: #d8e6eb;
  --soft: #f4f9fa;
  --teal: #0b8d86;
  --accent: #12b7aa;
  --gold: #c9a15a;

  background: var(--bg);
  color: var(--ink);
  min-height: 100vh;
  padding: 26px 18px 60px;
}

.pf-premium.pf-dark {
  --bg: #071b2d;
  --surface: #102b3c;
  --ink: #f0f8fc;
  --muted: #a9c2d0;
  --line: #315363;
  --soft: #0a2333;
  --teal: #087a79;
  --accent: #43d6c8;
  --gold: #e7bb70;
}

.pf-premium * {
  box-sizing: border-box;
}

.pf-premium .pf-shell {
  max-width: 1440px;
  margin: 0 auto;
  min-width: 0;
}

.pf-premium .pf-topbar,
.pf-premium .pf-brand,
.pf-premium .pf-top-actions,
.pf-premium .pf-patientbar {
  display: flex;
  align-items: center;
  gap: 16px;
}

.pf-premium .pf-topbar {
  justify-content: space-between;
  margin-bottom: 20px;
  flex-wrap: wrap;
}

.pf-premium .pf-brand-icon {
  font-size: 32px;
  color: var(--gold);
  border: 2px solid var(--gold);
  border-radius: 10px;
  padding: 3px 10px;
}

.pf-premium h1 {
  font-size: 27px;
  font-weight: 800;
  margin: 0;
  color: var(--ink);
}

.pf-premium .pf-brand p,
.pf-premium .pf-stage-head p {
  color: var(--muted);
  margin: 3px 0 0;
}

.pf-premium .pf-draft {
  background: rgba(18, 183, 170, 0.12);
  color: var(--accent);
  border-radius: 30px;
  padding: 9px 14px;
  font-size: 13px;
  font-weight: 700;
}

.pf-premium .pf-theme {
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: 25px;
  padding: 10px 16px;
  font-weight: 700;
}

.pf-premium .pf-patientbar {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 17px 22px;
  margin-bottom: 18px;
  box-shadow: 0 8px 24px rgba(6, 34, 47, 0.06);
  flex-wrap: wrap;
}

.pf-premium .pf-patient-avatar {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: linear-gradient(135deg, #0a716e, #20b9b1);
  color: white;
  display: grid;
  place-items: center;
  font-size: 25px;
  font-weight: 800;
  flex: none;
}

.pf-premium .pf-patient-identity {
  display: flex;
  flex-direction: column;
  min-width: 140px;
  flex: 1;
}

.pf-premium .pf-patient-identity strong {
  font-size: 18px;
}

.pf-premium .pf-patient-identity span,
.pf-premium .pf-patient-date small {
  color: var(--muted);
  font-size: 13px;
}

.pf-premium .pf-patient-date {
  display: flex;
  flex-direction: column;
  padding-left: 17px;
  border-left: 1px solid var(--line);
}

.pf-premium .pf-type-select {
  border: 1px solid var(--line);
  background: var(--soft);
  color: var(--ink);
  border-radius: 24px;
  padding: 10px 12px;
  max-width: 190px;
}

.pf-premium .pf-steps {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 7px;
  margin-bottom: 18px;
}

.pf-premium .pf-step-button {
  min-width: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 9px;
  padding: 13px 8px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  color: var(--muted);
  cursor: pointer;
}

.pf-premium .pf-step-button span {
  flex: none;
  width: 27px;
  height: 27px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--soft);
  border: 1px solid var(--line);
  color: var(--ink);
  font-weight: 800;
}

.pf-premium .pf-step-button b {
  font-size: 13px;
  font-weight: 700;
}

.pf-premium .pf-step-button.active {
  background: linear-gradient(110deg, #0b6e72, #079e95);
  color: white;
  border-color: #0b8e87;
}

.pf-premium .pf-step-button.active span {
  color: #0a716e;
  background: white;
}

.pf-premium .pf-step-button.done {
  color: var(--teal);
  background: rgba(18, 183, 170, 0.1);
}

.pf-premium .pf-workspace {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 16px 22px 24px;
  box-shadow: 0 15px 38px rgba(7, 40, 55, 0.06);
  min-width: 0;
}

.pf-premium .pf-stage-head {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 18px;
  margin-bottom: 20px;
  border-radius: 14px;
  background: linear-gradient(105deg, #0a686e, #13b0a5);
  color: white;
}

.pf-premium .pf-stage-head h2 {
  margin: 0;
  color: white;
  font-size: 22px;
  font-weight: 800;
}

.pf-premium .pf-stage-head p {
  color: #d6f6f3;
}

.pf-premium .pf-stage-icon {
  background: rgba(255, 255, 255, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 12px;
  min-width: 55px;
  height: 55px;
  display: grid;
  place-items: center;
  font-size: 29px;
}

.pf-premium .pf-form {
  margin: 0;
}

.pf-premium .form-control,
.pf-premium .form-select {
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: 10px;
  min-height: 43px;
  max-width: 100%;
}


/* PLACEHOLDERS NO MODO CLARO */
.pf-premium .form-control::placeholder,
.pf-premium textarea::placeholder,
.pf-premium input::placeholder {
  color: #718096;
  opacity: 1;
}

/* PLACEHOLDERS NO MODO ESCURO */
.pf-premium.pf-dark .form-control::placeholder,
.pf-premium.pf-dark textarea::placeholder,
.pf-premium.pf-dark input::placeholder {
  color: #c4d5df !important;
  opacity: 1;
}

/* CAMPOS DESABILITADOS NO MODO ESCURO */
.pf-premium.pf-dark .form-control:disabled,
.pf-premium.pf-dark .form-select:disabled {
  background-color: #1b3949;
  color: #c4d5df;
  opacity: 1;
}

/* OPÇÕES DOS SELECTS NO MODO ESCURO */
.pf-premium.pf-dark .form-select option {
  background-color: #102b3c;
  color: #f0f8fc;
}


.pf-premium textarea.form-control {
  min-height: 95px;
}

.pf-premium .form-label,
.pf-premium .form-check-label {
  color: var(--ink);
}

.pf-premium .form-label {
  font-weight: 700;
  font-size: 14px;
}

.pf-premium .text-muted {
  color: var(--muted) !important;
}

.pf-premium .proflex-section-header {
  background: var(--soft);
  border-left: 4px solid var(--gold);
  color: var(--ink);
  border-radius: 10px;
}

.pf-premium .proflex-section-header h5 {
  font-weight: 800;
}

.pf-premium .proflex-clinical-option {
  margin: 0 !important;
  display: inline-flex !important;
  align-items: center;
  gap: 9px !important;
  padding: 9px 12px !important;
  border: 1px solid var(--line) !important;
  background: var(--soft);
  color: var(--ink);
  border-radius: 9px !important;
  max-width: 100%;
}

.pf-premium .proflex-clinical-option .form-check-input {
  position: static !important;
  float: none !important;
  margin: 0 !important;
  flex: none;
}

.pf-premium .proflex-clinical-option:has(input:checked) {
  background: rgba(18, 183, 170, 0.14);
  border-color: var(--accent) !important;
}

.pf-premium .pf-wizard-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 25px;
  padding: 18px 0 0;
  border-top: 1px solid var(--line);
}

.pf-premium .pf-save-note {
  color: var(--muted);
  font-size: 12px;
  text-align: center;
}

.pf-premium .pf-next {
  background: linear-gradient(105deg, #12b7aa, #087b78);
  color: white;
  font-weight: 800;
  padding: 11px 23px;
  border-radius: 12px;
}

.pf-premium .pf-next:hover {
  color: white;
  filter: brightness(1.06);
}

.pf-premium .pf-wizard-actions {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  margin-left: auto;
}

.pf-premium .pf-wizard-actions > .btn {
  flex: 0 1 auto;
  min-width: 165px;
}

@media (max-width: 768px) {
  .pf-premium .pf-wizard-actions {
    width: 100%;
    margin-left: 0;
  }
  .pf-premium .pf-wizard-actions > .btn {
    flex: 1 1 140px;
    min-width: 0;
  }
}

.pf-premium .pf-review h3 {
  color: var(--ink);
  font-size: 20px;
  font-weight: 800;
}

.pf-premium .pf-review p {
  color: var(--muted);
}

.pf-premium .pf-review-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.pf-premium .pf-review-grid > div {
  background: var(--soft);
  border: 1px solid var(--line);
  padding: 15px;
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.pf-premium .pf-review-grid small {
  color: var(--muted);
}

.pf-premium .pf-review-grid strong {
  overflow-wrap: anywhere;
}

.pf-premium .list-group-item,
.pf-premium .card {
  background: var(--surface);
  color: var(--ink);
  border-color: var(--line);
}

.pf-premium .proflex-history-toolbar {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.pf-premium .proflex-history-actions {
  display: flex;
  gap: 9px;
  flex-wrap: wrap;
}

@media (max-width: 760px) {
  .pf-premium {
    padding: 12px 8px 40px;
  }

  .pf-premium .pf-workspace {
    padding: 12px;
  }

  .pf-premium .pf-topbar {
    align-items: flex-start;
  }

  .pf-premium h1 {
    font-size: 22px;
  }

  .pf-premium .pf-draft {
    display: none;
  }

  .pf-premium .pf-patientbar {
    padding: 12px;
    gap: 10px;
  }

  .pf-premium .pf-patient-date {
    padding-left: 0;
    border: 0;
  }

  .pf-premium .pf-steps {
    gap: 4px;
  }

  .pf-premium .pf-step-button {
    padding: 9px 3px;
  }

  .pf-premium .pf-step-button b {
    display: none;
  }

  .pf-premium .pf-stage-head {
    padding: 12px;
    gap: 10px;
  }

  .pf-premium .pf-stage-head h2 {
    font-size: 17px;
  }

  .pf-premium .pf-stage-icon {
    min-width: 42px;
    height: 42px;
    font-size: 23px;
  }

  .pf-premium .pf-review-grid {
    grid-template-columns: 1fr;
  }

  .pf-premium .pf-save-note {
    display: none;
  }

  .pf-premium .pf-wizard-footer .btn {
    flex: 1;
  }

  .pf-premium .proflex-history-actions {
    width: 100%;
  }

  .pf-premium .proflex-history-actions .btn {
    flex: 1 1 140px;
  }
}
`;

// =====================================================
// CABEÇALHO DAS SEÇÕES
// =====================================================

function SectionHeader({ number, title, subtitle }) {
  return (
    <div className="col-12 mt-4 mb-2 p-3 proflex-section-header">
      <h5 className="mb-1">
        {number}. {title}
      </h5>

      {subtitle && <small style={{ opacity: 0.9 }}>{subtitle}</small>}
    </div>
  );
}

// =====================================================
// COMPONENTE PRINCIPAL
// =====================================================

const TextoLongo = ({ titulo, valor, alterar, placeholder = "" }) => (
  <div className="col-12">
    <label className="form-label">{titulo}</label>

    <textarea
      className="form-control"
      rows={4}
      value={valor}
      onChange={(e) => alterar(e.target.value)}
      placeholder={placeholder}
    />
  </div>
);




const CampoEstavel = ({
  titulo,
  valor,
  alterar,
  tipoCampo = "text",
  obrigatorio = false,
  placeholder = "",
}) => (
  <div className="col-md-6">
    <label className="form-label">{titulo}</label>

    <input
      className="form-control"
      type={tipoCampo}
      value={valor}
      onChange={(e) => alterar(e.target.value)}
      required={obrigatorio}
      placeholder={placeholder}
    />
  </div>
);

const GrupoOpcoesEstavel = ({ titulo, opcoes, selecionadas, alterar }) => (
  <div className="col-12">
    <label className="form-label d-block">{titulo}</label>

    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 8,
      }}
    >
      {opcoes.map((opcao) => (
        <label key={opcao} className="proflex-clinical-option">
          <input
            type="checkbox"
            className="form-check-input"
            checked={selecionadas.includes(opcao)}
            onChange={() => alterar(opcao)}
          />

          <span>{opcao}</span>
        </label>
      ))}
    </div>
  </div>
);


export default function NovoAgendamento() {
  const [etapa, setEtapa] = useState(1);
  const [painelRevisao, setPainelRevisao] = useState(null);



  const [anexosClinicos, setAnexosClinicos] = useState([]);
  const envioAvaliacaoRef = useRef(null);
  const bloqueioAvaliacaoRef = useRef(false);
  const [avisoAnexosAqui, setAvisoAnexosAqui] = useState(null);
  const [progressoAnexosAqui, setProgressoAnexosAqui] = useState(null);

  const [tema, setTema] = useState(() => {
    try {
      return localStorage.getItem("proflex-tema") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });

  // Escuta as alterações realizadas pelo botão
  // Dark/Light do PageHeader.jsx.
  useEffect(() => {
    const atualizarTema = (evento) => {
      const novoTema = evento.detail?.tema;

      if (novoTema === "dark" || novoTema === "light") {
        setTema(novoTema);
      }
    };

    window.addEventListener("proflex-theme-change", atualizarTema);

    return () => {
      window.removeEventListener(
        "proflex-theme-change",

        atualizarTema,
      );
    };
  }, []);

  const etapas = [
    "Dados pessoais",
    "Informações clínicas",
    "Avaliação",
    "Atendimento",
    "Revisão",
  ];

  const irEtapa = (n) => {
    setPainelRevisao(null);
    setEtapa(Math.max(1, Math.min(5, n)));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const [params] = useSearchParams();
  const navigate = useNavigate();

  const {
    clients,
    getClient,
    addClient,
    updateClient,
    addAppointment,
    validarDisponibilidadeAgendamento,
    updateAppointment,
    appointments,
    setAppointments,
    professionals,
    tipoPerfil,
    perfilUsuario,
    contaUid,
    addConsulta,
    updateConsulta,
    deleteConsultas,
    deleteClient,
    gerarRelatorioPDF,
    COMORBIDADES,
  } = useApp();

  // Parâmetros recebidos pela URL
  const clienteIdParam = params.get("clienteId") || "";

  const dataInicial =
    params.get("data") || new Date().toISOString().split("T")[0];

  const horaInicial = params.get("hora") || "09:00";
  const tipoQuery = params.get("tipo");

  const editandoPeloProntuario = params.get("origem") === "prontuario";

  const clienteExistente = clienteIdParam ? getClient(clienteIdParam) : null;

  // Estados iniciais do formulário
  const [tipo, setTipo] = useState(
    tipoQuery || (clienteExistente ? "completo" : "rapido"),
  );

  const [data, setData] = useState(dataInicial);
  const [hora, setHora] = useState(horaInicial);
  const [salvandoAgendamento, setSalvandoAgendamento] = useState(false);
  // PF_PROGRESSO_SALVAMENTO_V1: progresso observavel, sem percentagem ficticia.
  const [etapaSalvarPF, setEtapaSalvarPF] = useState("Preparando salvamento");
  const [segundosSalvarPF, setSegundosSalvarPF] = useState(0);
  const dialogSalvarPF = useRef(null);
  const medicaoSalvarPF = useRef(null);
  function marcarSalvarPF(etapa) {
    const agora = performance.now();
    const anterior = medicaoSalvarPF.current;
    if (anterior && import.meta.env.DEV) {
      console.info("[PROFLEX-SALVAMENTO]", anterior.etapa, Math.round(agora - anterior.inicio) + " ms");
    }
    medicaoSalvarPF.current = { etapa, inicio: agora };
    setEtapaSalvarPF(etapa);
  }
  function finalizarMedicaoPF() {
    const anterior = medicaoSalvarPF.current;
    if (anterior && import.meta.env.DEV) {
      console.info("[PROFLEX-SALVAMENTO]", anterior.etapa, Math.round(performance.now() - anterior.inicio) + " ms");
    }
    medicaoSalvarPF.current = null;
  }
  useEffect(() => {
    if (!salvandoAgendamento) return;
    const dialog = dialogSalvarPF.current;
    if (dialog && !dialog.open) dialog.showModal();
    const inicio = performance.now();
    setSegundosSalvarPF(0);
    const timer = window.setInterval(() => setSegundosSalvarPF(Math.floor((performance.now() - inicio) / 1000)), 1000);
    const proteger = evento => { evento.preventDefault(); evento.returnValue = ""; };
    window.addEventListener("beforeunload", proteger);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("beforeunload", proteger);
      if (dialog?.open) dialog.close();
    };
  }, [salvandoAgendamento]);

  const [horarioPersonalizado, setHorarioPersonalizado] = useState(false);
  const [duracaoPersonalizada, setDuracaoPersonalizada] = useState(false);
  const horariosSugeridos = useMemo(
    () => Array.from({ length: 65 }, (_, i) => {
      const minutos = 360 + i * 15;
      return `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
    }),
    [],
  );

  const [professionalId, setProfessionalId] = useState(
    params.get("professionalId") || "",
  );

  // CONTINUA NA PARTE 2/3

  // =====================================================
  // PROFISSIONAL E HORÁRIO
  // =====================================================

  const [duracao, setDuracao] = useState(60);

  const profissionaisAtivos = useMemo(() => {
    const cadastrados = (professionals || []).filter(
      (profissional) => profissional.ativo !== false,
    );

    if (tipoPerfil !== "autonomo" && tipoPerfil !== "hibrido") {
      return cadastrados;
    }

    const nomeTitular = String(perfilUsuario?.nome || "").trim();
    const uidTitular = String(perfilUsuario?.uid || "").trim();
    if (!nomeTitular || !uidTitular) {
      return tipoPerfil === "autonomo" ? [] : cadastrados;
    }

    // Reutiliza eventual registo do titular já existente; não duplica o nome.
    const titularCadastrado = cadastrados.find(
      (profissional) =>
        String(profissional.uid || "") === uidTitular ||
        String(profissional.nome || "").trim().toLocaleLowerCase("pt-BR") ===
          nomeTitular.toLocaleLowerCase("pt-BR"),
    );
    const titular = titularCadastrado || {
      id: `titular_${uidTitular}`,
      nome: nomeTitular,
      duracaoConsulta: 60,
      ativo: true,
    };
    return tipoPerfil === "autonomo"
      ? [titular]
      : [titular, ...cadastrados.filter((item) => item.id !== titular.id)];
  }, [professionals, tipoPerfil, perfilUsuario?.uid, perfilUsuario?.nome]);

  const profissionalSelecionado = profissionaisAtivos.find(
    (profissional) => String(profissional.id) === String(professionalId),
  );

  useEffect(() => {
    if (tipoPerfil === "autonomo" && profissionaisAtivos.length === 1) {
      const idTitular = String(profissionaisAtivos[0].id);
      if (professionalId !== idTitular) setProfessionalId(idTitular);
    } else if (tipoPerfil === "hibrido" && profissionaisAtivos.length > 0) {
      if (!profissionaisAtivos.some((item) => String(item.id) === String(professionalId))) {
        setProfessionalId(String(profissionaisAtivos[0].id));
      }
    }
  }, [professionalId, profissionaisAtivos, tipoPerfil]);

  useEffect(() => {
    if (profissionalSelecionado) {
      setDuracao(Number(profissionalSelecionado.duracaoConsulta) || 60);
    }
  }, [profissionalSelecionado?.id, profissionalSelecionado?.duracaoConsulta]);

  const validarHorario = () => {
    if (editandoPeloProntuario) return true;

    if (!data || !hora) {
      alert("Informe uma data e um horário válidos.");
      return false;
    }

    const [h, m] = hora.split(":").map(Number);
    const inicioMin = h * 60 + m;
    const duracaoMin = Number(duracao);
    const fimMin = inicioMin + duracaoMin;

    if (!Number.isFinite(inicioMin)) {
      alert("Informe um horário válido.");
      return false;
    }

    if (!Number.isFinite(duracaoMin) || duracaoMin < 5 || duracaoMin > 480) {
      alert("Informe uma duração entre 5 e 480 minutos.");
      return false;
    }

    if (fimMin > 1440) {
      alert("A consulta não pode ultrapassar a meia-noite.");
      return false;
    }

    if (!profissionalSelecionado) {
      alert(
        tipoPerfil === "clinica"
          ? "Selecione um profissional cadastrado na clínica."
          : "Não foi possível identificar o profissional da conta. Verifique o cadastro."
      );
      return false;
    }

    const conflito = conflitoAgendamentoPF(appointments, {
      data, hora, duracaoMin, professionalId: professionalId || null,
      tipo: "rapido", status: "agendado",
    }, params.get("appointmentId"));
    if (conflito) { alert(mensagemConflitoPF(conflito)); return false; }

    return true;
  };

  // =====================================================
  // DADOS PESSOAIS
  // =====================================================

  const [buscaPaciente, setBuscaPaciente] = useState("");
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [temWhatsapp, setTemWhatsapp] = useState(false);
  const [email, setEmail] = useState("");
  const [semEmail, setSemEmail] = useState(false);
  const [endereco, setEndereco] = useState("");
  const [cep, setCep] = useState("");
  const [rua, setRua] = useState("");
  const [numero, setNumero] = useState("");
  const [complemento, setComplemento] = useState("");
  const [bairro, setBairro] = useState("");
  const [cidade, setCidade] = useState("");
  const [estado, setEstado] = useState("");
  const [pais, setPais] = useState("Brasil");
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [mensagemCep, setMensagemCep] = useState("");
  const [mostrarEnderecoCompleto, setMostrarEnderecoCompleto] = useState(false);

  const possuiEnderecoEstruturado = Boolean(
    cep.trim() || rua.trim() || numero.trim() || complemento.trim() ||
    bairro.trim() || cidade.trim() || estado.trim()
  );
  const enderecoCompleto = possuiEnderecoEstruturado
    ? [
        [rua.trim(), numero.trim()].filter(Boolean).join(", "),
        complemento.trim(),
        bairro.trim(),
        [cidade.trim(), estado.trim()].filter(Boolean).join(" - "),
        cep.trim() ? `CEP ${cep.trim()}` : "",
        pais.trim(),
      ].filter(Boolean).join(" · ")
    : endereco.trim();
  const camposEndereco = {
    endereco: enderecoCompleto,
    cep: cep.trim(),
    rua: rua.trim(),
    numero: numero.trim(),
    complemento: complemento.trim(),
    bairro: bairro.trim(),
    cidade: cidade.trim(),
    estado: estado.trim(),
    pais: pais.trim(),
  };

  const consultarCep = async () => {
    const numeros = cep.replace(/\D/g, "");
    if (numeros.length !== 8) {
      setMensagemCep("Informe os 8 números do CEP brasileiro.");
      return;
    }
    setBuscandoCep(true);
    setMensagemCep("");
    try {
      const resposta = await fetch(`https://viacep.com.br/ws/${numeros}/json/`);
      if (!resposta.ok) throw new Error("Consulta indisponível.");
      const dados = await resposta.json();
      if (dados.erro) {
        setMensagemCep("CEP não encontrado. Preencha o endereço manualmente.");
        return;
      }
      // O número e complemento fornecidos pelo paciente são preservados.
      setRua(dados.logradouro || "");
      setBairro(dados.bairro || "");
      setCidade(dados.localidade || "");
      setEstado(dados.uf || "");
      setPais("Brasil");
      setCep(dados.cep || numeros);
      setMensagemCep("CEP encontrado. Confira a rua e informe o número do imóvel.");
    } catch (erro) {
      setMensagemCep("Não foi possível consultar o CEP. O preenchimento manual continua disponível.");
    } finally {
      setBuscandoCep(false);
    }
  };


  const pacientesEncontrados = useMemo(() => {
    const termo = buscaPaciente.trim().toLowerCase();

    if (termo.length < 2) return [];

    return (clients || [])
      .filter((cliente) => {
        const dados = [
          cliente.nome,
          cliente.telefone,
          cliente.email,
          cliente.cpf,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return dados.includes(termo);
      })
      .slice(0, 5);
  }, [buscaPaciente, clients]);

  // =====================================================
  // INFORMAÇÕES CLÍNICAS
  // =====================================================

  const [nascimento, setNascimento] = useState("");
  const [nascimentoTexto, setNascimentoTexto] = useState("");
  const [peso, setPeso] = useState("");
  const [altura, setAltura] = useState("");
  const [genero, setGenero] = useState("");

  const [comorb, setComorb] = useState([]);
  const [doencasExtras, setDoencasExtras] = useState([]);
  const [doencasNeurologicas, setDoencasNeurologicas] = useState([]);

  const [sindromeDescricao, setSindromeDescricao] = useState("");

  const [outrosDiagnosticos, setOutrosDiagnosticos] = useState("");

  const [remedios, setRemedios] = useState("");

  const [anotacoesPaciente, setAnotacoesPaciente] = useState("");

  const [areas, setAreas] = useState(() =>
    Object.fromEntries(
      Object.keys(AREAS).map((grupo) => [grupo, { parts: [], note: "" }]),
    ),
  );

  // =====================================================
  // AVALIAÇÃO E ATENDIMENTO
  // =====================================================

  const [observacoes, setObservacoes] = useState("");

  const [queixaAtual, setQueixaAtual] = useState("");

  const [avaliacaoAtual, setAvaliacaoAtual] = useState("");

  const [procedimentosAtual, setProcedimentosAtual] = useState("");

  const [evolucaoAtual, setEvolucaoAtual] = useState("");

  const [condutaAtual, setCondutaAtual] = useState("");

  const [carimbo, setCarimbo] = useState("");

  // =====================================================
  // DADOS DO PROFISSIONAL
  // =====================================================

  const [prof, setProf] = useState(() =>
    lerContaPF(contaUid, "profissional", {
      nome: "",
      registro: "",
      email: "",
      telefone: "",
      endereco: "",
    }),
  );

  // =====================================================
  // PREENCHIMENTO DE PACIENTE EXISTENTE
  // =====================================================

  useEffect(() => {
    if (clienteExistente) {
      setNome(clienteExistente.nome || "");
      setTelefone(clienteExistente.telefone || "");
      setTemWhatsapp(clienteExistente.temWhatsapp || false);

      setEmail(clienteExistente.email || "");
      setSemEmail(!clienteExistente.email);
      setEndereco(clienteExistente.endereco || "");
      setCep(clienteExistente.cep || "");
      setRua(clienteExistente.rua || "");
      setNumero(clienteExistente.numero || "");
      setComplemento(clienteExistente.complemento || "");
      setBairro(clienteExistente.bairro || "");
      setCidade(clienteExistente.cidade || "");
      setEstado(clienteExistente.estado || "");
      setPais(clienteExistente.pais || "Brasil");
      const nascimentoSalvo = clienteExistente.nascimento || "";

      setNascimento(nascimentoSalvo);
      setNascimentoTexto(formatarNascimentoBR(nascimentoSalvo));

      setPeso(clienteExistente.peso || "");
      setAltura(clienteExistente.altura || "");
      setGenero(clienteExistente.genero || "");

      setComorb(
        Array.isArray(clienteExistente.comorbidades)
          ? clienteExistente.comorbidades
          : [],
      );

      setDoencasExtras(
        Array.isArray(clienteExistente.doencasExtras)
          ? clienteExistente.doencasExtras
          : [],
      );

      setDoencasNeurologicas(
        Array.isArray(clienteExistente.doencasNeurologicas)
          ? clienteExistente.doencasNeurologicas
          : [],
      );

      setSindromeDescricao(clienteExistente.sindromeDescricao || "");

      setOutrosDiagnosticos(clienteExistente.outrosDiagnosticos || "");

      setRemedios(clienteExistente.remedios || "");

      setAnotacoesPaciente(clienteExistente.anotacoesPaciente || "");

      const avaliacaoSalva = clienteExistente.avaliacaoInicial || {};

      setQueixaAtual(avaliacaoSalva.queixa || "");
      setAvaliacaoAtual(avaliacaoSalva.avaliacao || "");
      setProcedimentosAtual(avaliacaoSalva.procedimentos || "");
      setEvolucaoAtual(avaliacaoSalva.evolucao || "");
      setCondutaAtual(avaliacaoSalva.conduta || "");

      if (clienteExistente.areas) {
        setAreas((prev) => {
          const base = { ...prev };

          for (const grupo of Object.keys(AREAS)) {
            base[grupo] = clienteExistente.areas[grupo] || {
              parts: [],
              note: "",
            };
          }

          return base;
        });
      }

      setTipo(tipoQuery || "completo");
    }

    setCarimbo(new Date().toLocaleString("pt-BR"));

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteIdParam]);

  // =====================================================
  // HISTÓRICO DE CONSULTAS
  // =====================================================

  const consultas = useMemo(
    () => clienteExistente?.consultas || [],
    [clienteExistente?.consultas],
  );

  const [sel, setSel] = useState([]);

  const [excluindoConsultas, setExcluindoConsultas] = useState(false);

  const toggleComorb = (valor) => {
    setComorb((prev) =>
      prev.includes(valor)
        ? prev.filter((item) => item !== valor)
        : [...prev, valor],
    );
  };

  const toggleDoenca = (valor) => {
    setDoencasExtras((prev) =>
      prev.includes(valor)
        ? prev.filter((item) => item !== valor)
        : [...prev, valor],
    );
  };

  const toggleNeurologica = (valor) => {
    setDoencasNeurologicas((prev) =>
      prev.includes(valor)
        ? prev.filter((item) => item !== valor)
        : [...prev, valor],
    );
  };

  const toggleAreaPart = (grupo, parte) => {
    setAreas((prev) => {
      const atual = prev[grupo] || {
        parts: [],
        note: "",
      };

      const parts = atual.parts.includes(parte)
        ? atual.parts.filter((item) => item !== parte)
        : [...atual.parts, parte];

      return {
        ...prev,
        [grupo]: {
          ...atual,
          parts,
        },
      };
    });
  };

  const setAreaNote = (grupo, note) => {
    setAreas((prev) => ({
      ...prev,
      [grupo]: {
        ...prev[grupo],
        note,
      },
    }));
  };

  // PF_AVALIACAO_NO_HISTORICO: apresentação apenas, sem gravar consulta duplicada.
  const mostrarAvaliacaoInicialHistoricoPF = Boolean(
    clienteExistente?.avaliacaoInicialConcluida &&
    !consultas.some(c => Number(c.numero) === 1 || c.id === "avaliacao-inicial")
  );
  const avaliacaoHistoricoPF = clienteExistente?.avaliacaoInicial || {};
  const totalHistoricoPF = consultas.length + (mostrarAvaliacaoInicialHistoricoPF ? 1 : 0);

  const selecionarTudo = (marcar) => {
    setSel(marcar ? consultas.map((consulta) => consulta.id) : []);
  };

  const novaConsulta = () => {
    if (!clienteExistente) {
      alert("Salve o paciente antes de registrar uma consulta.");
      return;
    }

    if (!clienteExistente.avaliacaoInicialConcluida) {
      alert(
        "Conclua a avaliação inicial antes de registrar uma nova consulta.",
      );
      return;
    }

    navigate(`/consulta?clienteId=${clienteExistente.id}`);
  };

  const setTextoConsulta = (cid, texto) => {
    if (!clienteExistente) return;

    updateConsulta(clienteExistente.id, cid, { texto });
  };

  const gerarPDFSelecionadas = () => {
    if (!clienteExistente) return;

    const selecionadas = consultas
      .filter((consulta) => sel.includes(consulta.id))
      .sort((a, b) => String(a.numero).localeCompare(String(b.numero)));

    if (!selecionadas.length) {
      alert("Selecione ao menos uma consulta.");
      return;
    }

    gerarRelatorioPDF(clienteExistente, selecionadas);
  };

  const excluirSelecionadas = async () => {
    if (!clienteExistente || excluindoConsultas || sel.length === 0) return;

    setExcluindoConsultas(true);

    try {
      const excluiu = await deleteConsultas(clienteExistente.id, sel);

      if (excluiu === false) return;

      setSel([]);
    } catch (erro) {
      console.error("Erro ao excluir consultas:", erro);
      alert("Não foi possível excluir as consultas. Tente novamente.");
    } finally {
      setExcluindoConsultas(false);
    }
  };

  const idade = calcIdade(nascimento);

  // =====================================================
  // SALVAR CADASTRO / AVALIAÇÃO / AGENDAMENTO
  // =====================================================

  // Agendamento simples: não grava avaliação inicial nem consulta clínica.
  const handleAgendarRapido = async (evento) => {
    evento.preventDefault();
    if (salvandoAgendamento || editandoPeloProntuario) return;

    if (clienteIdParam && !clienteExistente) {
      alert("Aguarde o carregamento dos dados do paciente.");
      return;
    }

    if (!validarHorario()) return;

    const nomeLimpo = nome.trim().replace(/\s+/g, " ");
    const telefoneLimpo = telefone.trim();
    const partesNome = nomeLimpo.split(" ");
    if (!clienteExistente &&
        (partesNome.length < 2 || partesNome.some((parte) => parte.length < 2))) {
      alert("Informe o nome e sobrenome do paciente.");
      return;
    }

    const telefoneNumerico = telefoneLimpo.replace(/\D/g, "");
    if (!clienteExistente &&
        (telefoneNumerico.length < 7 || telefoneNumerico.length > 15 ||
         !/^\+?[\d\s()-]+$/.test(telefoneLimpo))) {
      alert("Informe um telefone válido, com 7 a 15 dígitos.");
      return;
    }

    marcarSalvarPF("Preparando salvamento");
    setSalvandoAgendamento(true);
    let novoPacienteCriado = null;
    try {
      marcarSalvarPF("Verificando disponibilidade do horário");
      await validarDisponibilidadeAgendamento({data, hora, duracaoMin:Number(duracao), professionalId:professionalId || null, tipo:"rapido", status:"agendado"}, params.get("appointmentId"));
      marcarSalvarPF("Salvando cadastro do paciente");
      let cliente = clienteExistente;
      if (!cliente) {
        cliente = await addClient({
          nome: nomeLimpo,
          telefone: telefoneLimpo,
          temWhatsapp,
          email: semEmail ? "" : email.trim(),
          semEmail,
          ...camposEndereco,
          anotacoesPaciente: anotacoesPaciente.trim(),
          avaliacaoInicialConcluida: false,
          avaliacaoInicial: null,
          consultas: [],
          receitas: [],
          atestados: [],
        });
        if (!cliente) return;
        novoPacienteCriado = cliente;
      } else {
        // Só atualiza contactos editados, preservando todos os campos clínicos.
        const contactos = {
          nome: nomeLimpo,
          telefone: telefoneLimpo,
          temWhatsapp,
          email: semEmail ? "" : email.trim(),
          semEmail,
          ...camposEndereco,
          anotacoesPaciente: anotacoesPaciente.trim(),
        };
        const alteracoes = Object.fromEntries(
          Object.entries(contactos).filter(([chave, valor]) =>
            valor !== (cliente[chave] ?? (typeof valor === "boolean" ? false : ""))
          )
        );
        if (Object.keys(alteracoes).length > 0) {
          await updateClient(cliente.id, alteracoes);
          cliente = { ...cliente, ...alteracoes };
        }
      }

      const appointmentId = params.get("appointmentId");
      const agendamentoAnterior = (appointments || []).find(
        (item) => String(item.id) === String(appointmentId)
      );
      marcarSalvarPF("Salvando agendamento na Agenda");
      const dadosAgendamento = {
        data,
        hora,
        clienteId: cliente.id,
        clienteNome: cliente.nome,
        observacoes: agendamentoAnterior?.observacoes || "",
        tipo: agendamentoAnterior?.tipo || "rapido",
        professionalId: professionalId || null,
        profissionalNome: profissionalSelecionado?.nome || "",
        duracaoMin: Number(duracao),
        status: agendamentoAnterior?.status || "agendado",
      };

      if (appointmentId) {
        await updateAppointment(appointmentId, dadosAgendamento);
      } else {
        await addAppointment(dadosAgendamento);
      }

      alert("Agendamento guardado! A avaliação inicial e o histórico de consultas não foram alterados.");
      navigate("/agenda");
    } catch (erro) {
      console.error("Erro ao guardar agendamento:", erro);
      alert(
        erro?.code === "proflex/horario-ocupado" ? erro.message + (novoPacienteCriado ? " O cadastro do paciente já foi criado." : "") : novoPacienteCriado
          ? "O cadastro do paciente foi criado, mas o agendamento não foi guardado. Procure o paciente na Agenda e tente novamente."
          : "Não foi possível guardar o agendamento. Tente novamente."
      );
      if (novoPacienteCriado) navigate("/agenda");
    } finally {
      finalizarMedicaoPF();
      setSalvandoAgendamento(false);
    }
  };

  // Lotes de dois: reduz a espera sem enviar todos os arquivos ao mesmo tempo.
  const enviarAnexosAvaliacao = async (contexto) => {
    const itens = [...anexosClinicos];
    const pendentes = [];
    let enviados = 0;
    let concluidos = 0;
    let primeiraFalha = "";
    let confirmadosPF = 0, falhasPF = 0;
    marcarSalvarPF(itens.length ? "Enviando exames e fotografias" : "Finalizando atendimento");
    setProgressoAnexosAqui({ concluidos, total: itens.length, enviados: 0, falhas: 0 });
    try {
      for (let i = 0; i < itens.length; i += 2) {
        const lote = itens.slice(i, i + 2);
        const resultados = await Promise.allSettled(lote.map(async (item) => {
          try {
          await salvarExame(contexto.pacienteId, {
            arquivo: item.arquivo,
            categoria: item.categoria,
            tipoExame: item.tipoExame.trim() ||
              (item.categoria === "foto_clinica" ? "Fotografia clínica" : "Exame clínico"),
            dataExame: item.dataExame,
            origem: (item.origem || "").trim() || "Avaliação inicial",
            observacoes: "",
            consultaId: contexto.consultaId,
          });
          confirmadosPF += 1;
          } catch (erro) {
            falhasPF += 1;
            throw erro;
          } finally {
            concluidos += 1;
            setProgressoAnexosAqui({ concluidos, total: itens.length, enviados: confirmadosPF, falhas: falhasPF });
          }
        }));
        resultados.forEach((resultado, indice) => {
          if (resultado.status === "fulfilled") {
            enviados += 1;
          } else {
            pendentes.push(lote[indice]);
            if (!primeiraFalha) primeiraFalha = resultado.reason?.message || "Erro de envio.";
          }
        });
      }
      setAnexosClinicos(pendentes);
      return { enviados, pendentes, primeiraFalha };
    } finally {
      setProgressoAnexosAqui(null);
    }
  };

  const salvarAnexosAqui = async () => {
    // O cadastro ja existe: os arquivos pertencem a avaliacao inicial,
    // sem criar consulta, alterar o formulario ou navegar para outra tela.
    if (!editandoPeloProntuario || !clienteExistente?.id || !anexosClinicos.length || bloqueioAvaliacaoRef.current) return;
    const contexto = envioAvaliacaoRef.current || {
      pacienteId: clienteExistente.id,
      consultaId: "avaliacao-inicial",
    };
    if (contexto.pacienteId !== clienteExistente.id) return;
    bloqueioAvaliacaoRef.current = true;
    marcarSalvarPF("Preparando salvamento");
    setSalvandoAgendamento(true);
    setAvisoAnexosAqui(null);
    try {
      const { enviados, pendentes, primeiraFalha } = await enviarAnexosAvaliacao(contexto);
      setAvisoAnexosAqui({
        erro: pendentes.length > 0,
        texto: pendentes.length
          ? `${enviados} anexo(s) guardado(s); ${pendentes.length} pendente(s). ${primeiraFalha} Tente novamente apenas os pendentes.`
          : `${enviados} anexo(s) guardado(s) no prontuário. Continue a avaliação normalmente.`,
      });
    } catch (erro) {
      setAvisoAnexosAqui({ erro: true, texto: erro?.message || "Não foi possível guardar os anexos." });
    } finally {
      bloqueioAvaliacaoRef.current = false;
      finalizarMedicaoPF();
      setSalvandoAgendamento(false);
    }
  };

  const concluirAnexosAvaliacao = async (contexto) => {
    const { enviados, pendentes, primeiraFalha } = await enviarAnexosAvaliacao(contexto);
    marcarSalvarPF(pendentes.length ? "Envio com pendências" : "Finalizando atendimento");
    if (pendentes.length) {
      alert(`Avaliação guardada. ${enviados} anexo(s) enviado(s); ${pendentes.length} pendente(s).\n${primeiraFalha}\nMantenha esta tela aberta e clique em Guardar novamente para enviar apenas os pendentes.`);
      return;
    }
    envioAvaliacaoRef.current = null;
    alert(enviados ? `Atendimento guardado e ${enviados} anexo(s) enviado(s).` : "Atendimento guardado!");
    navigate(contexto.destino);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (bloqueioAvaliacaoRef.current) return;
    bloqueioAvaliacaoRef.current = true;
    marcarSalvarPF("Preparando salvamento");
    setSalvandoAgendamento(true);
    try {
      if (envioAvaliacaoRef.current) {
        await concluirAnexosAvaliacao(envioAvaliacaoRef.current);
        return;
      }

    if (clienteExistente?.avaliacaoInicialConcluida && !editandoPeloProntuario) {
      alert("Este paciente já concluiu a avaliação inicial. Para marcar um horário, use Agendar; para atender, use Nova consulta.");
      irEtapa(1);
      return;
    }

const nascimentoISO = converterNascimentoISO(nascimentoTexto);

if (tipo === "completo" && nascimentoISO === null) {
  alert("Informe uma data de nascimento válida (DD/MM/AAAA).");
  irEtapa(2);
  return;
}

    const avaliacaoAnterior = clienteExistente?.avaliacaoInicial || null;
    if (!validarHorario()) return;

    const partesNome = nome.trim().split(/\s+/);

    if (partesNome.length < 2 || partesNome.some((parte) => parte.length < 2)) {
      alert("Informe o nome e sobrenome do paciente.");
      irEtapa(1);
      return;
    }

    const numeroTelefone = telefone.replace(/\D/g, "");

    if (numeroTelefone.length < 7 || numeroTelefone.length > 15) {
      alert("Informe um telefone válido, com 7 a 15 dígitos.");
      irEtapa(1);
      return;
    }

    if (!/^\+?[\d\s()-]+$/.test(telefone.trim())) {
      alert(
        "Telefone inválido. Use números e, se necessário, o código internacional com +.",
      );
      irEtapa(1);
      return;
    }

    if (!editandoPeloProntuario) {
      marcarSalvarPF("Verificando disponibilidade do horário");
      await validarDisponibilidadeAgendamento({data, hora, duracaoMin:Number(duracao), professionalId:professionalId || null, tipo, status:"agendado"}, params.get("appointmentId"));
    }
    marcarSalvarPF("Salvando cadastro e avaliação inicial");

    const baseCliente = {
      nome: nome.trim(),
      telefone,
      temWhatsapp,
      email,
      ...camposEndereco,
      anotacoesPaciente,
    };

    const extras =
      tipo === "completo"
        ? {
            nascimento: nascimentoISO,
            peso,
            altura,
            genero,
            comorbidades: comorb,
            doencasExtras,
            doencasNeurologicas,
            sindromeDescricao,
            outrosDiagnosticos,
            remedios,
            areas,

            avaliacaoInicial: {
              queixa: queixaAtual.trim(),
              avaliacao: avaliacaoAtual.trim(),
              procedimentos: procedimentosAtual.trim(),
              evolucao: evolucaoAtual.trim(),
              conduta: condutaAtual.trim(),
            },
          }
        : {};

    let cliente = clienteExistente;

    const avaliacaoPreenchida =
      tipo === "completo" &&
      Boolean(queixaAtual.trim()) &&
      Boolean(avaliacaoAtual.trim());

    const avaliacaoAlterada =
      avaliacaoAnterior &&
      JSON.stringify(avaliacaoAnterior) !==
        JSON.stringify(extras.avaliacaoInicial);

    const historicoAvaliacao = avaliacaoAlterada
      ? [
          ...(clienteExistente?.historicoAvaliacaoInicial || []),
          {
            data: new Date().toISOString(),
            avaliacaoAnterior,
          },
        ]
      : clienteExistente?.historicoAvaliacaoInicial || [];

    if (cliente) {
      await updateClient(cliente.id, {
        ...baseCliente,
        ...extras,
        ...(tipo === "completo"
          ? { historicoAvaliacaoInicial: historicoAvaliacao }
          : {}),
        ...(avaliacaoPreenchida && !cliente.avaliacaoInicialConcluida
          ? {
              avaliacaoInicialConcluida: true,
              avaliacaoInicialData: new Date().toISOString(),
            }
          : {}),
      });
    } else {
      cliente = await addClient({
        ...baseCliente,
        ...extras,
        avaliacaoInicialConcluida: avaliacaoPreenchida,
        avaliacaoInicialData: avaliacaoPreenchida
          ? new Date().toISOString()
          : null,
        consultas: [],
        receitas: [],
        atestados: [],
      });

      if (!cliente) return;
    }

    // Resumo clínico para o relatório
    const resumoExtras = (() => {
      const linhas = [];

      if (doencasExtras.length) {
        linhas.push(`Doenças adicionais: ${doencasExtras.join(", ")}`);
      }

      const blocos = Object.entries(areas)
        .filter(([, valor]) => valor.parts.length || valor.note)
        .map(
          ([grupo, valor]) =>
            `${grupo}: ${valor.parts.join(", ")}${
              valor.note ? ` — Obs: ${valor.note}` : ""
            }`,
        );

      if (blocos.length) {
        linhas.push(`Áreas afetadas: ${blocos.join(" | ")}`);
      }

      return linhas.length ? linhas.join("\n") + "\n\n" : "";
    })();

    const temDadosConsulta =
      queixaAtual.trim() ||
      avaliacaoAtual.trim() ||
      procedimentosAtual.trim() ||
      evolucaoAtual.trim() ||
      condutaAtual.trim();

    let consultaCriada = null;
    // PF_AVALIACAO_UNICA_V1: a avaliacao inicial ja foi guardada no paciente.
    // Uma avaliacao completa nao deve criar outra consulta com os mesmos dados.
    if (tipo !== "completo" && temDadosConsulta && !editandoPeloProntuario) {
      const dataISO = data || new Date().toISOString().slice(0, 10);

      const horaOK = hora || new Date().toTimeString().slice(0, 5);

      marcarSalvarPF("Salvando histórico do atendimento");
      consultaCriada = await addConsulta(cliente.id, {
        dataISO,
        hora: horaOK,
        texto: resumoExtras,
        queixa: queixaAtual.trim(),
        avaliacao: avaliacaoAtual.trim(),
        procedimentos: procedimentosAtual.trim(),
        evolucao: evolucaoAtual.trim(),
        conduta: condutaAtual.trim(),
      });
    }

    if (data && hora && !editandoPeloProntuario) {
      marcarSalvarPF("Salvando agendamento na Agenda");
      const dadosAgendaPF = {
        data,
        hora,
        clienteId: cliente.id,
        clienteNome: cliente.nome,
        observacoes,
        tipo,
        professionalId: professionalId || null,
        profissionalNome: profissionalSelecionado?.nome || "",
        duracaoMin: Number(duracao),
        status: "agendado",
      };
      const idAgendaPF = params.get("appointmentId");
      if (idAgendaPF) await updateAppointment(idAgendaPF, dadosAgendaPF);
      else await addAppointment(dadosAgendaPF);
    }

    const contextoAnexos = {
      pacienteId: cliente.id,
      consultaId: tipo === "completo" ? "avaliacao-inicial" : (consultaCriada?.id || "avaliacao-inicial"),
      destino: editandoPeloProntuario ? `/prontuario?clienteId=${cliente.id}` : "/agenda",
    };
    envioAvaliacaoRef.current = contextoAnexos;
    await concluirAnexosAvaliacao(contextoAnexos);
    } catch (erro) {
      alert("Não foi possível concluir o atendimento. Confira se o cadastro ou a consulta já foi guardado antes de repetir. " + (erro?.message || ""));
    } finally {
      bloqueioAvaliacaoRef.current = false;
      finalizarMedicaoPF();
      setSalvandoAgendamento(false);
    }
  };

  // CONTINUA NA PARTE 3/3

  // =====================================================
  // DADOS DO PROFISSIONAL
  // =====================================================

  const salvarProf = () => {
    if (!gravarContaPF(authContaPF, contaUid, "profissional", prof)) {
      alert("Não foi possível guardar os dados nesta conta.");
      return;
    }
    alert("✅ Dados do profissional salvos.");
  };

  // =====================================================
  // DOCUMENTOS PDF
  // =====================================================

  const pdfHeader = (doc, titulo) => {
    doc.setFontSize(18);
    doc.text(titulo, 40, 40);
    doc.setLineWidth(0.5);
    doc.line(40, 48, 555, 48);
    doc.setFontSize(11);
  };

  const pdfFooterProf = (doc, y) => {
    y += 16;

    if (y > 770) {
      doc.addPage();
      y = 60;
    }

    doc.line(40, y, 555, y);
    y += 18;

    doc.text(`${prof.nome || ""} | Registro: ${prof.registro || "-"}`, 40, y);

    y += 16;

    doc.text(`${prof.email || ""} | Tel: ${prof.telefone || ""}`, 40, y);
  };

  const imprimirDocumento = (cliente, titulo, texto, destinatario = "") => {
    if (!cliente) {
      alert("Salve o paciente primeiro.");
      return false;
    }

    const doc = new jsPDF({
      unit: "pt",
      format: "a4",
    });

    pdfHeader(doc, titulo);

    let y = 70;

    const escreverLinhas = (conteudo) => {
      const linhas = doc.splitTextToSize(String(conteudo || ""), 515);

      linhas.forEach((linha) => {
        if (y > 740) {
          doc.addPage();
          y = 60;
        }

        doc.text(linha, 40, y);
        y += 16;
      });
    };

    escreverLinhas(`Paciente: ${cliente.nome}`);
    escreverLinhas(`Nascimento: ${cliente.nascimento || "-"}`);

    if (destinatario) {
      escreverLinhas(`Destinatário: ${destinatario}`);
    }

    escreverLinhas(`Data: ${new Date().toLocaleDateString("pt-BR")}`);

    y += 16;
    escreverLinhas(texto);

    pdfFooterProf(doc, y);

    const nomeArquivo = String(cliente.nome || "paciente").replace(/\s+/g, "_");

    doc.save(`${titulo.toLowerCase()}_${nomeArquivo}.pdf`);

    return true;
  };

  const imprimirReceita = (cliente, texto) => {
    if (!imprimirDocumento(cliente, "RECEITA", texto)) {
      return;
    }

    updateClient(cliente.id, {
      receitas: [
        ...(cliente.receitas || []),
        {
          id: `rec_${Date.now()}`,
          createdAt: new Date().toISOString(),
          texto,
        },
      ],
    });
  };

  const imprimirAtestado = (cliente, para, texto) => {
    if (!imprimirDocumento(cliente, "ATESTADO", texto, para)) {
      return;
    }

    updateClient(cliente.id, {
      atestados: [
        ...(cliente.atestados || []),
        {
          id: `ats_${Date.now()}`,
          createdAt: new Date().toISOString(),
          para,
          texto,
        },
      ],
    });
  };

  // =====================================================
  // EXCLUSÃO DE PACIENTE
  // =====================================================

  const apagarPaciente = () => {
    if (!clienteExistente) return;

    deleteClient(clienteExistente.id);
    navigate("/clientes");
  };

  // =====================================================
  // ESTADOS DOS DOCUMENTOS
  // =====================================================

  const [receitaTexto, setReceitaTexto] = useState("");
  const [atestadoPara, setAtestadoPara] = useState("");
  const [atestadoTexto, setAtestadoTexto] = useState("");

  // =====================================================
  // COMPONENTES AUXILIARES DA INTERFACE
  // =====================================================

  const tituloEtapa = etapas[etapa - 1];

  const subtitulos = [
    "Identificação e informações de contato",
    "Histórico e condições de saúde",
    "Queixa principal e avaliação clínica",
    "Procedimentos, evolução e conduta",
    "Confira as informações antes de salvar",
  ];

  const iconesEtapas = ["👤", "🩺", "📋", "💙", "✓"];

  // =====================================================
  // INTERFACE PRINCIPAL
  // =====================================================

  return (
    <div className={`pf-premium ${tema === "dark" ? "pf-dark" : ""}`}>
      <style>{premiumStyles}</style>
      <style>{`
        .pf-save-dialog { border:1px solid #dce7eb; border-radius:18px; padding:24px; width:min(440px,calc(100vw - 32px)); max-height:calc(100dvh - 32px); overflow:auto; background:#fff; color:#193440; box-shadow:0 12px 50px #102f3940; }
        .pf-save-dialog::backdrop { background:rgba(15,35,43,.48); }
        .pf-save-dialog.pf-save-dark { background:#17323a; color:#edf7f6; border-color:#42606a; }
        .pf-save-spinner { width:32px; height:32px; border:3px solid #85c9c4; border-top-color:#087f75; border-radius:50%; animation:pf-save-spin .85s linear infinite; flex-shrink:0; }
        @keyframes pf-save-spin { to { transform:rotate(360deg); } }
        @media(prefers-reduced-motion:reduce) { .pf-save-spinner { animation:none; } }
        .pf-save-dialog progress { width:100%; height:12px; accent-color:#0f9688; margin:9px 0; }
      `}</style>
      {salvandoAgendamento && (
        <dialog ref={dialogSalvarPF} className={`pf-save-dialog ${tema === "dark" ? "pf-save-dark" : ""}`} aria-labelledby="pf-save-title" onCancel={e=>e.preventDefault()}>
          <div style={{display:"flex",alignItems:"center",gap:14}}>
            <span className="pf-save-spinner" aria-hidden="true"/>
            <div role="status" aria-live="polite" aria-atomic="true" style={{flex:1,minWidth:0}}>
              <h2 id="pf-save-title" style={{fontSize:19,margin:"0 0 5px",color:"inherit"}}>Salvando no ProFlex</h2>
              <p style={{margin:0,fontWeight:600}}>{etapaSalvarPF}</p>
              {progressoAnexosAqui?.total > 0 && (
                <div style={{marginTop:10,fontSize:14}}>
                  <progress aria-label="Arquivos processados" value={progressoAnexosAqui.concluidos} max={progressoAnexosAqui.total}/>
                  <div>{progressoAnexosAqui.concluidos} de {progressoAnexosAqui.total} arquivos processados</div>
                  <div>{progressoAnexosAqui.enviados || 0} guardado(s){progressoAnexosAqui.falhas > 0 ? ` · ${progressoAnexosAqui.falhas} pendente(s)` : ""}</div>
                </div>
              )}
            </div>
          </div>
          <p aria-hidden="true" style={{fontSize:13,margin:"16px 0 6px",opacity:.85}}>Tempo decorrido: {segundosSalvarPF}s</p>
          <p style={{fontSize:13,margin:0,opacity:.85}}>Não feche esta tela durante o salvamento. {segundosSalvarPF >= 15 ? "O sistema ainda aguarda a conclusão da operação." : "Aguarde a confirmação."}</p>
        </dialog>
      )}

      <div className="pf-shell">
        {/* CABEÇALHO */}

        {/* PACIENTE */}

        <div className="pf-patientbar">
          <div className="pf-patient-avatar">
            {nome.trim() ? nome.trim().charAt(0).toUpperCase() : "P"}
          </div>

          <div className="pf-patient-identity">
            <strong>{nome.trim() || "Novo paciente"}</strong>

            <span>
              {clienteExistente ? "Paciente cadastrado" : "Novo cadastro"}
            </span>
          </div>

          <div className="pf-patient-date">
            <small>Data</small>
            <strong>
              {data ? data.split("-").reverse().join("/") : "Não definida"}
            </strong>
          </div>

          <div className="pf-patient-date">
            <small>Horário</small>
            <strong>{hora || "--:--"}</strong>
          </div>

          <select
            className="pf-type-select"
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value);

              if (e.target.value === "rapido") {
                irEtapa(1);
              }
            }}
          >
            <option value="rapido">Cadastro rápido</option>

            <option value="completo">Cadastro completo</option>
          </select>
        </div>

        {/* NAVEGAÇÃO DAS CINCO ETAPAS */}

        <nav className="pf-steps" aria-label="Etapas da avaliação">
          {etapas.map((item, index) => {
            const numero = index + 1;

            return (
              <button
                key={item}
                type="button"
                className={`pf-step-button ${
                  etapa === numero ? "active" : etapa > numero ? "done" : ""
                }`}
                onClick={() => irEtapa(numero)}
                aria-current={etapa === numero ? "step" : undefined}
              >
                <span>{etapa > numero ? "✓" : numero}</span>

                <b>{item}</b>
              </button>
            );
          })}
        </nav>

        {/* ÁREA DE TRABALHO */}

        <div className="pf-workspace">
          <div className="pf-stage-head">
            <div className="pf-stage-icon">{iconesEtapas[etapa - 1]}</div>

            <div>
              <h2>{tituloEtapa}</h2>
              <p>{subtitulos[etapa - 1]}</p>
            </div>
          </div>

          <form className="pf-form" onSubmit={(e) => e.preventDefault()}>
            <div className="row g-3">
              {/* ETAPA 1 — DADOS PESSOAIS */}

              {etapa === 1 && (
                <>
                  <div className="col-md-3">
                    <label className="form-label">Data</label>

                    <input
                      type="date"
                      className="form-control"
                      value={data}
                      onChange={(e) => setData(e.target.value)}
                    />
                  </div>

                  <div className="col-md-3">
                    <label className="form-label">Hora</label>

                    {horarioPersonalizado ? (
                      <input
                        type="time"
                        step="300"
                        className="form-control"
                        value={hora}
                        onChange={(e) => setHora(e.target.value)}
                        aria-label="Informar horário personalizado"
                      />
                    ) : (
                      <select
                        className="form-select"
                        aria-label="Hora do agendamento"
                        value={hora}
                        onChange={(e) => setHora(e.target.value)}
                      >
                        {!horariosSugeridos.includes(hora) && (
                          <option value={hora}>{hora} (personalizado)</option>
                        )}
                        {horariosSugeridos.map((horario) => (
                          <option key={horario} value={horario}>{horario}</option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      className="btn btn-link btn-sm p-0 mt-1 text-start"
                      onClick={() => setHorarioPersonalizado((atual) => !atual)}
                    >
                      {horarioPersonalizado ? "Escolher da lista" : "Outro horário..."}
                    </button>
                  </div>

                  {!editandoPeloProntuario && (
                    <>
                      <div className="col-md-4">
                        <label className="form-label">
                          Profissional responsável
                        </label>

                        <select
                          className="form-select"
                          value={professionalId}
                          disabled={tipoPerfil === "autonomo"}
                          onChange={(e) => setProfessionalId(e.target.value)}
                        >
                          <option value="">
                            {tipoPerfil === "clinica"
                              ? "Selecione um profissional"
                              : "A carregar profissional..."}
                          </option>

                          {profissionaisAtivos.map((profissional) => (
                            <option
                              key={profissional.id}
                              value={profissional.id}
                            >
                              {profissional.nome}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-md-2">
                        <label className="form-label">Duração (min)</label>

                        {duracaoPersonalizada ? (
                          <input
                            type="number"
                            min="5"
                            max="480"
                            step="5"
                            className="form-control"
                            value={duracao}
                            onChange={(e) => setDuracao(Number(e.target.value))}
                            aria-label="Duração personalizada em minutos"
                          />
                        ) : (
                          <select
                            className="form-select"
                            aria-label="Duração da consulta"
                            value={Number(duracao)}
                            onChange={(e) => setDuracao(Number(e.target.value))}
                          >
                            {![15, 30, 45, 60, 75, 90, 120, 150, 180, 240].includes(Number(duracao)) && (
                              <option value={Number(duracao)}>{duracao} min (personalizado)</option>
                            )}
                            {[15, 30, 45, 60, 75, 90, 120, 150, 180, 240].map((minutos) => (
                              <option key={minutos} value={minutos}>{minutos} min</option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 mt-1 text-start"
                          onClick={() => setDuracaoPersonalizada((atual) => !atual)}
                        >
                          {duracaoPersonalizada ? "Escolher da lista" : "Outra duração..."}
                        </button>
                      </div>
                    </>
                  )}

                  <SectionHeader
                    number="1"
                    title="Dados do paciente"
                    subtitle="Identificação e contato"
                  />

                  {tipo === "rapido" && !clienteExistente && (
                    <div className="col-12">
                      <label className="form-label">
                        Buscar paciente existente
                      </label>

                      <input
                        className="form-control"
                        value={buscaPaciente}
                        onChange={(e) => setBuscaPaciente(e.target.value)}
                        placeholder="Nome, telefone, e-mail ou CPF"
                      />

                      {buscaPaciente.trim().length >= 2 && (
                        <div className="list-group mt-2">
                          {pacientesEncontrados.map((paciente) => (
                            <button
                              key={paciente.id}
                              type="button"
                              className="list-group-item list-group-item-action"
                              onClick={() =>
                                navigate(
                                  `/agendar?${new URLSearchParams({
                                    data,
                                    hora,
                                    clienteId: paciente.id,
                                    tipo: "rapido",
                                    ...(professionalId
                                      ? {
                                          professionalId,
                                        }
                                      : {}),
                                  }).toString()}`,
                                )
                              }
                            >
                              {paciente.nome}
                            </button>
                          ))}

                          {pacientesEncontrados.length === 0 && (
                            <div className="list-group-item">
                              Nenhum paciente encontrado.
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <CampoEstavel
                    titulo="Nome completo"
                    valor={nome}
                    alterar={setNome}
                  />
                    {tipo ==="completo" && ( <>
                     <div className="col-md-3">
                        <label className="form-label">
                          Nascimento (DD/MM/AAAA)
                        </label>

                        <input
                          type="text"
                          inputMode="numeric"
                          className="form-control"
                          placeholder="DD/MM/AAAA"
                          maxLength={10}
                          value={nascimentoTexto}
                          onChange={(e) => {
                            const numeros = e.target.value
                              .replace(/\D/g, "")
                              .slice(0, 8);

                            const texto = [
                              numeros.slice(0, 2),
                              numeros.slice(2, 4),
                              numeros.slice(4, 8),
                            ]
                              .filter(Boolean)
                              .join("/");

                            setNascimentoTexto(texto);

                            const iso = converterNascimentoISO(texto);

                            if (iso !== null) {
                              setNascimento(iso);
                            }
                          }}
                        />

                        <small className="text-muted">
                          Idade: {idade || "-"}
                        </small>
                      </div>

                      <div className="col-md-3">
                        <label className="form-label">Peso (kg)</label>
                        <input
                          className="form-control"
                          value={peso}
                          onChange={(e) => setPeso(e.target.value)}
                        />
                      </div>

                      <div className="col-md-3">
                        <label className="form-label">Altura (cm)</label>
                        <input
                          className="form-control"
                          value={altura}
                          onChange={(e) => setAltura(e.target.value)}
                        />
                      </div>

                      <div className="col-md-3">
                        <label className="form-label">Gênero</label>
                        <select
                          className="form-select"
                          value={genero}
                          onChange={(e) => setGenero(e.target.value)}
                        >
                          <option value="">Selecione</option>
                          <option value="Masculino">Masculino</option>
                          <option value="Feminino">Feminino</option>
                          <option value="Outro">Outro</option>
                        </select>
                      </div>


                    </>)}

                  <div className="col-md-6">
                    <label className="form-label">Telefone</label>

                    <input
                      className="form-control"
                      value={telefone}
                      onChange={(e) => setTelefone(e.target.value)}
                    />

                    <label className="d-flex align-items-center gap-2 mt-2">
                      <input
                        type="checkbox"
                        checked={temWhatsapp}
                        onChange={(e) => setTemWhatsapp(e.target.checked)}
                      />
                      Este número também é WhatsApp
                    </label>
                  </div>

                  <div className="col-md-6">
                    <label className="form-label">E-mail</label>

                    <input
                      type="email"
                      className="form-control"
                      value={email}
                      disabled={semEmail}
                      onChange={(e) => setEmail(e.target.value)}
                    />

                    <label className="d-flex align-items-center gap-2 mt-2">
                      <input
                        type="checkbox"
                        checked={semEmail}
                        onChange={(e) => {
                          setSemEmail(e.target.checked);

                          if (e.target.checked) {
                            setEmail("");
                          }
                        }}
                      />
                      Não possui e-mail
                    </label>
                  </div>

                  <div className="col-12 mt-2">
                    <button type="button" className="btn btn-outline-secondary"
                      onClick={() => setMostrarEnderecoCompleto((aberto) => !aberto)}>
                      {mostrarEnderecoCompleto ? "Ocultar endereço completo" : "Preencher endereço completo (CEP, rua, número...)"}
                    </button>
                    {!mostrarEnderecoCompleto && enderecoCompleto && (
                      <small className="d-block text-muted mt-2">{enderecoCompleto}</small>
                    )}
                  </div>
                  {mostrarEnderecoCompleto && (
                    <>
                  <div className="col-md-3">
                    <label className="form-label">País</label>
                    <input className="form-control" value={pais}
                      onChange={(e) => setPais(e.target.value)} placeholder="Brasil" />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label">CEP / código postal</label>
                    <input className="form-control" value={cep} maxLength={14}
                      onChange={(e) => { setCep(e.target.value); setMensagemCep(""); }}
                      placeholder="00000-000" />
                  </div>
                  <div className="col-md-3 d-flex align-items-end">
                    <button type="button" className="btn btn-outline-primary w-100"
                      onClick={consultarCep} disabled={buscandoCep || !/^brasil$/i.test(pais.trim())}>
                      {buscandoCep ? "A consultar..." : "Buscar pelo CEP"}
                    </button>
                  </div>
                  <div className="col-12">
                    {mensagemCep && <small role="status" className="text-muted">{mensagemCep}</small>}
                    {!/^brasil$/i.test(pais.trim()) && (
                      <small className="text-muted">A pesquisa por CEP funciona apenas para endereços brasileiros. Pode preencher os campos manualmente.</small>
                    )}
                  </div>
                  <div className="col-md-7">
                    <label className="form-label">Rua / avenida</label>
                    <input className="form-control" value={rua}
                      onChange={(e) => setRua(e.target.value)} />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label">Número</label>
                    <input className="form-control" value={numero}
                      onChange={(e) => setNumero(e.target.value)} />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label">Complemento</label>
                    <input className="form-control" value={complemento}
                      onChange={(e) => setComplemento(e.target.value)} />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label">Bairro</label>
                    <input className="form-control" value={bairro}
                      onChange={(e) => setBairro(e.target.value)} />
                  </div>
                  <div className="col-md-5">
                    <label className="form-label">Cidade</label>
                    <input className="form-control" value={cidade}
                      onChange={(e) => setCidade(e.target.value)} />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label">Estado / província</label>
                    <input className="form-control" value={estado}
                      onChange={(e) => setEstado(e.target.value)} />
                  </div>
                  {Boolean(endereco.trim()) && !possuiEnderecoEstruturado && (
                    <div className="col-12">
                      <label className="form-label">Endereço antigo cadastrado</label>
                      <input className="form-control" value={endereco}
                        onChange={(e) => setEndereco(e.target.value)} />
                      <small className="text-muted">Preencha os campos acima para actualizar o endereço sem perder o registo anterior.</small>
                    </div>
                  )}
                    </>
                  )}


                  <TextoLongo
                    titulo="Anotações do paciente"
                    valor={anotacoesPaciente}
                    alterar={setAnotacoesPaciente}
                  />
                </>
              )}

              {/* CONTINUA NA PARTE 3B */}

              {/* ETAPA 2 — INFORMAÇÕES CLÍNICAS */}

              {etapa === 2 && (
                <>
                  {tipo === "rapido" ? (
                    <div className="col-12">
                      <p className="text-muted">
                        O cadastro rápido utiliza os dados principais do
                        paciente. Para registrar informações clínicas, selecione
                        Cadastro completo no cabeçalho.
                      </p>
                    </div>
                  ) : (
                    <>
                      <SectionHeader
                        number="2"
                        title="Informações clínicas"
                        subtitle="Histórico e condições de saúde"
                      />



                      <GrupoOpcoesEstavel
                        titulo="Comorbidades"
                        opcoes={COMORBIDADES || []}
                        selecionadas={comorb}
                        alterar={toggleComorb}
                      />

                      <GrupoOpcoesEstavel
                        titulo="Condições musculoesqueléticas"
                        opcoes={DOENCAS_MUSCULOESQUELETICAS}
                        selecionadas={doencasExtras}
                        alterar={toggleDoenca}
                      />

                      <GrupoOpcoesEstavel
                        titulo="Condições neurológicas"
                        opcoes={DOENCAS_NEUROLOGICAS}
                        selecionadas={doencasNeurologicas}
                        alterar={toggleNeurologica}
                      />

                      {doencasNeurologicas.includes("Síndrome") && (
                        <div className="col-12">
                          <label className="form-label">
                            Especifique a síndrome
                          </label>
                          <input
                            className="form-control"
                            value={sindromeDescricao}
                            onChange={(e) =>
                              setSindromeDescricao(e.target.value)
                            }
                          />
                        </div>
                      )}

                      <SectionHeader
                        number="3"
                        title="Áreas do corpo afetadas"
                        subtitle="Selecione as regiões e registre observações"
                      />

                      {Object.entries(AREAS).map(([grupo, partes]) => (
                        <div key={grupo} className="col-12">
                          <div
                            className="p-3 rounded"
                            style={{
                              border: "1px solid var(--line)",
                              background: "var(--soft)",
                            }}
                          >
                            <strong>{grupo}</strong>

                            <div
                              className="mt-3"
                              style={{
                                display: "flex",
                                flexWrap: "wrap",
                                gap: 8,
                              }}
                            >
                              {partes.map((parte) => (
                                <label
                                  key={parte}
                                  className="proflex-clinical-option"
                                >
                                  <input
                                    type="checkbox"
                                    className="form-check-input"
                                    checked={Boolean(
                                      areas[grupo]?.parts?.includes(parte),
                                    )}
                                    onChange={() =>
                                      toggleAreaPart(grupo, parte)
                                    }
                                  />
                                  <span>{parte}</span>
                                </label>
                              ))}
                            </div>

                            <textarea
                              className="form-control mt-3"
                              rows={2}
                              placeholder={`Observações sobre ${grupo.toLowerCase()}`}
                              value={areas[grupo]?.note || ""}
                              onChange={(e) =>
                                setAreaNote(grupo, e.target.value)
                              }
                            />
                          </div>
                        </div>
                      ))}

                      <TextoLongo
                        titulo="Outros diagnósticos"
                        valor={outrosDiagnosticos}
                        alterar={setOutrosDiagnosticos}
                      />

                      <TextoLongo
                        titulo="Medicamentos em uso"
                        valor={remedios}
                        alterar={setRemedios}
                      />
                    </>
                  )}
                </>
              )}

              {/* ETAPA 3 — AVALIAÇÃO */}

              {etapa === 3 && (
                <>
                  <SectionHeader
                    number="4"
                    title="Avaliação clínica"
                    subtitle="Registro da queixa e dos achados da avaliação"
                  />

                  <TextoLongo
                    titulo="Queixa principal"
                    valor={queixaAtual}
                    alterar={setQueixaAtual}
                    placeholder="Descreva a queixa apresentada pelo paciente"
                  />

                  <TextoLongo
                    titulo="Avaliação"
                    valor={avaliacaoAtual}
                    alterar={setAvaliacaoAtual}
                    placeholder="Registre os achados da avaliação clínica"
                  />

                  <div className="col-12">
                    <p className="text-muted mb-0">
                      As informações desta etapa serão incluídas no registro da
                      consulta quando o cadastro for salvo.
                    </p>
                  </div>
                </>
              )}

              {/* ETAPA 4 — ATENDIMENTO */}

              {etapa === 4 && (
                <>
                  <SectionHeader
                    number="5"
                    title="Atendimento"
                    subtitle="Procedimentos, evolução e conduta"
                  />

                  <TextoLongo
                    titulo="Procedimentos realizados"
                    valor={procedimentosAtual}
                    alterar={setProcedimentosAtual}
                    placeholder="Descreva os procedimentos realizados"
                  />

                  <TextoLongo
                    titulo="Evolução do paciente"
                    valor={evolucaoAtual}
                    alterar={setEvolucaoAtual}
                    placeholder="Registre a evolução observada"
                  />

                  <TextoLongo
                    titulo="Conduta"
                    valor={condutaAtual}
                    alterar={setCondutaAtual}
                    placeholder="Descreva a conduta e as orientações"
                  />

                  <TextoLongo
                    titulo="Observações do agendamento"
                    valor={observacoes}
                    alterar={setObservacoes}
                  />
                  {tipo !== "rapido" && (
                    <AnexosAtendimento
                      value={anexosClinicos}
                      onChange={(itens) => { setAnexosClinicos(itens); setAvisoAnexosAqui(null); }}
                      disabled={salvandoAgendamento}
                      onSave={editandoPeloProntuario && clienteExistente?.id ? salvarAnexosAqui : undefined}
                      saveStatus={avisoAnexosAqui}
                      saveProgress={progressoAnexosAqui}
                    />
                  )}
                </>
              )}

              {/* ETAPA 5 — REVISÃO E FINALIZAÇÃO */}

              {etapa === 5 && (
                <>
                  {!painelRevisao && (
                    <>
                  <div className="col-12 pf-review">
                    <h3>Revisão do cadastro</h3>
                    <p>
                      Confira as informações antes de finalizar. Para corrigir
                      algum dado, retorne à etapa correspondente.
                    </p>

                    <div className="pf-review-grid">
                      <div>
                        <small>Paciente</small>
                        <strong>{nome || "Não informado"}</strong>
                      </div>

                      <div>
                        <small>Telefone</small>
                        <strong>{telefone || "Não informado"}</strong>
                      </div>

                      <div>
                        <small>E-mail</small>
                        <strong>
                          {email || (semEmail ? "Não possui" : "Não informado")}
                        </strong>
                      </div>

                      <div>
                        <small>Endereço</small>
                        <strong>{enderecoCompleto || "Não informado"}</strong>
                      </div>

                      <div>
                        <small>Data</small>
                        <strong>
                          {data
                            ? data.split("-").reverse().join("/")
                            : "Não informada"}
                        </strong>
                      </div>

                      <div>
                        <small>Horário</small>
                        <strong>{hora || "Não informado"}</strong>
                      </div>

                      <div>
                        <small>Tipo de cadastro</small>
                        <strong>
                          {tipo === "completo" ? "Completo" : "Rápido"}
                        </strong>
                      </div>

                      <div>
                        <small>Profissional</small>
                        <strong>
                          {profissionalSelecionado?.nome || "Não selecionado"}
                        </strong>
                      </div>

                      {tipo === "completo" && (
                        <>
                          <div>
                            <small>Nascimento</small>
                           <strong>
  {formatarNascimentoBR(nascimento) || "Não informado"}
</strong>
                          </div>

                          <div>
                            <small>Idade</small>
                            <strong>{idade || "-"}</strong>
                          </div>

                          <div>
                            <small>Comorbidades</small>
                            <strong>
                              {comorb.join(", ") || "Nenhuma informada"}
                            </strong>
                          </div>

                          <div>
                            <small>Condições neurológicas</small>
                            <strong>
                              {doencasNeurologicas.join(", ") ||
                                "Nenhuma informada"}
                            </strong>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {clienteExistente && totalHistoricoPF > 0 && (
                    <div className="col-12 mt-4">
                      <SectionHeader
                        number="6"
                        title="Histórico de consultas"
                        subtitle="Consultas anteriores do paciente"
                      />

                      <div className="proflex-history-toolbar mb-3">
                        <h5>Consultas ({totalHistoricoPF})</h5>

                        <div className="proflex-history-actions">
                          <label className="d-flex align-items-center gap-2">
                            <input
                              type="checkbox"
                              checked={
                                consultas.length > 0 &&
                                consultas.every((consulta) =>
                                  sel.includes(consulta.id),
                                )
                              }
                              onChange={(e) => selecionarTudo(e.target.checked)}
                            />
                            Selecionar consultas
                          </label>

                          <button
                            type="button"
                            className="btn btn-outline-secondary"
                            onClick={gerarPDFSelecionadas}
                          >
                            Relatório (PDF)
                          </button>

                          <button
                            type="button"
                            className="btn btn-outline-danger"
                            onClick={excluirSelecionadas}
                          >
                            Excluir selecionadas
                          </button>
                          {excluindoConsultas && (
                            <div
                              className="alert alert-info d-flex align-items-center gap-2 mt-3"
                              role="status"
                              aria-live="polite"
                            >
                              <span
                                className="spinner-border spinner-border-sm"
                                aria-hidden="true"
                              />

                              <span>
                                <strong>Excluindo consultas...</strong>
                                <br />
                                Aguarde enquanto os registros são removidos.
                              </span>
                            </div>
                          )}

                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={novaConsulta}
                          >
                            Nova consulta
                          </button>
                        </div>
                      </div>

                      <div className="list-group">
                        {consultas.map((consulta) => (
                          <div className="list-group-item d-flex gap-3 align-items-start" key={consulta.id}>
                            <input
                              type="checkbox"
                              className="form-check-input mt-2"
                              aria-label={`Selecionar consulta ${consulta.numero || ""}`}
                              checked={sel.includes(consulta.id)}
                              onChange={(e) => setSel((prev) => e.target.checked
                                ? [...prev, consulta.id]
                                : prev.filter((id) => id !== consulta.id))}
                            />
                            <details className="flex-grow-1" style={{ minWidth: 0 }}>
                              <summary className="py-1" style={{ cursor: "pointer" }}>
                                <strong>Consulta {consulta.numero || ""}</strong>{" "}
                                <small className="text-muted ms-2">
                                  {String(consulta.dataISO || "").replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1")} {consulta.hora || ""}
                                </small>
                              </summary>
                              <div className="border-top pt-3 mt-2">
                                {[
                                  ["Queixa principal", consulta.queixa],
                                  ["Avaliação", consulta.avaliacao],
                                  ["Procedimentos realizados", consulta.procedimentos],
                                  ["Evolução", consulta.evolucao],
                                  ["Conduta / Plano", consulta.conduta],
                                  ["Anotações", consulta.texto],
                                ].filter(([, valor]) => String(valor || "").trim()).map(([titulo, valor]) => (
                                  <div className="mb-3" key={titulo}>
                                    <strong>{titulo}</strong>
                                    <p className="mb-0 mt-1" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{valor}</p>
                                  </div>
                                ))}
                                {![consulta.queixa, consulta.avaliacao, consulta.procedimentos, consulta.evolucao, consulta.conduta, consulta.texto]
                                  .some((valor) => String(valor || "").trim()) && (
                                    <p className="text-muted small mb-0">Nenhuma anotação clínica registrada nesta consulta.</p>
                                )}
                              </div>
                            </details>
                          </div>
                        ))}
                      {mostrarAvaliacaoInicialHistoricoPF && (
                          <div className="list-group-item d-flex gap-3 align-items-start">
                            <span aria-hidden="true" style={{width: "1em", flexShrink: 0}} />
                            <details className="flex-grow-1" style={{minWidth: 0}}>
                              <summary className="py-1" style={{cursor: "pointer"}}>
                                <strong>Consulta 01 — Avaliação inicial</strong>{" "}
                                <small className="text-muted ms-2">{String(clienteExistente.avaliacaoInicialData || "").slice(0,10).replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1") || "Data não informada"}</small>
                              </summary>
                              <div className="border-top pt-3 mt-2">
                                {[
                                  ["Queixa principal", avaliacaoHistoricoPF.queixa],
                                  ["Avaliação clínica", avaliacaoHistoricoPF.avaliacao],
                                  ["Procedimentos realizados", avaliacaoHistoricoPF.procedimentos],
                                  ["Evolução", avaliacaoHistoricoPF.evolucao],
                                  ["Conduta / Plano", avaliacaoHistoricoPF.conduta],
                                ].filter(([,valor]) => String(valor || "").trim()).map(([titulo,valor]) => (
                                  <div className="mb-3" key={titulo}>
                                    <strong>{titulo}</strong>
                                    <p className="mb-0 mt-1" style={{whiteSpace:"pre-wrap", overflowWrap:"anywhere"}}>{valor}</p>
                                  </div>
                                ))}
                                {![avaliacaoHistoricoPF.queixa, avaliacaoHistoricoPF.avaliacao, avaliacaoHistoricoPF.procedimentos, avaliacaoHistoricoPF.evolucao, avaliacaoHistoricoPF.conduta].some(v=>String(v || "").trim()) && <p className="text-muted small">Avaliação concluída. Sem anotações clínicas disponíveis neste registro.</p>}
                                <small className="text-muted">Registro da avaliação inicial. Não está incluído na exclusão em lote das consultas posteriores.</small>
                              </div>
                            </details>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {clienteExistente && totalHistoricoPF === 0 && (
                    <div className="col-12">
                      <button
                        type="button"
                        className="btn btn-outline-primary"
                        onClick={novaConsulta}
                      >
                        + Nova consulta
                      </button>
                    </div>
                  )}

                  {/* PF_DOCUMENTOS_CENTRALIZADOS */}
                  {clienteExistente && (
                    <div className="col-12 mt-3">
                      <p className="text-muted small mb-0">Após salvar a avaliação, utilize o menu Documentos do prontuário para gerar receitas, atestados e relatórios e configurar os dados profissionais.</p>
                    </div>
                  )}
                    </>
                  )}
                </>
              )}
            </div>

            {/* NAVEGAÇÃO INFERIOR */}

            <div className="pf-wizard-footer" style={etapa === 5 && painelRevisao ? { display: "none" } : undefined}>
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={etapa === 1}
                onClick={() => irEtapa(etapa - 1)}
              >
                ← Voltar
              </button>

              <span className="pf-save-note">Etapa {etapa} de 5</span>







              <div className="pf-wizard-actions">
              {etapa === 1 && !editandoPeloProntuario && (
                <button
                  type="button"
                  className="btn pf-next"
                  style={{ minWidth: 180 }}
                  onClick={handleAgendarRapido}
                  disabled={salvandoAgendamento}
                >
                  {salvandoAgendamento ? "A guardar..." : "📅 Agendar"}
                </button>
              )}

              {etapa < 5 ? (
                <button
                  type="button"
                  className="btn pf-next"
                  onClick={() => {
                    if (etapa === 1 && clienteExistente?.avaliacaoInicialConcluida && !editandoPeloProntuario) {
                      navigate(`/consulta?clienteId=${encodeURIComponent(clienteExistente.id)}`);
                      return;
                    }
                    if (etapa === 1 && tipo === "rapido") setTipo("completo");
                    irEtapa(etapa + 1);
                  }}
                >
                  {etapa === 1 && clienteExistente?.avaliacaoInicialConcluida && !editandoPeloProntuario
                    ? "Nova consulta →"
                    : "Continuar →"}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn pf-next"
                  onClick={handleSubmit}
                  disabled={salvandoAgendamento}
                >
                  {salvandoAgendamento ? "Salvando..." : envioAvaliacaoRef.current ? "Reenviar anexos pendentes" : clienteExistente ? "💾 Salvar alterações" : "💾 Salvar cadastro"}
                </button>
              )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
