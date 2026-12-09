import { pacienteArquivadoPF } from "../services/arquivoClinicoEstado.js";
import CarregamentoPF from "../components/CarregamentoPF.jsx";
// PF_CARREGAMENTO_CLINICO_V1

import { useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useApp } from "../context/AppContext.jsx";
import { salvarExame } from "../services/exames.js";
import AnexosAtendimento from "../components/AnexosAtendimento.jsx";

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

  const { getClient, addConsulta, clientsLoading, clientsError } = useApp();

  const clienteId = params.get("clienteId");
  const paciente = clienteId ? getClient(clienteId) : null;

  const [queixa, setQueixa] = useState("");
  const [avaliacao, setAvaliacao] = useState("");
  const [procedimentos, setProcedimentos] = useState("");
  const [evolucao, setEvolucao] = useState("");
  const [conduta, setConduta] = useState("");

  const [anexosClinicos, setAnexosClinicos] = useState([]);

  const [salvando, setSalvando] = useState(false);
  const [etapaConsultaPF, setEtapaConsultaPF] = useState("Salvando consulta");
  const [progressoConsultaPF, setProgressoConsultaPF] = useState(null);
  const lockConsultaPF = useRef(false);
  const [consultaSalva, setConsultaSalva] = useState(null);
  const [erro, setErro] = useState("");

  const consultaCriadaRef = useRef(null);
  const anexosEnviadosRef = useRef(new Set());

  const voltar = () =>
    navigate(`/prontuario?clienteId=${paciente.id}`);

  if (!paciente) {
    return (
      <div className="container py-4">
        {clientsLoading ? <CarregamentoPF texto="Carregando paciente"/> : <p role="alert">{clientsError ? "Não foi possível carregar o paciente. Confira a conexão." : "Paciente não encontrado."}</p>}
        <button onClick={() => navigate("/prontuario")}>
          Voltar ao prontuário
        </button>
      </div>
    );
  }

  if (pacienteArquivadoPF(paciente)) return <div className="container py-4"><div className="alert alert-warning">Este paciente está arquivado. Reative seu cadastro para registrar nova consulta.</div><button type="button" className="btn btn-outline-secondary" onClick={voltar}>Voltar ao prontuário</button></div>;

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

    if (lockConsultaPF.current) return;
    lockConsultaPF.current = true;
    setEtapaConsultaPF("Salvando consulta");
    setProgressoConsultaPF(null);
    setSalvando(true);
    setErro("");

    try {
      let consulta = consultaCriadaRef.current || consultaSalva;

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

        consultaCriadaRef.current = consulta;
        setConsultaSalva(consulta);
      }

      // Apenas anexos ainda não enviados. Retentar não duplica a consulta.
      const totalPF = anexosClinicos.length;
      let enviadosPF = anexosClinicos.filter(item => anexosEnviadosRef.current.has(item.id)).length;
      setEtapaConsultaPF(totalPF > enviadosPF ? "Enviando exames e fotografias" : "Finalizando consulta");
      setProgressoConsultaPF({ enviados: enviadosPF, total: totalPF });
      for (const item of anexosClinicos) {
        if (anexosEnviadosRef.current.has(item.id)) continue;
        await salvarExame(paciente.id, {
          arquivo: item.arquivo,
          categoria: item.categoria,
          tipoExame: item.tipoExame.trim() ||
            (item.categoria === "foto_clinica" ? "Fotografia clínica" : "Exame clínico"),
          dataExame: item.dataExame,
          origem: item.categoria === "foto_clinica" ? "Fotografia clínica" :
            (item.origem.trim() || "Consulta"),
          observacoes: "",
          consultaId: consulta.id,
        });
        anexosEnviadosRef.current.add(item.id);
        enviadosPF += 1;
        setProgressoConsultaPF({ enviados: enviadosPF, total: totalPF });
      }

      voltar();
    } catch (error) {
      console.error("Erro ao salvar:", error);

      setErro(
        consultaCriadaRef.current
          ? `A consulta já foi guardada. Alguns anexos ainda não foram enviados: ${error.message}. ` +
            "Pode tentar novamente sem duplicar a consulta."
          : error.message
      );
    } finally {
      lockConsultaPF.current = false;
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
        disabled={salvando}
      >
        ← Voltar ao prontuário
      </button>

      <h2>Nova consulta</h2>
      <p className="text-muted">
        <strong>{paciente.nome}</strong>
      </p>

      {salvando && <div style={{position:"sticky",top:12,zIndex:20,background:"var(--bs-body-bg, #fff)",borderRadius:12}}>
        <CarregamentoPF texto={etapaConsultaPF} detalhe={progressoConsultaPF?.total > 0 ? `${progressoConsultaPF.enviados} de ${progressoConsultaPF.total} arquivo(s) guardado(s).` : "Aguarde a confirmação do servidor."}/>
        {progressoConsultaPF?.total > 0 && <progress aria-label="Anexos guardados" value={progressoConsultaPF.enviados} max={progressoConsultaPF.total} style={{width:"100%",accentColor:"#0f9688"}}/>}
      </div>}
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

            <AnexosAtendimento value={anexosClinicos} onChange={setAnexosClinicos} disabled={salvando} />

            {consultaSalva && (
              <div className="alert alert-info">
                Consulta guardada. Anexos pendentes de envio.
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
