import { useEffect, useMemo, useState } from "react";
import { Download, MessageCircle, Printer, Share2 } from "lucide-react";
import { Alert, Button, Input, Modal, Spinner } from "@/components/ui";
import { useToast } from "@/hooks/useToast";
import { formatRupiah } from "@/lib/format";
import { alamatToko, useProfilToko, type ProfilToko } from "@/lib/profileToko";
import type { TransaksiDTO } from "../types";
import {
  barisItem,
  barisRingkasan,
  buatFileStruk,
  buildStrukText,
  cetakStrukDigital,
  formatWaktuWib,
  labelMetode,
  normalisasiNomorWhatsApp,
  tautanWhatsApp,
  unduhFile,
  unduhStrukPng,
} from "../utils/struk";

function dukungBerbagiFile(): boolean {
  if (
    typeof navigator === "undefined" ||
    typeof navigator.share !== "function" ||
    typeof navigator.canShare !== "function"
  ) {
    return false;
  }
  try {
    const uji = new File(["x"], "struk.png", { type: "image/png" });
    return navigator.canShare({ files: [uji] });
  } catch {
    return false;
  }
}

function Garis() {
  return <div className="my-2.5 border-t border-dashed border-neutral-300" />;
}

function StrukKertas({
  transaksi,
  profil,
}: {
  transaksi: TransaksiDTO;
  profil: ProfilToko;
}) {
  const alamat = alamatToko(profil);
  const telepon = profil.telepon.trim();
  const ringkasan = barisRingkasan(transaksi);

  return (
    <div className="rounded-lg bg-white px-4 py-5 text-[11px] leading-snug text-neutral-900 shadow-sm">
      <div className="flex flex-col items-center text-center">
        {profil.logo && (
          <img
            src={profil.logo}
            alt={`Logo ${profil.namaToko || "toko"}`}
            className="mb-2 h-14 w-14 object-contain"
          />
        )}
        <p className="text-[15px] font-bold leading-tight">
          {profil.namaToko.trim() || "Kasirku"}
        </p>
        {alamat && <p className="mt-0.5 text-[10px] text-neutral-600">{alamat}</p>}
        {telepon && <p className="text-[10px] text-neutral-600">Telp: {telepon}</p>}
      </div>

      <Garis />

      <dl className="space-y-1">
        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-neutral-600">No. Transaksi</dt>
          <dd className="break-all text-right font-semibold tabular-nums">
            {transaksi.kode}
          </dd>
        </div>
        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-neutral-600">Tanggal</dt>
          <dd className="text-right">{formatWaktuWib(transaksi.createdAt)}</dd>
        </div>
        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-neutral-600">Kasir</dt>
          <dd className="text-right">{transaksi.user?.nama ?? "-"}</dd>
        </div>
        {transaksi.pelanggan?.nama && (
          <div className="flex items-start justify-between gap-3">
            <dt className="shrink-0 text-neutral-600">Pelanggan</dt>
            <dd className="text-right">{transaksi.pelanggan.nama}</dd>
          </div>
        )}
      </dl>

      <Garis />

      {transaksi.items.length === 0 ? (
        <p className="text-center font-medium">
          {transaksi.catatan?.trim() || "Pembayaran QRIS cepat"}
        </p>
      ) : (
        <ul className="space-y-2">
          {transaksi.items.map((item) => (
            <li key={item.id}>
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 break-words font-semibold">
                  {item.namaProduk}
                </p>
                <p className="shrink-0 font-semibold tabular-nums">
                  {formatRupiah(item.subtotal)}
                </p>
              </div>
              <p className="text-[10px] text-neutral-600 tabular-nums">
                {barisItem(item)}
              </p>
            </li>
          ))}
        </ul>
      )}

      <Garis />

      <dl className="space-y-1">
        {ringkasan.map((row) => (
          <div
            key={row.label}
            className={
              row.penting
                ? "flex items-baseline justify-between gap-3 pt-0.5 text-[13px] font-bold"
                : "flex items-baseline justify-between gap-3"
            }
          >
            <dt className={row.penting ? "" : "text-neutral-600"}>{row.label}</dt>
            <dd className="tabular-nums">{row.nilai}</dd>
          </div>
        ))}
      </dl>

      <Garis />

      <p className="text-center text-[10px] font-semibold">
        Terima kasih telah berbelanja.
      </p>
    </div>
  );
}

