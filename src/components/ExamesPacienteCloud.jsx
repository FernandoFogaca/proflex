import { useEffect, useRef, useState } from "react";
import CarregamentoPF, { prepararJanelaPF } from "./CarregamentoPF.jsx";
// PF_CARREGAMENTO_CLINICO_V1
import {
  listarExames,
  obterUrlExame,
  salvarExame,
  excluirExame,
} from "../services/exames.js";

export default function ExamesPacienteCloud({ pacienteId, categoria = "exame" }) {
  const formRef = useRef(null);
  const [lista, setLista] = useState([]);
  const [arquivo, setArquivo] = useState(null);
  const [tipo, setTipo] = useState("Exame clínico");
  const [data, setData] = useState(() => new Date().toISOString().slice(0, 10));
  const [ocupado, setOcupado] = useState(false);
  const [operacaoPF, setOperacaoPF] = useState("");
  const [listagemPF, setListagemPF] = useState({ pacienteId: null, versao: -1, estado: "carregando" });
  const lockPF = useRef(false);
  const escopoPF = useRef(null);
  useEffect(() => {
    const escopo = { ativo: true };
    escopoPF.current = escopo;
    return () => { escopo.ativo = false; };
  }, [pacienteId]);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [versao, setVersao] = useState(0);
  const listaAtualPF = listagemPF.pacienteId === pacienteId && listagemPF.versao === versao;
  const buscandoPF = !listaAtualPF || listagemPF.estado === "carregando";
  const listaFiltrada = listaAtualPF && listagemPF.estado === "pronto" ? lista.filter((item) => (item.categoria || "exame") === categoria) : [];

  useEffect(() => {
    let ativo = true;
    setErro("");
    setLista([]);
    if (!pacienteId) return undefined;
    setListagemPF({ pacienteId, versao, estado: "carregando" });
    listarExames(pacienteId)
      .then((itens) => { if (ativo) { setLista(itens); setListagemPF({ pacienteId, versao, estado: "pronto" }); } })
      .catch((e) => { if (ativo) { setErro(e.message); setListagemPF({ pacienteId, versao, estado: "erro" }); } });
    return () => { ativo = false; };
  }, [pacienteId, versao]);

  async function anexar(event) {
    event.preventDefault();
    if (!arquivo || lockPF.current || !pacienteId) return;
    lockPF.current = true;
    setOcupado(true);
    setOperacaoPF("Enviando exame e confirmando no servidor");
    setErro("");
    setAviso("");
    try {
      await salvarExame(pacienteId, {
        arquivo,
        categoria,
        tipoExame: tipo,
        dataExame: data,
        origem: "",
        observacoes: "",
        consultaId: "",
      });
      setArquivo(null);
      formRef.current?.reset();
      setAviso("Exame enviado. Confirmado no servidor.");
      setVersao((v) => v + 1);
    } catch (e) {
      setErro(e.message);
    } finally {
      lockPF.current = false;
      setOperacaoPF("");
      setOcupado(false);
    }
  }

  async function abrir(exame) {
    if (lockPF.current || !pacienteId) return;
    lockPF.current = true;
    const escopo = escopoPF.current;
    setOcupado(true);
    setOperacaoPF("Autorizando abertura do exame");
    setErro("");
    setAviso("");
    let janela = null;
    try {
      janela = prepararJanelaPF("Preparando abertura segura do exame...");
      const url = await obterUrlExame(pacienteId, exame);
      if (!escopo?.ativo || janela.closed) { if (!janela.closed) janela.close(); return; }
      janela.location.replace(url);
      setAviso("Arquivo autorizado. Acompanhe a abertura ou o download no navegador.");
    } catch (e) {
      if (janela && !janela.closed) janela.close();
      if (escopo?.ativo) setErro(e.message || "Não foi possível abrir o exame.");
    } finally {
      lockPF.current = false;
      if (escopo?.ativo) { setOperacaoPF(""); setOcupado(false); }
    }
  }

  async function excluir(exame) {
    if (lockPF.current || !window.confirm(`Excluir o exame ${exame.nomeArquivo || "selecionado"}?`)) return;
    lockPF.current = true;
    setOcupado(true);
    setOperacaoPF("Excluindo exame");
    setAviso("");
    setErro("");
    try {
      await excluirExame(pacienteId, exame);
      setVersao((v) => v + 1);
    } catch (e) { setErro(e.message); }
    finally { lockPF.current = false; setOperacaoPF(""); setOcupado(false); }
  }

  return (
    <div className="border rounded p-3 mb-4">
      <h3 className="h5">Exames e laudos</h3>
      <p className="text-muted small">PDF, JPG ou PNG, até 10 MB. Acesso controlado pelo servidor.</p>
      {erro && <p role="alert" className="text-danger">{erro}</p>}
      {aviso && <p role="status" className="text-success">{aviso}</p>}
      {operacaoPF && <CarregamentoPF key={operacaoPF} texto={operacaoPF} detalhe="Aguarde a conclusão antes de repetir."/>}
      <form ref={formRef} className="d-flex flex-wrap gap-2 align-items-end mb-3" onSubmit={anexar}>
        <label className="form-label m-0">Tipo de exame
          <input className="form-control" required maxLength={100} value={tipo}
            onChange={(e) => setTipo(e.target.value)} />
        </label>
        <label className="form-label m-0">Data
          <input className="form-control" type="date" required value={data}
            onChange={(e) => setData(e.target.value)} />
        </label>
        <label className="form-label m-0">Arquivo
          <input className="form-control" type="file" required accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => setArquivo(e.target.files?.[0] || null)} />
        </label>
        <button className="btn btn-primary" type="submit" disabled={ocupado || !arquivo}>
          {ocupado ? "A processar..." : "Guardar exame"}
        </button>
      </form>
      <div>
        {buscandoPF ? <CarregamentoPF texto="Carregando exames" detalhe="Consultando os arquivos registrados no prontuário."/> : listagemPF.estado === "erro" ? <button className="btn btn-outline-primary btn-sm" type="button" disabled={ocupado} onClick={()=>setVersao(v=>v+1)}>Tentar carregar novamente</button> : listaFiltrada.length === 0 && <p className="text-muted mb-0">Nenhum exame guardado.</p>}
        {listaFiltrada.map((exame) => (
          <div key={exame.id} className="d-flex justify-content-between align-items-center gap-2 border-top py-2 flex-wrap">
            <div>
              <strong>{exame.tipoExame}</strong>
              <div className="small text-muted">{exame.dataExame} — {exame.nomeArquivo}</div>
            </div>
            <div className="d-flex gap-2">
              <button type="button" className="btn btn-outline-primary btn-sm" disabled={ocupado} onClick={() => abrir(exame)}>
                Abrir
              </button>
              <button type="button" className="btn btn-outline-danger btn-sm" disabled={ocupado}
                onClick={() => excluir(exame)}>Excluir</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
