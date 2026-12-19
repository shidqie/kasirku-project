import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Alert } from "@/components/ui/Alert";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { buatKolomProduk, type BarisProdukKolom } from "@/features/produk/columns";
import { ambilKatalogPos, PRODUK_BERUBAH_EVENT } from "@/features/produk/service";
import { daftarSatuanJual } from "@/features/produk/utils";
import { supplierApi } from "@/features/supplier/api";
import type { Supplier } from "@/features/supplier/types";
import { dokumenStokApi } from "@/features/persediaan/api";
import {
  buatIdempotencyKey,
  LABEL_ALASAN,
  type AlasanKeluar,
  type DokumenStok,
  type TipeDokumenStok,
} from "@/features/persediaan/types";
import type { Produk } from "@/types";
import { useToast } from "@/hooks/useToast";
import { formatRupiah } from "@/lib/format";

const CACHE_KEY = "kasirku_produk_picker_cache";
const TANGGAL_HARI_INI = () => new Date().toISOString().slice(0, 10);

interface BarisDokumen {
  key: string;
  produkId: string;
  nama: string;
  sku: string;
  barcode: string | null;
  kategori: string;
  satuan: string;
  stok: number;
  stokMin: number;
  hargaJual: number;
  satuanJual: { id?: string; nama: string; faktorKonversi: number }[];
  satuanJualId: string;
  qty: string;
  hargaBeli: string;
  updateHargaBeli: boolean;
}

