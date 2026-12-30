import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ImagePlus, Maximize2, Trash2, X } from "lucide-react";
import QRCode from "qrcode";
import { Drawer } from "@/components/ui/Drawer";
import { formatAngka } from "@/lib/format";
import { validasiQrisStatisAsli, decodeQrisFromImage, qrisDenganNominal } from "@/lib/qris";
import { playPosSound } from "@/stores/sound.store";

interface QrMatrix {
  size: number;
  path: string;
}

export interface Proof {
  name: string;
  url: string;
}

interface QuickQRISProps {
  open: boolean;
  onClose: () => void;
  onDone?: (amount: number, proof: Proof) => void;
  initialNominal?: number;
  /** Nama merchant/toko (dari Pengaturan). Ditampilkan di atas QR dan ditulis ke tag 59 payload QRIS. */
  merchantName?: string;
  /** URL gambar QRIS statis toko (dari Pengaturan). Dipakai sebagai dasar QRIS dinamis. */
  staticQrisUrl?: string;
  /** Kalau true dan initialNominal > 0, langsung tampil QRIS tanpa melewati keypad. */
  langsungTampil?: boolean;
}

const MAX_NOMINAL = 999_999_999;
const MAX_DIGITS = 9;
const EXPIRY_SECONDS = 15 * 60;
const QUICK_ADD = [5000, 10000, 20000, 50000];
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "000", "del"];

/* Gaya tombol bersama, semuanya memakai token tema (app-primary, app-border, app-muted). */
const BTN_PRIMARY =
  "touch-manipulation rounded-xl bg-app-primary text-sm font-medium text-app-surface outline-none transition-colors " +
  "hover:opacity-90 active:opacity-80 " +
  "focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:ring-offset-2 focus-visible:ring-offset-app-surface " +
  "disabled:cursor-not-allowed disabled:bg-app-border/40 disabled:text-app-muted disabled:opacity-100";

const BTN_OUTLINE =
  "touch-manipulation rounded-xl border border-app-border text-sm font-medium text-app-text outline-none transition-colors " +
  "hover:bg-app-border/20 active:bg-app-border/40 focus-visible:ring-2 focus-visible:ring-app-primary";

const formatTime = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** Ubah payload QRIS jadi matriks QR -> path SVG (tanpa dangerouslySetInnerHTML). */
function buildQrMatrix(payload: string): QrMatrix {
  const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
  const { size, data } = qr.modules;
  let path = "";
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (data[y * size + x]) path += `M${x} ${y}h1v1h-1z`;
  return { size, path };
}

