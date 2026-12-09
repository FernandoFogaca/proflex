import { auth } from "./firebase.js";

// Documentos médicos: nenhuma credencial privada vai para o navegador.
// A API da Vercel valida token Firebase e existência do paciente em TODA operação.
const LIMITE = 10 * 1024 * 1024;
const TIPOS = ["application/pdf", "image/jpeg", "image/png"];
const ID_VALIDO = /^[A-Za-z0-9_-]{1,128}$/;

function pacienteValido(id) {
  const valor = String(id || "");
  if (!ID_VALIDO.test(valor)) throw new Error("Identificador do paciente inválido.");
  return valor;
}

function usuarioAutenticado() {
  const usuario = auth.currentUser;
  if (!usuario || !usuario.emailVerified) {
    throw new Error("É necessário iniciar sessão com e-mail verificado.");
  }
  return usuario;
}

export function validarArquivoExame(arquivo) {
  if (!arquivo || !TIPOS.includes(arquivo.type)) {
    throw new Error("Selecione um PDF, JPG ou PNG.");
  }
  if (arquivo.size < 1 || arquivo.size > LIMITE) {
    throw new Error("O arquivo deve ter até 10 MB.");
  }
  const extensao = (arquivo.name.split(".").pop() || "").toLowerCase();
  const valido =
    (arquivo.type === "application/pdf" && extensao === "pdf") ||
    (arquivo.type === "image/png" && extensao === "png") ||
    (arquivo.type === "image/jpeg" && ["jpg", "jpeg"].includes(extensao));
  if (!valido) throw new Error("A extensão não corresponde ao formato.");
}

async function verificarAssinatura(arquivo) {
  const bytes = new Uint8Array(await arquivo.slice(0, 8).arrayBuffer());
  const padrao = arquivo.type === "application/pdf"
    ? [37, 80, 68, 70, 45]
    : arquivo.type === "image/png"
      ? [137, 80, 78, 71, 13, 10, 26, 10]
      : [255, 216, 255];
  if (!padrao.every((numero, indice) => bytes[indice] === numero)) {
    throw new Error("O conteúdo não corresponde ao formato do arquivo.");
  }
}

// Medicao local: apenas etapa, duracao e sucesso; nunca dados clinicos ou tokens.
async function medirExames(etapa, tarefa) {
  const inicio = performance.now();
  let sucesso = false;
  try {
    const resultado = await tarefa();
    sucesso = true;
    return resultado;
  } finally {
    if (import.meta.env.DEV) console.info("[PROFLEX-TEMPO]", etapa, Math.round(performance.now() - inicio) + " ms", sucesso ? "OK" : "FALHA");
  }
}

async function chamarApi(caminho, dados, usuarioOriginal = usuarioAutenticado()) {
  const etapa = caminho.endsWith("assinar-upload") ? "autorizar" : (dados.acao || "api");
  return medirExames(etapa, () => executarApi(caminho, dados, usuarioOriginal));
}

function confirmarSessaoPF(usuario) {
  if (usuarioAutenticado() !== usuario) throw new Error("Sessão alterada. Entre novamente.");
}
async function executarApi(caminho, dados, usuario) {
  confirmarSessaoPF(usuario);
  const token = await medirExames("token Firebase", () => usuario.getIdToken());
  confirmarSessaoPF(usuario);
  const resposta = await fetch(caminho, {
    method: "POST",
    cache: "no-store",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(dados),
  });
  const tipoResposta = resposta.headers.get("content-type") || "";
  if (!tipoResposta.includes("application/json")) {
    throw new Error("API de exames indisponível. Use uma implantação com funções da Vercel (não apenas npm run dev). ");
  }
  const resultado = await resposta.json();
  confirmarSessaoPF(usuario);
  if (!resposta.ok) {
    throw new Error(resultado.erro || "Erro de comunicação com o servidor.");
  }
  return resultado;
}

export async function contarAnexosPaciente(pacienteId) {
  const paciente = pacienteValido(pacienteId);
  const dados = await chamarApi("/api/exames/arquivo", {
    acao: "contar-anexos", pacienteId: paciente,
  });
  if (![dados.fotos, dados.exames].every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw new Error("Contagem de anexos indisponível.");
  }
  return { fotos: dados.fotos, exames: dados.exames };
}

export async function listarExames(pacienteId, { incluirFotos = false } = {}) {
  const paciente = pacienteValido(pacienteId);
  const resultado = await chamarApi("/api/exames/arquivo", {
    acao: "listar", pacienteId: paciente, incluirFotos,
  });
  return Array.isArray(resultado.exames) ? resultado.exames : [];
}

