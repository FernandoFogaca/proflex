
import { useEffect, useRef, useState } from "react";
import {
  acompanharExames,
  salvarExame,
  carregarArquivoExame,
  excluirExame,
  vincularExame,
} from "../services/exames.js";

export default function ExamesPaciente({
  pacienteId,
  consultaId = "",
  consultas = [],
}) {
  const [exames, setExames] = useState([]);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [arquivo, setArquivo] = useState(null);
  const [tipoExame, setTipoExame] = useState("");
  const [dataExame, setDataExame] = useState("");
  const [origem, setOrigem] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [vinculo, setVinculo] = useState(consultaId);
  const [visualizacao, setVisualizacao] = useState(null);
  const arquivoInput = useRef(null);
  const urlAtual = useRef(null);

  useEffect(() => {
    setVinculo(consultaId);
    setExames([]);
    setErro("");

    if (!pacienteId) return;

    try {
      return acompanharExames(
        pacienteId,
        setExames,
        () => setErro("Não foi possível carregar os exames.")
      );
    } catch (error) {
      setErro(error.message);
    }
  }, [pacienteId, consultaId]);

  useEffect(() => {
    return () => {
      if (urlAtual.current) {
        URL.revokeObjectURL(urlAtual.current);
      }
    };
  }, []);

  const examesVisiveis = consultaId
    ? exames.filter((exame) => exame.consultaId === consultaId)
    : exames;

  async function adicionarExame(event) {
    event.preventDefault();
    setErro("");

    if (!arquivo) {
      setErro("Selecione um arquivo.");
      return;
    }

    setSalvando(true);

    try {
      await salvarExame(pacienteId, {
        arquivo,
        tipoExame,
        dataExame,
        origem,
        observacoes,
        consultaId: consultaId || vinculo,
      });

      setArquivo(null);
      setTipoExame("");
      setDataExame("");
      setOrigem("");
      setObservacoes("");

      if (arquivoInput.current) {
        arquivoInput.current.value = "";
      }
    } catch (error) {
      setErro(error.message);
    } finally {
      setSalvando(false);
    }
  }

  async function abrirExame(exame) {
    setErro("");

    try {
      const blob = await carregarArquivoExame(pacienteId, exame);

      if (urlAtual.current) {
        URL.revokeObjectURL(urlAtual.current);
      }

      const url = URL.createObjectURL(blob);
      urlAtual.current = url;

      setVisualizacao({
        url,
        nome: exame.nomeArquivo,
        tipo: exame.tipoArquivo,
      });
    } catch (error) {
      setErro(`Não foi possível abrir o exame: ${error.message}`);
    }
  }

  async function removerExame(exame) {
    if (!window.confirm("Excluir este exame definitivamente?")) return;

    setErro("");

    try {
      await excluirExame(pacienteId, exame);
    } catch (error) {
      setErro(`Não foi possível excluir: ${error.message}`);
    }
  }

  async function alterarVinculo(exame, novoVinculo) {
    setErro("");

    try {
      await vincularExame(pacienteId, exame.id, novoVinculo);
    } catch (error) {
      setErro(`Não foi possível alterar o vínculo: ${error.message}`);
    }
  }

  return (
    <section className="card border-0 shadow-sm my-3">
      <div className="card-body">
        <h3 className="h5 mb-2">Exames do paciente</h3>

        <p className="text-muted small">
          Anexe exames em PDF, JPG ou PNG, até 10 MB.
        </p>

        {erro && (
          <div className="alert alert-danger" role="alert">
            {erro}
          </div>
        )}

        <form onSubmit={adicionarExame}>
          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label">Tipo de exame</label>
              <input
                className="form-control"
                value={tipoExame}
                onChange={(e) => setTipoExame(e.target.value)}
                maxLength={100}
                required
                placeholder="Ex.: Ressonância magnética"
              />
            </div>

            <div className="col-md-6">
              <label className="form-label">Data do exame</label>
              <input
                className="form-control"
                type="date"
                value={dataExame}
                onChange={(e) => setDataExame(e.target.value)}
                required
              />
            </div>

            <div className="col-12">
              <label className="form-label">
                Profissional ou instituição de origem
              </label>
              <input
                className="form-control"
                value={origem}
                onChange={(e) => setOrigem(e.target.value)}
                maxLength={150}
                placeholder="Ex.: Ortopedista ou hospital"
              />
            </div>

            {!consultaId && (
              <div className="col-12">
                <label className="form-label">
                  Vincular a uma consulta (opcional)
                </label>

                <select
                  className="form-select"
                  value={vinculo}
                  onChange={(e) => setVinculo(e.target.value)}
                >
                  <option value="">Sem consulta vinculada</option>

                  {consultas.map((consulta) => (
                    <option key={consulta.id} value={consulta.id}>
                      Consulta {consulta.numero}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="col-12">
              <label className="form-label">Observações</label>
              <textarea
                className="form-control"
                rows={2}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                maxLength={2000}
              />
            </div>

            <div className="col-12">
              <label className="form-label">Arquivo do exame</label>
              <input
                ref={arquivoInput}
                className="form-control"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) =>
                  setArquivo(e.target.files?.[0] || null)
                }
                required
              />
            </div>

            <div className="col-12">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={salvando}
              >
                {salvando ? "Guardando exame..." : "Adicionar exame"}
              </button>
            </div>
          </div>
        </form>

        <hr />

        <h4 className="h6">Exames registados</h4>

        {examesVisiveis.length === 0 ? (
          <p className="text-muted small">
            Nenhum exame encontrado.
          </p>
        ) : (
          <div className="d-flex flex-column gap-3">
            {examesVisiveis.map((exame) => (
              <div
                key={exame.id}
                className="border rounded p-3"
              >
                <strong>{exame.tipoExame}</strong>

                <div className="text-muted small">
                  Data: {exame.dataExame}
                </div>

                <div className="text-muted small">
                  Origem: {exame.origem || "Não informada"}
                </div>

                <div className="small">
                  {exame.nomeArquivo}
                </div>

                {exame.observacoes && (
                  <p className="small mt-2">
                    {exame.observacoes}
                  </p>
                )}

                {!consultaId && (
                  <select
                    className="form-select form-select-sm my-2"
                    value={exame.consultaId || ""}
                    onChange={(e) =>
                      alterarVinculo(exame, e.target.value)
                    }
                    aria-label="Consulta vinculada ao exame"
                  >
                    <option value="">Sem consulta vinculada</option>

                    {consultas.map((consulta) => (
                      <option key={consulta.id} value={consulta.id}>
                        Consulta {consulta.numero}
                      </option>
                    ))}
                  </select>
                )}

                <div className="d-flex gap-2 mt-2 flex-wrap">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    onClick={() => abrirExame(exame)}
                  >
                    Visualizar
                  </button>

                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    onClick={() => removerExame(exame)}
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {visualizacao && (
          <div className="border rounded p-3 mt-4">
            <div className="d-flex justify-content-between gap-2">
              <strong>{visualizacao.nome}</strong>

              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() => setVisualizacao(null)}
              >
                Fechar
              </button>
            </div>

            {visualizacao.tipo === "application/pdf" ? (
              <iframe
                title="Visualização do exame"
                src={visualizacao.url}
                width="100%"
                height="500"
                className="mt-3"
              />
            ) : (
              <img
                src={visualizacao.url}
                alt="Exame anexado"
                className="img-fluid mt-3"
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}