export function QuickQRIS({
  open,
  onClose,
  onDone,
  initialNominal = 0,
  merchantName,
  staticQrisUrl,
  langsungTampil = false,
}: QuickQRISProps) {
  const merchant = merchantName?.trim();
  const [digits, setDigits] = useState(initialNominal ? String(initialNominal) : "");
  const [step, setStep] = useState<"nominal" | "qris">(
    langsungTampil && initialNominal > 0 ? "qris" : "nominal"
  );
  const [seconds, setSeconds] = useState(EXPIRY_SECONDS);
  const [proof, setProof] = useState<Proof | null>(null);
  const [zoom, setZoom] = useState(false);
  const proofRef = useRef<Proof | null>(null);

  const nominal = Number(digits) || 0;
  const [qr, setQr] = useState<QrMatrix | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);

  const setProofAndRef = useCallback((p: Proof | null) => {
    if (proofRef.current) URL.revokeObjectURL(proofRef.current.url);
    proofRef.current = p;
    setProof(p);
  }, []);

  // Reset setiap sheet dibuka
  useEffect(() => {
    if (!open) return;
    setDigits(initialNominal ? String(initialNominal) : "");
    setStep(langsungTampil && initialNominal > 0 ? "qris" : "nominal");
    setZoom(false);
    setProofAndRef(null);
  }, [open, initialNominal, langsungTampil, setProofAndRef]);

  // Bangun QRIS dinamis: baca QRIS statis toko -> sisipkan nominal & nama merchant -> hitung ulang CRC
  useEffect(() => {
    if (step !== "qris") return;
    let cancelled = false;
    setQr(null);
    setQrError(null);
    (async () => {
      try {
        if (!staticQrisUrl) {
          throw new Error("QRIS statis belum diunggah. Atur di Pengaturan > Settings QRIS.");
        }
        const staticPayload = await decodeQrisFromImage(staticQrisUrl);
        const original = validasiQrisStatisAsli(staticPayload);
        const dynamic = qrisDenganNominal(original, nominal);
        if (!cancelled) setQr(buildQrMatrix(dynamic));
      } catch (e) {
        if (!cancelled) setQrError(e instanceof Error ? e.message : "Gagal membuat QRIS");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [step, nominal, staticQrisUrl, merchant]);

  // Countdown 15 menit saat QR tampil
  useEffect(() => {
    if (step !== "qris") return;
    setSeconds(EXPIRY_SECONDS);
    const t = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [step]);

  // Esc saat QR diperbesar: tutup zoom saja (jangan ikut menutup drawer)
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setZoom(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [zoom]);

  // Bersihkan object URL saat unmount
  useEffect(
    () => () => {
      if (proofRef.current) URL.revokeObjectURL(proofRef.current.url);
    },
    []
  );

  const press = (k: string) => {
    playPosSound("keypad");
    setDigits((d) => {
      if (k === "del") return d.slice(0, -1);
      if (d === "" && (k === "0" || k === "000")) return d;
      return (d + k).slice(0, MAX_DIGITS);
    });
  };

  const clear = () => {
    playPosSound("keypad");
    setDigits("");
  };

  const bump = (n: number) => {
    playPosSound("keypad");
    setDigits(String(Math.min(MAX_NOMINAL, nominal + n)));
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setProofAndRef({ name: f.name, url: URL.createObjectURL(f) });
    e.target.value = "";
  };

  const handleDone = () => {
    if (!proof || nominal === 0) return;
    const result = proof;
    proofRef.current = null; // kepemilikan URL pindah ke pemanggil (jangan di-revoke di sini)
    playPosSound("payment");
    onDone?.(nominal, result);
  };

  const expired = seconds === 0;
  const urgent = !expired && seconds < 60;
  // Warna timer sesuai makna: hijau = masih berlaku, kuning = hampir habis, merah = kedaluwarsa
  const tone = expired
    ? {
        badge: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
        dot: "bg-rose-500",
        text: "text-rose-600 dark:text-rose-400",
      }
    : urgent
      ? {
          badge: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
          dot: "animate-pulse bg-amber-500 motion-reduce:animate-none",
          text: "text-amber-700 dark:text-amber-400",
        }
      : {
          badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
          dot: "bg-emerald-500",
          text: "text-emerald-700 dark:text-emerald-400",
        };

  const qrSvg = (className: string) =>
    qr ? (
      <svg
        viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`}
        className={`block rounded-md transition-opacity ${expired ? "opacity-20" : ""} ${className}`}
        aria-label="Kode QRIS"
        role="img"
        shapeRendering="crispEdges"
      >
        {/* QR harus selalu hitam di atas putih (bukan warna tema) agar bisa dipindai di light/dark mode */}
        <rect x="-2" y="-2" width={qr.size + 4} height={qr.size + 4} fill="#fff" />
        <path d={qr.path} fill="#000" />
      </svg>
    ) : (
      <div
        className={`grid place-items-center rounded-lg bg-app-border/20 p-4 text-center text-sm ${
          qrError ? "text-rose-600" : "text-app-muted"
        } ${className}`}
        role={qrError ? "alert" : "status"}
      >
        {qrError ?? "Membuat QRIS…"}
      </div>
    );

  return (
    <Drawer open={open} onClose={onClose} title="Quick QRIS">
      {step === "nominal" ? (
        <div className="flex flex-col gap-5 pt-2">
          <div className="flex flex-col gap-1.5">
            <p className="text-center text-sm text-app-muted">Masukkan Nominal</p>
            <div className="relative">
              <p
                className={`text-center text-4xl font-semibold tabular-nums ${
                  nominal ? "text-app-text" : "text-app-muted/50"
                }`}
              >
                <span className="mr-1.5 text-lg font-normal text-app-muted">Rp</span>
                {formatAngka(nominal)}
              </p>
              {nominal > 0 && (
                <button
                  type="button"
                  aria-label="Hapus semua (clear)"
                  onClick={clear}
                  className="absolute right-0 top-1/2 h-9 w-9 -translate-y-1/2 touch-manipulation rounded-full bg-app-border/30 text-sm font-medium text-app-text outline-none transition-colors [-webkit-tap-highlight-color:transparent] hover:bg-app-border/50 focus-visible:ring-2 focus-visible:ring-app-primary active:bg-app-border/60"
                >
                  C
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {QUICK_ADD.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => bump(n)}
                className="touch-manipulation rounded-full bg-app-primary/10 py-2 text-sm font-medium text-app-primary outline-none transition-colors [-webkit-tap-highlight-color:transparent] hover:bg-app-primary/20 focus-visible:ring-2 focus-visible:ring-app-primary active:bg-app-primary/30"
              >
                +{n / 1000}rb
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1">
            {KEYS.map((k) => (
              <button
                key={k}
                type="button"
                aria-label={k === "del" ? "Hapus" : k}
                onClick={() => press(k)}
                className="h-12 touch-manipulation rounded-xl text-xl text-app-text outline-none transition-colors [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-app-primary active:bg-app-border/40"
              >
                {k === "del" ? "⌫" : k}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={nominal === 0}
            onClick={() => setStep("qris")}
            className={`h-11 w-full ${BTN_PRIMARY}`}
          >
            Tampilkan QRIS
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 pt-2">
          {/* Nominal yang dimasukkan di aplikasi pembayaran */}
          <div className="flex flex-col gap-1.5">
            <p className="text-center text-sm text-app-muted">Nominal yang dimasukkan di aplikasi pembayaran</p>
            <p className="text-center text-4xl font-semibold tabular-nums text-app-text">
              <span className="mr-1.5 text-lg font-normal text-app-muted">Rp</span>
              {formatAngka(nominal)}
            </p>
          </div>

          {/* QR + masa berlaku + perbesar */}
          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => qr && setZoom(true)}
              disabled={!qr}
              aria-label="Perbesar QRIS"
              className="touch-manipulation rounded-2xl bg-app-surface p-3 outline-none [-webkit-tap-highlight-color:transparent] transition-transform focus-visible:ring-2 focus-visible:ring-app-primary active:scale-[0.98]"
            >
              <span className="flex flex-col items-center gap-2">
                {merchant && (
                  <span className="max-w-[12rem] truncate text-sm font-medium text-app-text">
                    {merchant}
                  </span>
                )}
                {qrSvg("h-48 w-48")}
              </span>
            </button>

            <div className="flex items-center gap-2">
              <p
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium tabular-nums ${tone.badge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                {expired ? "Sesi berakhir" : `Sesi ${formatTime(seconds)}`}
              </p>
              <button
                type="button"
                onClick={() => setZoom(true)}
                disabled={!qr}
                className="inline-flex touch-manipulation items-center gap-1.5 rounded-full bg-app-border/30 px-3 py-1 text-xs text-app-text outline-none transition-colors hover:bg-app-border/50 focus-visible:ring-2 focus-visible:ring-app-primary disabled:opacity-40"
              >
                <Maximize2 className="h-3 w-3" />
                Perbesar
              </button>
            </div>
          </div>

          {/* Bukti transaksi */}
          {proof ? (
            <div className="flex w-full items-center gap-3 rounded-xl border border-app-border p-2.5">
              <img
                src={proof.url}
                alt="Bukti transaksi"
                className="h-10 w-10 rounded-lg object-cover"
              />
              <span className="min-w-0 flex-1 truncate text-sm text-app-text">{proof.name}</span>
              <button
                type="button"
                aria-label="Hapus bukti"
                onClick={() => setProofAndRef(null)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-app-muted outline-none transition-colors hover:bg-rose-500/10 hover:text-rose-600 focus-visible:ring-2 focus-visible:ring-app-primary"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <label className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-app-primary/50 text-sm text-app-primary transition-colors focus-within:ring-2 focus-within:ring-app-primary hover:bg-app-primary/10">
              <ImagePlus className="h-4 w-4" />
              Tambah bukti transaksi
              <input type="file" accept="image/*" className="sr-only" onChange={handleFile} />
            </label>
          )}

          {/* Aksi */}
          <div className="flex w-full gap-2">
            <button
              type="button"
              onClick={() => setStep("nominal")}
              className={`h-11 flex-1 ${BTN_OUTLINE}`}
            >
              Ubah
            </button>
            <button
              type="button"
              disabled={!proof}
              onClick={handleDone}
              className={`h-11 flex-[2] ${BTN_PRIMARY}`}
            >
              Simpan
            </button>
          </div>
        </div>
      )}

      {/* QR diperbesar. Pakai portal: sheet punya transform, jadi `fixed` di dalamnya
          akan relatif ke sheet, bukan ke layar. */}
      {zoom &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="QRIS diperbesar"
            onClick={() => setZoom(false)}
            className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-5 bg-app-surface/90 p-6 backdrop-blur-sm"
          >
            <button
              type="button"
              aria-label="Tutup"
              onClick={() => setZoom(false)}
              className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] grid h-10 w-10 place-items-center rounded-full bg-app-border/40 text-app-text outline-none transition-colors hover:bg-app-border/60 focus-visible:ring-2 focus-visible:ring-app-primary"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex flex-col items-center gap-1.5">
              <p className="text-sm text-app-muted">Nominal yang dimasukkan di aplikasi pembayaran</p>
              <p className="text-4xl font-semibold tabular-nums text-app-text">
                <span className="mr-1.5 text-lg font-normal text-app-muted">Rp</span>
                {formatAngka(nominal)}
              </p>
            </div>

            <div className="flex flex-col items-center gap-3 rounded-3xl bg-app-surface p-4">
              {merchant && (
                <p className="w-[min(78vw,360px)] truncate text-center text-base font-semibold text-app-text">
                  {merchant}
                </p>
              )}
              {qrSvg("h-[min(78vw,360px)] w-[min(78vw,360px)]")}
            </div>

            <p className={`text-sm font-medium tabular-nums ${tone.text}`}>
              {expired ? "Sesi berakhir" : `Sesi ${formatTime(seconds)}`}
            </p>
            <p className="text-xs text-app-muted">Ketuk di mana saja untuk menutup</p>
          </div>,
          document.body
        )}
    </Drawer>
  );
}