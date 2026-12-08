import { useRef, useState } from "react";
import CameraExame from "./CameraExame.jsx";
import { validarArquivoExame } from "../services/exames.js";

// Componente reutilizado na avaliação inicial e nas consultas seguintes.
// A seleção por si só NÃO envia nem guarda nenhum ficheiro.
function dataLocal() {
  const agora = new Date();
  return new Date(agora.getTime() - agora.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

function criarAnexo(arquivo, categoria) {
  validarArquivoExame(arquivo);
  if (categoria === "foto_clinica" && !arquivo.type.startsWith("image/")) {
    throw new Error("A fotografia clínica deve ser JPG ou PNG.");
  }
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    arquivo,
    categoria,
    tipoExame: categoria === "foto_clinica" ? "Fotografia de evolução clínica" : "Exame clínico",
    dataExame: dataLocal(),
    origem: "",
  };
}

export default function AnexosAtendimento({ value = [], onChange, disabled = false, onSave, saveStatus = null, saveProgress = null }) {
  const exameInput = useRef(null);
  const fotoInput = useRef(null);
  const [cameraAberta, setCameraAberta] = useState(false);
  const [erro, setErro] = useState("");

  function adicionar(arquivos, categoria) {
    try {
      const novos = Array.from(arquivos || []).map((arquivo) => criarAnexo(arquivo, categoria));
      if (novos.length) onChange([...value, ...novos]);
      setErro("");
    } catch (falha) {
      setErro(falha.message || "Não foi possível selecionar o arquivo.");
    }
  }

  function atualizar(id, campo, valor) {
    onChange(value.map((item) => item.id === id ? { ...item, [campo]: valor } : item));
  }

  return (
    <div className="col-12">
      <div className="border rounded-3 p-3 mt-2 mb-3">
        <h3 className="h6 fw-bold mb-1">Fotografias clínicas e exames</h3>
        <p className="text-muted small mb-3">
          Registe a evolução de lesões ou anexe laudos e imagens relacionados com este atendimento.
        </p>
        <div className="d-flex gap-2 flex-wrap align-items-center mb-2">
          <button type="button" className="btn btn-outline-primary" disabled={disabled}
            onClick={() => setCameraAberta(true)}>
            📷 Tirar foto clínica
          </button>
          <button type="button" className="btn btn-outline-primary" disabled={disabled}
            onClick={() => exameInput.current?.click()}>
            📄 Adicionar exame
          </button>
          <button type="button" className="btn btn-link btn-sm" disabled={disabled}
            onClick={() => fotoInput.current?.click()}>
            Escolher fotografia do dispositivo
          </button>
        </div>
        <input ref={exameInput} type="file" hidden multiple accept=".pdf,.jpg,.jpeg,.png"
          onChange={(e) => { adicionar(e.target.files, "exame"); e.target.value = ""; }} />
        <input ref={fotoInput} type="file" hidden multiple accept=".jpg,.jpeg,.png"
          onChange={(e) => { adicionar(e.target.files, "foto_clinica"); e.target.value = ""; }} />
        {cameraAberta && (
          <CameraExame
            onCapture={(arquivo) => { adicionar([arquivo], "foto_clinica"); setCameraAberta(false); }}
            onClose={() => setCameraAberta(false)}
          />
        )}
        {erro && <p className="text-danger small" role="alert">{erro}</p>}
        {value.length > 0 && (
          <div className="mt-3">
            <div className="fw-semibold small mb-2">Anexos selecionados ({value.length})</div>
            {value.map((item) => (
              <div key={item.id} className="border rounded p-2 mb-2">
                <div className="d-flex justify-content-between align-items-center gap-2 flex-wrap">
                  <div>
                    <strong className="small">{item.categoria === "foto_clinica" ? "Foto clínica" : "Exame"}</strong>
                    <div className="small text-muted">{item.arquivo.name}</div>
                  </div>
                  <button type="button" className="btn btn-outline-danger btn-sm" disabled={disabled}
                    onClick={() => onChange(value.filter((outro) => outro.id !== item.id))}>
                    Remover
                  </button>
                </div>
                <div className="row g-2 mt-1">
                  <label className="col-md-7 form-label small mb-0">
                    Descrição
                    <input className="form-control form-control-sm" maxLength={100}
                      value={item.tipoExame} disabled={disabled}
                      onChange={(e) => atualizar(item.id, "tipoExame", e.target.value)} />
                  </label>
                  <label className="col-md-5 form-label small mb-0">
                    Data da imagem ou exame
                    <input type="date" className="form-control form-control-sm"
                      value={item.dataExame} disabled={disabled}
                      onChange={(e) => atualizar(item.id, "dataExame", e.target.value)} />
                  </label>
                  {item.categoria === "exame" && (
                    <label className="col-12 form-label small mb-0">
                      Profissional ou instituição de origem (opcional)
                      <input className="form-control form-control-sm" maxLength={150}
                        value={item.origem || ""} disabled={disabled}
                        onChange={(e) => atualizar(item.id, "origem", e.target.value)} />
                    </label>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {onSave ? (
          <div className="mt-3">
            {value.length > 0 && (
              <button type="button" className="btn btn-primary" disabled={disabled} onClick={onSave}>
                {disabled ? "Salvando anexos..." : "Salvar anexos"}
              </button>
            )}
            {saveProgress && saveProgress.total > 0 && (
              <div className="mt-2" role="status" aria-live="polite">
                <small className="text-muted">Processando {saveProgress.concluidos} de {saveProgress.total} anexo(s)...</small>
                <progress className="w-100" value={saveProgress.concluidos} max={saveProgress.total} />
              </div>
            )}
            {saveStatus && (
              <div className={`alert ${saveStatus.erro ? "alert-danger" : "alert-success"} mt-2 mb-0`} role={saveStatus.erro ? "alert" : "status"}>
                {saveStatus.texto}
              </div>
            )}
            <p className="text-muted small mt-2 mb-0">Salvar anexos guarda os arquivos no prontuário sem finalizar a avaliação.</p>
          </div>
        ) : (
          <p className="text-muted small mb-0 mt-2">Os anexos serão guardados junto com o atendimento.</p>
        )}
      </div>
    </div>
  );
}
