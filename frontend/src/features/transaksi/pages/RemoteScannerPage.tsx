import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, RefreshCw, Smartphone, XCircle } from "lucide-react";
import { BarcodeScanner } from "@/components/shared/BarcodeScanner";
import { Alert, IconButton } from "@/components/ui";
import { formatRupiah } from "@/lib/format";
import { normalisasiBarcode } from "@/lib/barcode";
import { useToast } from "@/hooks/useToast";
import { playPosSound } from "@/stores/sound.store";

interface ScannedProductInfo {
  nama: string;
  satuan: string;
  hargaJual: number;
}

const API_BASE = import.meta.env.VITE_API_URL || "/api";

/**
 * Halaman Kamera Scanner nirkabel (dibuka di HP lewat QR pairing dari Monitor Utama).
 * Tidak membutuhkan login; hanya mengirim barcode ke kode sesi aktif.
 */
export function RemoteScannerPage() {
  const [searchParams] = useSearchParams();
  const code = searchParams.get("s")?.trim() ?? "";
  const mode = searchParams.get("mode") === "produk" ? "produk" : "kasir";
  const isProduk = mode === "produk";
  const scannerTitle = isProduk ? "Scanner Input Barang" : "Scanner Kasir";
  const toast = useToast();

  const [sentCount, setSentCount] = useState(0);
  const [lastCode, setLastCode] = useState("");
  const [lastProduct, setLastProduct] = useState<ScannedProductInfo | null>(null);
  const [status, setStatus] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const lastPushRef = useRef<{ code: string; time: number }>({ code: "", time: 0 });

  const handleScan = async (rawCode: string) => {
    const barcode = normalisasiBarcode(rawCode);
    if (!barcode || !code) return;

    const now = Date.now();
    if (
      lastPushRef.current.code === barcode &&
      now - lastPushRef.current.time < 1200
    ) {
      return;
    }
    lastPushRef.current = { code: barcode, time: now };

    setStatus("sending");
    setLastCode(barcode);
    setLastProduct(null);
    setErrorMsg("");

    try {
      const res = await fetch(
        `${API_BASE}/scan-session/${encodeURIComponent(code)}/push`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ barcode }),
        }
      );
      const body = (await res.json().catch(() => null)) as {
        message?: string;
        data?: { produk?: ScannedProductInfo | null };
      } | null;
      if (!res.ok) {
        throw new Error(body?.message ?? "Gagal mengirim barcode ke monitor kasir.");
      }
      const found = body?.data?.produk ?? null;
      setLastProduct(found);
      if (!found) {
        playPosSound("warning");
      } else if (isProduk) {
        toast.info(`Barang sudah ada: ${found.nama}`);
      }
      setStatus("ok");
      setSentCount((n) => n + 1);
    } catch (err) {
      playPosSound("warning");
      const msg = err instanceof Error ? err.message : "Koneksi bermasalah.";
      const fullMsg = `${msg} Silakan pindai kembali.`;
      setStatus("error");
      setErrorMsg(fullMsg);
      toast.error(fullMsg);
    }
  };

  if (!code) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-app-bg p-6 text-app-text">
        <div className="w-full max-w-sm space-y-3 text-center">
          <Smartphone className="mx-auto h-8 w-8 text-app-muted" />
          <h1 className="text-lg font-semibold">Link Scanner Tidak Lengkap</h1>
          <p className="text-sm text-app-muted">
            Buka halaman ini dengan memindai QR Code dari menu{" "}
            <strong className="text-app-text">Hubungkan HP Scanner</strong> di
            monitor kasir.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-app-bg px-4 py-5 text-app-text">
      <header className="mx-auto mb-4 flex w-full max-w-md items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold">{scannerTitle}</h1>
          <p className="text-xs text-app-muted">
            Terhubung ke {isProduk ? "layar input barang" : "monitor kasir"} · {sentCount} scan terkirim
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <IconButton
            size="sm"
            label="Muat ulang scanner"
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={() => window.location.reload()}
            className="text-app-muted"
          />
          <span className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-success" />
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-4">
        <BarcodeScanner onScan={(raw) => void handleScan(raw)} />

        {status === "ok" && lastProduct && (
          <div className="flex items-start gap-2.5 rounded-xl border border-success/30 bg-success/10 px-3 py-2.5 text-sm text-success">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-app-text">
                {lastProduct.nama}
              </p>
              <p className="text-xs text-success">
                {isProduk ? "Barang sudah ada" : "Terkirim"} ·{" "}
                <span className="font-mono-label">{lastCode}</span>
                {" · "}
                <span className="tabular-nums">
                  {formatRupiah(lastProduct.hargaJual)}
                </span>
                {lastProduct.satuan ? ` / ${lastProduct.satuan}` : ""}
              </p>
            </div>
          </div>
        )}

        {status === "ok" && !lastProduct && lastCode && (
          <div className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2.5 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="font-semibold text-app-text">
                Produk belum ada di daftar harga, silakan masukkan produk.
              </p>
              <p className="text-xs text-app-muted">
                Barcode:{" "}
                <strong className="font-mono-label text-app-text">
                  {lastCode}
                </strong>
                {" · "}Lanjutkan di layar utama.
              </p>
            </div>
          </div>
        )}

        {status === "error" && (
          <Alert tone="danger">
            <span className="flex items-center gap-2">
              <XCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </span>
          </Alert>
        )}

        <p className="text-center text-xs text-app-muted">
          Arahkan kamera ke barcode produk. Hasil otomatis masuk ke layar utama.
        </p>
      </main>
    </div>
  );
}
