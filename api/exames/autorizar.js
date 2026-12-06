
import {
  cert,
  getApp,
  getApps,
  initializeApp,
} from "firebase-admin/app";

import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function iniciarFirebaseAdmin() {
  if (getApps().length > 0) {
    return getApp();
  }

  const credenciais = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (!credenciais) {
    throw new Error("Credenciais do Firebase não configuradas.");
  }

  return initializeApp({
    credential: cert(JSON.parse(credenciais)),
  });
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      erro: "Método não permitido.",
    });
  }

  const autorizacao = req.headers.authorization || "";

  if (!autorizacao.startsWith("Bearer ")) {
    return res.status(401).json({
      erro: "É necessário iniciar sessão.",
    });
  }

  const pacienteId = req.body?.pacienteId;

  if (
    typeof pacienteId !== "string" ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(pacienteId)
  ) {
    return res.status(400).json({
      erro: "Paciente inválido.",
    });
  }

  try {
    const app = iniciarFirebaseAdmin();

    const token = autorizacao.slice(7).trim();

    const usuario = await getAuth(app).verifyIdToken(
      token,
      true
    );

    if (!usuario.email_verified) {
      return res.status(403).json({
        erro: "E-mail não verificado.",
      });
    }

    const paciente = await getFirestore(app)
      .collection("usuarios")
      .doc(usuario.uid)
      .collection("pacientes")
      .doc(pacienteId)
      .get();

    if (!paciente.exists) {
      return res.status(403).json({
        erro: "Acesso não autorizado.",
      });
    }

    return res.status(200).json({
      autorizado: true,
    });

  } catch (erro) {
    if (erro.code?.startsWith("auth/")) {
      return res.status(401).json({
        erro: "Sessão inválida ou expirada.",
      });
    }

    console.error(
      "Erro na autorização:",
      erro.code || "server-error"
    );

    return res.status(500).json({
      erro: "Não foi possível verificar o acesso.",
    });
  }
}
