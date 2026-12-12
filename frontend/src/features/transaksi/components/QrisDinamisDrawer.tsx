import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { useNavigate } from "react-router-dom";
import { Button, Skeleton } from "@/components/ui";
import { Drawer } from "@/components/ui/Drawer";
import { useToast } from "@/hooks/useToast";
import { subscribeTransaksi } from "@/lib/realtime";
import { formatAngka } from "@/lib/format";
import { buildDynamicQris, decodeQrisFromImage } from "@/lib/qris";
import { transaksiApi } from "../api";
import type { TransaksiDTO } from "../types";

const EXPIRY_SECONDS = 15 * 60;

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
 * Panel QRIS dinamis setelah checkout: menampilkan QR ber-nominal tetap,
 * memantau status lewat realtime + polling, dan memberi tahu kasir saat lunas.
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
  const navigate = useNavigate();
  const [seconds, setSeconds] = useState(EXPIRY_SECONDS);
  const [qr, setQr] = useState<QrMatrix | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [status, setStatus] = useState<TransaksiDTO["paymentStatus"]>("PENDING");
  const [total, setTotal] = useState(nominal);
  const paidRef = useRef(false);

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
        const dynamic = buildDynamicQris(payload, nominal, merchantName?.trim());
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

  const open = Boolean(transaksiId);
  const expired = seconds === 0;
  const paid = status === "PAID";
  const statusText = paid
    ? "Pembayaran diterima"
    : expired
      ? "Kedaluwarsa"
      : `Berlaku ${formatTime(seconds)}`;
  const statusClass = paid
    ? "text-success"
    : expired
      ? "text-danger"
      : "text-success";

  return (
    <Drawer
      open={open}
      onClose={onClose}
      closeOnOverlay
      panelClassName="bg-app-bg"
    >
      <div
        role="button"
        tabIndex={0}
        aria-label="Tutup pembayaran QRIS"
        onClick={onClose}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClose();
          }
        }}
        className="flex cursor-pointer flex-col items-center gap-6 pb-2 pt-4 text-center outline-none"
      >
        <h2 className="sr-only">Pembayaran QRIS</h2>

        <div>
          <p className="text-sm text-app-muted">Nominal yang harus dibayarkan</p>
          <p className="mt-1 flex items-baseline justify-center gap-1.5 tabular-nums text-app-text">
            <span className="text-xl font-normal text-app-muted">Rp</span>
            <span className="text-[40px] font-semibold leading-none tracking-tight sm:text-5xl">
              {formatAngka(total || nominal)}
            </span>
          </p>
        </div>

        <div className="w-full rounded-3xl border border-app-border bg-app-surface px-5 py-6">
          {merchantName?.trim() ? (
            <p className="text-base font-semibold text-app-text">{merchantName.trim()}</p>
          ) : null}

          <div className="mt-5 flex justify-center">
            {qr ? (
              <svg
                viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`}
                className={`aspect-square w-full max-w-[300px] rounded-xl bg-white transition-opacity ${
                  expired || paid ? "opacity-20" : ""
                }`}
                role="img"
                aria-label="Kode QRIS"
                shapeRendering="crispEdges"
              >
                <rect x="-2" y="-2" width={qr.size + 4} height={qr.size + 4} fill="#fff" />
                <path d={qr.path} fill="#000" />
              </svg>
            ) : qrError ? (
              <p className="py-10 text-center text-sm text-danger">{qrError}</p>
            ) : (
              <Skeleton className="aspect-square w-full max-w-[300px] rounded-xl" />
            )}
          </div>

          <p className={`mt-5 text-sm font-medium tabular-nums ${statusClass}`}>
            {statusText}
          </p>
        </div>

        {!paid && !expired && paymentId && (
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              navigate(`/qris/${paymentId}`);
            }}
          >
            Unggah bukti pembayaran
          </Button>
        )}

        <p className="text-sm text-app-muted">Ketuk di mana saja untuk menutup</p>
      </div>
    </Drawer>
  );
}
