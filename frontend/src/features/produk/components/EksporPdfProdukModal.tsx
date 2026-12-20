import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Eye, Printer, RefreshCw } from "lucide-react";
import { Alert, Button, Input, Modal } from "@/components/ui";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/hooks/useToast";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";
import { produkApi } from "@/features/produk/api";
import { mapGroup } from "@/features/produk/lib/produk-mapper";
import type { ProdukRow } from "@/features/produk/types/produk-row.types";
import {
  buatPdfDaftarHarga,
  type JenisProdukFilter,
} from "@/features/produk/utils/buatPdfDaftarHarga";

type Cakupan = "semua" | "tertentu" | "kategori" | "merek" | "tunggal" | "varian";
type Aksi = "download" | "preview" | "print";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Fallback bila daftar produk belum sempat dimuat dari API. */
  allRows?: ProdukRow[];
  kategoriOptions?: string[];
}

function ratakanProduk(rows: ProdukRow[]): ProdukRow[] {
  return rows.filter((r) => !r.varianCount);
}

export function EksporPdfProdukModal({ open, onClose, allRows = [] }: Props) {
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canSeeHargaBeli = hasPermission(user, PERMISSIONS.hargaRead);

  const [rows, setRows] = useState<ProdukRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [cakupan, setCakupan] = useState<Cakupan>("semua");
  const [kategori, setKategori] = useState("");
  const [merek, setMerek] = useState("");
  const [pencarian, setPencarian] = useState("");
  const [dipilih, setDipilih] = useState<string[]>([]);
  const [includeBarcode, setIncludeBarcode] = useState(true);
  const [includeMerek, setIncludeMerek] = useState(true);
  const [includeKategori, setIncludeKategori] = useState(true);
  const [includeHargaBeli, setIncludeHargaBeli] = useState(false);
  const [busy, setBusy] = useState<Aksi | null>(null);

  const muat = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await produkApi.list("semua");
      const semua = (Array.isArray(res) ? res : []).flatMap((p) => {
        const g = mapGroup(p);
        return g.varian.length > 0 ? g.varian : [g.induk];
      });
      setRows(ratakanProduk(semua));
    } catch (err) {
      if (allRows.length > 0) {
        setRows(ratakanProduk(allRows));
      } else {
        setLoadError(err instanceof Error ? err.message : "Gagal memuat daftar produk.");
      }
    } finally {
      setLoading(false);
    }
  }, [allRows]);

  useEffect(() => {
    if (!open) return;
    setBusy(null);
    setCakupan("semua");
    setKategori("");
    setMerek("");
    setPencarian("");
    setDipilih([]);
    setLoadError("");
    void muat();
  }, [open, muat]);

  const kategoriOptions = useMemo(
    () =>
      Array.from(new Set(rows.map((r) => r.kategori.trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, "id"),
      ),
    [rows],
  );

  const merekOptions = useMemo(
    () =>
      Array.from(new Set(rows.map((r) => r.merek?.trim()).filter((m): m is string => Boolean(m)))).sort(
        (a, b) => a.localeCompare(b, "id"),
      ),
    [rows],
  );

  const pilihanTertentu = useMemo(() => {
    const q = pencarian.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.nama, r.sku, r.barcode, r.merek ?? "", r.kategori].some((v) =>
        (v ?? "").toLowerCase().includes(q),
      ),
    );
  }, [rows, pencarian]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (cakupan === "tertentu") return dipilih.includes(r.id);
      if (cakupan === "kategori") return r.kategori === kategori;
      if (cakupan === "merek") return (r.merek ?? "") === merek;
      if (cakupan === "tunggal") return !r.varianOf;
      if (cakupan === "varian") return Boolean(r.varianOf);
      return true;
    });
  }, [rows, cakupan, dipilih, kategori, merek]);

  const keterangan = useMemo(() => {
    const parts: string[] = [];
    if (cakupan === "kategori" && kategori) parts.push(`Kategori: ${kategori}`);
    if (cakupan === "merek" && merek) parts.push(`Merek: ${merek}`);
    if (cakupan === "tunggal") parts.push("Hanya produk tunggal");
    if (cakupan === "varian") parts.push("Hanya produk dengan varian");
    if (cakupan === "tertentu") parts.push(`${dipilih.length} produk dipilih`);
    parts.push(`${filtered.length} item`);
    return parts.join(" · ");
  }, [cakupan, kategori, merek, dipilih.length, filtered.length]);

  const togglePilih = (id: string) =>
    setDipilih((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const semuaTerpilih =
    pilihanTertentu.length > 0 && pilihanTertentu.every((r) => dipilih.includes(r.id));

  const run = async (action: Aksi) => {
    if (busy || loading) return;
    if (filtered.length === 0) {
      toast.info("Tidak ada produk yang sesuai filter untuk diekspor.");
      return;
    }
    setBusy(action);
    try {
      await buatPdfDaftarHarga({
        rows: filtered,
        keterangan,
        includeBarcode,
        includeMerek,
        includeKategori,
        includeHargaBeli: canSeeHargaBeli && includeHargaBeli,
        action,
      });
      if (action === "download") toast.success("PDF daftar harga berhasil diunduh.");
      onClose();
    } catch (err) {
      console.error("Gagal membuat PDF daftar harga:", err);
      toast.error("Gagal membuat PDF daftar harga. Coba lagi.");
    } finally {
      setBusy(null);
    }
  };

  const cakupanOptions: { value: Cakupan; label: string }[] = [
    { value: "semua", label: "Semua produk" },
    { value: "tertentu", label: "Produk yang dipilih" },
    { value: "kategori", label: "Kategori tertentu" },
    { value: "merek", label: "Merek tertentu" },
    { value: "tunggal", label: "Produk tunggal" },
    { value: "varian", label: "Produk dengan varian" },
  ];

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Ekspor PDF Daftar Harga"
      description="Pilih cakupan produk, kolom yang ditampilkan, lalu pratinjau, cetak, atau unduh PDF."
      size="lg"
    >
      <div className="space-y-4">
        {loadError && (
          <Alert tone="danger">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{loadError}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void muat()}
              >
                Coba lagi
              </Button>
            </div>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-xs font-medium text-app-muted">Cakupan produk</span>
            <Select
              value={cakupan}
              disabled={loading || Boolean(busy)}
              onChange={(e) => setCakupan(e.target.value as Cakupan)}
              options={cakupanOptions}
            />
          </label>

          {cakupan === "kategori" && (
            <label className="space-y-1">
              <span className="text-xs font-medium text-app-muted">Kategori</span>
              <Select
                value={kategori}
                disabled={loading || Boolean(busy)}
                onChange={(e) => setKategori(e.target.value)}
                options={[
                  { value: "", label: "Pilih kategori" },
                  ...kategoriOptions.map((k) => ({ value: k, label: k })),
                ]}
              />
            </label>
          )}

          {cakupan === "merek" && (
            <label className="space-y-1">
              <span className="text-xs font-medium text-app-muted">Merek</span>
              <Select
                value={merek}
                disabled={loading || Boolean(busy)}
                onChange={(e) => setMerek(e.target.value)}
                options={[
                  { value: "", label: merekOptions.length ? "Pilih merek" : "Belum ada merek" },
                  ...merekOptions.map((m) => ({ value: m, label: m })),
                ]}
              />
            </label>
          )}
        </div>

        {cakupan === "tertentu" && (
          <div className="space-y-2 rounded-xl border border-app-border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-[12rem] flex-1">
                <Input
                  aria-label="Cari produk untuk dipilih"
                  placeholder="Cari nama, SKU, merek, kategori..."
                  value={pencarian}
                  disabled={loading || Boolean(busy)}
                  onChange={(e) => setPencarian(e.target.value)}
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={loading || Boolean(busy) || pilihanTertentu.length === 0}
                onClick={() =>
                  setDipilih((prev) =>
                    semuaTerpilih
                      ? prev.filter((id) => !pilihanTertentu.some((r) => r.id === id))
                      : Array.from(
                          new Set([...prev, ...pilihanTertentu.map((r) => r.id)]),
                        ),
                  )
                }
              >
                {semuaTerpilih ? "Kosongkan hasil" : "Pilih semua hasil"}
              </Button>
              <span className="text-xs text-app-muted">{dipilih.length} dipilih</span>
            </div>
            <div className="max-h-48 space-y-1 overflow-y-auto">
              {loading ? (
                <p className="py-4 text-center text-xs text-app-muted">Memuat produk...</p>
              ) : pilihanTertentu.length === 0 ? (
                <p className="py-4 text-center text-xs text-app-muted">
                  Tidak ada produk yang cocok.
                </p>
              ) : (
                pilihanTertentu.map((r) => (
                  <label
                    key={r.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-app-subtle"
                  >
                    <input
                      type="checkbox"
                      checked={dipilih.includes(r.id)}
                      onChange={() => togglePilih(r.id)}
                      className="h-4 w-4 accent-app-primary"
                    />
                    <span className="min-w-0 flex-1 truncate text-app-text">{r.nama}</span>
                    <span className="shrink-0 text-xs tabular-nums text-app-muted">
                      {new Intl.NumberFormat("id-ID", {
                        style: "currency",
                        currency: "IDR",
                        maximumFractionDigits: 0,
                      })
                        .format(r.hargaJual)
                        .replace(/\u00a0/g, " ")}
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>
        )}

        <div className="space-y-2 rounded-xl border border-app-border p-3">
          <p className="text-xs font-medium text-app-muted">Kolom PDF</p>
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeMerek}
                onChange={(e) => setIncludeMerek(e.target.checked)}
                className="h-4 w-4 accent-app-primary"
              />
              <span>Merek</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeKategori}
                onChange={(e) => setIncludeKategori(e.target.checked)}
                className="h-4 w-4 accent-app-primary"
              />
              <span>Kategori</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeBarcode}
                onChange={(e) => setIncludeBarcode(e.target.checked)}
                className="h-4 w-4 accent-app-primary"
              />
              <span>Barcode</span>
            </label>
            {canSeeHargaBeli && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeHargaBeli}
                  onChange={(e) => setIncludeHargaBeli(e.target.checked)}
                  className="h-4 w-4 accent-app-primary"
                />
                <span>Harga beli</span>
              </label>
            )}
          </div>
        </div>

        <p className="text-xs text-app-muted">
          Akan diekspor: <strong className="text-app-text">{filtered.length}</strong> produk
          {keterangan ? ` · ${keterangan}` : ""}
        </p>

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose} disabled={Boolean(busy)}>
            Batal
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={loading || Boolean(busy)}
            onClick={() => void run("preview")}
            className="gap-1.5"
          >
            <Eye className="h-4 w-4" />
            Pratinjau
          </Button>
          <Button
            type="button"
            variant="outline"
            loading={busy === "print"}
            disabled={loading || Boolean(busy)}
            onClick={() => void run("print")}
            className="gap-1.5"
          >
            <Printer className="h-4 w-4" />
            Cetak
          </Button>
          <Button
            type="button"
            loading={busy === "download"}
            disabled={loading || Boolean(busy)}
            onClick={() => void run("download")}
            className="gap-1.5"
          >
            <Download className="h-4 w-4" />
            Unduh PDF
          </Button>
        </div>
      </div>
    </Modal>
  );
}