interface Props {
  open: boolean;
  transaksi: TransaksiDTO | null;
  onClose: () => void;
  /** Bila diisi, tombol bawah menjadi "Transaksi Baru". */
  onTransaksiBaru?: () => void;
}

export function StrukDigitalModal({
  open,
  transaksi,
  onClose,
  onTransaksiBaru,
}: Props) {
  const toast = useToast();
  const profil = useProfilToko();
  const bisaBagikanFile = useMemo(() => dukungBerbagiFile(), []);

  const [waOpen, setWaOpen] = useState(false);
  const [nomorWa, setNomorWa] = useState("");
  const [nomorError, setNomorError] = useState("");
  const [busy, setBusy] = useState<"download" | "share" | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [retryAction, setRetryAction] = useState<"download" | "share" | null>(null);

  const transaksiId = transaksi?.id;

  useEffect(() => {
    if (!open || !transaksi) return;
    setWaOpen(false);
    setNomorWa(transaksi.pelanggan?.telepon ?? "");
    setNomorError("");
    setBusy(null);
    setImageError(null);
    setRetryAction(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, transaksiId]);

  if (!open || !transaksi) return null;

  const handleUnduh = async () => {
    if (busy) return;
    setBusy("download");
    setImageError(null);
    setRetryAction(null);
    try {
      const nama = await unduhStrukPng(transaksi, profil);
      toast.success(`Struk ${nama} diunduh.`);
    } catch (err) {
      const pesan = err instanceof Error ? err.message : "Gagal membuat gambar struk.";
      setImageError(pesan);
      setRetryAction("download");
      toast.error(pesan);
    } finally {
      setBusy(null);
    }
  };

  const handleBagikan = async () => {
    if (busy) return;
    setBusy("share");
    setImageError(null);
    setRetryAction(null);
    try {
      const file = await buatFileStruk(transaksi, profil);
      const data = {
        files: [file],
        title: `Struk ${transaksi.kode}`,
        text: buildStrukText(transaksi, profil),
      };
      if (bisaBagikanFile && navigator.canShare?.(data)) {
        try {
          await navigator.share(data);
          toast.success("Gambar struk dibagikan.");
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          throw err;
        }
      } else {
        unduhFile(file);
        toast.info(
          "Perangkat ini tidak mendukung berbagi gambar. Gambar diunduh untuk dilampirkan manual."
        );
      }
    } catch (err) {
      const pesan = err instanceof Error ? err.message : "Gagal menyiapkan gambar struk.";
      setImageError(pesan);
      setRetryAction("share");
      toast.error(pesan);
    } finally {
      setBusy(null);
    }
  };

  const handleKirimWhatsApp = () => {
    const nomor = normalisasiNomorWhatsApp(nomorWa);
    if (!nomor) {
      setNomorError("Masukkan nomor WhatsApp Indonesia yang valid, mis. 08123456789.");
      return;
    }
    setNomorError("");
    const win = window.open(
      tautanWhatsApp(nomor, buildStrukText(transaksi, profil)),
      "_blank"
    );
    if (!win) {
      toast.error("Browser menolak membuka WhatsApp. Izinkan pop-up lalu coba lagi.");
      return;
    }
    win.opener = null;
    toast.success("WhatsApp dibuka. Pesan struk siap dikirim.");
  };

  const handleCetak = () => {
    if (busy) return;
    if (!cetakStrukDigital(transaksi, profil)) {
      toast.error("Jendela cetak diblokir browser. Izinkan pop-up lalu coba lagi.");
    }
  };

  const siapkanGambar = busy === "download" || busy === "share";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Struk Digital"
      description={`${transaksi.kode} · ${formatRupiah(transaksi.total)}`}
      size="md"
    >
      <div className="space-y-4">
        <div className="relative overflow-hidden rounded-xl border border-app-border bg-app-subtle p-3">
          <div className="mx-auto max-w-[340px]">
            <StrukKertas transaksi={transaksi} profil={profil} />
          </div>
          {siapkanGambar && (
            <div className="absolute inset-0 grid place-items-center bg-white/80">
              <div className="flex items-center gap-2 text-sm text-neutral-700">
                <Spinner size={18} label="Menyiapkan gambar struk" />
                Menyiapkan gambar struk...
              </div>
            </div>
          )}
        </div>

        {imageError && (
          <Alert tone="danger" title="Gambar struk gagal dibuat">
            <div className="space-y-2">
              <p>{imageError}</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void (retryAction === "share" ? handleBagikan() : handleUnduh())}
              >
                Coba lagi
              </Button>
            </div>
          </Alert>
        )}

        <Button
          fullWidth
          leftIcon={<MessageCircle className="h-4 w-4" />}
          aria-expanded={waOpen}
          disabled={Boolean(busy)}
          onClick={() => setWaOpen((v) => !v)}
        >
          Kirim via WhatsApp
        </Button>

        {waOpen && (
          <div className="space-y-3 rounded-xl border border-app-border bg-app-subtle/40 p-3">
            <div className="space-y-1.5">
              <label
                htmlFor="struk-nomor-wa"
                className="text-xs font-medium text-app-text"
              >
                Nomor WhatsApp pelanggan
              </label>
              <Input
                id="struk-nomor-wa"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="08xxxxxxxxxx"
                value={nomorWa}
                invalid={Boolean(nomorError)}
                onChange={(e) => {
                  setNomorWa(e.target.value);
                  if (nomorError) setNomorError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleKirimWhatsApp();
                  }
                }}
              />
              {nomorError ? (
                <p role="alert" className="text-xs text-danger">
                  {nomorError}
                </p>
              ) : (
                <p className="text-xs text-app-muted">
                  Format 08, 62, atau +62. Pesan hanya disiapkan; Anda tetap menekan kirim di
                  WhatsApp.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                variant="outline"
                disabled={Boolean(busy)}
                onClick={handleKirimWhatsApp}
              >
                Buka WhatsApp
              </Button>
              {bisaBagikanFile ? (
                <Button
                  variant="outline"
                  leftIcon={<Share2 className="h-4 w-4" />}
                  loading={busy === "share"}
                  disabled={Boolean(busy)}
                  onClick={() => void handleBagikan()}
                >
                  Bagikan Gambar
                </Button>
              ) : (
                <Button
                  variant="outline"
                  leftIcon={<Download className="h-4 w-4" />}
                  loading={busy === "share"}
                  disabled={Boolean(busy)}
                  onClick={() => void handleBagikan()}
                >
                  Unduh untuk Dilampirkan
                </Button>
              )}
            </div>
            {!bisaBagikanFile && (
              <p className="text-xs text-app-muted">
                Perangkat ini belum mendukung berbagi file langsung. Unduh gambar struk, lalu
                lampirkan manual di WhatsApp.
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button
            variant="outline"
            leftIcon={<Download className="h-4 w-4" />}
            loading={busy === "download"}
            disabled={Boolean(busy)}
            onClick={() => void handleUnduh()}
          >
            Unduh Gambar PNG
          </Button>
          <Button
            variant="outline"
            leftIcon={<Printer className="h-4 w-4" />}
            disabled={Boolean(busy)}
            onClick={handleCetak}
          >
            Cetak Struk
          </Button>
        </div>

        <Button variant="secondary" fullWidth onClick={onTransaksiBaru ?? onClose}>
          {onTransaksiBaru ? "Transaksi Baru" : "Tutup"}
        </Button>
      </div>
    </Modal>
  );
}
