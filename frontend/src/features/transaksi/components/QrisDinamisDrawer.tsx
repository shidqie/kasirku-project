import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { ImagePlus, Maximize2, X } from "lucide-react";
import { Button, Skeleton } from "@/components/ui";
import { Drawer } from "@/components/ui/Drawer";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/hooks/useToast";
import { subscribeTransaksi } from "@/lib/realtime";
import { formatAngka } from "@/lib/format";
import { validasiQrisStatisAsli, decodeQrisFromImage, qrisDenganNominal } from "@/lib/qris";
import { cn } from "@/lib/cn";
import { qrisApi } from "@/features/qris";
import { transaksiApi } from "../api";
import type { TransaksiDTO } from "../types";

const EXPIRY_SECONDS = 15 * 60;
const MAX_PROOF_MB = 5;

interface QrMatrix {
  size: number;
  path: string;
}

function buildQrMatrix(payload: string): QrMatrix {
  const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
  const { size, data } = qr.modules;
  let path = "";
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (data[y * size + x]) path += `M${x} ${y}h1v1h-1z`;
  return { size, path };
}

const formatTime = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Gagal membaca file."));
    reader.readAsDataURL(file);
  });
}

/** true bila lebar layar >= breakpoint (default 768px, sama dengan `md`). */
function useIsDesktop(minWidth = 768) {
  const query = `(min-width: ${minWidth}px)`;
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches
  );
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

