import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, X } from 'lucide-react';

interface WebQrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (qrText: string) => void;
}

export function WebQrScannerModal({ open, onClose, onDetected }: WebQrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualText, setManualText] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let lastTick = 0;
    setError(null);
    setManualText('');

    const stopCamera = () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
    };

    const scanFrame = (now: number) => {
      if (!active) return;
      rafId = requestAnimationFrame(scanFrame);
      if (now - lastTick < 120) return;
      lastTick = now;

      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2 || !video.videoWidth) return;

      const scale = Math.min(1, 640 / video.videoWidth);
      const w = Math.floor(video.videoWidth * scale);
      const h = Math.floor(video.videoHeight * scale);
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const code = jsQR(imageData.data, w, h, { inversionAttempts: 'dontInvert' });
      if (code && code.data) {
        stopCamera();
        onDetected(code.data);
      }
    };

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError('Камера недоступна в этом браузере — вставьте ссылку чека ниже.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          rafId = requestAnimationFrame(scanFrame);
        }
      } catch {
        if (active) {
          setError(
            'Нет доступа к камере. Разрешите камеру для сайта в настройках браузера или вставьте ссылку чека вручную ниже.'
          );
        }
      }
    };

    startCamera();

    return () => {
      stopCamera();
    };
  }, [open, onDetected]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-black/92 flex flex-col justify-between px-4 safe-header-pt safe-nav-pb">
      <div className="flex items-center justify-between text-white">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Camera className="w-4.5 h-4.5 text-slate-200" />
          Сканер чека ОФД РК
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center text-white"
          aria-label="Закрыть сканер"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="relative flex-1 my-4 rounded-3xl overflow-hidden bg-slate-950 flex items-center justify-center border border-white/15">
        {error ? (
          <p className="text-xs text-slate-300 text-center px-6 leading-relaxed">{error}</p>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="w-full h-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-56 h-56 rounded-3xl border-2 border-white/85 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
            </div>
          </>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>

      <div className="space-y-2 pb-2">
        <p className="text-[11px] text-slate-300 text-center">
          Наведите камеру на QR-код чека (Magnum, Kaspi, ОФД РК) или вставьте ссылку вручную:
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder="https://consumer.oofd.kz/?..."
            className="flex-1 rounded-xl bg-slate-900 border border-slate-700 text-white px-3 py-2 text-xs"
          />
          <button
            type="button"
            disabled={!manualText.trim()}
            onClick={() => onDetected(manualText.trim())}
            className="px-4 py-2 rounded-xl app-btn-primary text-xs font-semibold disabled:opacity-40"
          >
            Ок
          </button>
        </div>
      </div>
    </div>
  );
}
