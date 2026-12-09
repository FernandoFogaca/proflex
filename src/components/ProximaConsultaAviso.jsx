import { lerContaPF, gravarContaPF } from "../authentication/escopoConta.js";
import { auth as authContaPF } from "../services/firebase.js";

import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Bell, BellRing, X } from "lucide-react";
import { useApp } from "../context/AppContext.jsx";

const CHAVE = "proflex-aviso-antecedencia";
const MINUTO = 60 * 1000;

const STATUS_INATIVOS = new Set([
  "cancelado",
  "cancelada",
  "concluido",
  "concluído",
  "realizado",
]);

function carregarAntecedencia(contaUid) {
  try {
    return lerContaPF(contaUid, CHAVE, "0") === "15" ? "15" : "0";
  } catch {
    return "0";
  }
}

function inicioDaConsulta(item) {
  const data = String(item?.data || "");
  const hora = String(item?.hora || "");

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(data) ||
    !/^\d{2}:\d{2}$/.test(hora)
  ) {
    return null;
  }

  const [ano, mes, dia] = data.split("-").map(Number);
  const [horas, minutos] = hora.split(":").map(Number);

  const inicio = new Date(
    ano,
    mes - 1,
    dia,
    horas,
    minutos
  );

  if (
    inicio.getFullYear() !== ano ||
    inicio.getMonth() !== mes - 1 ||
    inicio.getDate() !== dia ||
    inicio.getHours() !== horas ||
    inicio.getMinutes() !== minutos
  ) {
    return null;
  }

  return inicio.getTime();
}

// Toca exatamente quatro vezes.
function tocarQuatroToques(contexto) {
  if (!contexto || contexto.state !== "running") {
    return;
  }

  for (let i = 0; i < 4; i++) {
    const inicio =
      contexto.currentTime + 0.05 + i * 0.48;

    const oscilador = contexto.createOscillator();
    const ganho = contexto.createGain();

    oscilador.type = "square";

    oscilador.frequency.setValueAtTime(
      i % 2 === 0 ? 880 : 1040,
      inicio
    );

    ganho.gain.setValueAtTime(0.0001, inicio);

    ganho.gain.exponentialRampToValueAtTime(
      0.30,
      inicio + 0.025
    );

    ganho.gain.setValueAtTime(
      0.30,
      inicio + 0.20
    );

    ganho.gain.exponentialRampToValueAtTime(
      0.0001,
      inicio + 0.30
    );

    oscilador.connect(ganho);
    ganho.connect(contexto.destination);

    oscilador.start(inicio);
    oscilador.stop(inicio + 0.31);
  }
}