// Mantém a assinatura utilizada pelos componentes anteriores.
// A lista é obtida na API, não na subcoleção Firestore do navegador.
export function acompanharExames(pacienteId, receber, falhar) {
  let ativo = true;
  let ocupado = false;
  const atualizar = async () => {
    if (!ativo || ocupado) return;
    ocupado = true;
    try {
      const exames = await listarExames(pacienteId);
      if (ativo) receber(exames);
    } catch (erro) {
      if (ativo && falhar) falhar(erro);
    } finally { ocupado = false; }
  };
  atualizar();
  const intervalo = setInterval(atualizar, 30000);
  return () => { ativo = false; clearInterval(intervalo); };
}

export async function salvarExame(pacienteId, dados) {
  const usuarioOriginal = usuarioAutenticado();
  const paciente = pacienteValido(pacienteId);
  const arquivo = dados?.arquivo;
  validarArquivoExame(arquivo);
  await verificarAssinatura(arquivo);

  const tipoExame = String(dados.tipoExame || "").trim();
  const categoria = String(dados.categoria || "exame");
  const dataExame = String(dados.dataExame || "");
  const origem = String(dados.origem || "").trim();
  const observacoes = String(dados.observacoes || "").trim();
  const consultaId = String(dados.consultaId || "");
  if (!["exame", "foto_clinica", "documento", "foto_perfil"].includes(categoria)) throw new Error("Categoria de anexo inválida.");
  if (categoria === "documento" && arquivo.type !== "application/pdf") throw new Error("O documento deve ser PDF.");
  if (["foto_clinica", "foto_perfil"].includes(categoria) && !arquivo.type.startsWith("image/")) throw new Error("A fotografia clínica deve ser uma imagem.");
  if (!tipoExame || tipoExame.length > 100) throw new Error("Informe o tipo de exame.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataExame)) throw new Error("Informe a data do exame.");
  if (origem.length > 150 || observacoes.length > 2000) throw new Error("Dados do exame muito extensos.");
  if (consultaId && !ID_VALIDO.test(consultaId)) throw new Error("Consulta inválida.");

  const assinatura = await chamarApi("/api/exames/assinar-upload", {
    pacienteId: paciente,
    tipoArquivo: arquivo.type,
  }, usuarioOriginal);
  if (!["image", "raw"].includes(assinatura.resourceType)) {
    throw new Error("O servidor devolveu um tipo de arquivo inválido.");
  }
  const form = new FormData();
  form.append("file", arquivo);
  form.append("api_key", assinatura.apiKey);
  form.append("signature", assinatura.signature);
  for (const [chave, valor] of Object.entries(assinatura.parametros || {})) {
    form.append(chave, String(valor));
  }

  confirmarSessaoPF(usuarioOriginal);
  const resposta = await medirExames("upload Cloudinary", () => fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(assinatura.cloudName)}/${assinatura.resourceType}/upload`,
    { method: "POST", body: form }
  ));
  const retorno = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    throw new Error(retorno.error?.message || "Falha ao enviar exame ao armazenamento.");
  }
  if (retorno.public_id !== assinatura.parametros?.public_id ||
      retorno.type !== "authenticated" ||
      retorno.resource_type !== assinatura.resourceType) {
    throw new Error("O arquivo recebido não corresponde à autorização.");
  }

  const finalizado = await chamarApi("/api/exames/arquivo", {
    acao: "confirmar", pacienteId: paciente,
    publicId: retorno.public_id,
    resourceType: retorno.resource_type,
    categoria, tipoExame, dataExame, origem, observacoes, consultaId,
    nomeArquivo: arquivo.name.slice(0, 180),
  }, usuarioOriginal);
  return finalizado.id;
}

export async function obterUrlExame(pacienteId, exame) {
  const paciente = pacienteValido(pacienteId);
  if (!exame?.id || !ID_VALIDO.test(String(exame.id))) throw new Error("Exame inválido.");
  const resultado = await chamarApi("/api/exames/arquivo", {
    acao: "abrir", pacienteId: paciente, exameId: exame.id,
  });
  if (typeof resultado.url !== "string" ||
      !resultado.url.startsWith("https://api.cloudinary.com/")) {
    throw new Error("Endereço do exame inválido.");
  }
  return resultado.url;
}

// Mantém compatibilidade com componentes que esperavam um Blob.
export async function carregarArquivoExame(pacienteId, exame) {
  const url = await obterUrlExame(pacienteId, exame);
  const resposta = await fetch(url, { cache: "no-store" });
  if (!resposta.ok) throw new Error("Não foi possível descarregar o exame.");
  return resposta.blob();
}

export async function excluirExame(pacienteId, exame) {
  const paciente = pacienteValido(pacienteId);
  if (!exame?.id || !ID_VALIDO.test(String(exame.id))) throw new Error("Exame inválido.");
  await chamarApi("/api/exames/arquivo", {
    acao: "excluir", pacienteId: paciente, exameId: exame.id,
  });
}

export async function vincularExame(pacienteId, exameId, consultaId) {
  const paciente = pacienteValido(pacienteId);
  const exame = String(exameId || "");
  const consulta = String(consultaId || "");
  if (!ID_VALIDO.test(exame) || (consulta && !ID_VALIDO.test(consulta))) {
    throw new Error("Identificação inválida.");
  }
  await chamarApi("/api/exames/arquivo", {
    acao: "vincular", pacienteId: paciente,
    exameId: exame, consultaId: consulta,
  });
}


// Documentos emitidos: acesso pela mesma API autenticada, separado dos exames.
export async function guardarDocumentoClinicoPF(pacienteId, blob, tipo) {
  const agora = new Date();
  const data = [agora.getFullYear(), String(agora.getMonth()+1).padStart(2,"0"), String(agora.getDate()).padStart(2,"0")].join("-");
  const arquivo = new File([blob], `documento-${Date.now()}.pdf`, { type: "application/pdf" });
  return salvarExame(pacienteId, { arquivo, categoria: "documento", tipoExame: tipo,
    dataExame: data, origem: "Documentos do prontuário", observacoes: "", consultaId: "" });
}
export async function listarDocumentosClinicosPF(pacienteId) {
  const dados = await chamarApi("/api/exames/arquivo", { acao: "listar-documentos", pacienteId: pacienteValido(pacienteId) });
  if (!Array.isArray(dados.documentos)) throw new Error("Histórico indisponível.");
  return dados.documentos;
}
export async function abrirDocumentoClinicoPF(pacienteId, exameId) {
  if (!ID_VALIDO.test(String(exameId || ""))) throw new Error("Documento inválido.");
  const dados = await chamarApi("/api/exames/arquivo", { acao: "abrir-documento", pacienteId: pacienteValido(pacienteId), exameId });
  if (typeof dados.url !== "string" || !dados.url.startsWith("https://api.cloudinary.com/")) throw new Error("Endereço inválido.");
  return dados.url;
}
export async function cancelarDocumentoClinicoPF(pacienteId, exameId, motivo) {
  if (!ID_VALIDO.test(String(exameId || ""))) throw new Error("Documento inválido.");
  return chamarApi("/api/exames/arquivo", { acao: "cancelar-documento", pacienteId: pacienteValido(pacienteId), exameId, motivo });
}

export async function lerPerfilDocumentosPF() {
  const dados = await chamarApi("/api/exames/arquivo", { acao: "ler-perfil-documentos" });
  if (!dados.perfil) throw new Error("Perfil indisponível.");
  return dados.perfil;
}
export async function salvarPerfilDocumentosPF(perfil) {
  const dados = await chamarApi("/api/exames/arquivo", { acao: "salvar-perfil-documentos", perfil });
  if (!dados.perfil) throw new Error("Perfil não confirmado.");
  return dados.perfil;
}


function hojeFotoPF(){
  const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
export async function guardarFotoPerfilPF(pacienteId,arquivo){
  if(!['image/jpeg','image/png'].includes(arquivo?.type))throw new Error('Selecione uma fotografia JPG ou PNG.');
  return salvarExame(pacienteId,{arquivo,categoria:'foto_perfil',tipoExame:'Fotografia de perfil',dataExame:hojeFotoPF(),origem:'Cadastro do paciente',consultaId:''});
}
export async function abrirFotoPerfilPF(pacienteId,fotoId){
  if(!ID_VALIDO.test(String(fotoId||'')))throw new Error('Fotografia inválida.');
  const dados=await chamarApi('/api/exames/arquivo',{acao:'abrir-foto-perfil',pacienteId:pacienteValido(pacienteId),exameId:fotoId});
  if(typeof dados.url!=='string'||!dados.url.startsWith('https://api.cloudinary.com/'))throw new Error('Endereço de fotografia inválido.');
  return dados.url;
}

// Changes archive state only; no destructive fallback.
export async function alterarArquivoClinicoPF(dados, usuarioOriginal = usuarioAutenticado()) {
  confirmarSessaoPF(usuarioOriginal);
  return chamarApi('/api/exames/arquivo', {acao:'arquivo-clinico',pacienteId:pacienteValido(dados.pacienteId),alvo:dados.alvo,operacao:dados.operacao,ids:dados.ids,motivo:dados.motivo}, usuarioOriginal);
}