function barisDariProduk(p: Produk): BarisDokumen {
  const units = daftarSatuanJual(p).map((u) => ({
    id: u.id || undefined,
    nama: u.nama,
    faktorKonversi: u.faktorKonversi,
  }));
  const base = daftarSatuanJual(p).find((u) => u.isDasar) ?? daftarSatuanJual(p)[0];
  return {
    key: `${p.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    produkId: p.id,
    nama: p.nama,
    sku: p.sku,
    barcode: p.barcode ?? null,
    kategori: p.kategori,
    satuan: p.satuan || base?.nama || "pcs",
    stok: p.stok,
    stokMin: p.stokMin,
    hargaJual: p.hargaJual,
    satuanJual: units,
    satuanJualId: base?.id || (base?.nama ? `nama:${base.nama}` : ""),
    qty: "1",
    hargaBeli: String(p.hargaBeli ?? 0),
    updateHargaBeli: false,
  };
}

function bacaCache(): Produk[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data) ? (data as Produk[]) : [];
  } catch {
    return [];
  }
}

function useDebounce<T>(value: T, delay = 200) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

interface DokumenStokFormProps {
  tipe: TipeDokumenStok;
  prefillProdukId?: string;
  prefillSupplierId?: string;
  onSaved?: (dokumen: DokumenStok) => void;
}

export function DokumenStokForm({
  tipe,
  prefillProdukId,
  prefillSupplierId,
  onSaved,
}: DokumenStokFormProps) {
  const toast = useToast();
  const isMasuk = tipe === "MASUK";

  const [tanggal, setTanggal] = useState(TANGGAL_HARI_INI);
  const [supplierId, setSupplierId] = useState(prefillSupplierId ?? "");
  const [alasan, setAlasan] = useState<AlasanKeluar | "">("");
  const [nomorFaktur, setNomorFaktur] = useState("");
  const [catatan, setCatatan] = useState("");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const [produkList, setProdukList] = useState<Produk[]>(() => bacaCache());
  const [produkLoading, setProdukLoading] = useState(false);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 200);
  const [rows, setRows] = useState<BarisDokumen[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idempotencyRef = useRef<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const prefillDone = useRef(false);

  // Muat cache lokal dulu, lalu segarkan katalog di latar.
  const refreshKatalog = useCallback(async () => {
    setProdukLoading(true);
    try {
      const katalog = await ambilKatalogPos();
      setProdukList(katalog);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(katalog));
      } catch {
        // penyimpanan cache opsional
      }
    } catch {
      // tetap pakai cache lokal bila jaringan gagal
    } finally {
      setProdukLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshKatalog();
    const onChanged = () => void refreshKatalog();
    window.addEventListener(PRODUK_BERUBAH_EVENT, onChanged);
    return () => window.removeEventListener(PRODUK_BERUBAH_EVENT, onChanged);
  }, [refreshKatalog]);

  useEffect(() => {
    supplierApi
      .list({ aktif: true })
      .then(setSuppliers)
      .catch(() => setSuppliers([]));
  }, []);

  useEffect(() => {
    if (prefillSupplierId !== undefined && prefillSupplierId !== "") {
      setSupplierId(prefillSupplierId);
    }
  }, [prefillSupplierId]);

  const tambahProduk = useCallback((p: Produk) => {
    setRows((prev) => {
      const ada = prev.find((r) => r.produkId === p.id);
      if (ada) {
        return prev.map((r) =>
          r.produkId === p.id
            ? { ...r, qty: String((Number(r.qty) || 0) + 1) }
            : r
        );
      }
      return [...prev, barisDariProduk(p)];
    });
    idempotencyRef.current = null;
    setSearch("");
    setError(null);
  }, []);

  // Prefill produk dari query (?produk=) setelah katalog tersedia.
  useEffect(() => {
    if (!prefillProdukId || prefillDone.current || produkList.length === 0) return;
    const found = produkList.find((p) => p.id === prefillProdukId);
    if (found) {
      prefillDone.current = true;
      tambahProduk(found);
    }
  }, [prefillProdukId, produkList, tambahProduk]);

  const hasilCari = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = q
      ? produkList.filter((p) =>
          [p.nama, p.sku, p.barcode ?? "", p.kategori].some((v) =>
            v.toLowerCase().includes(q)
          )
        )
      : produkList;
    return list.slice(0, 6);
  }, [produkList, debouncedSearch]);

  const pilihKolom = useMemo<DataTableColumn<Produk>[]>(
    () =>
      buatKolomProduk<Produk>({
        aksi: (p) => (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              tambahProduk(p as Produk);
            }}
          >
            <Plus className="h-3.5 w-3.5" /> Tambah
          </Button>
        ),
        headerAksi: "Aksi",
        classNameAksi: "w-24",
      }),
    [tambahProduk]
  );

  // Pastikan tipe kolom cocok dengan Produk.
  const kolomPicker = pilihKolom as unknown as DataTableColumn<Produk>[];

  const updateRow = (key: string, patch: Partial<BarisDokumen>) => {
    idempotencyRef.current = null;
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const hapusRow = (key: string) => {
    idempotencyRef.current = null;
    setRows((prev) => prev.filter((r) => r.key !== key));
  };

  const totalQty = rows.reduce((acc, r) => {
    const unit = r.satuanJual.find((u) => (u.id || `nama:${u.nama}`) === r.satuanJualId);
    return acc + (Number(r.qty) || 0) * (unit?.faktorKonversi ?? 1);
  }, 0);

  const submit = async (tambahLagi = false) => {
    if (saving) return;
    if (rows.length === 0) {
      setError("Tambahkan minimal satu produk.");
      searchRef.current?.focus();
      return;
    }
    if (!isMasuk && !alasan) {
      setError("Pilih alasan barang keluar.");
      return;
    }
    for (const r of rows) {
      if (!Number.isFinite(Number(r.qty)) || Number(r.qty) <= 0) {
        setError(`Jumlah untuk ${r.nama} harus lebih dari 0.`);
        return;
      }
    }
    if (!idempotencyRef.current) {
      idempotencyRef.current = buatIdempotencyKey(tipe.toLowerCase());
    }
    setSaving(true);
    setError(null);
    try {
      const doc = await dokumenStokApi.create({
        tipe,
        tanggal: tanggal ? new Date(`${tanggal}T12:00:00`).toISOString() : undefined,
        supplierId: supplierId || null,
        ...(isMasuk ? {} : { alasan: alasan as AlasanKeluar }),
        nomorFaktur: nomorFaktur.trim() || null,
        catatan: catatan.trim() || null,
        idempotencyKey: idempotencyRef.current,
        items: rows.map((r) => {
          const unit = r.satuanJual.find(
            (u) => (u.id || `nama:${u.nama}`) === r.satuanJualId
          );
          return {
            produkId: r.produkId,
            qty: Number(r.qty),
            satuan: unit?.nama ?? r.satuan,
            ...(unit?.id ? { satuanJualId: unit.id } : {}),
            ...(isMasuk
              ? {
                  hargaBeli: Math.max(0, Math.round(Number(r.hargaBeli) || 0)),
                  updateHargaBeli: r.updateHargaBeli,
                }
              : {}),
          };
        }),
      });
      toast.success(
        `${isMasuk ? "Barang masuk" : "Barang keluar"} ${doc.kode} berhasil disimpan.`
      );
      idempotencyRef.current = null;
      setRows([]);
      setNomorFaktur("");
      setCatatan("");
      setAlasan("");
      setError(null);
      if (tambahLagi) {
        setTimeout(() => searchRef.current?.focus(), 0);
      }
      onSaved?.(doc);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan dokumen stok");
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit(false);
  };

  const supplierOptions = [
    { value: "", label: "Tanpa supplier" },
    ...suppliers.map((s) => ({ value: s.id, label: s.nama })),
  ];

  return (
    <form
      onSubmit={onSubmit}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          void submit(false);
        }
      }}
      className="space-y-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Tanggal" htmlFor={`dok-tanggal-${tipe}`}>
          <Input
            id={`dok-tanggal-${tipe}`}
            variant="underline"
            type="date"
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
            disabled={saving}
          />
        </Field>
        <Field label={isMasuk ? "Supplier (opsional)" : "Supplier / asal (opsional)"} htmlFor={`dok-supplier-${tipe}`}>
          <Dropdown
            id={`dok-supplier-${tipe}`}
            variant="underline"
            value={supplierId}
            onChange={setSupplierId}
            options={supplierOptions}
            searchable
            searchPlaceholder="Cari supplier..."
            disabled={saving}
          />
        </Field>
        <Field label="Nomor faktur (opsional)" htmlFor={`dok-faktur-${tipe}`}>
          <Input
            id={`dok-faktur-${tipe}`}
            variant="underline"
            value={nomorFaktur}
            onChange={(e) => setNomorFaktur(e.target.value)}
            placeholder="mis. INV-00123"
            disabled={saving}
          />
        </Field>
        {isMasuk ? (
          <Field label="Catatan (opsional)" htmlFor={`dok-catatan-${tipe}`}>
            <Input
              id={`dok-catatan-${tipe}`}
              variant="underline"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Catatan tambahan"
              disabled={saving}
            />
          </Field>
        ) : (
          <Field label="Alasan keluar" htmlFor={`dok-alasan-${tipe}`} required>
            <Dropdown
              id={`dok-alasan-${tipe}`}
              variant="underline"
              value={alasan}
              onChange={(v) => setAlasan(v as AlasanKeluar)}
              options={Object.entries(LABEL_ALASAN).map(([value, label]) => ({ value, label }))}
              placeholder="Pilih alasan..."
              disabled={saving}
            />
          </Field>
        )}
      </div>
      {!isMasuk && (
        <Field label="Catatan (opsional)" htmlFor={`dok-catatan-${tipe}`}>
          <Input
            id={`dok-catatan-${tipe}`}
            variant="underline"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Catatan tambahan"
            disabled={saving}
          />
        </Field>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-app-text">
            {isMasuk ? "Tambah barang masuk" : "Tambah barang keluar"}
          </h3>
          <span className="text-xs text-app-muted">
            Enter untuk menambah baris · Ctrl/Cmd+Enter untuk menyimpan
          </span>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-app-border bg-app-surface px-3 focus-within:ring-2 focus-within:ring-app-primary">
          <Search className="h-4 w-4 shrink-0 text-app-muted" />
          <input
            ref={searchRef}
            type="search"
            aria-label={`Cari produk untuk ${isMasuk ? "barang masuk" : "barang keluar"}`}
            placeholder="Cari produk lalu tekan Enter..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && search.trim() && hasilCari.length > 0) {
                e.preventDefault();
                tambahProduk(hasilCari[0]);
              }
            }}
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-app-text outline-none placeholder:text-app-muted"
            disabled={saving}
            autoFocus
          />
        </div>
        {produkList.length > 0 && (
          <div className="max-h-72 overflow-y-auto rounded-xl border border-app-border">
            <DataTable
              columns={kolomPicker}
              data={hasilCari as unknown as Produk[]}
              getRowId={(p) => p.id}
              loading={produkLoading && produkList.length === 0}
              paginated={false}
              onRowClick={(p) => tambahProduk(p as Produk)}
              emptyTitle="Produk tidak ditemukan"
              className="text-xs"
            />
          </div>
        )}
        {produkList.length === 0 && !produkLoading && (
          <p className="text-xs text-app-muted">
            Belum ada produk aktif. Tambahkan produk terlebih dahulu di menu Produk &amp; Harga.
          </p>
        )}
      </div>

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-app-border">
          <table className="w-full min-w-[620px] border-collapse text-left text-sm">
            <thead className="bg-app-subtle/50 text-xs text-app-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Produk</th>
                <th className="w-20 px-3 py-2 font-medium">Qty</th>
                <th className="w-36 px-3 py-2 font-medium">Satuan</th>
                {isMasuk && <th className="w-32 px-3 py-2 font-medium">Harga beli</th>}
                <th className="w-20 px-3 py-2 font-medium">Stok</th>
                <th className="w-12 px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-app-border">
              {rows.map((r) => {
                const unit = r.satuanJual.find(
                  (u) => (u.id || `nama:${u.nama}`) === r.satuanJualId
                );
                const qtyDasar = (Number(r.qty) || 0) * (unit?.faktorKonversi ?? 1);
                const kurang = !isMasuk && qtyDasar > r.stok;
                return (
                  <tr key={r.key}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-app-text">{r.nama}</p>
                      <p className="text-xs text-app-muted">{r.sku}</p>
                      {kurang && (
                        <p className="mt-0.5 text-[11px] font-medium text-warning">
                          Stok tersedia {r.stok} {r.satuan}; tetap bisa disimpan sebagai peringatan.
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        type="number"
                        min={1}
                        inputSize="sm"
                        value={r.qty}
                        onChange={(e) => updateRow(r.key, { qty: e.target.value })}
                        disabled={saving}
                        aria-label={`Qty ${r.nama}`}
                      />
                    </td>
                    <td className="px-3 py-2">
                      {r.satuanJual.length > 1 ? (
                        <Dropdown
                          inputSize="sm"
                          value={r.satuanJualId}
                          onChange={(v) => updateRow(r.key, { satuanJualId: v })}
                          options={r.satuanJual.map((u) => ({
                            value: u.id || `nama:${u.nama}`,
                            label:
                              u.faktorKonversi > 1
                                ? `${u.nama} (${u.faktorKonversi} ${r.satuan})`
                                : u.nama,
                          }))}
                          disabled={saving}
                          aria-label={`Satuan ${r.nama}`}
                        />
                      ) : (
                        <span className="text-app-muted">{r.satuan}</span>
                      )}
                    </td>
                    {isMasuk && (
                      <td className="px-3 py-2">
                        <Input
                          type="number"
                          min={0}
                          inputSize="sm"
                          value={r.hargaBeli}
                          onChange={(e) => updateRow(r.key, { hargaBeli: e.target.value })}
                          disabled={saving}
                          aria-label={`Harga beli ${r.nama}`}
                        />
                      </td>
                    )}
                    <td className="px-3 py-2 text-right tabular-nums text-app-muted">
                      {r.stok} {r.satuan}
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => hapusRow(r.key)}
                        aria-label={`Hapus ${r.nama}`}
                        className="rounded p-1 text-danger hover:bg-danger/10"
                        disabled={saving}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-app-subtle/30 text-xs text-app-muted">
              <tr>
                <td className="px-3 py-2 font-medium text-app-text" colSpan={isMasuk ? 4 : 3}>
                  {rows.length} produk · total {totalQty} satuan dasar
                </td>
                <td className="px-3 py-2" colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {error && <FormError>{error}</FormError>}
      {error && rows.length === 0 && (
        <Alert tone="warning" className="hidden" />
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          loading={saving}
          onClick={() => void submit(true)}
          disabled={saving || rows.length === 0}
        >
          {isMasuk ? <ArrowDownToLine className="h-4 w-4" /> : <ArrowUpFromLine className="h-4 w-4" />}
          Simpan &amp; tambah lagi
        </Button>
        <Button type="submit" loading={saving} disabled={saving || rows.length === 0}>
          Simpan
        </Button>
      </div>
      {rows.length > 0 && isMasuk && (
        <p className="text-right text-xs text-app-muted">
          Total estimasi beli:{" "}
          {formatRupiah(
            rows.reduce((acc, r) => acc + (Number(r.qty) || 0) * (Number(r.hargaBeli) || 0), 0)
          )}
        </p>
      )}
    </form>
  );
}