function QrSvg({
  qr,
  className,
  label = "Kode QRIS",
}: {
  qr: QrMatrix;
  className?: string;
  label?: string;
}) {
  return (
    <svg
      viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`}
      className={cn("aspect-square w-full rounded-xl bg-white", className)}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect x="-2" y="-2" width={qr.size + 4} height={qr.size + 4} fill="#fff" />
      <path d={qr.path} fill="#000" />
    </svg>
  );
}

interface Props {
  transaksiId: string | null;
  paymentId?: string | null;
  nominal: number;
  merchantName?: string;
  staticQrisUrl?: string;
  onClose: () => void;
  onPaid?: () => void;
}

/**
 * Panel "Quick QRIS" setelah checkout: QR ber-nominal tetap, status masa berlaku,
 * tombol perbesar, tambah bukti transaksi, serta Ubah / Simpan.
 */
export function QrisDinamisDrawer({
  transaksiId,
  paymentId,
  nominal,
  merchantName,
  staticQrisUrl,
  onClose,
  onPaid,
}: Props) {
  const toast = useToast();
  const [seconds, setSeconds] = useState(EXPIRY_SECONDS);
  const [qr, setQr] = useState<QrMatrix | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [status, setStatus] = useState<TransaksiDTO["paymentStatus"]>("PENDING");
  const [total, setTotal] = useState(nominal);
  const [zoom, setZoom] = useState(false);
  const [proof, setProof] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const isDesktop = useIsDesktop();
  const paidRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Reset state setiap transaksi baru dibuka.
  useEffect(() => {
    if (!transaksiId) return;
    paidRef.current = false;
    setStatus("PENDING");
    setTotal(nominal);
    setProof(null);
    setZoom(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transaksiId]);

  // Bangun QR dinamis dari QRIS statis toko.
  useEffect(() => {
    if (!transaksiId) return;
    let cancelled = false;
    setQr(null);
    setQrError(null);
    (async () => {
      try {
        if (!staticQrisUrl) {
          throw new Error("QRIS statis belum diunggah. Atur di Pengaturan Pembayaran.");
        }
        const payload = await decodeQrisFromImage(staticQrisUrl);
        const original = validasiQrisStatisAsli(payload);
        const dynamic = qrisDenganNominal(original, nominal);
        if (!cancelled) setQr(buildQrMatrix(dynamic));
      } catch (e) {
        if (!cancelled) setQrError(e instanceof Error ? e.message : "Gagal membuat QRIS");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [transaksiId, nominal, merchantName, staticQrisUrl]);

  // Countdown masa berlaku.
  useEffect(() => {
    if (!transaksiId) return;
    setSeconds(EXPIRY_SECONDS);
    const t = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [transaksiId]);

  const cek = useCallback(async () => {
    if (!transaksiId) return;
    try {
      const trx = await transaksiApi.cekQris(transaksiId);
      setStatus(trx.paymentStatus);
      setTotal(trx.total);
      if (trx.paymentStatus === "PAID" && !paidRef.current) {
        paidRef.current = true;
        toast.success(`Pembayaran QRIS ${trx.kode} diterima`);
        onPaid?.();
      }
    } catch {
      // Diam: polling berikutnya mencoba lagi.
    }
  }, [transaksiId, toast, onPaid]);

  // Polling saat QR terbuka + realtime bila tersedia.
  useEffect(() => {
    if (!transaksiId) return;
    const timer = setInterval(cek, 10_000);
    const unsubscribe = subscribeTransaksi((event) => {
      if (event.id !== transaksiId) return;
      setStatus(event.status as TransaksiDTO["paymentStatus"]);
      if (event.status === "PAID" && !paidRef.current) {
        paidRef.current = true;
        toast.success(`Pembayaran QRIS ${event.kode ?? ""} diterima`);
        onPaid?.();
      }
    });
    return () => {
      clearInterval(timer);
      unsubscribe?.();
    };
  }, [transaksiId, cek, toast, onPaid]);

  const handlePickProof = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Bukti transaksi harus berupa gambar.");
      return;
    }
    if (file.size > MAX_PROOF_MB * 1024 * 1024) {
      toast.error(`Ukuran gambar maksimal ${MAX_PROOF_MB} MB.`);
      return;
    }
    setProof(file);
  };

  const handleSimpan = async () => {
    if (!proof || !paymentId) return;
    setSaving(true);
    try {
      await qrisApi.uploadProof(paymentId, {
        filename: proof.name,
        contentType: proof.type,
        base64: await readAsBase64(proof),
      });
      toast.success("Bukti transaksi tersimpan, menunggu verifikasi.");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal menyimpan bukti transaksi.");
    } finally {
      setSaving(false);
    }
  };

  const open = Boolean(transaksiId);
  const expired = seconds === 0;
  const paid = status === "PAID";
  const statusText = paid
    ? "Pembayaran diterima"
    : expired
      ? "Sesi berakhir"
      : `Sesi ${formatTime(seconds)}`;
  const good = paid || !expired;
  const name = merchantName?.trim();

  const content = (
        <div
          className={cn(
            "flex flex-col items-center gap-5 text-center",
            isDesktop ? "pt-0" : "pt-4"
          )}
        >
          <div>
            <p className="text-sm text-app-muted">Nominal yang dimasukkan di aplikasi pembayaran</p>
            <p className="mt-1 flex items-baseline justify-center gap-1.5 tabular-nums text-app-text">
              <span className="text-xl font-normal text-app-muted">Rp</span>
              <span className="text-[40px] font-semibold leading-none tracking-tight sm:text-5xl">
                {formatAngka(total || nominal)}
              </span>
            </p>
          </div>

          <div className="flex w-full flex-col items-center gap-3">
            {name ? <p className="text-base text-app-text">{name}</p> : null}

            {qr ? (
              <QrSvg
                qr={qr}
                className={cn(
                  "max-w-[300px] transition-opacity",
                  (expired || paid) && "opacity-20"
                )}
              />
            ) : qrError ? (
              <p className="py-10 text-center text-sm text-danger">{qrError}</p>
            ) : (
              <Skeleton className="aspect-square w-full max-w-[300px] rounded-xl" />
            )}
          </div>

          {/* Status + perbesar */}
          <div className="flex items-center justify-center gap-2">
            <span
              role="status"
              className={cn(
                "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium tabular-nums",
                good ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
              )}
            >
              <span aria-hidden className="h-2 w-2 rounded-full bg-current" />
              {statusText}
            </span>
            <Button
              variant="secondary"
              disabled={!qr}
              leftIcon={<Maximize2 className="h-4 w-4" />}
              onClick={() => setZoom(true)}
              className="px-4"
            >
              Perbesar
            </Button>
          </div>

          {/* Bukti transaksi */}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              handlePickProof(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={!paymentId || paid || expired}
            onClick={() => fileRef.current?.click()}
            className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl border border-dashed border-app-muted/60 text-sm text-app-text transition-colors hover:bg-app-subtle focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
          >
            <ImagePlus className="h-5 w-5 shrink-0" aria-hidden />
            <span className="truncate">
              {proof ? proof.name : "Tambah bukti transaksi"}
            </span>
          </button>

          {/* Aksi */}
          <div className="grid w-full grid-cols-[1fr_1.6fr] gap-3">
            <Button
              variant="outline"
              size="lg"
              disabled={saving}
              onClick={onClose}
              className="h-12 rounded-2xl"
            >
              Ubah
            </Button>
            <Button
              variant={proof ? "primary" : "secondary"}
              size="lg"
              loading={saving}
              disabled={!proof || !paymentId}
              onClick={handleSimpan}
              className="h-12 rounded-2xl"
            >
              Simpan
            </Button>
          </div>
        </div>
  );

  return (
    <>
      {isDesktop ? (
        <Modal
          open={open}
          onClose={onClose}
          title="Quick QRIS"
          size="md"
          className="bg-app-bg"
        >
          {content}
        </Modal>
      ) : (
        <Drawer open={open} onClose={onClose} title="Quick QRIS" panelClassName="bg-app-bg">
          {content}
        </Drawer>
      )}

      {/* QR diperbesar */}
      {zoom &&
        qr &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="QRIS diperbesar"
            onClick={() => setZoom(false)}
            className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-4 bg-black/80 p-5"
          >
            <button
              type="button"
              aria-label="Tutup"
              onClick={() => setZoom(false)}
              className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
            <p className="text-3xl font-semibold tabular-nums text-white">
              Rp {formatAngka(total || nominal)}
            </p>
            <QrSvg qr={qr} className="max-w-[min(90vw,70vh)]" />
            {name ? <p className="text-sm text-white/80">{name}</p> : null}
          </div>,
          document.body
        )}
    </>
  );
}