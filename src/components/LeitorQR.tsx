"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

// Abre a câmera de trás e lê o QR da etiqueta (funciona no iPhone e no Android)
export function LeitorQR({ aoLer, aoFechar }: { aoLer: (texto: string) => void; aoFechar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let stream: MediaStream | null = null;
    let parar = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

    function ler() {
      if (parar) return;
      const v = video.current;
      if (v && v.readyState >= 2 && v.videoWidth) {
        const w = 480, h = Math.round((v.videoHeight / v.videoWidth) * w);
        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(v, 0, 0, w, h);
        const r = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
        if (r?.data) {
          parar = true;
          navigator.vibrate?.(80);
          return aoLer(r.data.trim());
        }
      }
      setTimeout(ler, 150);
    }

    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((s) => {
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          video.current.play().catch(() => {});
        }
        ler();
      })
      .catch(() => setErro("Não consegui abrir a câmera. Libere a permissão de câmera pro app."));

    return () => {
      parar = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [aoLer]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black pt-[env(safe-area-inset-top)]">
      <video ref={video} playsInline muted className="h-full w-full flex-1 object-cover" />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="h-60 w-60 rounded-3xl border-4 border-[var(--acc)]" />
      </div>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 p-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <p className="text-center text-white">{erro || "Aponte pro QR da etiqueta"}</p>
        <button className="btn" onClick={aoFechar}>Fechar</button>
      </div>
    </div>
  );
}
