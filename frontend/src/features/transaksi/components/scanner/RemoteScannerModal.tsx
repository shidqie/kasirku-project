import { useEffect, useState } from "react";
import { Copy, Link2Off, RefreshCw, Smartphone } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { useToast } from "@/hooks/useToast";

interface RemoteScannerModalProps {
  open: boolean;
  onClose: () => void;
  mode?: "kasir" | "produk";
  sessionCode: string | null;
  expiresAt: string | null;
  receivedCount: number;
  creating: boolean;
  onCreateSession: () => Promise<void>;
  onSwitchDevice: () => Promise<void>;
  onDisconnect: () => Promise<void>;
}

export function RemoteScannerModal({
  open,
  onClose,
  mode = "kasir",
  sessionCode,
  expiresAt,
  receivedCount,
  creating,
  onCreateSession,
  onSwitchDevice,
  onDisconnect,
}: RemoteScannerModalProps) {
  const toast = useToast();
  const [qrDataUrl, setQrDataUrl] = useState("");

  const isProduk = mode === "produk";
  const pairUrl = sessionCode
    ? `${window.location.origin}/scanner?s=${encodeURIComponent(sessionCode)}&mode=${mode}`
    : "";

  useEffect(() => {
    if (!pairUrl) {
      setQrDataUrl("");
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const QRCode = await import("qrcode");
        const url = await QRCode.toDataURL(pairUrl, {
          width: 240,
          margin: 2,
        });
        if (!cancelled) setQrDataUrl(url);
      } catch {
        if (!cancelled) setQrDataUrl("");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pairUrl]);

  const handleCopy = async () => {
    if (!pairUrl) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(pairUrl);
      } else {
        const el = document.createElement("textarea");
        el.value = pairUrl;
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        el.remove();
      }
      toast.success("Link scanner HP berhasil disalin.");
    } catch {
      toast.error("Gagal menyalin link scanner.");
    }
  };

  const expiryText = expiresAt
    ? new Date(expiresAt).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isProduk ? "Scanner Input Barang" : "Scanner Kasir"}
      description={
        isProduk
          ? "Scan QR Code ini dengan kamera HP untuk mengirim barcode ke layar Produk & Harga."
          : "Scan QR Code ini dengan kamera HP untuk mengirim barcode ke layar Kasir."
      }
      size="sm"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {sessionCode ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={creating}
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={() => void onSwitchDevice()}
              >
                Ganti Perangkat
              </Button>
              <Button
                type="button"
                variant="dangerOutline"
                size="sm"
                disabled={creating}
                leftIcon={<Link2Off className="h-4 w-4" />}
                onClick={() => void onDisconnect()}
              >
                Putuskan
              </Button>
            </div>
          ) : (
            <span />
          )}
          <Button type="button" variant="primary" onClick={onClose}>
            Tutup
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {!sessionCode ? (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <Smartphone className="h-10 w-10 text-app-muted" />
            <p className="text-sm text-app-muted">
              {isProduk
                ? "Buat sesi pairing agar HP bisa mengirim hasil scan langsung ke layar Produk & Harga ini tanpa perlu login."
                : "Buat sesi pairing agar HP bisa mengirim hasil scan langsung ke layar kasir ini tanpa perlu login."}
            </p>
            <Button
              type="button"
              loading={creating}
              loadingLabel="Membuat sesi..."
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void onCreateSession()}
            >
              Buat QR Pairing
            </Button>
          </div>
        ) : (
          <div className="space-y-3 text-center">
            <div className="mx-auto flex h-56 w-56 items-center justify-center rounded-xl border border-app-border bg-white p-2">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR Code pairing HP scanner"
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-xs text-app-muted">Menyiapkan QR...</span>
              )}
            </div>

            <div className="space-y-0.5 text-xs text-app-muted">
              <p>
                Status: <strong className="text-success">Aktif</strong> ·{" "}
                <strong className="text-app-text">{receivedCount}</strong> scan diterima
              </p>
              {expiryText && <p>Berlaku sampai pukul {expiryText}</p>}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              fullWidth
              leftIcon={<Copy className="h-4 w-4" />}
              onClick={() => void handleCopy()}
            >
              Salin Link Scanner
            </Button>

            <p className="text-xs text-app-muted">
              Modal ini boleh ditutup selama bertransaksi — scanner HP tetap aktif di latar belakang.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
