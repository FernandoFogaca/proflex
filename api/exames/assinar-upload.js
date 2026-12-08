
import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";

import {
  cert,
  getApp,
  getApps,
  initializeApp,
} from "firebase-admin/app";

import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function firebaseAdmin() {
  if (getApps().length) return getApp();

  const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (!json) {
    throw new Error("Firebase Admin não configurado.");
  }

  return initializeApp({
    credential: cert(JSON.parse(json)),
  });
}

export default async function handler(req, res) {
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
        erro: "Sessão não encontrada.",
      });
    }

    const token = authorization.slice(7).trim();

    etapaDiagnostico = "firebase-init";
    const app = firebaseAdmin();

    etapaDiagnostico = "firebase-token";
    const usuario = await getAuth(app).verifyIdToken(
      token,
      true
    );

    if (!usuario.email_verified) {
      return res.status(403).json({
        erro: "Verifique seu e-mail para continuar.",
      });
    }

    const { pacienteId, tipoArquivo } = req.body || {};

    if (
      typeof pacienteId !== "string" ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(pacienteId)
    ) {
      return res.status(400).json({
        erro: "Identificador do paciente inválido.",
      });
    }

    const tiposPermitidos = {
      "image/jpeg": "image",
      "image/png": "image",
      "application/pdf": "raw",
    };

    const resourceType = tiposPermitidos[tipoArquivo];

    if (!resourceType) {
      return res.status(400).json({
        erro: "Formato de exame não permitido.",
      });
    }

    etapaDiagnostico = "firestore-paciente";
    const paciente = await getFirestore(app)
      .collection("usuarios")
      .doc(usuario.uid)
      .collection("pacientes")
      .doc(pacienteId)
      .get();

    if (!paciente.exists) {
      return res.status(403).json({
        erro: "Acesso ao paciente não autorizado.",
      });
    }

    const {
      CLOUDINARY_CLOUD_NAME,
      CLOUDINARY_API_KEY,
      CLOUDINARY_API_SECRET,
    } = process.env;

    etapaDiagnostico = "cloudinary-config";
    if (
      !CLOUDINARY_CLOUD_NAME ||
      !CLOUDINARY_API_KEY ||
      !CLOUDINARY_API_SECRET
    ) {
      throw new Error("Cloudinary não configurado.");
    }

    cloudinary.config({
      cloud_name: CLOUDINARY_CLOUD_NAME,
      api_key: CLOUDINARY_API_KEY,
      api_secret: CLOUDINARY_API_SECRET,
      secure: true,
    });
const nomeArquivo = randomUUID();

const parametros = {
  timestamp: Math.floor(Date.now() / 1000),

  public_id:
    `proflex-exames/${usuario.uid}/${pacienteId}/` +
    nomeArquivo +
    (resourceType === "raw" ? ".pdf" : ""),

  asset_folder: "proflex-exames",
  type: "authenticated",
  overwrite: "false",

  allowed_formats:
    resourceType === "raw"
      ? "pdf"
      : "jpg,jpeg,png",
};

    etapaDiagnostico = "cloudinary-assinatura";
    const signature = cloudinary.utils.api_sign_request(
      parametros,
      CLOUDINARY_API_SECRET
    );

    return res.status(200).json({
      cloudName: CLOUDINARY_CLOUD_NAME,
      apiKey: CLOUDINARY_API_KEY,
      resourceType,
      parametros,
      signature,
    });

  } catch (erro) {
    const mensagemDiag = String(erro?.message || erro?.error?.message || "");
    const codigoDiag = String(erro?.code || erro?.http_code || "sem-codigo");
    console.error("[PROFLEX-DIAG-V2] " + JSON.stringify({
      api: "assinar-upload.js",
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

    const codigo = erro?.code || "";

    if (String(codigo).startsWith("auth/")) {
      return res.status(401).json({
        erro: "Sessão inválida ou expirada.",
      });
    }

    console.error(
      "Falha ao autorizar upload:",
      codigo || "server-error"
    );

    return res.status(500).json({
      erro: "Não foi possível autorizar o envio.",
    });
  }
}
