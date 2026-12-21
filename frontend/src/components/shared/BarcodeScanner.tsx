import { useEffect, useRef, useState } from "react";
import { Camera, Keyboard, ScanBarcode } from "lucide-react";
import { Button, Input } from "@/components/ui";

interface BarcodeScannerProps {
  onScan: (code: string) => void;
}

export function BarcodeScanner({ onScan }: BarcodeScannerProps) {
  const [mode, setMode] = useState<"camera" | "manual">("camera");
  const [code, setCode] = useState("");
  const [statusText, setStatusText] = useState("Membuka kamera...");
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (mode !== "camera") return;
    let active = true;
    let controls: { stop: () => void } | undefined;
    let lastCode = "";
    let lastSeen = 0;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
        setStatusText("Kamera memerlukan HTTPS atau localhost.");
        return;
      }
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] =
          await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
        if (!active || !videoRef.current) return;
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39,
          BarcodeFormat.CODE_93, BarcodeFormat.ITF, BarcodeFormat.CODABAR,
          BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX, BarcodeFormat.PDF_417,
          BarcodeFormat.AZTEC,
        ]);
        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 100,
          delayBetweenScanSuccess: 150,
        });
        const scanner = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false },
          videoRef.current,
          (result, _error, currentControls) => {
            if (!active) {
              currentControls.stop();
              return;
            }
            if (!result) return;
            const value = result.getText();
            const now = Date.now();
            const duplicate = value === lastCode && now - lastSeen < 800;
            lastCode = value;
            lastSeen = now;
            if (!duplicate && value) onScanRef.current(value);
          }
        );
        if (!active) {
          scanner.stop();
          return;
        }
        controls = scanner;
        setStatusText("");
      } catch {
        if (active) setStatusText("Kamera tidak tersedia atau izin kamera ditolak.");
      }
    }

    void startCamera();
    return () => {
      active = false;
      controls?.stop();
      const video = videoRef.current;
      const stream = video?.srcObject;
      if (stream instanceof MediaStream) stream.getTracks().forEach((track) => track.stop());
    };
  }, [mode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    onScan(code.trim());
    setCode("");
  };

  return (
    <div className="space-y-3">
      {mode === "camera" ? (
        <div className="relative overflow-hidden rounded-xl bg-slate-950 aspect-[4/3]">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full object-cover"
          />

          {/* Bingkai scan */}
          <style>{`@keyframes scanLine { 0%, 100% { top: 8%; } 50% { top: 90%; } }`}</style>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
            <div className="relative h-32 w-52 sm:h-40 sm:w-64">
              <span className="absolute left-0 top-0 h-5 w-5 rounded-tl-lg border-l-4 border-t-4 border-emerald-400" />
              <span className="absolute right-0 top-0 h-5 w-5 rounded-tr-lg border-r-4 border-t-4 border-emerald-400" />
              <span className="absolute bottom-0 left-0 h-5 w-5 rounded-bl-lg border-b-4 border-l-4 border-emerald-400" />
              <span className="absolute bottom-0 right-0 h-5 w-5 rounded-br-lg border-b-4 border-r-4 border-emerald-400" />
              <div
                className="absolute left-2 right-2 h-0.5 bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.9)]"
                style={{ animation: "scanLine 2s ease-in-out infinite" }}
              />
            </div>
          </div>

          {statusText && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 px-4 text-center text-sm text-white">
              {statusText}
            </div>
          )}

          <button
            type="button"
            onClick={() => setMode("manual")}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-black/70 px-3 py-1.5 text-xs font-medium text-white hover:bg-black/90"
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span>Manual</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <form onSubmit={handleSubmit} className="flex gap-2">
            <div className="flex-1">
              <Input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Scan / ketik barcode atau SKU..."
                aria-label="Scan barcode atau SKU"
                leadingIcon={<ScanBarcode className="h-4 w-4" />}
                autoFocus
              />
            </div>
            <Button type="submit">Cari</Button>
          </form>
          <button
            type="button"
            onClick={() => {
              setStatusText("Membuka kamera...");
              setMode("camera");
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-app-primary hover:underline"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Gunakan kamera</span>
          </button>
        </div>
      )}
    </div>
  );
}
