import { useEffect, useRef, useState } from "react";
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
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [versao, setVersao] = useState(0);
  const listaFiltrada = lista.filter((item) => (item.categoria || "exame") === categoria);

  useEffect(() => {
    let ativo = true;
    setErro("");
    setLista([]);
    if (!pacienteId) return undefined;
    listarExames(pacienteId)
      .then((itens) => { if (ativo) setLista(itens); })
      .catch((e) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [pacienteId, versao]);

  async function anexar(event) {
    event.preventDefault();
    if (!arquivo || ocupado || !pacienteId) return;
    setOcupado(true);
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
      setOcupado(false);
    }
  }

  async function abrir(exame) {
    const janela = window.open("about:blank", "_blank");
    setErro("");
    try {
      const url = await obterUrlExame(pacienteId, exame);
      if (janela) janela.location.replace(url);
      else setErro("O navegador bloqueou a nova janela. Permita pop-ups para abrir o exame.");
    } catch (e) {
      if (janela) janela.close();
      setErro(e.message);
    }
  }

  async function excluir(exame) {
    if (!window.confirm(`Excluir o exame ${exame.nomeArquivo || "selecionado"}?`)) return;
    setOcupado(true);
    setErro("");
    try {
      await excluirExame(pacienteId, exame);
      setVersao((v) => v + 1);
    } catch (e) { setErro(e.message); }
    finally { setOcupado(false); }
  }

  return (
    <div className="border rounded p-3 mb-4">
      <h3 className="h5">Exames e laudos</h3>
      <p className="text-muted small">PDF, JPG ou PNG, até 10 MB. Acesso controlado pelo servidor.</p>
      {erro && <p role="alert" className="text-danger">{erro}</p>}
      {aviso && <p role="status" className="text-success">{aviso}</p>}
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
        {listaFiltrada.length === 0 && <p className="text-muted mb-0">Nenhum exame guardado.</p>}
        {listaFiltrada.map((exame) => (
          <div key={exame.id} className="d-flex justify-content-between align-items-center gap-2 border-top py-2 flex-wrap">
            <div>
              <strong>{exame.tipoExame}</strong>
              <div className="small text-muted">{exame.dataExame} — {exame.nomeArquivo}</div>
            </div>
            <div className="d-flex gap-2">
              <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => abrir(exame)}>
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
