import { RupiahInput } from "@/components/ui/RupiahInput";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, CalendarDays, Check, FileDown, History, Pencil, Tag, User } from "lucide-react";
import {
  PRODUK_BERUBAH_EVENT,
  ambilMasterProduk,
  beritahuProdukBerubah,
  ratakanMasterAktif,
} from "@/features/produk/service";
import { subscribeProduk } from "@/lib/realtime";
import { daftarSatuanJual } from "@/features/produk/utils";
import { hargaApi } from "@/features/harga/api";
import { EksporPdfProdukModal } from "@/features/produk/components/EksporPdfProdukModal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import {
  DataTable,
  currencyColumn,
  type DataTableColumn,
} from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import {
  INITIAL_KATEGORI,
  type ProdukItem,
  type RiwayatHargaItem,
} from "@/features/produk/types/produk-menu.types";
import { formatRupiah } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import { useAuthStore } from "@/stores/auth.store";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/cn";

type ModeUbah = "PERSEN_NAIK" | "PERSEN_TURUN" | "NOMINAL_NAIK" | "NOMINAL_TURUN" | "MANUAL";
type Tab = "massal" | "riwayat";

const DAY = 24 * 60 * 60 * 1000;

const MODE_OPTIONS = [
  { value: "PERSEN_NAIK", label: "Naik Persen (%)" },
  { value: "PERSEN_TURUN", label: "Turun Persen (%)" },
  { value: "NOMINAL_NAIK", label: "Naik Nominal (Rp)" },
  { value: "NOMINAL_TURUN", label: "Turun Nominal (Rp)" },
  { value: "MANUAL", label: "Set Harga Manual" },
];

const PERIODE_FILTER: FilterConfig = {
  key: "periode",
  label: "Periode",
  icon: <CalendarDays />,
  options: [
    { value: "7d", label: "7 hari terakhir" },
    { value: "30d", label: "30 hari terakhir" },
    { value: "90d", label: "90 hari terakhir" },
  ],
};

const fmtSelisih = (n: number, zeroPlus = false) =>
  n > 0 || (zeroPlus && n === 0) ? `+${formatRupiah(n)}` : formatRupiah(n);

function matchPeriode(tanggal: string, key?: string) {
  if (!key) return true;
  const t = new Date(tanggal.replace(" ", "T")).getTime();
  if (Number.isNaN(t)) return false;
  const days = { "7d": 7, "30d": 30, "90d": 90 }[key];
  return days ? Date.now() - t <= days * DAY : true;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-app-muted">{label}</label>
      {children}
    </div>
  );
}

const Dash = () => <span className="text-app-muted/50">–</span>;
const getId = (x: { id: string }) => x.id;

