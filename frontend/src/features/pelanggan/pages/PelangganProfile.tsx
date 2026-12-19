import { useCallback, useEffect, useMemo, useState } from "react";
import type { MouseEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowLeftRight, CircleDot, Wallet } from "lucide-react";
import { Button } from "@/components/ui";
import { Empty } from "@/components/ui/Empty";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";
import { PELANGGAN_BERUBAH_EVENT, pelangganApi } from "@/features/pelanggan/api";
import type { PelangganRow } from "@/features/pelanggan/types";
import { transaksiApi } from "@/features/transaksi/api";
import { piutangApi } from "@/features/piutang/api";
import { Card } from "@/components/ui/Card";
import { Stat, StatGroup } from "@/components/ui/Stat";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/table/DataTable";
import type {
  FilterConfig,
  FilterValues,
} from "@/components/table/DataTableToolbar";
import type {
  TransaksiDTO,
  TransaksiPaymentStatus,
} from "@/features/transaksi/types";

/** totalPiutang bisa belum ada di PelangganRow; dibuat opsional di sini supaya file ini tetap aman. */
type PelangganProfilData = PelangganRow & { totalPiutang?: number };

type JenisRiwayat = "langsung" | "piutang";

type StatusKey =
  | "lunas"
  | "sebagian"
  | "belum"
  | "menunggu"
  | "dibatalkan"
  | "refund";

type ItemRiwayat = {
  nama: string;
  qty: number;
  satuan?: string;
  harga: number;
  subtotal: number;
};

type Transaksi = {
  id: string;
  kode: string;
  tanggal: string;
  metode: string;
  total: number;
  status: TransaksiPaymentStatus | string;
  jenis: JenisRiwayat;
  sisa?: number;
  /** Rincian barang, kosong kalau API daftar tidak menyertakannya. */
  items: ItemRiwayat[];
  /** Baris ringkasan tambahan (subtotal, diskon, uang diterima, dst). */
  ringkasan: { label: string; value: number }[];
};

type TabKey = "informasi" | "riwayat";

const TABS: { key: TabKey; label: string }[] = [
  { key: "informasi", label: "Informasi" },
  { key: "riwayat", label: "Riwayat Transaksi" },
];

const MAKS_HALAMAN = 20;
const LIMIT = 50;

/* ---------------------------------------------------------------------------
 * Pembaca data longgar untuk rincian item
 * Nama field di DTO transaksi / bon bisa berbeda, jadi dibaca secara defensif.
 * ------------------------------------------------------------------------- */

const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};
const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string | undefined =>
  typeof v === "string" && v ? v : undefined;

function ambilItem(raw: unknown): ItemRiwayat[] {
  const r = asRecord(raw);
  const list = r.items ?? r.detail ?? r.baris;
  if (!Array.isArray(list)) return [];
  return list.map((x) => {
    const i = asRecord(x);
    const produk = asRecord(i.produk);
    const qty = num(i.qty ?? i.jumlah ?? i.kuantitas);
    const harga = num(i.harga ?? i.hargaSatuan ?? i.hargaJual);
    return {
      nama:
        str(i.nama) ??
        str(i.namaProduk) ??
        str(i.namaBarang) ??
        str(produk.nama) ??
        "-",
      qty,
      satuan: str(i.satuan) ?? str(asRecord(i.satuan).nama),
      harga,
      subtotal: num(i.subtotal ?? i.total) || qty * harga,
    };
  });
}

function ambilRingkasanLangsung(raw: unknown): Transaksi["ringkasan"] {
  const r = asRecord(raw);
  const baris: Transaksi["ringkasan"] = [];
  const tambah = (label: string, value: number) => {
    if (value > 0) baris.push({ label, value });
  };
  tambah("Subtotal", num(r.subtotal));
  tambah("Diskon", num(r.diskon));
  tambah("Uang diterima", num(r.uangDiterima ?? r.bayar));
  tambah("Kembalian", num(r.kembalian));
  return baris;
}

/** Ubah status mentah (transaksi langsung / bon piutang) jadi satu set status yang seragam. */
function statusDari(trx: Transaksi): { key: StatusKey; label: string } {
  if (trx.jenis === "piutang") {
    if (trx.status === "LUNAS") return { key: "lunas", label: "Lunas" };
    if (trx.status === "SEBAGIAN") {
      return { key: "sebagian", label: `Sisa ${formatRupiah(trx.sisa ?? 0)}` };
    }
    return { key: "belum", label: "Belum lunas" };
  }
  switch (trx.status) {
    case "PENDING":
      return { key: "menunggu", label: "Menunggu pembayaran" };
    case "CANCELLED":
      return { key: "dibatalkan", label: "Dibatalkan" };
    case "REFUND":
      return { key: "refund", label: "Refund" };
    default:
      return { key: "lunas", label: "Lunas" };
  }
}

