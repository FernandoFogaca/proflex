
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";

import {
  deleteObject,
  getBlob,
  ref,
  uploadBytes,
} from "firebase/storage";

import { auth, db, storage } from "./firebase.js";

const LIMITE = 10 * 1024 * 1024;
const TIPOS = ["application/pdf", "image/jpeg", "image/png"];
const ID_VALIDO = /^[A-Za-z0-9_-]{1,128}$/;

function usuarioAutenticado() {
  const usuario = auth.currentUser;

  if (!usuario || !usuario.emailVerified) {
    throw new Error("É necessário estar autenticado.");
  }

  return usuario;
}

function validarId(valor) {
  const id = String(valor || "");

  if (!ID_VALIDO.test(id)) {
    throw new Error("Identificador inválido.");
  }

  return id;
}

function colecaoExames(uid, pacienteId) {
  return collection(
    db,
    "usuarios",
    uid,
    "pacientes",
    validarId(pacienteId),
    "exames"
  );
}

function caminhoArquivo(uid, pacienteId, exameId) {
  return `exames/${uid}/${validarId(pacienteId)}/${validarId(exameId)}/arquivo`;
}

export function validarArquivoExame(arquivo) {
  if (!arquivo || !TIPOS.includes(arquivo.type)) {
    throw new Error("Selecione um PDF, JPG ou PNG.");
  }

  if (arquivo.size < 1 || arquivo.size > LIMITE) {
    throw new Error("O arquivo deve ter até 10 MB.");
  }

  const extensao = arquivo.name.split(".").pop().toLowerCase();

  const valido =
    (arquivo.type === "application/pdf" && extensao === "pdf") ||
    (arquivo.type === "image/png" && extensao === "png") ||
    (arquivo.type === "image/jpeg" &&
      ["jpg", "jpeg"].includes(extensao));

  if (!valido) {
    throw new Error("A extensão não corresponde ao formato.");
  }
}

async function verificarAssinatura(arquivo) {
  const bytes = new Uint8Array(
    await arquivo.slice(0, 8).arrayBuffer()
  );

  const assinatura =
    arquivo.type === "application/pdf"
      ? [37, 80, 68, 70, 45]
      : arquivo.type === "image/png"
        ? [137, 80, 78, 71, 13, 10, 26, 10]
        : [255, 216, 255];

  if (!assinatura.every((valor, i) => bytes[i] === valor)) {
    throw new Error("O conteúdo do arquivo não corresponde ao formato.");
  }
}

export function acompanharExames(pacienteId, receber, falhar) {
  const usuario = usuarioAutenticado();

  return onSnapshot(
    colecaoExames(usuario.uid, pacienteId),
    (snapshot) => {
      const exames = snapshot.docs
        .map((item) => ({
          ...item.data(),
          id: item.id,
        }))
        .filter((item) => item.estado === "pronto");

      exames.sort((a, b) =>
        String(b.dataExame).localeCompare(String(a.dataExame))
      );

      receber(exames);
    },
    falhar
  );
}

export async function salvarExame(pacienteId, dados) {
  const usuario = usuarioAutenticado();
  const paciente = validarId(pacienteId);

  validarArquivoExame(dados.arquivo);
  await verificarAssinatura(dados.arquivo);

  const tipoExame = String(dados.tipoExame || "").trim();
  const dataExame = String(dados.dataExame || "");
  const origem = String(dados.origem || "").trim();
  const observacoes = String(dados.observacoes || "").trim();
  const consultaId = String(dados.consultaId || "");

  if (!tipoExame || tipoExame.length > 100) {
    throw new Error("Informe o tipo de exame.");
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataExame)) {
    throw new Error("Informe a data do exame.");
  }

  if (origem.length > 150 || observacoes.length > 2000) {
    throw new Error("Os dados informados são muito extensos.");
  }

  if (consultaId && !ID_VALIDO.test(consultaId)) {
    throw new Error("Consulta inválida.");
  }

  const registro = doc(colecaoExames(usuario.uid, paciente));

  const storagePath = caminhoArquivo(
    usuario.uid,
    paciente,
    registro.id
  );

  const arquivoRef = ref(storage, storagePath);

  await setDoc(registro, {
    pacienteId: paciente,
    tipoExame,
    dataExame,
    origem,
    observacoes,
    consultaId,
    nomeArquivo: dados.arquivo.name.slice(0, 180),
    tipoArquivo: dados.arquivo.type,
    tamanhoArquivo: dados.arquivo.size,
    storagePath,
    estado: "pendente",
    criadoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp(),
  });

  try {
    await uploadBytes(arquivoRef, dados.arquivo, {
      contentType: dados.arquivo.type,
      contentDisposition: "attachment",
      cacheControl: "private, no-store",
    });

    await updateDoc(registro, {
      estado: "pronto",
      atualizadoEm: serverTimestamp(),
    });

    return registro.id;
  } catch (erro) {
    try {
      await deleteObject(arquivoRef);
    } catch (e) {
      console.error("Limpeza do arquivo:", e);
    }

    try {
      await deleteDoc(registro);
    } catch (e) {
      console.error("Limpeza do registro:", e);
    }

    throw new Error("Não foi possível guardar o exame.");
  }
}

export async function vincularExame(pacienteId, exameId, consultaId) {
  const usuario = usuarioAutenticado();
  const vinculo = String(consultaId || "");

  if (vinculo && !ID_VALIDO.test(vinculo)) {
    throw new Error("Consulta inválida.");
  }

  await updateDoc(
    doc(colecaoExames(usuario.uid, pacienteId), validarId(exameId)),
    {
      consultaId: vinculo,
      atualizadoEm: serverTimestamp(),
    }
  );
}

function referenciaPrivada(pacienteId, exame) {
  const usuario = usuarioAutenticado();

  const caminho = caminhoArquivo(
    usuario.uid,
    pacienteId,
    exame.id
  );

  if (
    exame.pacienteId !== String(pacienteId) ||
    exame.storagePath !== caminho
  ) {
    throw new Error("O arquivo não pertence a este paciente.");
  }

  return ref(storage, caminho);
}

export async function carregarArquivoExame(pacienteId, exame) {
  if (exame.estado !== "pronto") {
    throw new Error("Arquivo ainda indisponível.");
  }

  return getBlob(referenciaPrivada(pacienteId, exame), LIMITE);
}

export async function excluirExame(pacienteId, exame) {
  const usuario = usuarioAutenticado();
  const arquivoRef = referenciaPrivada(pacienteId, exame);

  try {
    await deleteObject(arquivoRef);
  } catch (erro) {
    if (erro.code !== "storage/object-not-found") {
      throw erro;
    }
  }

  await deleteDoc(
    doc(colecaoExames(usuario.uid, pacienteId), validarId(exame.id))
  );
}