export function HargaPage() {
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canUpdate = hasPermission(user, PERMISSIONS.hargaUpdate);
  const [activeTab, setActiveTab] = useState<Tab>("massal");
  const [produkList, setProdukList] = useState<ProdukItem[]>([]);
  const [riwayat, setRiwayat] = useState<RiwayatHargaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editSatuan, setEditSatuan] = useState<ProdukItem | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [hargaSatuanDraft, setHargaSatuanDraft] = useState<Record<string, string>>({});
  const [savingSatuan, setSavingSatuan] = useState(false);

  // Tab 1: Ubah Harga Massal
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<FilterValues>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [modeUbah, setModeUbah] = useState<ModeUbah>("PERSEN_NAIK");
  const [nilaiUbah, setNilaiUbah] = useState("10");
  const [manualHarga, setManualHarga] = useState<Record<string, string>>({});
  const [berlakuMulai, setBerlakuMulai] = useState<"SEKARANG" | "JADWAL">("SEKARANG");
  const [tanggalJadwal, setTanggalJadwal] = useState("");
  const [alasan, setAlasan] = useState("Penyesuaian harga berkala");

  // Tab 2: Riwayat
  const [rQuery, setRQuery] = useState("");
  const [rFilter, setRFilter] = useState<FilterValues>({});

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [master, logs] = await Promise.all([
        ambilMasterProduk("aktif"),
        hargaApi.riwayat(),
      ]);
      setProdukList(ratakanMasterAktif(master));
      setRiwayat(
        (Array.isArray(logs) ? logs : []).map((l) => ({
          id: l.id,
          tanggal: l.createdAt.slice(0, 16).replace("T", " "),
          produkId: l.produkId ?? "",
          produkNama: l.namaProduk,
          kategori: l.namaSatuan ? `Satuan ${l.namaSatuan}` : "Harga produk",
          hargaLama: l.hargaJualLama,
          hargaBaru: l.hargaJualBaru,
          selisih: l.hargaJualBaru - l.hargaJualLama,
          diubahOleh: l.diubahOleh || "Admin",
          alasan: l.namaSatuan
            ? `Perubahan harga ${l.namaSatuan}`
            : "Perubahan harga",
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data harga.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const onLocal = () => loadData(true);
    window.addEventListener(PRODUK_BERUBAH_EVENT, onLocal);
    const unsubscribe = subscribeProduk(() => loadData(true));
    return () => {
      window.removeEventListener(PRODUK_BERUBAH_EVENT, onLocal);
      unsubscribe?.();
    };
  }, [loadData]);

  const filtersMassal = useMemo<FilterConfig[]>(() => {
    const namaKategori = new Set(
      INITIAL_KATEGORI.filter((k) => k.aktif).map((k) => k.nama)
    );
    for (const p of produkList) if (p.kategori) namaKategori.add(p.kategori);
    return [
      {
        key: "kategori",
        label: "Kategori",
        icon: <Tag />,
        options: Array.from(namaKategori).map((nama) => ({
          value: nama,
          label: nama,
        })),
      },
    ];
  }, [produkList]);

  const filteredProduk = useMemo(() => {
    const q = query.trim().toLowerCase();
    return produkList.filter(
      (p) =>
        (!filterValues.kategori || p.kategori === filterValues.kategori) &&
        (!q || p.nama.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
    );
  }, [produkList, query, filterValues]);

  const filtersRiwayat = useMemo<FilterConfig[]>(
    () => [
      {
        key: "user",
        label: "Diubah oleh",
        icon: <User />,
        options: Array.from(new Set(riwayat.map((r) => r.diubahOleh))).map((u) => ({
          value: u,
          label: u,
        })),
      },
      PERIODE_FILTER,
    ],
    [riwayat]
  );

  const filteredRiwayat = useMemo(() => {
    const q = rQuery.trim().toLowerCase();
    return riwayat.filter(
      (r) =>
        (!rFilter.user || r.diubahOleh === rFilter.user) &&
        matchPeriode(r.tanggal, rFilter.periode) &&
        (!q || r.produkNama.toLowerCase().includes(q) || r.alasan.toLowerCase().includes(q))
    );
  }, [riwayat, rQuery, rFilter]);

  const hitungHargaBaru = (p: ProdukItem): number => {
    const h = p.hargaJual;
    const n = Number(nilaiUbah) || 0;
    switch (modeUbah) {
      case "MANUAL": {
        const m = Number(manualHarga[p.id]);
        return Number.isFinite(m) && m > 0 ? Math.round(m) : h;
      }
      case "PERSEN_NAIK":
        return Math.round(h * (1 + n / 100));
      case "PERSEN_TURUN":
        return Math.max(0, Math.round(h * (1 - n / 100)));
      case "NOMINAL_NAIK":
        return Math.round(h + n);
      case "NOMINAL_TURUN":
        return Math.max(0, Math.round(h - n));
    }
  };

  const allSelected = filteredProduk.length > 0 && selectedIds.length === filteredProduk.length;

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleSelectAll = () => setSelectedIds(allSelected ? [] : filteredProduk.map((p) => p.id));

  const handleSimpanMassal = async () => {
    if (!canUpdate) return toast.error("Anda tidak memiliki izin mengubah harga.");
    if (selectedIds.length === 0) return toast.error("Pilih minimal satu produk terlebih dahulu.");
    if (berlakuMulai === "JADWAL" && !tanggalJadwal)
      return toast.error("Pilih tanggal jadwal perubahan harga.");

    setSaving(true);
    try {
      if (berlakuMulai === "SEKARANG") {
        const updates = selectedIds.flatMap((id) => {
          const p = produkList.find((x) => x.id === id);
          const baru = p ? hitungHargaBaru(p) : 0;
          return p && baru > 0 && baru !== p.hargaJual ? [hargaApi.update(id, baru)] : [];
        });
        await Promise.all(updates);
        if (updates.length > 0) beritahuProdukBerubah();
        await loadData(true);
        toast.success(`Harga ${selectedIds.length} produk berhasil diperbarui.`);
      } else {
        toast.info(`Perubahan harga dijadwalkan untuk ${tanggalJadwal}.`);
      }
      setSelectedIds([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan perubahan harga.");
    } finally {
      setSaving(false);
    }
  };

  const bukaEditSatuan = (p: ProdukItem) => {
    if (!canUpdate) return;
    const units = daftarSatuanJual(p);
    setEditSatuan(p);
    setHargaSatuanDraft(
      Object.fromEntries(
        units.map((u) => [u.id || "__dasar__", String(u.hargaJual)])
      )
    );
  };

  const simpanHargaSatuan = async () => {
    if (!editSatuan) return;
    if (!canUpdate) {
      toast.error("Anda tidak memiliki izin mengubah harga.");
      return;
    }
    const units = daftarSatuanJual(editSatuan);
    const satuanJual: { id: string; hargaJual: number }[] = [];
    let hargaJualDasar: number | undefined;

    for (const u of units) {
      const mentah = hargaSatuanDraft[u.id || "__dasar__"];
      const baru = Number(mentah);
      if (!Number.isInteger(baru) || baru <= 0) {
        toast.error(`Harga ${u.nama} harus bilangan bulat lebih dari Rp 0.`);
        return;
      }
      if (baru === u.hargaJual) continue;
      if (u.id) satuanJual.push({ id: u.id, hargaJual: baru });
      else if (u.isDasar) hargaJualDasar = baru;
    }

    if (satuanJual.length === 0 && hargaJualDasar === undefined) {
      toast.info("Tidak ada perubahan harga.");
      return;
    }

    setSavingSatuan(true);
    try {
      await hargaApi.update(editSatuan.id, {
        ...(hargaJualDasar !== undefined ? { hargaJual: hargaJualDasar } : {}),
        ...(satuanJual.length > 0 ? { satuanJual } : {}),
      });
      beritahuProdukBerubah();
      await loadData(true);
      setEditSatuan(null);
      toast.success(`Harga ${editSatuan.nama} berhasil diperbarui.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan harga satuan.");
    } finally {
      setSavingSatuan(false);
    }
  };

  // Kolom (mobile-first):
  //  < sm : Pilih, Produk, Harga Baru
  //  sm   : + Harga Lama
  //  md   : + Selisih
  //  lg   : + Harga Beli
  //  xl   : + Margin Baru
  const columnsMassal: DataTableColumn<ProdukItem>[] = [
    ...(canUpdate
      ? [
          {
            id: "pilih",
      header: (
        <input
          type="checkbox"
          checked={allSelected}
          onChange={toggleSelectAll}
          aria-label="Pilih semua"
        />
      ),
      width: "2.5rem",
      cell: (p) => (
        <input
          type="checkbox"
          checked={selectedIds.includes(p.id)}
          onChange={() => toggleSelect(p.id)}
          aria-label={`Pilih ${p.nama}`}
        />
      ),
          } as DataTableColumn<ProdukItem>,
        ]
      : []),
    {
      id: "produk",
      header: "Produk",
      className: "min-w-[120px] text-sm",
      cell: (p) => (
        <div className="min-w-0">
          <p className="break-words font-medium text-app-text">{p.nama}</p>
          <p className="text-xs text-app-muted">
            {p.sku} · {p.kategori}
          </p>
          {daftarSatuanJual(p).length > 1 && (
            <p className="break-words text-[11px] text-app-muted">
              {daftarSatuanJual(p)
                .map((u) => `${u.nama} ${formatRupiah(u.hargaJual)}`)
                .join(" · ")}
            </p>
          )}
        </div>
      ),
    },
    {
      ...currencyColumn<ProdukItem>("hargaBeli", "Harga Beli", (p) => p.hargaBeli, {
        className: "whitespace-nowrap text-sm text-app-muted",
      }),
      hideBelow: "lg",
    },
    {
      ...currencyColumn<ProdukItem>("hargaLama", "Harga Lama", (p) => p.hargaJual, {
        className: "whitespace-nowrap text-sm text-app-muted",
      }),
      hideBelow: "sm",
    },
    {
      id: "hargaBaru",
      header: "Harga Baru",
      width: "9rem",
      align: "right",
      className: "text-sm tabular-nums",
      cell: (p) => {
        const baru = hitungHargaBaru(p);
        const rugi = baru < p.hargaBeli;
        return (
          <>
            {modeUbah === "MANUAL" ? (
              <RupiahInput
                className="w-28 text-right"
                value={Number(manualHarga[p.id] ?? p.hargaJual) || 0}
                onValueChange={(v) => setManualHarga((prev) => ({ ...prev, [p.id]: v ? String(v) : "" }))}
              />
            ) : (
              <span className={cn("font-semibold", rugi ? "text-danger" : "text-app-text")}>
                {formatRupiah(baru)}
              </span>
            )}
            {rugi && (
              <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-danger">
                <AlertTriangle className="h-3 w-3" />
                <span>Di bawah harga beli</span>
              </div>
            )}
          </>
        );
      },
    },
    {
      id: "selisih",
      header: "Selisih",
      width: "7.5rem",
      hideBelow: "md",
      align: "right",
      nowrap: true,
      className: "text-sm font-medium tabular-nums",
      cell: (p) => {
        const selisih = hitungHargaBaru(p) - p.hargaJual;
        return (
          <span
            className={
              selisih > 0 ? "text-success" : selisih < 0 ? "text-danger" : "text-app-muted"
            }
          >
            {fmtSelisih(selisih)}
          </span>
        );
      },
    },
    {
      id: "margin",
      header: "Margin Baru",
      width: "6.5rem",
      hideBelow: "xl",
      align: "right",
      className: "text-sm tabular-nums",
      cell: (p) => {
        const baru = hitungHargaBaru(p);
        const margin = baru > 0 ? (((baru - p.hargaBeli) / baru) * 100).toFixed(1) : "0";
        return (
          <span className={baru < p.hargaBeli ? "font-semibold text-danger" : "text-app-muted"}>
            {margin}%
          </span>
        );
      },
    },
    {
      id: "aturSatuan",
      header: "Harga Satuan",
      width: "8.5rem",
      align: "right",
      cell: (p) => {
        const jumlah = daftarSatuanJual(p).length;
        if (!canUpdate) {
          return (
            <span className="whitespace-nowrap text-xs text-app-muted">
              {jumlah > 1 ? `${jumlah} satuan` : "-"}
            </span>
          );
        }
        return (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => bukaEditSatuan(p)}
            className="gap-1 whitespace-nowrap text-xs"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{jumlah > 1 ? `${jumlah} satuan` : "Atur"}</span>
          </Button>
        );
      },
    },
  ];

  const columnsRiwayat: DataTableColumn<RiwayatHargaItem>[] = [
    {
      id: "tanggal",
      header: "Tanggal",
      width: "9rem",
      hideBelow: "md",
      nowrap: true,
      className: "text-xs text-app-muted",
      cell: (r) => r.tanggal,
      mobileLabel: "Tanggal",
    },
    {
      id: "produk",
      header: "Produk",
      className: "min-w-[120px] text-sm",
      cell: (r) => (
        <div className="min-w-0">
          <p className="break-words font-medium text-app-text">{r.produkNama}</p>
          <p className="text-xs text-app-muted">{r.kategori}</p>
        </div>
      ),
    },
    {
      ...currencyColumn<RiwayatHargaItem>("hargaLama", "Harga Lama", (r) => r.hargaLama, {
        className: "whitespace-nowrap text-sm text-app-muted",
      }),
      hideBelow: "lg",
    },
    {
      ...currencyColumn<RiwayatHargaItem>("hargaBaru", "Harga Baru", (r) => r.hargaBaru, {
        className: "whitespace-nowrap text-xs font-semibold sm:text-sm",
      }),
    },
    {
      id: "selisih",
      header: "Selisih",
      width: "8rem",
      hideBelow: "sm",
      align: "right",
      nowrap: true,
      cell: (r) => (
        <Badge tone={r.selisih >= 0 ? "success" : "danger"}>{fmtSelisih(r.selisih, true)}</Badge>
      ),
    },
    {
      id: "user",
      header: "Diubah oleh",
      width: "8rem",
      hideBelow: "lg",
      className: "text-sm text-app-text",
      cell: (r) => r.diubahOleh || <Dash />,
      mobileCell: () => null,
    },
    {
      id: "alasan",
      header: "Alasan",
      width: "12rem",
      hideBelow: "xl",
      className: "text-sm text-app-muted",
      cell: (r) => r.alasan,
      mobileCell: () => null,
    },
  ];

  const tabs: { key: Tab; icon: typeof Tag; label: string }[] = [
    { key: "massal", icon: Tag, label: "Ubah Harga Massal" },
    { key: "riwayat", icon: History, label: `Riwayat Perubahan (${riwayat.length})` },
  ];

  const emptyProduk = !loading && !error && produkList.length === 0;
  const emptyRiwayat = !loading && !error && riwayat.length === 0;

  return (
    <div className="mx-auto flex h-[calc(100dvh-var(--page-offset,7rem))] w-full min-w-0 max-w-7xl flex-col gap-3 lg:gap-4">
      {/* Header */}
      <header className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold leading-tight tracking-tight sm:text-xl lg:text-2xl">
            Perubahan Harga
          </h1>
          <p className="text-sm text-app-muted">
            Ubah harga banyak produk sekaligus dan pantau riwayat perubahannya.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {activeTab === "massal" && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setPdfOpen(true)}
              className="min-h-[44px] shrink-0 gap-1.5 rounded-full px-4"
            >
              <FileDown className="h-4 w-4" />
              <span>Ekspor PDF</span>
            </Button>
          )}
          {activeTab === "massal" && canUpdate && (
            <Button
              type="button"
              onClick={handleSimpanMassal}
              loading={saving}
              disabled={selectedIds.length === 0}
              className="min-h-[44px] shrink-0 gap-1.5 rounded-full px-4"
            >
              <Check className="h-4 w-4" />
              <span>Simpan Perubahan ({selectedIds.length})</span>
            </Button>
          )}
        </div>
      </header>

      {/* Tabs */}
      <div className="flex shrink-0 gap-4 border-b border-app-border text-sm">
        {tabs.map(({ key, icon: Icon, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={cn(
              "inline-flex items-center gap-1.5 border-b-2 pb-2.5 font-medium transition-colors",
              activeTab === key
                ? "border-app-primary text-app-text"
                : "border-transparent text-app-muted hover:text-app-text"
            )}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Pengaturan perubahan (hanya tab massal) */}
      {activeTab === "massal" && canUpdate && (
        <div className="grid shrink-0 grid-cols-2 gap-3 rounded-xl border border-app-border bg-app-surface p-3 sm:p-4 md:grid-cols-4">
          <Field label="Cara Ubah Harga">
            <Select
              value={modeUbah}
              onChange={(e) => setModeUbah(e.target.value as ModeUbah)}
              options={MODE_OPTIONS}
            />
          </Field>

          {modeUbah !== "MANUAL" && (
            <Field label={modeUbah.includes("PERSEN") ? "Persentase (%)" : "Nominal (Rp)"}>
              {modeUbah.includes("PERSEN") ? (
                <Input
                  type="number"
                  min={0}
                  value={nilaiUbah}
                  onChange={(e) => setNilaiUbah(e.target.value)}
                />
              ) : (
                <RupiahInput
                  value={Number(nilaiUbah) || 0}
                  onValueChange={(v) => setNilaiUbah(v ? String(v) : "")}
                />
              )}
            </Field>
          )}

          <Field label="Berlaku Mulai">
            <Select
              value={berlakuMulai}
              onChange={(e) => setBerlakuMulai(e.target.value as "SEKARANG" | "JADWAL")}
              options={[
                { value: "SEKARANG", label: "Sekarang juga" },
                { value: "JADWAL", label: "Jadwalkan tanggal" },
              ]}
            />
          </Field>

          {berlakuMulai === "JADWAL" ? (
            <Field label="Tanggal Berlaku">
              <Input type="date" value={tanggalJadwal} onChange={(e) => setTanggalJadwal(e.target.value)} />
            </Field>
          ) : (
            <Field label="Alasan Perubahan">
              <Input
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                placeholder="Contoh: Kenaikan supplier"
              />
            </Field>
          )}
        </div>
      )}

      {/* Tabel: hanya baris yang scroll di dalam (DataTable scrollInside) */}
      <div className="min-h-0 min-w-0 flex-1">
        {activeTab === "massal" ? (
          <DataTable
            columns={columnsMassal}
            scrollInside
            data={filteredProduk}
            getRowId={getId}
            loading={loading}
            error={error}
            onRetry={() => loadData()}
            search={query}
            onSearchChange={setQuery}
            searchPlaceholder="Cari produk atau SKU..."
            filters={filtersMassal}
            filterValues={filterValues}
            onFilterChange={setFilterValues}
            noun="produk"
            emptyTitle={emptyProduk ? "Belum ada produk" : "Produk tidak ditemukan"}
            emptyDescription={
              emptyProduk ? undefined : "Tidak ada produk yang cocok dengan pencarian atau filter."
            }
          />
        ) : (
          <DataTable
            columns={columnsRiwayat}
            scrollInside
            data={filteredRiwayat}
            getRowId={getId}
            loading={loading}
            error={error}
            onRetry={() => loadData()}
            search={rQuery}
            onSearchChange={setRQuery}
            searchPlaceholder="Cari produk atau alasan..."
            filters={filtersRiwayat}
            filterValues={rFilter}
            onFilterChange={setRFilter}
            noun="riwayat"
            emptyTitle={emptyRiwayat ? "Belum ada riwayat" : "Riwayat tidak ditemukan"}
            emptyDescription={
              emptyRiwayat
                ? "Belum ada riwayat perubahan harga."
                : "Tidak ada riwayat yang cocok dengan pencarian atau filter."
            }
          />
        )}
      </div>

      <Modal
        open={editSatuan !== null && canUpdate}
        onClose={() => {
          if (!savingSatuan) setEditSatuan(null);
        }}
        title="Ubah Harga Satuan"
        description={editSatuan?.nama}
        size="md"
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={savingSatuan}
              onClick={() => setEditSatuan(null)}
            >
              Batal
            </Button>
            <Button type="button" loading={savingSatuan} onClick={simpanHargaSatuan}>
              Simpan Harga
            </Button>
          </div>
        }
      >
        {editSatuan && (
          <div className="space-y-2.5">
            {daftarSatuanJual(editSatuan).map((u) => {
              const key = u.id || "__dasar__";
              return (
                <div
                  key={key}
                  className="flex items-center gap-3 rounded-lg border border-app-border p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-app-text">{u.nama}</p>
                    <p className="text-xs text-app-muted">
                      Isi {u.faktorKonversi} {editSatuan.satuan || "pcs"} · Sekarang{" "}
                      {formatRupiah(u.hargaJual)}
                    </p>
                  </div>
                  <div className="w-32 shrink-0">
                    <RupiahInput
                      aria-label={`Harga ${u.nama}`}
                      value={Number(hargaSatuanDraft[key]) || 0}
                      onValueChange={(v) => setHargaSatuanDraft((prev) => ({
                        ...prev,
                        [key]: v ? String(v) : "",
                      }))}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>
      <EksporPdfProdukModal
        open={pdfOpen}
        onClose={() => setPdfOpen(false)}
        allRows={produkList}
        kategoriOptions={filtersMassal.find((f) => f.key === "kategori")?.options.map((o) => o.value) ?? []}
      />
    </div>
  );
}