export default function ProximaConsultaAviso() {
  const { appointments, contaUid } = useApp();
  const { pathname } = useLocation();

  const [agora, setAgora] = useState(Date.now);

  const [antecedencia, setAntecedencia] =
    useState(() => carregarAntecedencia(contaUid));

  const [somAtivo, setSomAtivo] = useState(false);
  const [opcoes, setOpcoes] = useState(false);
  const [aviso, setAviso] = useState(null);

  const [manterTelaLigada, setManterTelaLigada] =
    useState(false);

  const [telaLigada, setTelaLigada] = useState(false);

  const audio = useRef(null);
  const bloqueioTela = useRef(null);
  const avisosJaEmitidos = useRef(new Set());

  const paginaInterna =
    /^\/(agenda|agendar|consulta|clientes|prontuario|dashboard|compromissos|team|admin-premium)(\/|$)/.test(
      pathname
    );

  const suportaWakeLock =
    typeof navigator !== "undefined" &&
    "wakeLock" in navigator;

  // Atualiza o horário e verifica quando a janela volta.
  useEffect(() => {
    const atualizar = () => setAgora(Date.now());

    const relogio = window.setInterval(
      atualizar,
      10000
    );

    window.addEventListener("focus", atualizar);

    document.addEventListener(
      "visibilitychange",
      atualizar
    );

    return () => {
      window.clearInterval(relogio);

      window.removeEventListener(
        "focus",
        atualizar
      );

      document.removeEventListener(
        "visibilitychange",
        atualizar
      );
    };
  }, []);

  // Libera o áudio ao fechar o componente.
  useEffect(() => {
    return () => {
      const contexto = audio.current;
      audio.current = null;

      if (
        contexto &&
        contexto.state !== "closed"
      ) {
        void contexto.close().catch(() => {});
      }
    };
  }, []);

  // Mantém a tela acordada quando o aparelho permite.
  useEffect(() => {
    if (
      !manterTelaLigada ||
      !paginaInterna ||
      !suportaWakeLock
    ) {
      return undefined;
    }

    let cancelado = false;
    let solicitando = false;

    async function solicitarTelaLigada() {
      if (
        cancelado ||
        solicitando ||
        document.visibilityState !== "visible" ||
        bloqueioTela.current
      ) {
        return;
      }

      solicitando = true;

      try {
        const bloqueio =
          await navigator.wakeLock.request("screen");

        if (
          cancelado ||
          document.visibilityState !== "visible"
        ) {
          await bloqueio.release();
          return;
        }

        bloqueioTela.current = bloqueio;
        setTelaLigada(true);

        bloqueio.addEventListener("release", () => {
          if (bloqueioTela.current === bloqueio) {
            bloqueioTela.current = null;

            if (!cancelado) {
              setTelaLigada(false);
            }
          }
        });
      } catch (erro) {
        if (!cancelado) {
          setTelaLigada(false);

          console.warn(
            "Não foi possível manter a tela ligada:",
            erro
          );
        }
      } finally {
        solicitando = false;
      }
    }

    function aoMudarVisibilidade() {
      if (
        document.visibilityState === "visible"
      ) {
        void solicitarTelaLigada();
      }
    }

    void solicitarTelaLigada();

    document.addEventListener(
      "visibilitychange",
      aoMudarVisibilidade
    );

    return () => {
      cancelado = true;

      document.removeEventListener(
        "visibilitychange",
        aoMudarVisibilidade
      );

      const bloqueio = bloqueioTela.current;
      bloqueioTela.current = null;

      if (bloqueio) {
        void bloqueio.release().catch(() => {});
      }
    };
  }, [
    manterTelaLigada,
    paginaInterna,
    suportaWakeLock,
  ]);

  // Ativa o som após o profissional clicar.
  async function ativarSom() {
    try {
      const AudioContextClass =
        window.AudioContext ||
        window.webkitAudioContext;

      if (!AudioContextClass) {
        throw new Error("Áudio não suportado");
      }

      if (
        !audio.current ||
        audio.current.state === "closed"
      ) {
        audio.current = new AudioContextClass();
      }

      await audio.current.resume();

      if (audio.current.state !== "running") {
        throw new Error(
          "O navegador bloqueou o áudio"
        );
      }

      setSomAtivo(true);

      // Demonstra os quatro toques.
      tocarQuatroToques(audio.current);
    } catch (erro) {
      console.error(
        "Falha ao ativar som:",
        erro
      );

      alert(
        "Não foi possível ativar o som neste navegador."
      );
    }
  }

  // Guarda a opção de antecedência.
  function mudarAntecedencia(valor) {
    const escolha =
      valor === "15" ? "15" : "0";

    setAntecedencia(escolha);

    try {
      gravarContaPF(authContaPF, contaUid, CHAVE, escolha);
    } catch {
      // Continua válido durante a sessão.
    }
  }

  // Verifica as consultas existentes na Agenda.
  useEffect(() => {
    if (!paginaInterna) return;

    const candidatos = [];

    for (const item of appointments || []) {
      if (!item?.id) continue;

      const status = String(
        item.status || ""
      )
        .toLowerCase()
        .trim();

      const tipo = String(
        item.tipo || ""
      )
        .toLowerCase()
        .trim();

      // PF_COMPROMISSOS_AVISOS: os avisos vêm do compromisso da conta autenticada.
      const compromisso = tipo === "pessoal" || tipo === "compromisso";
      if (STATUS_INATIVOS.has(status)) continue;
      if (compromisso ? item.lembreteAtivo !== true : !item.clienteId) continue;

      const inicio = inicioDaConsulta(item);

      if (inicio === null) {
        continue;
      }

      const eventos = [
        {
          tipo: "inicio",
          instante: inicio,
        },
      ];

      // Um único aviso por compromisso, no horário escolhido.
      if (compromisso) {
        const minutosAntes = Number(item.lembreteMinutosAntes);
        if (![0, 10, 15, 30, 60, 1440].includes(minutosAntes)) continue;
        eventos.splice(0, eventos.length, { tipo: "compromisso", instante: inicio - minutosAntes * MINUTO });
      } else if (antecedencia === "15") {
        eventos.push({
          tipo: "antes",
          instante: inicio - 15 * MINUTO,
        });
      }

      for (const evento of eventos) {
        // Tolera até dois minutos de atraso.
        if (
          agora < evento.instante ||
          agora >= evento.instante + 2 * MINUTO
        ) {
          continue;
        }

        const chave =
          `${item.id}:${inicio}:${evento.tipo}`;

        if (!avisosJaEmitidos.current.has(chave)) {
          candidatos.push({
            chave,
            tipo: evento.tipo,
            hora: item.hora,
            instante: evento.instante,
            minutosAntes: compromisso ? Number(item.lembreteMinutosAntes) : 0,
          });
        }
      }
    }

    if (!candidatos.length) {
      return;
    }

    candidatos.sort(
      (a, b) => a.instante - b.instante
    );

    const proximo = candidatos[0];

    // Evita repetir o mesmo aviso na sessão.
    avisosJaEmitidos.current.add(
      proximo.chave
    );

    setAviso(proximo);

    if (somAtivo) {
      tocarQuatroToques(audio.current);
    }
  }, [
    appointments,
    agora,
    antecedencia,
    somAtivo,
    paginaInterna,
  ]);

  // Fecha o alerta automaticamente após 12 segundos.
  useEffect(() => {
    if (!aviso) return undefined;

    const temporizador = window.setTimeout(
      () => setAviso(null),
      12000
    );

    return () => {
      window.clearTimeout(temporizador);
    };
  }, [aviso]);

  // Teste sem criar agendamento.
  function testar() {
    setOpcoes(false);

    setAviso({
      chave: `teste-${Date.now()}`,
      tipo: "teste",
      hora: "",
    });

    if (somAtivo) {
      tocarQuatroToques(audio.current);
    }
  }

  if (!paginaInterna) {
    return null;
  }

  return (
    <>
      <style>{`
        @keyframes proflex-tela-piscar {
          0%, 100% {
            opacity: 0;
          }

          50% {
            opacity: 1;
          }
        }

        @keyframes proflex-card-piscar {
          0%, 100% {
            box-shadow: 0 8px 26px #0003;
          }

          50% {
            box-shadow:
              0 0 0 8px #ffc743aa,
              0 8px 26px #0003;
          }
        }

        .proflex-piscar-fundo {
          position: fixed;
          inset: 0;
          z-index: 1190;
          pointer-events: none;
          background: #ffc74330;
          opacity: 0;

          animation:
            proflex-tela-piscar
            .65s ease-in-out 4;
        }

        .proflex-aviso-card {
          position: fixed;
          top: 96px;
          right: 18px;
          z-index: 1200;
          max-width: calc(100vw - 32px);
          padding: 16px;

          display: flex;
          align-items: flex-start;
          gap: 12px;

          background: #103f43;
          color: white;

          border: 2px solid #ffc743;
          border-radius: 15px;

          animation:
            proflex-card-piscar
            .65s ease-in-out 4;
        }

        .proflex-aviso-card a {
          color: #fff1a7;
        }

        .proflex-aviso-card button {
          background: none;
          border: 0;
          padding: 3px;
          color: white;
          cursor: pointer;
        }

        .proflex-aviso-botao {
          position: fixed;
          bottom: 18px;
          right: 18px;
          z-index: 1090;

          display: flex;
          align-items: center;
          gap: 8px;

          padding: 10px 14px;

          background: #103f43;
          color: white;
          border: 1px solid #9bd5c8;

          border-radius: 25px;
          cursor: pointer;
          box-shadow: 0 6px 18px #0003;
        }

        .proflex-aviso-opcoes {
          position: fixed;
          bottom: 74px;
          right: 18px;
          z-index: 1090;

          width: 310px;
          max-width: calc(100vw - 36px);
          padding: 16px;

          background: white;
          color: #193937;

          border-radius: 14px;
          box-shadow: 0 10px 32px #0003;
        }

        .proflex-aviso-opcoes label {
          display: flex;
          align-items: flex-start;
          gap: 9px;
          margin-top: 12px;
          cursor: pointer;
        }

        .proflex-aviso-opcoes button {
          width: 100%;
          margin-top: 12px;
          padding: 9px;
          border-radius: 8px;
          cursor: pointer;
        }

        .proflex-aviso-opcoes small {
          display: block;
          margin-top: 12px;
          color: #526d68;
        }

        @media (max-width: 600px) {
          .proflex-aviso-card {
            top: 84px;
            right: 12px;
            left: 12px;
          }

          .proflex-aviso-botao {
            right: 12px;
            bottom: 12px;
          }

          .proflex-aviso-opcoes {
            right: 12px;
            bottom: 68px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .proflex-aviso-card,
          .proflex-piscar-fundo {
            animation: none;
          }
        }
      `}</style>

      {/* BOTÃO AVISOS */}
      <button
        type="button"
        className="proflex-aviso-botao"
        aria-expanded={opcoes}
        aria-controls="proflex-aviso-configuracoes"
        onClick={() =>
          setOpcoes((anterior) => !anterior)
        }
      >
        <Bell
          size={18}
          aria-hidden="true"
        />
        Avisos
      </button>

      {/* CONFIGURAÇÕES */}
      {opcoes && (
        <div
          id="proflex-aviso-configuracoes"
          className="proflex-aviso-opcoes"
          role="group"
          aria-label="Configurações dos avisos de consulta"
        >
          <strong>
            Aviso de próxima consulta
          </strong>

          <label>
            <input
              type="radio"
              name="proflex-antecedencia"
              checked={antecedencia === "0"}
              onChange={() =>
                mudarAntecedencia("0")
              }
            />
            Apenas no horário da consulta
          </label>

          <label>
            <input
              type="radio"
              name="proflex-antecedencia"
              checked={antecedencia === "15"}
              onChange={() =>
                mudarAntecedencia("15")
              }
            />
            15 minutos antes e no horário
          </label>

          {/* SOM */}
          <button
            type="button"
            onClick={
              somAtivo
                ? () => setSomAtivo(false)
                : ativarSom
            }
          >
            {somAtivo
              ? "Desativar som"
              : "Ativar som (4 toques de teste)"}
          </button>

          {/* TESTE */}
          <button
            type="button"
            onClick={testar}
          >
            Testar tela piscando e som
          </button>

          {/* MANTER TELA LIGADA */}
          <button
            type="button"
            disabled={!suportaWakeLock}
            onClick={() => {
              if (manterTelaLigada) {
                setTelaLigada(false);
              }

              setManterTelaLigada(
                (anterior) => !anterior
              );
            }}
          >
            {!suportaWakeLock
              ? "Manter tela ligada: não disponível"
              : manterTelaLigada
                ? telaLigada
                  ? "Desativar tela sempre ligada"
                  : "Desativar tentativa de manter tela ligada"
                : "Manter tela ligada"}
          </button>

          <small>
            O som precisa ser ativado nesta sessão.
            O aviso funciona com o ProFlex aberto
            e não desbloqueia nem acende a tela
            bloqueada do celular. A opção de tela
            ligada pode consumir mais bateria.
          </small>
        </div>
      )}

      {/* ALERTA DA CONSULTA */}
      {aviso && (
        <>
          <div
            className="proflex-piscar-fundo"
            key={`fundo-${aviso.chave}`}
            aria-hidden="true"
          />

          <div
            className="proflex-aviso-card"
            key={aviso.chave}
            role="status"
            aria-live="polite"
          >
            <BellRing
              size={24}
              aria-hidden="true"
            />

            <div style={{ flex: 1 }}>
              <strong>
                {aviso.tipo === "teste"
                  ? "Teste de lembrete"
                  : aviso.tipo === "compromisso" ? "Lembrete de compromisso" : "Próxima consulta"}
              </strong>

              <div
                style={{
                  fontSize: 13,
                  margin: "5px 0",
                }}
              >
                {aviso.tipo === "inicio"
                  ? "Começa agora"
                  : aviso.tipo === "antes"
                    ? "Faltam 15 minutos"
                    : aviso.tipo === "compromisso"
                      ? (aviso.minutosAntes === 0 ? "Começa agora" : aviso.minutosAntes === 1440 ? "Amanhã" : `Faltam ${aviso.minutosAntes} minutos`)
                      : "Aviso de demonstração"}

                {aviso.hora
                  ? ` · ${aviso.hora}`
                  : ""}
              </div>

              <Link to={aviso.tipo === "compromisso" ? "/compromissos" : "/agenda"}>
                {aviso.tipo === "compromisso" ? "Ver compromissos" : "Ver agenda"}
              </Link>
            </div>

            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() =>
                setAviso(null)
              }
            >
              <X
                size={20}
                aria-hidden="true"
              />
            </button>
          </div>
        </>
      )}
    </>
  );
}
