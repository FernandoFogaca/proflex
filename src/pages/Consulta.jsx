
import { useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useApp } from "../context/AppContext.jsx";
import { salvarExame } from "../services/exames.js";

function dataDeHoje() {
  const hoje = new Date();
  const local = new Date(
    hoje.getTime() - hoje.getTimezoneOffset() * 60000
  );
  return local.toISOString().slice(0, 10);
}

export default function Consulta() {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const { getClient, addConsulta } = useApp();

  const clienteId = params.get("clienteId");
  const paciente = clienteId ? getClient(clienteId) : null;

  const [queixa, setQueixa] = useState("");
  const [avaliacao, setAvaliacao] = useState("");
  const [procedimentos, setProcedimentos] = useState("");
  const [evolucao, setEvolucao] = useState("");
  const [conduta, setConduta] = useState("");

  const [arquivo, setArquivo] = useState(null);
  const [tipoExame, setTipoExame] = useState("");
  const [dataExame, setDataExame] = useState(dataDeHoje);
  const [origem, setOrigem] = useState("");

  const [salvando, setSalvando] = useState(false);
  const [consultaSalva, setConsultaSalva] = useState(null);
  const [erro, setErro] = useState("");

  const seletorArquivo = useRef(null);

  const voltar = () =>
    navigate(`/prontuario?clienteId=${paciente.id}`);

  if (!paciente) {
    return (
      <div className="container py-4">
        <p>Paciente não encontrado.</p>
        <button onClick={() => navigate("/prontuario")}>
          Voltar ao prontuário
        </button>
      </div>
    );
  }

  if (!paciente.avaliacaoInicialConcluida) {
    return (
      <div className="container py-4">
        <div className="alert alert-warning">
          <h4>Avaliação inicial necessária</h4>
          <p>
            Conclua a avaliação inicial antes de registar
            uma nova consulta.
          </p>
          <button
            className="btn btn-primary"
            onClick={() =>
              navigate(
                `/agendar?clienteId=${paciente.id}&tipo=completo&origem=prontuario`
              )
            }
          >
            Ir para avaliação inicial
          </button>
        </div>
      </div>
    );
  }

  async function salvarConsulta(event) {
    event.preventDefault();

    if (salvando) return;

    setSalvando(true);
    setErro("");

    try {
      let consulta = consultaSalva;

      if (!consulta) {
        const agora = new Date();

        consulta = await addConsulta(paciente.id, {
          dataISO: dataDeHoje(),
          hora: agora.toTimeString().slice(0, 5),
          queixa: queixa.trim(),
          avaliacao: avaliacao.trim(),
          procedimentos: procedimentos.trim(),
          evolucao: evolucao.trim(),
          conduta: conduta.trim(),
          texto: "",
        });

        if (!consulta?.id) {
          throw new Error("Não foi possível guardar a consulta.");
        }

        setConsultaSalva(consulta);
      }

      if (arquivo) {
        await salvarExame(paciente.id, {
          arquivo,
          tipoExame: tipoExame.trim() || "Exame anexado",
          dataExame,
          origem: origem.trim(),
          observacoes: "",
          consultaId: consulta.id,
        });
      }

      voltar();
    } catch (error) {
      console.error("Erro ao salvar:", error);

      setErro(
        consultaSalva
          ? "A consulta já foi salva. O exame não foi anexado. Pode tentar novamente sem duplicar a consulta."
          : error.message
      );
    } finally {
      setSalvando(false);
    }
  }

  const campos = [
    {
      titulo: "Queixa principal",
      valor: queixa,
      alterar: setQueixa,
      placeholder: "Descreva a queixa principal...",
    },
    {
      titulo: "Avaliação",
      valor: avaliacao,
      alterar: setAvaliacao,
      placeholder: "Registe os achados da avaliação...",
    },
    {
      titulo: "Procedimentos realizados",
      valor: procedimentos,
      alterar: setProcedimentos,
      placeholder: "Descreva os procedimentos...",
    },
    {
      titulo: "Evolução do paciente",
      valor: evolucao,
      alterar: setEvolucao,
      placeholder: "Descreva a evolução observada...",
    },
    {
      titulo: "Conduta / Plano",
      valor: conduta,
      alterar: setConduta,
      placeholder: "Registe o plano das próximas sessões...",
    },
  ];

  return (
    <div className="container py-4 proflex-consulta">
      <button
        type="button"
        className="btn btn-sm btn-outline-secondary mb-3"
        onClick={voltar}
      >
        ← Voltar ao prontuário
      </button>

      <h2>Nova consulta</h2>
      <p className="text-muted">
        <strong>{paciente.nome}</strong>
      </p>

      <form onSubmit={salvarConsulta}>
        <div className="card">
          <div className="card-body">
            <fieldset disabled={salvando || !!consultaSalva}>
              {campos.map((campo) => (
                <div className="mb-3" key={campo.titulo}>
                  <label className="form-label fw-semibold">
                    {campo.titulo}
                  </label>

                  <textarea
                    className="form-control"
                    rows={3}
                    placeholder={campo.placeholder}
                    value={campo.valor}
                    onChange={(e) =>
                      campo.alterar(e.target.value)
                    }
                  />
                </div>
              ))}
            </fieldset>

            <div className="border rounded p-3 mb-4">
              <h3 className="h6">Exames (opcional)</h3>

              <input
                ref={seletorArquivo}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="d-none"
                onChange={(e) =>
                  setArquivo(e.target.files?.[0] || null)
                }
              />

              {!arquivo ? (
                <button
                  type="button"
                  className="btn btn-outline-primary"
                  disabled={salvando}
                  onClick={() => seletorArquivo.current?.click()}
                >
                  + Anexar exame
                </button>
              ) : (
                <>
                  <p className="small mb-2">
                    Arquivo: <strong>{arquivo.name}</strong>
                  </p>

                  <div className="row g-2">
                    <div className="col-md-6">
                      <label className="form-label">
                        Tipo de exame
                      </label>
                      <input
                        className="form-control"
                        placeholder="Ex.: Ressonância"
                        value={tipoExame}
                        maxLength={100}
                        onChange={(e) =>
                          setTipoExame(e.target.value)
                        }
                        disabled={salvando}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label">
                        Data do exame
                      </label>
                      <input
                        type="date"
                        className="form-control"
                        value={dataExame}
                        onChange={(e) =>
                          setDataExame(e.target.value)
                        }
                        required
                        disabled={salvando}
                      />
                    </div>

                    <div className="col-12">
                      <label className="form-label">
                        Profissional ou instituição de origem
                      </label>
                      <input
                        className="form-control"
                        placeholder="Opcional"
                        value={origem}
                        maxLength={150}
                        onChange={(e) =>
                          setOrigem(e.target.value)
                        }
                        disabled={salvando}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger mt-3"
                    disabled={salvando}
                    onClick={() => {
                      setArquivo(null);
                      if (seletorArquivo.current) {
                        seletorArquivo.current.value = "";
                      }
                    }}
                  >
                    Remover anexo
                  </button>
                </>
              )}
            </div>

            {consultaSalva && (
              <div className="alert alert-info">
                Consulta salva. Falta concluir o anexo.
              </div>
            )}

            {erro && (
              <div className="alert alert-danger" role="alert">
                {erro}
              </div>
            )}

            <div className="d-flex justify-content-between gap-2">
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={voltar}
                disabled={salvando}
              >
                Voltar
              </button>

              <button
                type="submit"
                className="proflex-button"
                disabled={salvando}
              >
                {salvando
                  ? "Salvando..."
                  : consultaSalva
                    ? "Concluir anexo"
                    : "Salvar consulta"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
