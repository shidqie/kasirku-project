import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpDown, Filter, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { Stat, StatGroup } from "@/components/ui/Stat";
import { Empty } from "@/components/ui/Empty";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import { Pagination } from "@/components/table/Pagination";
import { buatKolomProduk } from "@/features/produk/columns";
import { stokApi } from "@/features/stok/api";
import {
  HARI_OPTIONS,
  LABEL_TIPE_MUTASI,
  type MutasiStok,
  type StokRow,
} from "@/features/persediaan/types";
import { PersediaanOfflineState } from "@/features/persediaan/components/OfflineState";
import { INITIAL_KATEGORI } from "@/features/produk/types/produk-menu.types";
import { usePageScrollLockOnMobile } from "@/features/piutang/hooks/usePageScrollLockOnMobile";
import { useOnlineStatus } from "@/offline/useOnlineStatus";
import { useToast } from "@/hooks/useToast";
import { formatRupiah, formatTanggalWaktu } from "@/lib/format";

const PAGE_SIZE = 10;

function bacaKategori(): string[] {
  try {
    const raw = localStorage.getItem("kasirku_kategori_list");
    const list = raw ? (JSON.parse(raw) as typeof INITIAL_KATEGORI) : INITIAL_KATEGORI;
    return list.filter((k) => k.aktif).sort((a, b) => a.urutan - b.urutan).map((k) => k.nama);
  } catch {
    return INITIAL_KATEGORI.map((k) => k.nama);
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

export function StokPage() {
  const online = useOnlineStatus();
  const toast = useToast();
  const pageRef = useRef<HTMLDivElement>(null);
  usePageScrollLockOnMobile(pageRef);
  const kategoriOptions = useMemo(bacaKategori, []);
  const [searchParams, setSearchParams] = useSearchParams();
  const produkParam = searchParams.get("produk");
  const handelPrefill = useRef(false);

  const [items, setItems] = useState<StokRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce(query);
  const [filterValues, setFilterValues] = useState<FilterValues>({});
  const [page, setPage] = useState(1);
  const [ringkasan, setRingkasan] = useState({ aman: 0, menipis: 0, habis: 0 });

  const [detail, setDetail] = useState<StokRow | null>(null);
  const [mutasi, setMutasi] = useState<MutasiStok[]>([]);
  const [mutasiLoading, setMutasiLoading] = useState(false);
  const [stokMin, setStokMin] = useState("0");
  const [savingMin, setSavingMin] = useState(false);
  const [minError, setMinError] = useState<string | null>(null);

  const filters = useMemo<FilterConfig[]>(
    () => [
      {
        key: "status",
        label: "Status stok",
        icon: <Filter />,
        options: [
          { value: "AMAN", label: "Aman" },
          { value: "MENIPIS", label: "Menipis" },
          { value: "HABIS", label: "Habis" },
        ],
      },
      {
        key: "kategori",
        label: "Kategori",
        options: kategoriOptions.map((k) => ({ value: k, label: k })),
      },
      {
        key: "urut",
        label: "Urutkan",
        icon: <ArrowUpDown />,
        options: [
          { value: "nama", label: "Nama A–Z" },
          { value: "stok", label: "Stok terkecil" },
          { value: "stokMin", label: "Stok minimum terkecil" },
          { value: "hargaJual", label: "Harga jual tertinggi" },
        ],
      },
    ],
    [kategoriOptions]
  );

  const muatRingkasan = useCallback(async () => {
    try {
      const [aman, menipis, habis] = await Promise.all([
        stokApi.list({ status: "AMAN", limit: 1 }),
        stokApi.list({ status: "MENIPIS", limit: 1 }),
        stokApi.list({ status: "HABIS", limit: 1 }),
      ]);
      setRingkasan({ aman: aman.total, menipis: menipis.total, habis: habis.total });
    } catch {
      // ringkasan opsional; daftar utama tetap menampilkan error bila gagal
    }
  }, []);

  const load = useCallback(async () => {
    if (!online) return;
    setLoading(true);
    setError(null);
    try {
      const res = await stokApi.list({
        search: debouncedQuery.trim() || undefined,
        status: (filterValues.status as "AMAN" | "MENIPIS" | "HABIS" | undefined) || undefined,
        kategori: filterValues.kategori || undefined,
        urut: (filterValues.urut as "nama" | "stok" | "stokMin" | "hargaJual" | undefined) || undefined,
        page,
        limit: PAGE_SIZE,
      });
      setItems(res.data);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat stok barang");
    } finally {
      setLoading(false);
    }
  }, [online, debouncedQuery, filterValues.status, filterValues.kategori, filterValues.urut, page]);

  useEffect(() => {
    if (online) void load();
  }, [load, online]);

  useEffect(() => {
    if (online) void muatRingkasan();
  }, [muatRingkasan, online]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, filterValues.status, filterValues.kategori, filterValues.urut]);

  async function bukaDetail(row: StokRow) {
    setDetail(row);
    setStokMin(String(row.stokMin));
    setMinError(null);
    setMutasi([]);
    setMutasiLoading(true);
    try {
      const res = await stokApi.mutasi(row.id, 1, 50);
      setMutasi(res.data.mutasi);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal memuat mutasi stok");
    } finally {
      setMutasiLoading(false);
    }
  }

  async function simpanStokMin() {
    if (!detail || savingMin) return;
    const nilai = Math.max(0, Math.round(Number(stokMin) || 0));
    setSavingMin(true);
    setMinError(null);
    try {
      const updated = await stokApi.ubahStokMin(detail.id, nilai);
      setDetail({ ...detail, ...updated });
      toast.success("Stok minimum diperbarui.");
      void muatRingkasan();
      await load();
    } catch (e) {
      setMinError(e instanceof Error ? e.message : "Gagal menyimpan stok minimum");
    } finally {
      setSavingMin(false);
    }
  }

  const columns: DataTableColumn<StokRow>[] = useMemo(
    () =>
      buatKolomProduk<StokRow>({
        aksi: (p) => {
          const row = p as StokRow;
          return (
            <div className="flex items-center justify-end gap-1">
              <Button type="button" variant="outline" size="sm" onClick={() => void bukaDetail(row)}>
                Riwayat
              </Button>
              <Link
                to={`/persediaan/barang-masuk-keluar?tab=masuk&produk=${row.id}`}
                className="inline-flex h-8 items-center rounded-lg border border-app-border px-2.5 text-xs font-medium text-app-text hover:bg-app-subtle"
              >
                Restok
              </Link>
            </div>
          );
        },
        headerAksi: "Aksi",
        classNameAksi: "w-40",
      }),
    // bukaDetail stabil per render cukup karena hanya memakai setter
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Buka detail otomatis dari tautan "Riwayat Stok" (?produk=).
  useEffect(() => {
    if (!produkParam || handelPrefill.current || !online) return;
    handelPrefill.current = true;
    setMutasiLoading(true);
    stokApi
      .mutasi(produkParam, 1, 50)
      .then((res) => {
        const row = res.data.produk;
        setDetail(row);
        setStokMin(String(row.stokMin));
        setMinError(null);
        setMutasi(res.data.mutasi);
      })
      .catch(() => undefined)
      .finally(() => {
        setMutasiLoading(false);
        const next = new URLSearchParams(searchParams);
        next.delete("produk");
        setSearchParams(next, { replace: true });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produkParam, online]);

  if (!online) {
    return (
      <div className="mx-auto flex h-[calc(100dvh-var(--page-offset,7rem))] w-full max-w-7xl flex-col space-y-3">
        <header className="flex shrink-0 items-center justify-between gap-3">
          <h1 className="text-lg font-semibold tracking-tight sm:text-xl lg:text-2xl">Stok Barang</h1>
        </header>
        <PersediaanOfflineState />
      </div>
    );
  }

  return (
    <>
      <div
        ref={pageRef}
        className="mx-auto flex h-[calc(100dvh-var(--page-offset,7rem))] w-full min-w-0 max-w-7xl flex-col space-y-3 sm:space-y-6 lg:space-y-4"
      >
        <header className="flex shrink-0 items-center justify-between gap-3">
          <h1 className="min-w-0 truncate text-lg font-semibold leading-tight tracking-tight sm:text-xl lg:text-2xl">
            Stok Barang
          </h1>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/persediaan/barang-masuk-keluar?tab=masuk"
              className="inline-flex h-9 items-center rounded-lg border border-app-border px-3 text-sm font-medium text-app-text hover:bg-app-subtle"
            >
              Barang masuk
            </Link>
          </div>
        </header>

        <div className="shrink-0">
          <StatGroup cols={3} variant="cards" aria-label="Ringkasan stok">
            <Stat label="Stok aman" value={ringkasan.aman.toLocaleString("id-ID")} suffix="produk" />
            <Stat label="Stok menipis" value={ringkasan.menipis.toLocaleString("id-ID")} suffix="produk" />
            <Stat label="Stok habis" value={ringkasan.habis.toLocaleString("id-ID")} suffix="produk" />
          </StatGroup>
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="min-h-0 min-w-0 flex-1">
            <DataTable
              columns={columns}
              scrollInside
              paginated={false}
              data={items}
              getRowId={(p) => p.id}
              loading={loading}
              error={error}
              onRetry={() => void load()}
              search={query}
              onSearchChange={setQuery}
              searchPlaceholder="Cari nama, SKU, atau barcode..."
              filters={filters}
              filterValues={filterValues}
              onFilterChange={setFilterValues}
              noun="produk"
              emptyTitle={total === 0 && !query && !filterValues.status ? "Belum ada produk" : "Stok tidak ditemukan"}
            />
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={total}
            pageSize={PAGE_SIZE}
            noun="produk"
            onChange={setPage}
          />
        </div>
      </div>

      <SliderDrawer
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail?.nama ?? "Detail Stok"}
        description={detail ? `${detail.sku} · ${detail.kategori}` : undefined}
        size="lg"
      >
        {detail && (
          <div className="space-y-5 pb-4">
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div className="rounded-lg border border-app-border p-3">
                <p className="text-xs text-app-muted">Stok saat ini</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {detail.stok} {detail.satuan}
                </p>
              </div>
              <div className="rounded-lg border border-app-border p-3">
                <p className="text-xs text-app-muted">Status</p>
                <Badge
                  className="mt-1"
                  tone={detail.status === "HABIS" ? "danger" : detail.status === "MENIPIS" ? "warning" : "success"}
                >
                  {detail.status === "HABIS" ? "Habis" : detail.status === "MENIPIS" ? "Menipis" : "Aman"}
                </Badge>
              </div>
              <div className="rounded-lg border border-app-border p-3">
                <p className="text-xs text-app-muted">Harga jual</p>
                <p className="mt-1 font-semibold tabular-nums">{formatRupiah(detail.hargaJual)}</p>
              </div>
              <div className="rounded-lg border border-app-border p-3">
                <p className="text-xs text-app-muted">Stok minimum</p>
                <p className="mt-1 font-semibold tabular-nums">{detail.stokMin}</p>
              </div>
            </div>

            <form
              className="flex items-end gap-2 rounded-lg border border-app-border p-3"
              onSubmit={(e) => {
                e.preventDefault();
                void simpanStokMin();
              }}
            >
              <Field label="Ubah stok minimum" htmlFor="stok-min" className="flex-1">
                <Input
                  id="stok-min"
                  type="number"
                  min={0}
                  value={stokMin}
                  onChange={(e) => setStokMin(e.target.value)}
                  disabled={savingMin}
                />
              </Field>
              <Button type="submit" loading={savingMin} disabled={savingMin}>
                Simpan
              </Button>
            </form>
            {minError && <FormError>{minError}</FormError>}

            <div>
              <h3 className="mb-2 text-sm font-semibold text-app-text">Riwayat mutasi stok</h3>
              {mutasiLoading ? (
                <p className="py-6 text-center text-sm text-app-muted">Memuat mutasi...</p>
              ) : mutasi.length === 0 ? (
                <Empty title="Belum ada mutasi stok" />
              ) : (
                <ul className="divide-y divide-app-border rounded-lg border border-app-border">
                  {mutasi.map((m) => (
                    <li key={m.id} className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium text-app-text">{LABEL_TIPE_MUTASI[m.tipe] ?? m.tipe}</p>
                        <p className="truncate text-xs text-app-muted">
                          {m.keterangan || m.referensiTipe || "—"}
                        </p>
                        <p className="text-[11px] text-app-muted">{formatTanggalWaktu(m.createdAt)}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className={`font-semibold tabular-nums ${
                            m.qtyDasar > 0 ? "text-success" : m.qtyDasar < 0 ? "text-danger" : "text-app-muted"
                          }`}
                        >
                          {m.qtyDasar > 0 ? "+" : ""}
                          {m.qtyDasar} {detail.satuan}
                        </p>
                        <p className="text-[11px] text-app-muted">Sisa {m.stokSesudah}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </SliderDrawer>
    </>
  );
}
