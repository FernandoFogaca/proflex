
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

// Inicializa a ligação com o Firebase
initializeApp({
  credential: applicationDefault(),
  projectId: "proflexsystem",
});

// Consulta o banco sem alterar os dados
async function testarConexao() {
  const db = getFirestore();

  const resultado = await db
    .collection("usuarios")
    .limit(1)
    .get();

  console.log("Ligação ao Firestore: OK");
  console.log("Documentos encontrados:", resultado.size);
}

testarConexao().catch((erro) => {
  console.error("Erro na ligação:", erro.message);
  process.exitCode = 1;
});

