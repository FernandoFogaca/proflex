
"use strict";

const { spawnSync } = require("node:child_process");
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

// Configurações do ProFlex
const PROJECT_ID = "proflexsystem";
const CRYPT_REMOTE = "proflex-secure";
const DRIVE_LOCATION = "proflex-drive:ProFlex - Backups";
const MAX_BACKUP_SIZE = 128 * 1024 * 1024;

// Executa comandos do Rclone
function executarRclone(args, input) {
  const resultado = spawnSync("rclone", args, {
    input,
    encoding: null,
    maxBuffer: MAX_BACKUP_SIZE,
    timeout: 180000,
  });

  if (resultado.error) {
    throw new Error(
      `Não foi possível executar o Rclone: ${resultado.error.message}`
    );
  }

  if (resultado.status !== 0) {
    const detalhe = (resultado.stderr || Buffer.alloc(0))
      .toString("utf8")
      .trim();

    throw new Error(
      `Falha no Rclone: ${detalhe || "Erro desconhecido"}`
    );
  }

  return resultado.stdout || Buffer.alloc(0);
}

// Confirma que o destino utiliza encriptação
function verificarDestinoEncriptado() {
  const configuracao = executarRclone([
    "config",
    "show",
    CRYPT_REMOTE,
  ]).toString("utf8");

  const ehCrypt = /^\s*type\s*=\s*crypt\s*$/m.test(
    configuracao
  );

  const destino = configuracao.match(
    /^\s*remote\s*=\s*(.+)\s*$/m
  )?.[1]?.trim();

 const temSenha = /^\s*password\s*=\s*.+$/m.test(
  configuracao
);

  if (
    !ehCrypt ||
    destino !== DRIVE_LOCATION ||
    !temSenha
  ) {
    throw new Error(
      "A conexão encriptada proflex-secure não está configurada corretamente."
    );
  }
}

// Preserva os tipos especiais de dados do Firestore
function serializar(valor) {
  if (
    valor === null ||
    typeof valor === "string" ||
    typeof valor === "boolean"
  ) {
    return valor;
  }

  if (typeof valor === "number") {
    if (Number.isFinite(valor)) {
      return valor;
    }

    return {
      __proflexTipo: "numeroEspecial",
      valor: String(valor),
    };
  }

  if (valor instanceof Date) {
    return {
      __proflexTipo: "data",
      iso: valor.toISOString(),
    };
  }

  if (
    Buffer.isBuffer(valor) ||
    valor instanceof Uint8Array
  ) {
    return {
      __proflexTipo: "bytes",
      base64: Buffer.from(valor).toString("base64"),
    };
  }

  if (Array.isArray(valor)) {
    return valor.map(serializar);
  }

  if (valor && typeof valor === "object") {
    const tipo = valor.constructor?.name;

    if (tipo === "Timestamp") {
      return {
        __proflexTipo: "timestamp",
        segundos: valor.seconds,
        nanossegundos: valor.nanoseconds,
      };
    }

    if (tipo === "GeoPoint") {
      return {
        __proflexTipo: "geopoint",
        latitude: valor.latitude,
        longitude: valor.longitude,
      };
    }

    if (tipo === "DocumentReference") {
      return {
        __proflexTipo: "referencia",
        caminho: valor.path,
      };
    }

    if (
      tipo === "VectorValue" &&
      typeof valor.toArray === "function"
    ) {
      return {
        __proflexTipo: "vetor",
        valores: valor.toArray().map(serializar),
      };
    }

    if (
      Object.getPrototypeOf(valor) === Object.prototype ||
      Object.getPrototypeOf(valor) === null
    ) {
      return Object.fromEntries(
        Object.entries(valor).map(([chave, dado]) => [
          chave,
          serializar(dado),
        ])
      );
    }
  }

  throw new Error(
    "Foi encontrado um tipo de dado não suportado."
  );
}

// Conecta ao Firebase utilizando a conta já configurada
initializeApp({
  credential: applicationDefault(),
  projectId: PROJECT_ID,
});

const db = getFirestore();

// Função principal do backup
async function criarBackup() {
  console.log("Iniciando backup do ProFlex...");

  // Verifica a proteção antes de ler e enviar os dados
  verificarDestinoEncriptado();

  // Lê os utilizadores
  const usuarios = await db.collection("usuarios").get();

  const backup = {
    formato: "proflex-firestore-backup",
    versao: 2,
    projeto: PROJECT_ID,
    criadoEm: new Date().toISOString(),
    usuarios: [],
  };

  let totalPacientes = 0;
  let totalAgendamentos = 0;

  // Lê os pacientes e agendamentos de cada utilizador
  for (const usuario of usuarios.docs) {
    const pacientes = await usuario.ref
      .collection("pacientes")
      .get();

    const agendamentos = await usuario.ref
      .collection("agendamentos")
      .get();

    backup.usuarios.push({
      id: usuario.id,
      dados: serializar(usuario.data()),

      pacientes: pacientes.docs.map((doc) => ({
        id: doc.id,
        dados: serializar(doc.data()),
      })),

      agendamentos: agendamentos.docs.map((doc) => ({
        id: doc.id,
        dados: serializar(doc.data()),
      })),
    });

    totalPacientes += pacientes.size;
    totalAgendamentos += agendamentos.size;
  }

  console.log("Leitura do Firebase concluída.");

  // Prepara os dados na memória do programa
  const conteudo = Buffer.from(
    JSON.stringify(backup),
    "utf8"
  );

  if (conteudo.length > MAX_BACKUP_SIZE) {
    throw new Error(
      "O backup ultrapassou o limite de 128 MiB."
    );
  }

  // Cria um nome exclusivo usando a data e a hora
  const nome = `proflex-${backup.criadoEm.replace(
    /[:.]/g,
    "-"
  )}.json`;

  // IMPORTANTE: utiliza a conexão encriptada
  const destino = `${CRYPT_REMOTE}:${nome}`;

  console.log("Enviando backup encriptado...");

  // Envia os dados diretamente da memória para a nuvem
  executarRclone(
    ["rcat", destino],
    conteudo
  );

  console.log("Verificando backup na nuvem...");

  // Recupera e desencripta a cópia apenas na memória
  const recuperado = executarRclone([
    "cat",
    destino,
  ]);

  // Compara a cópia recuperada com os dados originais
  if (!recuperado.equals(conteudo)) {
    throw new Error(
      "A cópia recuperada não corresponde aos dados originais."
    );
  }

  // Mostra apenas informações gerais, nunca os dados clínicos
  console.log("");
  console.log("Backup remoto encriptado: OK");
  console.log("Leitura e verificação da cópia: OK");
  console.log("Arquivo:", nome);
  console.log("Contas:", backup.usuarios.length);
  console.log("Pacientes:", totalPacientes);
  console.log("Agendamentos:", totalAgendamentos);

  console.log("");
  console.log(
    "Nota: fotografias do Cloudinary não estão incluídas."
  );
  console.log(
    "Nota: a restauração no Firestore ainda não foi implementada."
  );
}

// Executa o backup e trata possíveis erros
criarBackup().catch((erro) => {
  console.error("Erro no backup:", erro.message);
  process.exitCode = 1;
});
