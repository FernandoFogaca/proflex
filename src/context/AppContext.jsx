// Contexto principal do ProFlex
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { jsPDF } from "jspdf";
import { salvarFotoTeste } from "../services/cloudinary.js";

// Firebase
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocsFromServer,
  query,
  where,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  runTransaction,
} from "firebase/firestore";
import { auth, db } from "../services/firebase";
import { ativoPF, intervaloPF, diaLocalPF, conflitoAgendamentoPF, mensagemConflitoPF } from "../services/compromissosHorario.js";

import EscopoContaPF from "../authentication/EscopoContaPF.jsx";
import { exigirContaPF, lerContaPF, gravarContaPF } from "../authentication/escopoConta.js";

const AppContext = createContext(null);

// ------------------------ HELPERS

function novoId(prefixo = "id") {
  return `${prefixo}_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36)}`;
}

async function confirmarSenhaParaExclusao() {
  const usuario = auth.currentUser;

  if (!usuario || !usuario.email) {
    throw new Error("Usuário não autenticado.");
  }

  const senha = window.prompt(
    "Digite sua senha de login para confirmar a exclusão:",
  );

  if (senha === null) {
    return false;
  }

  if (!senha) {
    alert("Informe sua senha.");
    return false;
  }

  try {
    const credencial = EmailAuthProvider.credential(usuario.email, senha);

    await reauthenticateWithCredential(usuario, credencial);

    return true;
  } catch (erro) {
    console.error("Erro na confirmação de identidade:", erro);
    alert("Não foi possível confirmar sua senha. Exclusão cancelada.");
    return false;
  }
}

export const COMORBIDADES = [
  "Hipertensão",
  "Diabetes",
  "Asma",
  "Cardiopatia",
  "Doença Renal",
  "Obesidade",
  "Tabagismo",
  "Gestação",
  "Câncer",
];

// ------------------------ PROFISSIONAIS

const DIAS_PADRAO = [1, 2, 3, 4, 5];

function normalizarDias(dias) {
  if (!Array.isArray(dias)) return [...DIAS_PADRAO];

  return [...new Set(dias.map(Number))]
    .filter((dia) => Number.isInteger(dia) && dia >= 0 && dia <= 6)
    .sort((a, b) => a - b);
}

function normalizarDuracao(valor, padrao = 60) {
  const numero = Number(valor);

  return Number.isInteger(numero) && numero >= 5 && numero <= 480
    ? numero
    : padrao;
}

function horarioValido(valor) {
  return typeof valor === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(valor);
}

function minutos(horario) {
  const [h, m] = horario.split(":").map(Number);
  return h * 60 + m;
}

function normalizarHorario(valor, padrao) {
  return horarioValido(valor) ? valor : padrao;
}

