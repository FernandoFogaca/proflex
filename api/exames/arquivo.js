import { randomUUID } from "node:crypto";
import { verificarPdfRemotoPF } from "../../src/services/validacaoPdfServidor.js";
import { validarPedidoArquivoPF, arquivoClinicoRecentePF, planearArquivoPF } from "../../src/services/arquivoClinicoEstado.js";

import { v2 as cloudinary } from "cloudinary";
import {
  cert,
  getApp,
  getApps,
  initializeApp,
} from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import {
  FieldValue,
  getFirestore,
} from "firebase-admin/firestore";

const ID = /^[A-Za-z0-9_-]{1,128}$/;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LIMITE = 10 * 1024 * 1024;

function adminApp() {
  if (getApps().length) return getApp();

  const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (!json) {
    throw new Error("Firebase Admin não configurado.");
  }

  return initializeApp({
    credential: cert(JSON.parse(json)),
  });
}

function configurarCloudinary() {
  const {
    CLOUDINARY_CLOUD_NAME: cloud_name,
    CLOUDINARY_API_KEY: api_key,
    CLOUDINARY_API_SECRET: api_secret,
  } = process.env;

  if (!cloud_name || !api_key || !api_secret) {
    throw new Error("Cloudinary não configurado.");
  }

  cloudinary.config({
    cloud_name,
    api_key,
    api_secret,
    secure: true,
  });
}

function idValido(valor) {
  return typeof valor === "string" && ID.test(valor);
}

function texto(valor, max) {
  return (
    typeof valor === "string" &&
    valor.trim().length <= max
  );
}

function prefixo(uid, pacienteId) {
  return `proflex-exames/${uid}/${pacienteId}/`;
}

function validarCaminho(publicId, uid, pacienteId, resourceType) {
  if (
    typeof publicId !== "string" ||
    !publicId.startsWith(prefixo(uid, pacienteId))
  ) {
    return null;
  }

  const nome = publicId.slice(
    prefixo(uid, pacienteId).length
  );

  const uuid =
    resourceType === "raw"
      ? nome.replace(/\.pdf$/i, "")
      : nome;

  if (!UUID.test(uuid)) return null;

  if (
    resourceType === "raw" &&
    nome !== `${uuid}.pdf`
  ) {
    return null;
  }

  if (
    resourceType === "image" &&
    nome !== uuid
  ) {
    return null;
  }

  return uuid;
}