const STATUS_TONE: Record<StatusKey, string> = {
  lunas: "bg-emerald-50 text-emerald-700",
  sebagian: "bg-amber-50 text-amber-700",
  belum: "bg-red-50 text-red-700",
  menunggu: "bg-amber-50 text-amber-700",
  dibatalkan: "bg-app-border/50 text-app-muted",
  refund: "bg-app-border/50 text-app-muted",
};

function StatusBadge({ trx }: { trx: Transaksi }) {
  const s = statusDari(trx);
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONE[s.key]}`}
    >
      {s.label}
    </span>
  );
}

/* ---------------------------------------------------------------------------
 * Filter tabel riwayat
 * Opsi "Semua" sudah disediakan otomatis oleh DataTableToolbar.
 * ------------------------------------------------------------------------- */

const RIWAYAT_FILTERS: FilterConfig[] = [
  {
    key: "jenis",
    label: "Jenis transaksi",
    icon: <ArrowLeftRight />,
    options: [
      { value: "langsung", label: "Langsung" },
      { value: "piutang", label: "Piutang" },
    ],
  },
  {
    key: "status",
    label: "Status",
    icon: <CircleDot />,
    options: [
      { value: "lunas", label: "Lunas" },
      { value: "sebagian", label: "Sebagian" },
      { value: "belum", label: "Belum lunas" },
      { value: "menunggu", label: "Menunggu pembayaran" },
      { value: "dibatalkan", label: "Dibatalkan" },
      { value: "refund", label: "Refund" },
    ],
  },
];

const getTransaksiId = (t: Transaksi) => t.id;

/**
 * Ambil transaksi milik satu pelanggan.
 * Membutuhkan `pelangganId` di `TransaksiListParams`.
 */
async function muatRiwayat(pelangganId: string): Promise<Transaksi[]> {
  const semua = new Map<string, TransaksiDTO>();

  for (let page = 1; page <= MAKS_HALAMAN; page++) {
    const res = await transaksiApi.list({ pelangganId, page, limit: LIMIT });
    res.data.forEach((t) => semua.set(t.id, t));
    if (page >= res.meta.totalPages) break;
  }

  const hasil: Transaksi[] = [...semua.values()]
    // Jaga-jaga kalau backend belum memfilter berdasarkan pelangganId
    .filter((t) => t.pelanggan?.id === pelangganId)
    // Transaksi KASBON dari POS diwakili oleh bon piutangnya (hindari ganda).
    .filter((t) => t.metodeBayar !== "KASBON")
    .map((t) => ({
      id: t.id,
      kode: t.kode,
      tanggal: t.paidAt ?? t.createdAt,
      metode: t.metodeBayar || "-",
      total: t.total,
      status: t.paymentStatus,
      jenis: "langsung" as const,
      items: ambilItem(t),
      ringkasan: ambilRingkasanLangsung(t),
    }));

  try {
    const detail = await piutangApi.detail(pelangganId);
    for (const bon of detail.bon ?? []) {
      hasil.push({
        id: `bon-${bon.id}`,
        kode: bon.kodeBon,
        tanggal: bon.createdAt,
        metode: "Kasbon",
        total: bon.total,
        status: bon.status,
        jenis: "piutang",
        sisa: bon.sisa,
        items: ambilItem(bon),
        ringkasan: [],
      });
    }
  } catch {
    // Tanpa izin piutang/endpoint gagal: riwayat langsung tetap tampil.
  }

  return hasil.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
}

export function PelangganProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [pelanggan, setPelanggan] = useState<PelangganProfilData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("informasi");
  const [riwayatDibuka, setRiwayatDibuka] = useState(false);
  const [riwayat, setRiwayat] = useState<Transaksi[] | null>(null);
  const [riwayatError, setRiwayatError] = useState<string | null>(null);
  // Dinaikkan saat tombol "Coba lagi" di tabel ditekan, memicu muat ulang riwayat.
  const [riwayatReload, setRiwayatReload] = useState(0);

  // Pencarian + filter tabel riwayat (dikelola DataTableToolbar)
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<FilterValues>({});

  // Transaksi yang sedang dibuka di drawer detail
  const [detailId, setDetailId] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const list = await pelangganApi.list();
        setPelanggan(
          (list.find((p) => String(p.id) === id) as PelangganProfilData | undefined) ?? null,
        );
      } catch (e) {
        if (!silent) {
          setError(e instanceof Error ? e.message : "Gagal memuat profil pelanggan");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Segarkan statistik profil saat kasbon manual disimpan/dibayar.
  useEffect(() => {
    const onChanged = () => void load(true);
    window.addEventListener(PELANGGAN_BERUBAH_EVENT, onChanged);
    return () => window.removeEventListener(PELANGGAN_BERUBAH_EVENT, onChanged);
  }, [load]);

  // Ganti pelanggan: kosongkan riwayat dan kembali ke tab pertama
  useEffect(() => {
    setTab("informasi");
    setRiwayatDibuka(false);
    setRiwayat(null);
    setRiwayatError(null);
    setQuery("");
    setFilterValues({});
    setDetailId(null);
  }, [id]);

  // Riwayat baru dimuat saat tab "Riwayat Transaksi" pertama kali dibuka
  useEffect(() => {
    if (!id || !riwayatDibuka) return;
    let batal = false;
    setRiwayat(null);
    setRiwayatError(null);
    muatRiwayat(id)
      .then((data) => {
        if (!batal) setRiwayat(data);
      })
      .catch((e) => {
        if (!batal) {
          setRiwayatError(
            e instanceof Error ? e.message : "Gagal memuat riwayat transaksi",
          );
        }
      });
    return () => {
      batal = true;
    };
  }, [id, riwayatDibuka, riwayatReload]);

  const pilihTab = (key: TabKey) => {
    setTab(key);
    if (key === "riwayat") setRiwayatDibuka(true);
  };

  const riwayatTampil = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (riwayat ?? []).filter((r) => {
      if (
        q &&
        !(r.kode.toLowerCase().includes(q) || r.metode.toLowerCase().includes(q))
      ) {
        return false;
      }
      if (filterValues.jenis && r.jenis !== filterValues.jenis) return false;
      if (filterValues.status && statusDari(r).key !== filterValues.status) {
        return false;
      }
      return true;
    });
  }, [riwayat, query, filterValues]);

  const detail = useMemo(
    () => (detailId ? (riwayat ?? []).find((r) => r.id === detailId) ?? null : null),
    [detailId, riwayat],
  );

  // Klik baris tabel membuka detail transaksi
  function bukaDetailDariBaris(e: MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    // Klik tombol (filter, pagination), link, atau input tidak ikut membuka detail
    if (target.closest("a, button, input, [role='menu']")) return;
    const trxId = target
      .closest("tr")
      ?.querySelector("[data-trx-id]")
      ?.getAttribute("data-trx-id");
    if (trxId) setDetailId(trxId);
  }

  const kolomRiwayat: DataTableColumn<Transaksi>[] = [
    {
      id: "kode",
      header: "Kode",
      className: "min-w-[110px] text-sm font-medium",
      cell: (t) => (
        <button
          type="button"
          data-trx-id={t.id}
          onClick={() => setDetailId(t.id)}
          className="block min-w-0 break-words text-left hover:underline"
        >
          {t.kode}
        </button>
      ),
    },
    {
      id: "tanggal",
      header: "Tanggal",
      width: "9rem",
      hideBelow: "sm",
      nowrap: true,
      className: "text-sm text-app-muted",
      cell: (t) => formatTanggalSingkat(t.tanggal),
      mobileLabel: "Tanggal",
    },
    {
      id: "jenis",
      header: "Jenis",
      width: "7rem",
      hideBelow: "md",
      nowrap: true,
      className: "text-sm text-app-muted",
      cell: (t) => (t.jenis === "piutang" ? "Piutang" : "Langsung"),
    },
    {
      id: "metode",
      header: "Metode",
      width: "8rem",
      hideBelow: "lg",
      nowrap: true,
      className: "text-sm text-app-muted",
      cell: (t) => t.metode,
    },
    {
      id: "status",
      header: "Status",
      width: "11rem",
      className: "text-sm",
      cell: (t) => <StatusBadge trx={t} />,
    },
    {
      id: "total",
      header: "Total",
      align: "right",
      width: "9rem",
      className: "text-sm tabular-nums",
      cell: (t) => (
        <span
          className={`whitespace-nowrap font-medium ${
            statusDari(t).key === "dibatalkan" ? "text-app-muted line-through" : ""
          }`}
        >
          {formatRupiah(t.total)}
        </span>
      ),
    },
  ];

  const kembali = (
    <Button
      variant="ghost"
      size="sm"
      aria-label="Kembali ke daftar pelanggan"
      leftIcon={<ArrowLeft className="h-4 w-4" />}
      className="-ml-3 shrink-0"
      onClick={() => navigate("/pelanggan")}
    >
      Pelanggan
    </Button>
  );

  if (loading) {
    return <p className="py-12 text-center text-sm text-app-muted">Memuat profil...</p>;
  }

  if (error || !pelanggan) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4">
        {kembali}
        <Empty title={error ?? "Pelanggan tidak ditemukan"} />
        {error && (
          <div className="flex justify-center">
            <Button variant="outline" onClick={() => void load()}>
              Coba lagi
            </Button>
          </div>
        )}
      </div>
    );
  }

  const anggota = pelanggan.anggota ?? [];
  const stats = [
    {
      label: "Transaksi",
      value: pelanggan.jumlahTotal ?? pelanggan.totalTransaksi ?? 0,
    },
    { label: "Total Belanja", value: formatRupiah(pelanggan.totalBelanja ?? 0) },
    { label: "Sisa Piutang", value: formatRupiah(pelanggan.sisaPiutang ?? 0) },
    { label: "Limit Piutang", value: formatRupiah(pelanggan.limitPiutang ?? 0) },
  ];
  const jumlahLangsung = pelanggan.jumlahLangsung ?? 0;
  const totalLangsung = pelanggan.totalLangsung ?? 0;
  const jumlahPiutang = pelanggan.jumlahPiutang ?? 0;
  const totalPiutang = pelanggan.totalPiutang ?? 0;
  const rataRata = (total: number, jumlah: number) =>
    jumlah > 0 ? Math.round(total / jumlah) : 0;
  const info = [
    { label: "No. HP / WhatsApp", value: pelanggan.telepon },
    { label: "Alamat", value: pelanggan.alamat },
    {
      label: "Bergabung sejak",
      value: pelanggan.createdAt ? formatTanggalSingkat(pelanggan.createdAt) : null,
    },
  ];
  const riwayatKosong = riwayat !== null && riwayat.length === 0;

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-5 sm:space-y-6">
      <div className="flex items-center justify-between gap-3">
        {kembali}
        <Button
          variant="primary"
          size="sm"
          leftIcon={<Wallet className="h-4 w-4" />}
          onClick={() => navigate(`/piutang/${pelanggan.id}`)}
        >
          Lihat kasbon
        </Button>
      </div>
      <StatGroup cols={4} variant="cards" aria-label="Ringkasan pelanggan">
        {stats.map((st) => (
          <Stat key={st.label} label={st.label} value={st.value} />
        ))}
      </StatGroup>

      <section
        aria-label="Ringkasan transaksi langsung dan piutang"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <Card className="p-4">
          <h2 className="text-sm font-semibold">Transaksi langsung</h2>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
            <div>
              <dt className="text-xs text-app-muted">Jumlah</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">
                {jumlahLangsung} kunjungan
              </dd>
            </div>
            <div>
              <dt className="text-xs text-app-muted">Total</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">
                {formatRupiah(totalLangsung)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-app-muted">Rata-rata</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">
                {formatRupiah(rataRata(totalLangsung, jumlahLangsung))}
              </dd>
            </div>
          </dl>
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-semibold">Transaksi piutang</h2>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
            <div>
              <dt className="text-xs text-app-muted">Jumlah</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">
                {jumlahPiutang} kunjungan
              </dd>
            </div>
            <div>
              <dt className="text-xs text-app-muted">Total</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">
                {formatRupiah(totalPiutang)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-app-muted">Rata-rata</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">
                {formatRupiah(rataRata(totalPiutang, jumlahPiutang))}
              </dd>
            </div>
          </dl>
        </Card>
      </section>

      <h1 className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere] lg:text-2xl">
        {pelanggan.nama}
      </h1>
      <section aria-labelledby="judul-anggota" className="min-w-0">
        <h2 id="judul-anggota" className="text-sm font-semibold">
          Anggota ({anggota.length})
        </h2>
        {anggota.length === 0 ? (
          <p className="mt-2 text-sm text-app-muted">Belum ada anggota.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {anggota.map((a) => (
              <li key={a.id} className="[overflow-wrap:anywhere]">
                {a.nama}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Tab */}
      <div role="tablist" className="flex gap-6 overflow-x-auto border-b border-app-border">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => pilihTab(t.key)}
            className={`-mb-px shrink-0 border-b-2 py-3 text-sm transition-colors ${
              tab === t.key
                ? "border-app-primary font-semibold text-app-primary"
                : "border-transparent font-medium text-app-muted hover:text-app-text"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "informasi" ? (
        <dl className="divide-y divide-app-border text-sm">
          {info.map((row) => (
            <div key={row.label} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
              <dt className="text-app-muted">{row.label}</dt>
              <dd className="font-medium [overflow-wrap:anywhere]">{row.value || "-"}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="min-w-0 [&_tbody_tr]:cursor-pointer" onClick={bukaDetailDariBaris}>
          <DataTable
            columns={kolomRiwayat}
            data={riwayatTampil}
            getRowId={getTransaksiId}
            loading={riwayat === null && riwayatError === null}
            error={riwayatError}
            onRetry={() => setRiwayatReload((n) => n + 1)}
            search={query}
            onSearchChange={setQuery}
            searchPlaceholder="Cari kode atau metode..."
            filters={RIWAYAT_FILTERS}
            filterValues={filterValues}
            onFilterChange={setFilterValues}
            noun="transaksi"
            emptyTitle={riwayatKosong ? "Belum ada transaksi" : "Transaksi tidak ditemukan"}
            emptyDescription={
              riwayatKosong
                ? undefined
                : query.trim()
                  ? `Tidak ada hasil untuk "${query.trim()}" dengan filter yang dipilih.`
                  : "Tidak ada transaksi yang cocok dengan filter yang dipilih."
            }
          />
        </div>
      )}

      {/* Detail transaksi: drawer dari samping, sama seperti drawer lain di Pelanggan */}
      <SliderDrawer
        open={detail !== null}
        onClose={() => setDetailId(null)}
        title="Detail Transaksi"
        description={detail?.kode}
      >
        {detail && (
          <div className="space-y-5 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-app-muted">Total</p>
                <p className="text-xl font-semibold tabular-nums">
                  {formatRupiah(detail.total)}
                </p>
              </div>
              <StatusBadge trx={detail} />
            </div>

            <dl className="divide-y divide-app-border">
              {[
                { label: "Kode", value: detail.kode },
                { label: "Tanggal", value: formatTanggalSingkat(detail.tanggal) },
                {
                  label: "Jenis",
                  value: detail.jenis === "piutang" ? "Piutang" : "Langsung",
                },
                { label: "Metode", value: detail.metode },
                { label: "Pelanggan", value: pelanggan.nama },
              ].map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="text-app-muted">{row.label}</dt>
                  <dd className="text-right font-medium [overflow-wrap:anywhere]">{row.value}</dd>
                </div>
              ))}
            </dl>

            <section aria-labelledby="judul-item-detail">
              <h3 id="judul-item-detail" className="text-sm font-semibold">
                Rincian barang
              </h3>
              {detail.items.length === 0 ? (
                <p className="mt-2 text-app-muted">
                  Rincian barang tidak tersedia untuk transaksi ini.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-app-border">
                  {detail.items.map((it, idx) => (
                    <li
                      key={`${it.nama}-${idx}`}
                      className="flex items-start justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="font-medium [overflow-wrap:anywhere]">{it.nama}</p>
                        <p className="text-xs tabular-nums text-app-muted">
                          {it.qty}
                          {it.satuan ? ` ${it.satuan}` : ""} × {formatRupiah(it.harga)}
                        </p>
                      </div>
                      <span className="shrink-0 font-medium tabular-nums">
                        {formatRupiah(it.subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <dl className="space-y-2 border-t border-app-border pt-3">
              {detail.ringkasan.map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-4">
                  <dt className="text-app-muted">{row.label}</dt>
                  <dd className="tabular-nums">{formatRupiah(row.value)}</dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4 font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatRupiah(detail.total)}</dd>
              </div>
              {detail.jenis === "piutang" && (
                <>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-app-muted">Sudah dibayar</dt>
                    <dd className="tabular-nums">
                      {formatRupiah(Math.max(detail.total - (detail.sisa ?? 0), 0))}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 font-semibold">
                    <dt>Sisa piutang</dt>
                    <dd className="tabular-nums">{formatRupiah(detail.sisa ?? 0)}</dd>
                  </div>
                </>
              )}
            </dl>

            {detail.jenis === "piutang" && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Wallet className="h-4 w-4" />}
                onClick={() => navigate(`/piutang/${pelanggan.id}`)}
              >
                Buka kasbon pelanggan
              </Button>
            )}
          </div>
        )}
      </SliderDrawer>
    </div>
  );
}