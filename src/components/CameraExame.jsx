
import { useEffect, useRef, useState } from "react";

export default function CameraExame({ onCapture, onClose }) {
  const videoRef = useRef(null);
  const [erro, setErro] = useState("");
  const [pronta, setPronta] = useState(false);

  useEffect(() => {
    let ativa = true;
    let stream = null;

    async function iniciarCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Câmera não disponível.");
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });

        if (!ativa) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        if (ativa) setPronta(true);
      } catch {
        if (ativa) {
          setErro("Não foi possível abrir a câmera. Verifique a permissão.");
        }
      }
    }

    iniciarCamera();

    return () => {
      ativa = false;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function fotografar() {
    const video = videoRef.current;
    if (!video?.videoWidth) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    canvas.getContext("2d").drawImage(video, 0, 0);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setErro("Não foi possível capturar a foto.");
          return;
        }

        const arquivo = new File(
          [blob],
          `exame-${Date.now()}.jpg`,
          { type: "image/jpeg" }
        );

        onCapture(arquivo);
      },
      "image/jpeg",
      0.9
    );
  }

  return (
    <div className="border rounded p-3 my-3">
      <h5>Fotografar exame</h5>

      {erro && <p className="text-danger">{erro}</p>}

      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        style={{ width: "100%", maxWidth: 480, borderRadius: 8 }}
      />

      <div className="d-flex gap-2 mt-3">
        <button
          type="button"
          className="btn btn-primary"
          onClick={fotografar}
          disabled={!pronta}
        >
          📷 Capturar foto
        </button>

        <button
          type="button"
          className="btn btn-outline-secondary"
          onClick={onClose}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