export default async function handler(req, res) {
  const inicioLeitura = Date.now();
  const temposLeitura = {};
  let ultimoMarco = inicioLeitura;
  const marcarLeitura = (nome) => {
    const agora = Date.now();
    temposLeitura[nome] = agora - ultimoMarco;
    ultimoMarco = agora;
  };
  const reportarLeitura = (acao) => {
    marcarLeitura("resposta");
    const total = Date.now() - inicioLeitura;
    res.setHeader("Server-Timing", Object.entries({ ...temposLeitura, total })
      .map(([nome, ms]) => `${nome};dur=${ms}`).join(", "));
    if (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === "development") {
      console.info("[PROFLEX-LEITURA]", acao, JSON.stringify({ ...temposLeitura, total }));
    }
  };
  let etapaDiagnostico = "inicio";
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");

    return res.status(405).json({
      erro: "Método não permitido.",
    });
  }

  try {
    const authorization = req.headers.authorization || "";

    if (!authorization.startsWith("Bearer ")) {
      return res.status(401).json({
        erro: "É necessário iniciar sessão.",
      });
    }

    etapaDiagnostico = "firebase-init";
    const app = adminApp();

    etapaDiagnostico = "firebase-token";
    const usuario = await getAuth(app).verifyIdToken(
      authorization.slice(7).trim(),
      true
    );

    marcarLeitura("autenticacao");
    if (!usuario.email_verified) {
      return res.status(403).json({
        erro: "E-mail não verificado.",
      });
    }

    const entrada = req.body || {};
    const { acao, pacienteId } = entrada;

    // PF_CONFIG_DOCUMENTOS: configurações por conta, não por paciente.
    if (["ler-perfil-documentos", "salvar-perfil-documentos"].includes(acao)) {
      const ref = getFirestore(app).collection("usuarios").doc(usuario.uid)
        .collection("configuracoes").doc("documentos");
      const limites = { nome: 160, registro: 80, email: 160, telefone: 60, endereco: 300 };
      if (acao === "ler-perfil-documentos") {
        const snap = await ref.get();
        const dados = snap.data() || {};
        const perfil = Object.fromEntries(Object.keys(limites).map(k => [k, typeof dados[k] === "string" ? dados[k].slice(0, limites[k]) : ""]));
        return res.status(200).json({ perfil });
      }
      const p = entrada.perfil;
      if (!p || Object.entries(limites).some(([k,n]) => typeof p[k] !== "string" || p[k].trim().length > n) || !p.nome.trim() || !p.registro.trim()) {
        return res.status(400).json({ erro: "Confira nome, registro e os demais dados profissionais." });
      }
      const perfil = Object.fromEntries(Object.keys(limites).map(k => [k,p[k].trim()]));
      await ref.set({ ...perfil, atualizadoEm: FieldValue.serverTimestamp(), atualizadoPor: usuario.uid }, { merge: true });
      return res.status(200).json({ perfil });
    }


    if (!idValido(pacienteId)) {
      return res.status(400).json({
        erro: "Paciente inválido.",
      });
    }

    const db = getFirestore(app);

    const pacienteRef = db
      .collection("usuarios")
      .doc(usuario.uid)
      .collection("pacientes")
      .doc(pacienteId);

    etapaDiagnostico = "firestore-paciente";
    const paciente = await pacienteRef.get();
    marcarLeitura("paciente");

    if (!paciente.exists) {
      return res.status(403).json({
        erro: "Acesso não autorizado.",
      });
    }

    // PF_ARQUIVAMENTO_CLINICO_V1: preserve original records and write an audit event atomically.
    if (acao === "arquivo-clinico") {
      if (!validarPedidoArquivoPF(entrada)) return res.status(400).json({erro:"Pedido de arquivamento inválido."});
      if (!arquivoClinicoRecentePF(usuario)) return res.status(403).json({erro:"Confirme novamente sua senha para esta operação."});
      const eventoId = randomUUID();
      const agora = new Date().toISOString();
      const resultado = await db.runTransaction(async tx => {
        const atual = await tx.get(pacienteRef);
        const plano = planearArquivoPF(atual.exists ? atual.data() : null, entrada, usuario.uid, agora);
        if (plano.status !== 200 || !plano.alterados) return plano;
        tx.update(pacienteRef, plano.alteracoes);
        tx.create(pacienteRef.collection("historicoArquivamento").doc(eventoId), {
          alvo:entrada.alvo, operacao:entrada.operacao, ids:plano.ids || [], motivo:entrada.motivo.trim(),
          autorUid:usuario.uid, alteradoEm:FieldValue.serverTimestamp(),
        });
        return plano;
      });
      return resultado.status === 200
        ? res.status(200).json({alterados:resultado.alterados})
        : res.status(resultado.status).json({erro:resultado.erro});
    }

    const colecao = pacienteRef.collection("exames");

    // PF_DOCUMENTOS_HISTORICO: mesma coleção protegida, estado separado dos exames.
    if (acao === "listar-documentos") {
      const snapshot = await colecao.where("estado", "==", "documento").get();
      const documentos = snapshot.docs.flatMap((registro) => {
        const d = registro.data();
        if (d.pacienteId !== pacienteId || d.categoria !== "documento") return [];
        return [{
          id: registro.id, tipo: d.tipoExame, nomeArquivo: d.nomeArquivo,
          status: d.statusDocumento === "cancelado" ? "cancelado" : "rascunho",
          criadoEm: d.criadoEm?.toDate?.().toISOString() || null,
          autor: d.autorDocumento || "Conta autenticada",
          canceladoEm: d.canceladoEm?.toDate?.().toISOString() || null,
          canceladoPor: d.canceladoPor || "", motivoCancelamento: d.motivoCancelamento || "",
        }];
      }).sort((a,b) => String(b.criadoEm || "").localeCompare(String(a.criadoEm || "")));
      return res.status(200).json({ documentos });
    }

    if (["abrir-documento", "cancelar-documento"].includes(acao)) {
      const id = entrada.exameId;
      if (!idValido(id)) return res.status(400).json({ erro: "Documento inválido." });
      const ref = colecao.doc(id);
      const autorizado = (d) => d && d.pacienteId === pacienteId &&
        d.estado === "documento" && d.categoria === "documento" &&
        d.cloudResourceType === "raw" && d.cloudFormat === "pdf" &&
        validarCaminho(d.cloudPublicId, usuario.uid, pacienteId, "raw") === id;
      if (acao === "cancelar-documento") {
        const motivo = typeof entrada.motivo === "string" ? entrada.motivo.trim() : "";
        if (!motivo || motivo.length > 300) return res.status(400).json({ erro: "Informe o motivo (até 300 caracteres)." });
        const resultado = await db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          const d = snap.data();
          if (!autorizado(d)) return false;
          if (d.statusDocumento === "cancelado") return true;
          tx.update(ref, {
            statusDocumento: "cancelado", motivoCancelamento: motivo,
            canceladoPorUid: usuario.uid, canceladoPor: String(usuario.name || usuario.email || "Conta autenticada").slice(0,200),
            canceladoEm: FieldValue.serverTimestamp(), atualizadoEm: FieldValue.serverTimestamp(),
          });
          return true;
        });
        if (!resultado) return res.status(403).json({ erro: "Documento não autorizado." });
        return res.status(200).json({ cancelado: true });
      }
      const snap = await ref.get();
      const d = snap.data();
      if (!autorizado(d)) return res.status(403).json({ erro: "Documento não autorizado." });
      configurarCloudinary();
      const url = cloudinary.utils.private_download_url(d.cloudPublicId, d.cloudFormat, {
        resource_type: "raw", type: "authenticated", expires_at: Math.floor(Date.now()/1000)+120,
      });
      return res.status(200).json({ url });
    }


    // Contagem independente da galeria, sem URLs nem download de arquivos.
    if (acao === "contar-anexos") {
      const registros = await colecao.where("estado", "==", "pronto")
        .select("categoria", "tipoExame").get();
      let fotos = 0;
      let exames = 0;
      for (const registro of registros.docs) {
        const dados = registro.data();
        const categoria = dados.categoria || (String(dados.tipoExame || "").toLowerCase().startsWith("foto") ? "foto_clinica" : "exame");
        if (categoria === "foto_clinica") fotos++;
        else if (categoria === "exame") exames++;
      }
      return res.status(200).json({ fotos, exames });
    }


    etapaDiagnostico = "cloudinary-config";
    configurarCloudinary();

    etapaDiagnostico = "listagem";
    if (acao === "listar") {
      const snapshot = await colecao.where("estado", "==", "pronto").limit(100).get();
      marcarLeitura("listagem");
      const exames = snapshot.docs.map((registro) => {
        const dados = registro.data();
        const categoria = dados.categoria || (String(dados.tipoExame || "").toLowerCase().startsWith("foto") ? "foto_clinica" : "exame");
        let preview = {};
        // Same ownership, state, path and format validation as the individual opening endpoint.
        if (entrada.incluirFotos === true && categoria === "foto_clinica") {
          if (dados.pacienteId === pacienteId && dados.estado === "pronto" &&
              dados.cloudResourceType === "image" &&
              ["jpg", "jpeg", "png"].includes(dados.cloudFormat) &&
              validarCaminho(dados.cloudPublicId, usuario.uid, pacienteId, "image")) {
            try {
              preview = { url: cloudinary.utils.private_download_url(
                dados.cloudPublicId, dados.cloudFormat, {
                  resource_type: "image", type: "authenticated",
                  expires_at: Math.floor(Date.now() / 1000) + 120,
                }) };
            } catch {
              preview = { url: "", erroUrl: "Não foi possível autorizar a fotografia." };
            }
          } else {
            preview = { url: "", erroUrl: "Arquivo não autorizado." };
          }
        }
        return {
          ...preview,
          id: registro.id,
          pacienteId: dados.pacienteId,
          tipoExame: dados.tipoExame,
          categoria,
          dataExame: dados.dataExame,
          origem: dados.origem || "",
          observacoes: dados.observacoes || "",
          consultaId: dados.consultaId || "",
          nomeArquivo: dados.nomeArquivo,
          tipoArquivo: dados.tipoArquivo,
          tamanhoArquivo: dados.tamanhoArquivo,
          estado: dados.estado,
        };
      });
      exames.sort((a, b) => String(b.dataExame || "").localeCompare(String(a.dataExame || "")));
      reportarLeitura("listar");
      return res.status(200).json({ exames });
    }

    if (acao === "confirmar") {
      const {
        publicId,
        resourceType,
        categoria = "exame",
        tipoExame,
        dataExame,
        origem = "",
        observacoes = "",
        consultaId = "",
        nomeArquivo = "",
      } = entrada;

      if (
        !["image", "raw"].includes(resourceType) ||
        !["exame", "foto_clinica", "documento", "foto_perfil"].includes(categoria) ||
        (["foto_clinica", "foto_perfil"].includes(categoria) && resourceType !== "image") ||
        (categoria === "foto_perfil" && (consultaId !== "" || tipoExame !== "Fotografia de perfil")) ||
        (categoria === "documento" && (resourceType !== "raw" || !["Relatório clínico", "Declaração de comparecimento", "Atestado de afastamento", "Receita"].includes(tipoExame) || consultaId !== "")) ||
        !validarCaminho(
          publicId,
          usuario.uid,
          pacienteId,
          resourceType
        )
      ) {
        return res.status(400).json({
          erro: "Identificação do arquivo inválida.",
        });
      }

      if (
        !texto(tipoExame, 100) ||
        !tipoExame.trim() ||
        typeof dataExame !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(dataExame) ||
        !texto(origem, 150) ||
        !texto(observacoes, 2000) ||
        !texto(nomeArquivo, 180) ||
        !nomeArquivo ||
        (consultaId !== "" && !idValido(consultaId))
      ) {
        return res.status(400).json({
          erro: "Dados do exame inválidos.",
        });
      }

      const remoto = await cloudinary.api.resource(
        publicId,
        {
          resource_type: resourceType,
          type: "authenticated",
        }
      );

      const formatoValido =
        resourceType === "raw"
          ? (remoto.format === "pdf" || (remoto.format == null && remoto.public_id.toLowerCase().endsWith(".pdf")))
          : ["jpg", "jpeg", "png"].includes(
              remoto.format
            );

      if (
        remoto.public_id !== publicId ||
        remoto.resource_type !== resourceType ||
        remoto.type !== "authenticated" ||
        !Number.isSafeInteger(remoto.bytes) ||
        remoto.bytes < 1 ||
        remoto.bytes > LIMITE ||
        !formatoValido
      ) {
        return res.status(400).json({
          erro: "O arquivo recebido não é permitido.",
        });
      }

      // Confirm the protected remote contents before creating any clinical reference.
      if (resourceType === "raw") {
        etapaDiagnostico = "validacao-pdf";
        if (!(await verificarPdfRemotoPF(cloudinary, publicId, remoto.bytes))) {
          return res.status(400).json({ erro: "PDF inválido, incompleto ou com estrutura não reconhecida." });
        }
      }

      const exameId = validarCaminho(
        publicId,
        usuario.uid,
        pacienteId,
        resourceType
      );

      const dadosRegistro = {
        ...(categoria === "documento" ? {
          statusDocumento: "rascunho", autorDocumentoUid: usuario.uid,
          autorDocumento: String(usuario.name || usuario.email || "Conta autenticada").slice(0,200),
        } : {}),
        pacienteId,
        categoria,
        tipoExame: tipoExame.trim(),
        dataExame,
        origem: origem.trim(),
        observacoes: observacoes.trim(),
        consultaId,
        nomeArquivo,
        tipoArquivo:
          resourceType === "raw"
            ? "application/pdf"
            : remoto.format === "png"
              ? "image/png"
              : "image/jpeg",
        tamanhoArquivo: remoto.bytes,
        cloudPublicId: publicId,
        cloudResourceType: resourceType,
        cloudFormat: resourceType === "raw" ? "pdf" : remoto.format,
        estado: categoria === "documento" ? "documento" : categoria === "foto_perfil" ? "perfil" : "pronto",
        criadoEm: FieldValue.serverTimestamp(),
        atualizadoEm: FieldValue.serverTimestamp(),
      };
      if (categoria === "foto_perfil") {
        // Atualização atômica: referência e registro protegido pertencem ao mesmo paciente.
        // Fotos anteriores são preservadas, sem exclusão automática.
        await db.runTransaction(async tx => {
          const atual = await tx.get(pacienteRef);
          if (!atual.exists) throw new Error("Paciente indisponível.");
          tx.create(colecao.doc(exameId), dadosRegistro);
          tx.update(pacienteRef, { fotoPerfilId: exameId });
        });
      } else {
        await colecao.doc(exameId).create(dadosRegistro);
      }

      return res.status(200).json({
        id: exameId,
      });
    }

    const { exameId } = entrada;

    if (!idValido(exameId)) {
      return res.status(400).json({
        erro: "Exame inválido.",
      });
    }

    const registroRef = colecao.doc(exameId);
    const registro = await registroRef.get();
    marcarLeitura("registro");

    if (!registro.exists) {
      return res.status(404).json({
        erro: "Exame não encontrado.",
      });
    }

    const exame = registro.data();

    if (acao === "abrir-foto-perfil") {
      if (paciente.data()?.fotoPerfilId !== exameId ||
          exame.pacienteId !== pacienteId || exame.estado !== "perfil" ||
          exame.categoria !== "foto_perfil" || exame.cloudResourceType !== "image" ||
          !["jpg", "jpeg", "png"].includes(exame.cloudFormat) ||
          validarCaminho(exame.cloudPublicId, usuario.uid, pacienteId, "image") !== exameId) {
        return res.status(403).json({ erro: "Fotografia não autorizada." });
      }
      const url = cloudinary.utils.private_download_url(exame.cloudPublicId, exame.cloudFormat, {
        resource_type: "image", type: "authenticated", expires_at: Math.floor(Date.now()/1000)+120,
      });
      return res.status(200).json({ url });
    }

    if (
      exame.pacienteId !== pacienteId ||
      exame.estado !== "pronto" ||
      !["image", "raw"].includes(exame.cloudResourceType) ||
      !validarCaminho(
        exame.cloudPublicId,
        usuario.uid,
        pacienteId,
        exame.cloudResourceType
      ) ||
      !["pdf", "jpg", "jpeg", "png"].includes(
        exame.cloudFormat
      )
    ) {
      return res.status(403).json({
        erro: "Arquivo não autorizado.",
      });
    }

    if (acao === "abrir") {
      const url = cloudinary.utils.private_download_url(
        exame.cloudPublicId,
        exame.cloudFormat,
        {
          resource_type: exame.cloudResourceType,
          type: "authenticated",
          expires_at:
            Math.floor(Date.now() / 1000) + 120,
        }
      );

      reportarLeitura("abrir");
      return res.status(200).json({ url });
    }

    if (acao === "excluir") {
      const resposta = await cloudinary.uploader.destroy(
        exame.cloudPublicId,
        {
          resource_type: exame.cloudResourceType,
          type: "authenticated",
          invalidate: true,
        }
      );

      if (
        !["ok", "not found"].includes(resposta.result)
      ) {
        throw new Error("A exclusão do arquivo falhou.");
      }

      await registroRef.delete();

      return res.status(200).json({
        excluido: true,
      });
    }

    if (acao === "vincular") {
      const consultaId = entrada.consultaId || "";

      if (
        consultaId !== "" &&
        !idValido(consultaId)
      ) {
        return res.status(400).json({
          erro: "Consulta inválida.",
        });
      }

      await registroRef.update({
        consultaId,
        atualizadoEm: FieldValue.serverTimestamp(),
      });

      return res.status(200).json({
        vinculado: true,
      });
    }

    return res.status(400).json({
      erro: "Operação inválida.",
    });

  } catch (erro) {
    const mensagemDiag = String(erro?.message || erro?.error?.message || "");
    const codigoDiag = String(erro?.code || erro?.http_code || "sem-codigo");
    console.error("[PROFLEX-DIAG-V2] " + JSON.stringify({
      api: "arquivo.js",
      etapa: etapaDiagnostico,
      codigo: /^[a-zA-Z0-9_/-]{1,60}$/.test(codigoDiag) ? codigoDiag : "outro",
      firebase: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON),
      cloudName: Boolean(process.env.CLOUDINARY_CLOUD_NAME),
      apiKey: Boolean(process.env.CLOUDINARY_API_KEY),
      apiSecret: Boolean(process.env.CLOUDINARY_API_SECRET),
      configuracaoAusente: /n[aã]o configurado|missing.*(key|secret)/i.test(mensagemDiag),
      permissao: /permission|denied|forbidden/i.test(mensagemDiag),
      credencial: /credential|invalid_grant|private key|unauthorized/i.test(mensagemDiag),
      projeto: /project.?id|project id/i.test(mensagemDiag),
      indice: /index|failed.precondition/i.test(mensagemDiag),
      rede: /network|timeout|ENOTFOUND|ECONN|unavailable/i.test(mensagemDiag)
    }));

    if (String(erro?.code || "").startsWith("auth/")) {
      return res.status(401).json({
        erro: "Sessão inválida ou expirada.",
      });
    }

    if (
      erro.code === 6 ||
      erro.code === "already-exists"
    ) {
      return res.status(409).json({
        erro: "Exame já registado.",
      });
    }

    console.error(
      "Erro na gestão de exames:",
      erro.code || "server-error"
    );

    return res.status(500).json({
      erro: "Não foi possível concluir a operação.",
    });
  }
}
