import { useEffect, useMemo, useState } from "react";
import { Download, Eye, Printer } from "lucide-react";
import { Alert, Button, Input, Modal } from "@/components/ui";
import { formatRupiah } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import type { PiutangSummaryItem } from "../types";
import type { KasbonView } from "./KasbonDetailDrawer";
import { muatKasbonPelanggan } from "../utils/muatKasbonPelanggan";
import { buatPdfDaftarPiutang } from "../utils/buatPdfDaftarPiutang";
import { unduhBlob, tanggalFileWib, slug, type AksiPdf } from "../utils/pdfShared";
import { buatZip } from "../utils/zip";

type Output = "gabungan" | "terpisah";

interface Props {
  open: boolean;
  onClose: () => void;
  items: PiutangSummaryItem[];
}

function dalamPeriode(iso: string | null, dari: string, sampai: string): boolean {
  if (!dari && !sampai) return true;
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  if (dari) {
    const a = new Date(`${dari}T00:00:00+07:00`).getTime();
    if (t < a) return false;
  }
  if (sampai) {
    const b = new Date(`${sampai}T23:59:59.999+07:00`).getTime();
    if (t > b) return false;
  }
  return true;
}

export function EksporPdfPiutangModal({ open, onClose, items }: Props) {
  const toast = useToast();
  const aktif = useMemo(() => items.filter((p) => p.totalSisa > 0), [items]);
  const [cakupan, setCakupan] = useState<"semua" | "tertentu">("semua");
  const [dipilih, setDipilih] = useState<string[]>([]);
  const [cari, setCari] = useState("");
  const [dari, setDari] = useState("");
  const [sampai, setSampai] = useState("");
  const [output, setOutput] = useState<Output>("gabungan");
  const [busy, setBusy] = useState<AksiPdf | "zip" | null>(null);

  useEffect(() => {
    if (!open) return;
    setCakupan("semua");
    setDipilih(aktif.map((p) => p.pelangganId));
    setCari("");
    setDari("");
    setSampai("");
    setOutput("gabungan");
    setBusy(null);
  }, [open, aktif]);

  const daftar = useMemo(() => {
    const q = cari.trim().toLowerCase();
    if (!q) return aktif;
    return aktif.filter(
      (p) =>
        p.nama.toLowerCase().includes(q) ||
        (p.telepon ?? "").includes(q) ||
        (p.alamat ?? "").toLowerCase().includes(q),
    );
  }, [aktif, cari]);

  const terpilih = useMemo(() => {
    if (cakupan === "semua") return aktif;
    return aktif.filter((p) => dipilih.includes(p.pelangganId));
  }, [aktif, cakupan, dipilih]);

  const toggle = (id: string) =>
    setDipilih((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const muatKasbonTerfilter = async (p: PiutangSummaryItem): Promise<KasbonView[]> => {
    const daftarKasbon = await muatKasbonPelanggan(p);
    if (!dari && !sampai) return daftarKasbon;
    return daftarKasbon.filter((b) => dalamPeriode(b.tanggal, dari, sampai));
  };

  const catatanFilter = () => {
    const bagian = ["Hanya kasbon aktif (belum lunas)"];
    if (dari || sampai) {
      bagian.push(
        `Periode: ${dari ? new Date(`${dari}T00:00:00+07:00`).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" }) : "awal"} s.d. ${sampai ? new Date(`${sampai}T00:00:00+07:00`).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" }) : "sekarang"}`,
      );
    }
    return bagian.join(" · ");
  };

  const jalankan = async (aksi: AksiPdf | "zip") => {
    if (busy) return;
    if (terpilih.length === 0) {
      toast.info("Pilih minimal satu pelanggan berpiutang.");
      return;
    }
    setBusy(aksi);
    try {
      const totalSisa = terpilih.reduce((a, p) => a + p.totalSisa, 0);
      if (output === "gabungan" && aksi !== "zip") {
        await buatPdfDaftarPiutang({
          items: terpilih,
          muatKasbon: muatKasbonTerfilter,
          totalSisa,
          keterangan: catatanFilter(),
          action: aksi,
        });
        if (aksi === "download") {
          toast.success("PDF daftar piutang berhasil diunduh.");
          onClose();
        } else if (aksi === "preview") toast.success("Pratinjau PDF dibuka.");
        else toast.success("Dokumen cetak dibuka.");
        return;
      }

      // Arsip ZIP: satu PDF terpisah per pelanggan, tanpa mencampur data.
      const berkas: Array<{ nama: string; data: Uint8Array }> = [];
      const terpakai = new Set<string>();
      const fileDate = tanggalFileWib();
      for (const p of terpilih) {
        const hasil = await buatPdfDaftarPiutang({
          items: [p],
          muatKasbon: muatKasbonTerfilter,
          totalSisa: p.totalSisa,
          keterangan: catatanFilter(),
          namaFile: `Rekap Piutang ${p.nama}`,
          action: "none",
        });
        let nama = `Rekap Piutang ${slug(p.nama)} ${fileDate}.pdf`;
        if (terpakai.has(nama)) nama = `Rekap Piutang ${slug(p.nama)}-${p.pelangganId.slice(-6)} ${fileDate}.pdf`;
        terpakai.add(nama);
        berkas.push({ nama, data: new Uint8Array(await hasil.blob.arrayBuffer()) });
      }
      const zip = buatZip(berkas);
      unduhBlob(zip, `Rekap Piutang per Pelanggan ${fileDate}.zip`);
      toast.success(`Arsip ZIP berisi ${berkas.length} PDF pelanggan berhasil diunduh.`);
      onClose();
    } catch (err) {
      console.error("Gagal membuat PDF piutang:", err);
      toast.error("Gagal membuat PDF piutang. Coba lagi.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Ekspor PDF Piutang"
      description="Pilih pelanggan berpiutang aktif, periode kasbon, dan bentuk keluaran PDF."
      size="lg"
    >
      <div className="space-y-4">
        <Alert tone="info">
          Laporan piutang hanya memuat kasbon aktif (belum lunas) dan tidak dapat dipakai untuk
          restore database. Gunakan menu Backup &amp; Restore untuk cadangan data.
        </Alert>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-xs font-medium text-app-muted">Cakupan pelanggan</span>
            <select
              value={cakupan}
              disabled={Boolean(busy)}
              onChange={(e) => setCakupan(e.target.value as "semua" | "tertentu")}
              className="h-10 w-full rounded-lg border border-app-border bg-app-surface px-3 text-sm text-app-text"
            >
              <option value="semua">Semua pelanggan berpiutang ({aktif.length})</option>
              <option value="tertentu">Pelanggan tertentu ({dipilih.length} dipilih)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-app-muted">Bentuk keluaran</span>
            <select
              value={output}
              disabled={Boolean(busy)}
              onChange={(e) => setOutput(e.target.value as Output)}
              className="h-10 w-full rounded-lg border border-app-border bg-app-surface px-3 text-sm text-app-text"
            >
              <option value="gabungan">Satu PDF gabungan</option>
              <option value="terpisah">ZIP — satu PDF per pelanggan</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-app-muted">Periode kasbon dari</span>
            <Input
              type="date"
              value={dari}
              disabled={Boolean(busy)}
              onChange={(e) => setDari(e.target.value)}
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-app-muted">Periode kasbon sampai</span>
            <Input
              type="date"
              value={sampai}
              disabled={Boolean(busy)}
              onChange={(e) => setSampai(e.target.value)}
            />
          </label>
        </div>

        {cakupan === "tertentu" && (
          <div className="space-y-2 rounded-xl border border-app-border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-[12rem] flex-1">
                <Input
                  placeholder="Cari nama pelanggan atau WhatsApp..."
                  value={cari}
                  disabled={Boolean(busy)}
                  onChange={(e) => setCari(e.target.value)}
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={Boolean(busy)}
                onClick={() => setDipilih(aktif.map((p) => p.pelangganId))}
              >
                Pilih semua
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={Boolean(busy)}
                onClick={() => setDipilih([])}
              >
                Kosongkan
              </Button>
            </div>
            <div className="max-h-52 space-y-1 overflow-y-auto">
              {daftar.length === 0 ? (
                <p className="py-4 text-center text-xs text-app-muted">
                  Tidak ada pelanggan yang cocok.
                </p>
              ) : (
                daftar.map((p) => (
                  <label
                    key={p.pelangganId}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-app-subtle"
                  >
                    <input
                      type="checkbox"
                      checked={dipilih.includes(p.pelangganId)}
                      onChange={() => toggle(p.pelangganId)}
                      disabled={Boolean(busy)}
                      className="h-4 w-4 accent-app-primary"
                    />
                    <span className="min-w-0 flex-1 truncate text-app-text">{p.nama}</span>
                    <span className="shrink-0 text-xs tabular-nums text-app-muted">
                      {formatRupiah(p.totalSisa)}
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>
        )}

        <p className="text-xs text-app-muted">
          Akan diekspor: <strong className="text-app-text">{terpilih.length}</strong> pelanggan ·
          total sisa <strong className="text-app-text">
            {formatRupiah(terpilih.reduce((a, p) => a + p.totalSisa, 0))}
          </strong>{" "}
          · {catatanFilter()}
        </p>

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" disabled={Boolean(busy)} onClick={onClose}>
            Batal
          </Button>
          {output === "gabungan" && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(busy) || terpilih.length === 0}
                onClick={() => void jalankan("preview")}
              >
                <Eye className="h-4 w-4" /> Pratinjau
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(busy) || terpilih.length === 0}
                onClick={() => void jalankan("print")}
              >
                <Printer className="h-4 w-4" /> Cetak
              </Button>
            </>
          )}
          <Button
            type="button"
            loading={busy === "download" || busy === "zip"}
            disabled={Boolean(busy) || terpilih.length === 0}
            onClick={() => void jalankan(output === "terpisah" ? "zip" : "download")}
          >
            <Download className="h-4 w-4" />{" "}
            {output === "terpisah" ? "Unduh ZIP" : "Unduh PDF"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