function configurarProfissional(dados = {}, anterior = null) {
  const base = anterior || {};

  const inicio = normalizarHorario(
    dados.inicioExpediente ?? base.inicioExpediente,
    "08:00",
  );

  const fim = normalizarHorario(
    dados.fimExpediente ?? base.fimExpediente,
    "18:00",
  );

  const inicioIntervalo = normalizarHorario(
    dados.inicioIntervalo ?? base.inicioIntervalo,
    "12:00",
  );

  const fimIntervalo = normalizarHorario(
    dados.fimIntervalo ?? base.fimIntervalo,
    "13:00",
  );

  if (minutos(fim) <= minutos(inicio)) {
    throw new Error("O fim do expediente deve ser após o início.");
  }

  const temIntervalo = dados.temIntervalo ?? base.temIntervalo ?? true;

  if (temIntervalo) {
    if (
      minutos(inicioIntervalo) < minutos(inicio) ||
      minutos(fimIntervalo) > minutos(fim) ||
      minutos(fimIntervalo) <= minutos(inicioIntervalo)
    ) {
      throw new Error("O intervalo deve estar dentro do expediente.");
    }
  }

  const nome = String(dados.nome ?? base.nome ?? "").trim();

  if (!nome) {
    throw new Error("Informe o nome do profissional.");
  }

  return {
    ...base,
    id: base.id || novoId("pro"),
    nome,
    especialidade: String(
      dados.especialidade ?? base.especialidade ?? "",
    ).trim(),
    registroProfissional: String(
      dados.registroProfissional ?? base.registroProfissional ?? "",
    ).trim(),
    email: String(dados.email ?? base.email ?? "").trim(),
    telefone: String(dados.telefone ?? base.telefone ?? "").trim(),
    ativo: dados.ativo ?? base.ativo ?? true,
    duracaoConsulta: normalizarDuracao(
      dados.duracaoConsulta ?? base.duracaoConsulta,
    ),
    diasTrabalho: normalizarDias(dados.diasTrabalho ?? base.diasTrabalho),
    inicioExpediente: inicio,
    fimExpediente: fim,
    temIntervalo: Boolean(temIntervalo),
    inicioIntervalo,
    fimIntervalo,
    createdAt: base.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function AppProvider({ children }) {
  return <EscopoContaPF>{uid => <ContaProvider uid={uid}>{children}</ContaProvider>}</EscopoContaPF>;
}
function ContaProvider({ uid, children }) {
  const [tipoPerfil, setTipoPerfil] = useState(null);
  const [perfilUsuario, setPerfilUsuario] = useState(null);
  const [authCarregando, setAuthCarregando] = useState(Boolean(uid));
  const usuarioDaConta = () => exigirContaPF(auth, uid);
  useEffect(() => {
    if (!uid) { setAuthCarregando(false); return; }
    let ativo = true;
    (async () => {
      try {
        usuarioDaConta();
        const documento = await getDoc(doc(db, "usuarios", uid));
        usuarioDaConta();
        if (!ativo) return;
        const dadosPerfil = documento.exists() ? documento.data() : null;
        setTipoPerfil(dadosPerfil?.tipoPerfil || null);
        setPerfilUsuario(dadosPerfil ? { uid, nome: dadosPerfil.nome || "" } : null);
      } catch (erro) {
        if (ativo) console.error("Erro ao buscar perfil:", erro?.code || "perfil-indisponivel");
      } finally { if (ativo) setAuthCarregando(false); }
    })();
    return () => { ativo = false; };
  }, [uid]);

  // ------------------------ ESTADOS EXISTENTES

  const [clients, setClients] = useState(() => []);
  const [clientsLoading, setClientsLoading] = useState(true);
  const [clientsError, setClientsError] = useState(false);

  useEffect(() => {
    if (!uid) {
      setClients([]);
      setClientsLoading(false);
      setClientsError(false);
      return;
    }

    setClientsLoading(true);
    setClientsError(false);

    const pacientesRef = collection(db, "usuarios", uid, "pacientes");

    const cancelar = onSnapshot(
      pacientesRef,
      (snapshot) => {
        const pacientes = snapshot.docs.map((documento) => ({
          ...documento.data(),
          id: documento.id,
        }));

        setClients(pacientes);
        setClientsLoading(false);
        setClientsError(false);
      },
      (erro) => {
        console.error("Erro ao carregar pacientes:", erro);
        setClientsLoading(false);
        setClientsError(true);
      },
    );

    return () => cancelar();
  }, [uid]);

  const [appointments, setAppointments] = useState(() => []);

  useEffect(() => {
    if (!uid) {
      setAppointments([]);
      return;
    }

    const agendamentosRef = collection(db, "usuarios", uid, "agendamentos");

    const cancelar = onSnapshot(
      agendamentosRef,
      (snapshot) => {
        const agendamentos = snapshot.docs.map((documento) => ({
          ...documento.data(),
          id: documento.id,
        }));

        setAppointments(agendamentos);
      },
      (erro) => {
        console.error("Erro ao carregar agendamentos:", erro);
      },
    );

    return () => cancelar();
  }, [uid]);

  // ------------------------ NOVO ESTADO: PROFISSIONAIS

  const [professionals, setProfessionals] = useState(() => {
    const dados = lerContaPF(uid, "proflexProfessionals", []);
    return Array.isArray(dados) ? dados : [];
  });



  useEffect(() => {
    gravarContaPF(auth, uid, "proflexProfessionals", professionals);
  }, [uid, professionals]);

  // ------------------------ FUNÇÕES DE PROFISSIONAIS

  function addProfessional(dados) {
    usuarioDaConta();
    const novo = configurarProfissional(dados);

    setProfessionals((lista) => [...lista, novo]);

    return novo;
  }

  function updateProfessional(idProfissional, alteracoes) {
    usuarioDaConta();
    const existente = professionals.find((p) => p.id === idProfissional);

    if (!existente) {
      throw new Error("Profissional não encontrado.");
    }

    const atualizado = configurarProfissional(alteracoes, existente);

    setProfessionals((lista) =>
      lista.map((p) => (p.id === idProfissional ? atualizado : p)),
    );

    return atualizado;
  }

  function getProfessional(idProfissional) {
    return professionals.find((p) => p.id === idProfissional) || null;
  }

  function deactivateProfessional(idProfissional) {
    return updateProfessional(idProfissional, {
      ativo: false,
    });
  }

  function activateProfessional(idProfissional) {
    return updateProfessional(idProfissional, {
      ativo: true,
    });
  }

  const activeProfessionals = professionals.filter((p) => p.ativo !== false);

  // ------------------------ CLIENTES

  function normalizarTexto(valor) {
    return String(valor || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function buscarPacienteDuplicado(dados) {
    const nome = normalizarTexto(dados.nome);
    const telefone = String(dados.telefone || "").replace(/\D/g, "");
    const email = normalizarTexto(dados.email);
    const documento = String(dados.documento || "")
      .replace(/[^a-zA-Z0-9]/g, "")
      .toLowerCase();

    return clients.find((cliente) => {
      const mesmoNome = nome && normalizarTexto(cliente.nome) === nome;

      const mesmoTelefone =
        telefone &&
        String(cliente.telefone || "").replace(/\D/g, "") === telefone;

      const mesmoEmail = email && normalizarTexto(cliente.email) === email;

      const mesmoDocumento =
        documento &&
        String(cliente.documento || "")
          .replace(/[^a-zA-Z0-9]/g, "")
          .toLowerCase() === documento;

      return mesmoNome || mesmoTelefone || mesmoEmail || mesmoDocumento;
    });
  }

  async function addClient(dados) {


    const duplicado = buscarPacienteDuplicado(dados);

    if (duplicado) {

      alert(
        `Atenção! O paciente ${duplicado.nome} já está cadastrado.\n\n` +
          "Abra o cadastro existente para atualizar as informações.",
      );
      return null;
    }

    const novo = {
      id: novoId("cli"),

      // Dados pessoais
      nome: dados.nome || "",
      email: dados.email || "",
      semEmail: dados.semEmail || false,
      telefone: dados.telefone || "",
      temWhatsapp: dados.temWhatsapp || false,

      tipoDocumento: dados.tipoDocumento || "",
      documento: dados.documento || "",
      semDocumento: dados.semDocumento || false,

      endereco: dados.endereco || "",
      pais: dados.pais || "",
      cep: dados.cep || "",
      rua: dados.rua || "",
      numero: dados.numero || "",
      complemento: dados.complemento || "",
      bairro: dados.bairro || "",
      cidade: dados.cidade || "",
      estado: dados.estado || "",

      // Dados clínicos
      comorbidades: Array.isArray(dados.comorbidades) ? dados.comorbidades : [],

      doencasExtras: Array.isArray(dados.doencasExtras)
        ? dados.doencasExtras
        : [],

      doencasNeurologicas: Array.isArray(dados.doencasNeurologicas)
        ? dados.doencasNeurologicas
        : [],

      sindromeDescricao: dados.sindromeDescricao || "",
      outrosDiagnosticos: dados.outrosDiagnosticos || "",
      remedios: dados.remedios || "",
      anotacoesPaciente: dados.anotacoesPaciente || "",
      areas: dados.areas || {},

     // Controle da avaliação inicial
avaliacaoInicial: dados.avaliacaoInicial || null,
avaliacaoInicialConcluida: dados.avaliacaoInicialConcluida === true,
avaliacaoInicialData: dados.avaliacaoInicialData || null,
historicoAvaliacaoInicial: dados.historicoAvaliacaoInicial || [],
      // Arquivos e históricos
      fotoPerfilUrl: dados.fotoPerfilUrl || "",
      consultas: Array.isArray(dados.consultas) ? dados.consultas : [],
      receitas: Array.isArray(dados.receitas) ? dados.receitas : [],
      atestados: Array.isArray(dados.atestados) ? dados.atestados : [],
    };

    const usuario = usuarioDaConta();

    const pacienteRef = doc(
      db,
      "usuarios",
      usuario.uid,
      "pacientes",
      novo.id,
    );

    await setDoc(pacienteRef, novo);

    return novo;
  }

  async function updateClient(idCliente, alteracoes) {
    const usuario = usuarioDaConta();

    if (!usuario) {
      throw new Error("Usuário não autenticado.");
    }

    const pacienteRef = doc(
      db,
      "usuarios",
      usuario.uid,
      "pacientes",
      idCliente,
    );

    await updateDoc(pacienteRef, alteracoes);
  }

  function getClient(idCliente) {
    return clients.find((c) => c.id === idCliente);
  }

  // ------------------------ AGENDAMENTOS

  // PF_CONFLITOS_AGENDA_V1: consulta ao servidor, sem confiar apenas na lista em memoria.
  async function validarDisponibilidadeAgendamento(novo, ignorarId = null) {
    if (!ativoPF(novo)) return;
    const usuario = usuarioDaConta();
    if (!usuario) throw new Error("Usuário não autenticado.");
    const intervalo = intervaloPF(novo);
    if (!intervalo) throw new Error("Informe uma data e um horário válidos.");
    const anterior = new Date(intervalo.inicio);
    anterior.setDate(anterior.getDate() - 1);
    const referencia = collection(db, "usuarios", usuario.uid, "agendamentos");
    const registros = await getDocsFromServer(query(referencia,
      where("data", ">=", diaLocalPF(anterior.getTime())),
      where("data", "<=", diaLocalPF(intervalo.fim))));
    if (auth.currentUser?.uid !== usuario.uid) throw new Error("Sessão alterada. Entre novamente.");
    const lista = registros.docs.map(registro => ({...registro.data(), id:registro.id}));
    const conflito = conflitoAgendamentoPF(lista, novo, ignorarId);
    if (conflito) {
      const erro = new Error(mensagemConflitoPF(conflito));
      erro.code = "proflex/horario-ocupado";
      throw erro;
    }
  }

  async function addAppointment(appt) {
    const registro = {
      id: novoId("apt"),
      createdAt: new Date().toISOString(),
      status: "confirmado",
      ...appt,
    };

    const usuario = usuarioDaConta();

    if (!usuario) {
      throw new Error("Usuário não autenticado.");
    }

    const agendamentoRef = doc(
      db,
      "usuarios",
      usuario.uid,
      "agendamentos",
      registro.id,
    );

    await validarDisponibilidadeAgendamento(registro);
    if (auth.currentUser?.uid !== usuario.uid) throw new Error("Sessão alterada.");
    await setDoc(agendamentoRef, registro);

    return registro;
  }

  async function updateAppointment(id, alteracoes) {
    const usuario = usuarioDaConta();

    if (!usuario) {
      throw new Error("Usuário não autenticado.");
    }

    const agendamentoRef = doc(db, "usuarios", usuario.uid, "agendamentos", id);

    // Cancelar/concluir nao exige disponibilidade; mudar horario ou reabrir exige.
    const camposAgenda = ["data", "hora", "horaFim", "duracaoMin", "professionalId", "tipo", "status"];
    if (camposAgenda.some(campo => Object.prototype.hasOwnProperty.call(alteracoes, campo))) {
      const anterior = await getDocFromServer(agendamentoRef);
      if (!anterior.exists()) throw new Error("Agendamento não encontrado.");
      const atual = anterior.data();
      const novo = {...atual, ...alteracoes};
      const mudouHorario = camposAgenda.filter(campo => campo !== "status").some(campo => novo[campo] !== atual[campo]);
      if (ativoPF(novo) && (mudouHorario || !ativoPF(atual))) {
        await validarDisponibilidadeAgendamento(novo, id);
      }
    }
    if (auth.currentUser?.uid !== usuario.uid) throw new Error("Sessão alterada.");
    await updateDoc(agendamentoRef, alteracoes);
  }

  async function deleteAppointment(id) {
    const usuario = usuarioDaConta();

    if (!usuario) {
      throw new Error("Usuário não autenticado.");
    }

    const agendamentoRef = doc(db, "usuarios", usuario.uid, "agendamentos", id);

    await deleteDoc(agendamentoRef);
  }
  async function salvarConsultasNoFirebase(idCliente, atualizarConsultas) {
    const usuario = usuarioDaConta();

    if (!usuario) {
      throw new Error("Usuário não autenticado.");
    }

    const pacienteRef = doc(
      db,
      "usuarios",
      usuario.uid,
      "pacientes",
      idCliente,
    );

    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(pacienteRef);
      usuarioDaConta();

      if (!snapshot.exists()) {
        throw new Error("Paciente não encontrado.");
      }

     const dadosPaciente = snapshot.data();
const consultasAtuais = dadosPaciente.consultas || [];

const resultado = atualizarConsultas(
  consultasAtuais,
  dadosPaciente
);

const consultasAtualizadas = Array.isArray(resultado)
  ? resultado
  : resultado.consultas;

const ultimoNumeroConsulta = Math.max(
  Number(dadosPaciente.ultimoNumeroConsulta) || 1,
  ...consultasAtuais.map((c) => Number(c.numero) || 0),
  ...consultasAtualizadas.map((c) => Number(c.numero) || 0)
);

transaction.update(pacienteRef, {
  consultas: consultasAtualizadas,
  ultimoNumeroConsulta,
});
    });
  }

  // ------------------------ CONSULTAS (PRONTUÁRIO)

  function proximoNumeroConsulta(cliente) {
    const n = (cliente.consultas?.length || 0) + 1;
    return n < 10 ? `0${n}` : String(n);
  }

  async function addConsulta(
    idCliente,
    {
      dataISO,
      hora,
      texto = "",
      queixa = "",
      avaliacao = "",
      procedimentos = "",
      evolucao = "",
      conduta = "",
    },
  ) {
    const nova = {
      id: novoId("con"),
      numero: "",
      dataISO,
      hora,
      texto,
      queixa,
      avaliacao,
      procedimentos,
      evolucao,
      conduta,
      fotos: [],
    };

await salvarConsultasNoFirebase(
  idCliente,
  (consultasAtuais, dadosPaciente) => {
    const maiorNumero = Math.max(
      1,
      Number(dadosPaciente.ultimoNumeroConsulta) || 1,
      ...consultasAtuais.map((c) => Number(c.numero) || 0),
    );

    const proximoNumero = String(maiorNumero + 1).padStart(2, "0");

    nova.numero = proximoNumero;

    return [nova, ...consultasAtuais];
  }
);



    return nova;
  }

  async function updateConsulta(idCliente, idConsulta, alteracoes) {
    await salvarConsultasNoFirebase(idCliente, (consultasAtuais) => {
      const consultaExiste = consultasAtuais.some(
        (consulta) => consulta.id === idConsulta,
      );

      if (!consultaExiste) {
        throw new Error("Consulta não encontrada.");
      }

      return consultasAtuais.map((consulta) =>
        consulta.id === idConsulta ? { ...consulta, ...alteracoes } : consulta,
      );
    });
  }

  async function deleteConsultas(idCliente, idsConsultas) {
    usuarioDaConta();
    if (!idsConsultas?.length) return;

    if (
      !window.confirm(
        "Tem certeza que deseja excluir as consultas selecionadas?",
      )
    ) {
      return;
    }

    const autorizado = await confirmarSenhaParaExclusao();
    usuarioDaConta();

    if (!autorizado) {
      return;
    }

    const cliente = clients.find((c) => c.id === idCliente);

    if (!cliente) {
      throw new Error("Paciente não encontrado.");
    }

   await salvarConsultasNoFirebase(idCliente, (consultasAtuais) => {
  const consultaInicialSelecionada = consultasAtuais.some(
    (consulta) =>
      idsConsultas.includes(consulta.id) &&
      Number(consulta.numero) === 1
  );

  if (consultaInicialSelecionada) {
    throw new Error(
      "A Consulta 01 não pode ser excluída."
    );
  }

  return consultasAtuais.filter(
    (consulta) => !idsConsultas.includes(consulta.id)
  );
});
  }

  async function deleteClient(idCliente) {
    usuarioDaConta();
    if (!window.confirm("Tem certeza que deseja excluir este paciente?")) {
      return;
    }

    if (!window.confirm("Essa ação é irreversível. Confirmar exclusão?")) {
      return;
    }

    const autorizado = await confirmarSenhaParaExclusao();
    usuarioDaConta();

    if (!autorizado) {
      return;
    }

    const cliente = clients.find((c) => c.id === idCliente);

    const usuario = usuarioDaConta();

    if (!usuario) {
      throw new Error("Usuário não autenticado.");
    }

    const pacienteRef = doc(
      db,
      "usuarios",
      usuario.uid,
      "pacientes",
      idCliente,
    );

    await deleteDoc(pacienteRef);

    if (cliente?.email) {
      const subject = encodeURIComponent("Confirmação de exclusão de cadastro");

      const body = encodeURIComponent(
        `Olá ${cliente.nome},\n\nSeu cadastro/consultas foram excluídos conforme solicitação.\n\nAtt,\nEquipe`,
      );

      window.open(
        `mailto:${cliente.email}?subject=${subject}&body=${body}`,
        "_blank",
      );
    }
  }

  // ------------------------ RELATÓRIO PDF

  function gerarRelatorioPDF(cliente, consultasSelecionadas) {
    const doc = new jsPDF({
      unit: "pt",
      format: "a4",
    });

    const linha = (t, x = 40, y) => {
      doc.text(String(t), x, y);
      return y + 18;
    };

    let y = 50;

    doc.setFontSize(16);
    y = linha(`Relatório de Consultas - ${cliente.nome}`, 40, y);

    doc.setFontSize(11);

    y = linha(
      `Nascimento: ${cliente.nascimento || "-"}  |  Peso: ${cliente.peso || "-"}  |  Altura: ${cliente.altura || "-"}`,
      40,
      y,
    );

    y = linha(
      `Comorbidades: ${(cliente.comorbidades || []).join(", ") || "-"}`,
      40,
      y,
    );

    y = linha(
      `Outros diagnósticos: ${cliente.outrosDiagnosticos || "-"}`,
      40,
      y,
    );

    y = linha(`Remédios: ${cliente.remedios || "-"}`, 40, y);

    y += 10;

    consultasSelecionadas.forEach((cons, idx) => {
      doc.setFontSize(13);

      y = linha(
        `Consulta ${cons.numero} — ${cons.dataISO} ${cons.hora || ""}`,
        40,
        y,
      );

      doc.setFontSize(11);

      const wrap = (txt, max = 90) => {
        const arr = [];
        let s = String(txt || "");

        while (s.length) {
          arr.push(s.slice(0, max));
          s = s.slice(max);
        }

        return arr;
      };

      wrap(cons.texto, 90).forEach((row) => {
        y = linha(row, 50, y);

        if (y > 780) {
          doc.addPage();
          y = 50;
        }
      });

      if (cons.fotos?.length) {
        y = linha(
          `Fotos anexadas: ${cons.fotos.length} (visualize no sistema)`,
          50,
          y,
        );
      }

      y += 10;

      if (y > 780 && idx < consultasSelecionadas.length - 1) {
        doc.addPage();
        y = 50;
      }
    });

    doc.save(`relatorio_${cliente.nome.replace(/\s+/g, "_")}.pdf`);
  }

  // ------------------------ UPLOAD DE FOTOS (CLOUDINARY)

  async function salvarFotoPerfil(idCliente, arquivo) {
    if (!idCliente || !arquivo) return null;
    usuarioDaConta();

    const url = await salvarFotoTeste(arquivo);
    usuarioDaConta();

    await updateClient(idCliente, {
      fotoPerfilUrl: url,
    });

    return url;
  }

  async function salvarFotosDaConsulta(idCliente, idConsulta, arquivos) {
    if (!idCliente || !idConsulta || !arquivos?.length) {
      return [];
    }

    const limitar = Array.from(arquivos).slice(0, 3);
    const urls = [];

    for (const arquivo of limitar) {
      usuarioDaConta();
      const url = await salvarFotoTeste(arquivo);
      usuarioDaConta();
      urls.push(url);
    }

    await salvarConsultasNoFirebase(idCliente, (consultasAtuais) => {
      const consultaExiste = consultasAtuais.some(
        (consulta) => consulta.id === idConsulta,
      );

      if (!consultaExiste) {
        throw new Error("Consulta não encontrada.");
      }

      return consultasAtuais.map((consulta) =>
        consulta.id === idConsulta
          ? {
              ...consulta,
              fotos: [...(consulta.fotos || []), ...urls],
            }
          : consulta,
      );
    });

    return urls;
  }
  // ------------------------ CONTEXTO

  const valor = useMemo(
    () => ({
      tipoPerfil,
      perfilUsuario,
      contaUid: uid,

      // Pacientes
      clients,
      clientsLoading,
      clientsError,
      setClients,
      getClient,
      addClient,
      updateClient,
      deleteClient,

      // Agenda
      appointments,
      setAppointments,
      addAppointment,
      validarDisponibilidadeAgendamento,
      updateAppointment,
      deleteAppointment,

      // Profissionais (NOVO)
      professionals,
      activeProfessionals,
      addProfessional,
      updateProfessional,
      getProfessional,
      deactivateProfessional,
      activateProfessional,

      // Consultas
      addConsulta,
      updateConsulta,
      deleteConsultas,

      // Arquivos
      salvarFotoPerfil,
      salvarFotosDaConsulta,

      // Utilitários
      gerarRelatorioPDF,
      COMORBIDADES,
    }),
    [
      clients,
      clientsLoading,
      clientsError,
      appointments,
      professionals,
      tipoPerfil,
      perfilUsuario,
    ],
  );

  return <AppContext.Provider value={valor}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);

  if (!ctx) {
    throw new Error("useApp deve ser usado dentro de AppProvider");
  }

  return ctx;
}
