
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

    const app = adminApp();

    const usuario = await getAuth(app).verifyIdToken(
      authorization.slice(7).trim(),
      true
    );

    if (!usuario.email_verified) {
      return res.status(403).json({
        erro: "E-mail não verificado.",
      });
    }

    const entrada = req.body || {};
    const { acao, pacienteId } = entrada;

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

    const paciente = await pacienteRef.get();

    if (!paciente.exists) {
      return res.status(403).json({
        erro: "Acesso não autorizado.",
      });
    }

    const colecao = pacienteRef.collection("exames");

    configurarCloudinary();

    if (acao === "listar") {
      const snapshot = await colecao.where("estado", "==", "pronto").limit(100).get();
      const exames = snapshot.docs.map((registro) => {
        const dados = registro.data();
        return {
          id: registro.id,
          pacienteId: dados.pacienteId,
          tipoExame: dados.tipoExame,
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
      return res.status(200).json({ exames });
    }

    if (acao === "confirmar") {
      const {
        publicId,
        resourceType,
        tipoExame,
        dataExame,
        origem = "",
        observacoes = "",
        consultaId = "",
        nomeArquivo = "",
      } = entrada;

      if (
        !["image", "raw"].includes(resourceType) ||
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
          ? remoto.format === "pdf"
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

      const exameId = validarCaminho(
        publicId,
        usuario.uid,
        pacienteId,
        resourceType
      );

      await colecao.doc(exameId).create({
        pacienteId,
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
        cloudFormat: remoto.format,
        estado: "pronto",
        criadoEm: FieldValue.serverTimestamp(),
        atualizadoEm: FieldValue.serverTimestamp(),
      });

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

    if (!registro.exists) {
      return res.status(404).json({
        erro: "Exame não encontrado.",
      });
    }

    const exame = registro.data();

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
    if (erro.code?.startsWith("auth/")) {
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
