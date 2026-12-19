import { useEffect, useRef, useState } from "react";
import { Camera, Keyboard, ScanBarcode } from "lucide-react";
import { Button, Input } from "@/components/ui";

interface BarcodeScannerProps {
  onScan: (code: string) => void;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export function BarcodeScanner({ onScan }: BarcodeScannerProps) {
  const [mode, setMode] = useState<"camera" | "manual">("camera");
  const [code, setCode] = useState("");
  const [statusText, setStatusText] = useState("Membuka kamera...");
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (mode !== "camera") return;

    let active = true;
    let stream: MediaStream | null = null;
    let timer: number | undefined;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (active) setStatusText("Kamera tidak didukung di browser ini.");
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setStatusText("");
        }

        if (window.BarcodeDetector) {
          const detector = new window.BarcodeDetector({
            formats: ["ean_13", "ean_8", "code_128", "code_39", "qr_code", "upc_a"],
          });
          const scanLoop = async () => {
            if (!active || !videoRef.current) return;
            try {
              const results = await detector.detect(videoRef.current);
              const hit = results.find((r) => r.rawValue)?.rawValue;
              if (hit) {
                onScan(hit);
                return;
              }
            } catch {
              // abaikan frame error
            }
            timer = window.setTimeout(scanLoop, 350);
          };
          timer = window.setTimeout(scanLoop, 400);
        }
      } catch {
        if (active) {
          setStatusText("Izin kamera ditolak atau kamera tidak tersedia.");
        }
      }
    }

    startCamera();

    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [mode, onScan]);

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
