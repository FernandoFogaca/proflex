const crypto = require("node:crypto");
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

initializeApp({
  credential: applicationDefault(),
  projectId: "proflexsystem",
});

const db = getFirestore();

async function prepararBackup() {
  const usuarios = await db.collection("usuarios").get();

  const backup = {
    versao: 1,
    criadoEm: new Date().toISOString(),
    usuarios: [],
  };

  let totalPacientes = 0;
  let totalAgendamentos = 0;

  for (const usuario of usuarios.docs) {
    const pacientes = await usuario.ref.collection("pacientes").get();
    const agendamentos = await usuario.ref.collection("agendamentos").get();

    backup.usuarios.push({
      id: usuario.id,
      dados: usuario.data(),
      pacientes: pacientes.docs.map((doc) => ({
        id: doc.id,
        dados: doc.data(),
      })),
      agendamentos: agendamentos.docs.map((doc) => ({
        id: doc.id,
        dados: doc.data(),
      })),
    });

    totalPacientes += pacientes.size;
    totalAgendamentos += agendamentos.size;
  }
// Transformar os dados em bytes
const dados = Buffer.from(JSON.stringify(backup));

// Criar uma chave temporária apenas para o teste
const chave = crypto.randomBytes(32);
const iv = crypto.randomBytes(12);

// Encriptar
const cifrador = crypto.createCipheriv(
  "aes-256-gcm",
  chave,
  iv
);

const dadosEncriptados = Buffer.concat([
  cifrador.update(dados),
  cifrador.final()
]);

const autenticacao = cifrador.getAuthTag();

// Testar se conseguimos recuperar os dados
const decifrador = crypto.createDecipheriv(
  "aes-256-gcm",
  chave,
  iv
);

decifrador.setAuthTag(autenticacao);

const dadosRecuperados = Buffer.concat([
  decifrador.update(dadosEncriptados),
  decifrador.final()
]);

if (!dados.equals(dadosRecuperados)) {
  throw new Error("Falha no teste de recuperação.");
}

console.log("Encriptação: OK");
console.log("Verificação de recuperação: OK");


  console.log("Leitura concluída com sucesso.");
  console.log("Contas:", backup.usuarios.length);
  console.log("Pacientes:", totalPacientes);
  console.log("Agendamentos:", totalAgendamentos);

  // Próxima etapa: encriptar e enviar à nuvem.
  // Nenhum arquivo é criado nesta etapa.
}

prepararBackup().catch((erro) => {
  console.error("Erro ao preparar backup:", erro.message);
  process.exitCode = 1;
});
