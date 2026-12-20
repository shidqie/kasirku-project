import { useEffect, useMemo, useState } from "react";
import { Download, Eye, MessageCircle, Printer } from "lucide-react";
import { Alert, Button, Modal } from "@/components/ui";
import { formatRupiah } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import { normalisasiNomorWhatsApp, tautanWhatsApp } from "@/features/transaksi/utils/struk";
import { buatPdfPiutang, type PdfHariBon } from "../utils/buatPdfPiutang";
import { tanggalFileWib, unduhBlob } from "../utils/pdfShared";
import type { BonView, Pembayaran } from "./KasbonDetailDrawer";

type Aksi = "preview" | "download" | "print" | "whatsapp";

interface Props {
  open: boolean;
  onClose: () => void;
  pelanggan: { nama: string; telepon?: string | null; limitPiutang: number };
  totalSisa: number;
  hariList: PdfHariBon[];
  pembayaran: Pembayaran[];
}

function saringHari(hariList: PdfHariBon[], dipilih: string[]): PdfHariBon[] {
  const set = new Set(dipilih);
  return hariList
    .map((h) => {
      const bons = (h.bons as BonView[]).filter((b) => set.has(b.id));
      if (!bons.length) return null;
      const total = bons.reduce((a, b) => a + b.total, 0);
      const sisa = bons.reduce((a, b) => a + b.sisa, 0);
      const first = bons[0];
      return {
        ...h,
        view: {
          ...h.view,
          kode: bons.map((b) => b.kode).join(", "),
          tanggal: first.tanggal,
          total,
          sisa,
          dibayar: total - sisa,
          itemCount: bons.reduce((a, b) => a + b.itemCount, 0),
        },
        bons,
      } as PdfHariBon;
    })
    .filter((h): h is PdfHariBon => Boolean(h));
}

export function EksporPdfBonModal({
  open,
  onClose,
  pelanggan,
  totalSisa,
  hariList,
  pembayaran,
}: Props) {
  const toast = useToast();
  const semuaBon = useMemo(
    () =>
      hariList
        .flatMap((h) => h.bons as BonView[])
        .filter((b) => b.sisa > 0 && b.id)
        .map((b) => ({ id: b.id, kode: b.kode, tanggal: b.tanggal, total: b.total, sisa: b.sisa })),
    [hariList],
  );
  const [dipilih, setDipilih] = useState<string[]>([]);
  const [busy, setBusy] = useState<Aksi | null>(null);

  useEffect(() => {
    if (open) {
      setDipilih(semuaBon.map((b) => b.id));
      setBusy(null);
    }
  }, [open, semuaBon]);

  const toggle = (id: string) =>
    setDipilih((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const jalankan = async (aksi: Aksi) => {
    if (busy) return;
    if (!dipilih.length) {
      toast.info("Pilih minimal satu bon aktif untuk dibuatkan PDF.");
      return;
    }
    setBusy(aksi);
    try {
      const hasil = await buatPdfPiutang({
        pelanggan,
        totalSisa,
        hariList: saringHari(hariList, dipilih),
        pembayaran,
        action: aksi === "whatsapp" ? "none" : aksi,
      });
      if (aksi === "download") {
        toast.success("PDF bon berhasil diunduh.");
        onClose();
        return;
      }
      if (aksi === "preview" || aksi === "print") {
        toast.success(aksi === "print" ? "Dokumen cetak dibuka." : "Pratinjau PDF dibuka.");
        return;
      }
      // WhatsApp: bagikan berkas bila browser mendukung, atau unduh + buka chat.
      const file = new File([hasil.blob], hasil.fileName, { type: "application/pdf" });
      const bisaBagikan =
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] });
      if (bisaBagikan) {
        await navigator.share({
          files: [file],
          title: `PDF Bon ${pelanggan.nama}`,
          text: `Berikut rincian bon pelanggan ${pelanggan.nama}.`,
        });
        toast.success("PDF bon dibagikan.");
        onClose();
        return;
      }
      toast.info("PDF diunduh. Lampirkan file tersebut di WhatsApp.");
      unduhBlob(hasil.blob, hasil.fileName);
      const nomor = normalisasiNomorWhatsApp(pelanggan.telepon ?? "");
      if (nomor) {
        const pesan = `Halo ${pelanggan.nama}, berikut rincian bon Anda. File PDF terlampir (${tanggalFileWib()}).`;
        window.open(tautanWhatsApp(nomor, pesan), "_blank", "noopener,noreferrer");
      }
      onClose();
    } catch (err) {
      console.error("Gagal membuat PDF bon:", err);
      toast.error("Gagal membuat PDF bon. Coba lagi.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Ekspor PDF Bon Pelanggan"
      description="Pilih bon aktif yang ingin dimasukkan ke PDF, lalu lihat, cetak, unduh, atau bagikan."
      size="lg"
    >
      <div className="space-y-4">
        {semuaBon.length === 0 ? (
          <Alert tone="info">Tidak ada bon aktif untuk pelanggan ini.</Alert>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-app-muted">
                {dipilih.length} dari {semuaBon.length} bon aktif dipilih
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDipilih(semuaBon.map((b) => b.id))}
                  disabled={Boolean(busy)}
                >
                  Pilih semua
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDipilih([])}
                  disabled={Boolean(busy)}
                >
                  Kosongkan
                </Button>
              </div>
            </div>
            <div className="max-h-60 space-y-1 overflow-y-auto rounded-xl border border-app-border p-2">
              {semuaBon.map((b) => (
                <label
                  key={b.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-app-subtle"
                >
                  <input
                    type="checkbox"
                    checked={dipilih.includes(b.id)}
                    onChange={() => toggle(b.id)}
                    disabled={Boolean(busy)}
                    className="h-4 w-4 accent-app-primary"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium text-app-text">
                    {b.kode}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-app-muted">
                    {b.tanggal
                      ? new Date(b.tanggal).toLocaleDateString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          timeZone: "Asia/Jakarta",
                        })
                      : "—"}
                  </span>
                  <span className="w-24 shrink-0 text-right text-xs font-semibold tabular-nums text-app-text">
                    {formatRupiah(b.sisa)}
                  </span>
                </label>
              ))}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onClose} disabled={Boolean(busy)}>
                Batal
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(busy) || dipilih.length === 0}
                onClick={() => void jalankan("preview")}
              >
                <Eye className="h-4 w-4" /> Pratinjau
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(busy) || dipilih.length === 0}
                onClick={() => void jalankan("print")}
              >
                <Printer className="h-4 w-4" /> Cetak
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(busy) || dipilih.length === 0}
                onClick={() => void jalankan("whatsapp")}
              >
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </Button>
              <Button
                type="button"
                loading={busy === "download"}
                disabled={Boolean(busy) || dipilih.length === 0}
                onClick={() => void jalankan("download")}
              >
                <Download className="h-4 w-4" /> Unduh PDF
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
