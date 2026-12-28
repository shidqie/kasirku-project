import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Flashlight,
  FlashlightOff,
  Keyboard,
  ScanBarcode,
  SwitchCamera,
} from "lucide-react";
import { Button, Input } from "@/components/ui";
import { playPosSound } from "@/stores/sound.store";

interface BarcodeScannerProps {
  onScan: (code: string) => void;
}

interface DetectedBarcode {
  rawValue?: string;
}

interface NativeBarcodeDetector {
  detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]>;
}

interface NativeBarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

type TorchCapabilities = MediaTrackCapabilities & {
  torch?: boolean;
  focusMode?: string[];
};

const PREFERRED_BACK_REGEX = /back|rear|belakang|environment|wide/i;
const FRONT_REGEX = /front|user|depan|selfie/i;

function getCameraLabel(device: MediaDeviceInfo, index: number): string {
  const raw = device.label.trim();
  if (raw) {
    if (PREFERRED_BACK_REGEX.test(raw)) return raw;
    if (FRONT_REGEX.test(raw)) return raw;
    return raw;
  }
  return `Kamera ${index + 1}`;
}

function getNativeBarcodeDetector(): NativeBarcodeDetectorConstructor | null {
  if (typeof window === "undefined") return null;
  const ctor = (
    window as Window & { BarcodeDetector?: NativeBarcodeDetectorConstructor }
  ).BarcodeDetector;
  return ctor ?? null;
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function BarcodeScanner({ onScan }: BarcodeScannerProps) {
  const [mode, setMode] = useState<"camera" | "manual">("camera");
  const [code, setCode] = useState("");
  const [statusText, setStatusText] = useState("Membuka kamera...");
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [switchingCamera, setSwitchingCamera] = useState(false);
  const [isFrontCamera, setIsFrontCamera] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const emitScan = useCallback(
    (lastState: { code: string; time: number }, raw: string) => {
      const value = raw.trim();
      if (!value) return;
      const now = Date.now();
      const duplicate = value === lastState.code && now - lastState.time < 800;
      lastState.code = value;
      lastState.time = now;
      if (!duplicate) {
        playPosSound("scan");
        onScanRef.current(value);
      }
    },
    []
  );

  useEffect(() => {
    if (mode !== "camera") return;

    let active = true;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let zxingControls: { stop: () => void } | undefined;
    const lastState = { code: "", time: 0 };

    const applyTrackFeatures = async (videoTrack: MediaStreamTrack | null) => {
      trackRef.current = videoTrack;
      setTorchOn(false);
      if (!videoTrack) {
        setIsFrontCamera(false);
        setTorchSupported(false);
        return;
      }
      const settings =
        typeof videoTrack.getSettings === "function" ? videoTrack.getSettings() : undefined;
      setIsFrontCamera(
        settings?.facingMode === "user" || FRONT_REGEX.test(videoTrack.label ?? "")
      );
      if (typeof videoTrack.getCapabilities !== "function") {
        setTorchSupported(false);
        return;
      }
      try {
        const caps = videoTrack.getCapabilities() as TorchCapabilities;
        setTorchSupported(Boolean(caps.torch));
        if (caps.focusMode?.includes("continuous")) {
          await videoTrack.applyConstraints({
            advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet],
          });
        }
      } catch {
        setTorchSupported(false);
      }
    };

    const loadCameras = async (currentTrack: MediaStreamTrack | null) => {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (!active) return;
        const videoInputs = devices.filter((d) => d.kind === "videoinput");
        setCameras(videoInputs);
        const currentId = currentTrack?.getSettings().deviceId;
        if (currentId && !activeDeviceId) {
          setActiveDeviceId(currentId);
        }
      } catch {
        // Biarkan daftar kamera kosong jika browser membatasi enumerateDevices.
      }
    };

    const startZxingFallback = async (videoEl: HTMLVideoElement) => {
      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] =
        await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
      if (!active) return;

      const hints = new Map();
      hints.set(DecodeHintType.TRY_HARDER, true);
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E,
        BarcodeFormat.CODE_128,
        BarcodeFormat.CODE_39,
        BarcodeFormat.CODE_93,
        BarcodeFormat.ITF,
        BarcodeFormat.CODABAR,
        BarcodeFormat.RSS_14,
        BarcodeFormat.RSS_EXPANDED,
        BarcodeFormat.QR_CODE,
        BarcodeFormat.DATA_MATRIX,
        BarcodeFormat.PDF_417,
        BarcodeFormat.AZTEC,
      ]);

      const reader = new BrowserMultiFormatReader(hints, {
        delayBetweenScanAttempts: 60,
        delayBetweenScanSuccess: 150,
      });

      const controls = await reader.decodeFromStream(
        stream!,
        videoEl,
        (result, _error, currentControls) => {
          if (!active) {
            currentControls.stop();
            return;
          }
          if (!result) return;
          emitScan(lastState, result.getText());
        }
      );
      if (!active) {
        controls.stop();
        return;
      }
      zxingControls = controls;
    };

    const startNativeDetector = async (
      videoEl: HTMLVideoElement,
      DetectorCtor: NativeBarcodeDetectorConstructor
    ): Promise<boolean> => {
      try {
        const formats = DetectorCtor.getSupportedFormats
          ? await DetectorCtor.getSupportedFormats()
          : undefined;
        if (formats && formats.length === 0) return false;
        const detector = formats
          ? new DetectorCtor({ formats })
          : new DetectorCtor();

        let lastAttempt = 0;
        const loop = (ts: number) => {
          if (!active) return;
          if (ts - lastAttempt >= 60 && videoEl.readyState >= 2) {
            lastAttempt = ts;
            detector
              .detect(videoEl)
              .then((results) => {
                if (!active || results.length === 0) return;
                for (const item of results) {
                  if (item.rawValue) {
                    emitScan(lastState, item.rawValue);
                    break;
                  }
                }
              })
              .catch(() => {
                // Abaikan error per-frame agar pemindaian terus berjalan.
              });
          }
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
        return true;
      } catch {
        return false;
      }
    };

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
        setStatusText("Kamera memerlukan HTTPS atau localhost.");
        return;
      }

      setStatusText("Membuka kamera...");
      const baseVideo: MediaTrackConstraints = activeDeviceId
        ? {
            deviceId: { exact: activeDeviceId },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          }
        : {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          };

      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: baseVideo,
            audio: false,
          });
        } catch {
          // Fallback bila deviceId / resolusi tidak didukung perangkat.
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } },
            audio: false,
          });
        }

        const videoEl = videoRef.current;
        if (!active || !videoEl) {
          stopStream(stream);
          return;
        }

        videoEl.srcObject = stream;
        await videoEl.play();

        const videoTrack = stream.getVideoTracks()[0] ?? null;
        await applyTrackFeatures(videoTrack);
        await loadCameras(videoTrack);

        if (!active) return;
        setStatusText("");
        setSwitchingCamera(false);

        const NativeDetector = getNativeBarcodeDetector();
        if (NativeDetector) {
          const started = await startNativeDetector(videoEl, NativeDetector);
          if (started) return;
        }
        await startZxingFallback(videoEl);
      } catch {
        if (active) {
          setSwitchingCamera(false);
          setStatusText("Kamera tidak tersedia atau izin kamera ditolak.");
        }
      }
    }

    void startCamera();

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      zxingControls?.stop();
      const videoEl = videoRef.current;
      if (videoEl) videoEl.srcObject = null;
      stopStream(stream);
      trackRef.current = null;
      setTorchOn(false);
      setTorchSupported(false);
      setIsFrontCamera(false);
    };
  }, [mode, activeDeviceId, emitScan]);

  const handleToggleTorch = async () => {
    const track = trackRef.current;
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
      setTorchOn(false);
    }
  };

  const handleSwitchCamera = () => {
    if (cameras.length < 2 || switchingCamera) return;
    setSwitchingCamera(true);
    const currentIndex = cameras.findIndex((c) => c.deviceId === activeDeviceId);
    const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % cameras.length : 0;
    setActiveDeviceId(cameras[nextIndex].deviceId);
  };

  const activeCameraIndex = cameras.findIndex((c) => c.deviceId === activeDeviceId);
  const activeCameraLabel =
    activeCameraIndex >= 0
      ? getCameraLabel(cameras[activeCameraIndex], activeCameraIndex)
      : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    onScan(code.trim());
    setCode("");
  };

  return (
    <div className="space-y-3">
      {mode === "camera" ? (
        <div className="space-y-2">
          <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-950">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${isFrontCamera ? "-scale-x-100" : ""}`}
            />

            {/* Bingkai scan */}
            <style>{`@keyframes scanLine { 0%, 100% { top: 8%; } 50% { top: 90%; } }`}</style>
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
              <div className="relative h-32 w-56 sm:h-40 sm:w-72">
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

            {/* Kontrol senter & ganti kamera */}
            {!statusText && (torchSupported || cameras.length > 1) && (
              <div className="absolute right-3 top-3 flex items-center gap-2">
                {torchSupported && (
                  <button
                    type="button"
                    onClick={handleToggleTorch}
                    aria-label={torchOn ? "Matikan senter" : "Aktifkan senter"}
                    aria-pressed={torchOn}
                    title={torchOn ? "Matikan senter" : "Aktifkan senter"}
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-sm transition-colors ${
                      torchOn
                        ? "bg-amber-400 text-slate-950 hover:bg-amber-300"
                        : "bg-black/60 text-white hover:bg-black/80"
                    }`}
                  >
                    {torchOn ? (
                      <Flashlight className="h-4 w-4" />
                    ) : (
                      <FlashlightOff className="h-4 w-4" />
                    )}
                  </button>
                )}
                {cameras.length > 1 && (
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    disabled={switchingCamera}
                    aria-label="Ganti kamera"
                    title={
                      activeCameraLabel
                        ? `Ganti kamera (aktif: ${activeCameraLabel})`
                        : "Ganti kamera"
                    }
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-black/80 disabled:opacity-60"
                  >
                    <SwitchCamera className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setMode("manual")}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-black/70 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm hover:bg-black/90"
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span>Manual</span>
            </button>
          </div>

          {/* Pilihan kamera bila perangkat memiliki lebih dari satu kamera */}
          {cameras.length > 1 && (
            <div className="flex items-center gap-2">
              <Camera className="h-3.5 w-3.5 shrink-0 text-app-muted" />
              <select
                aria-label="Pilih kamera"
                value={activeDeviceId ?? ""}
                onChange={(e) => {
                  const id = e.target.value;
                  if (id && id !== activeDeviceId) {
                    setSwitchingCamera(true);
                    setActiveDeviceId(id);
                  }
                }}
                className="h-9 min-w-0 flex-1 truncate rounded-lg border border-app-border bg-app-surface px-2.5 text-xs text-app-text outline-none focus:border-app-primary"
              >
                {cameras.map((cam, idx) => (
                  <option key={cam.deviceId} value={cam.deviceId}>
                    {getCameraLabel(cam, idx)}
                  </option>
                ))}
              </select>
            </div>
          )}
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
