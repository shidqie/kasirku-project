import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Wallet } from "lucide-react";
import { Button } from "@/components/ui";
import { Empty } from "@/components/ui/Empty";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";
import { pelangganApi } from "@/features/pelanggan/api";
import type { PelangganRow } from "@/features/pelanggan/types";
import { transaksiApi } from "@/features/transaksi/api";
import type {
  TransaksiDTO,
  TransaksiPaymentStatus,
} from "@/features/transaksi/types";

/** totalPiutang bisa belum ada di PelangganRow; dibuat opsional di sini supaya file ini tetap aman. */
type PelangganProfilData = PelangganRow & { totalPiutang?: number };

type Transaksi = {
  id: string;
  kode: string;
  tanggal: string;
  metode: string;
  total: number;
  status: TransaksiPaymentStatus;
};

type TabKey = "informasi" | "riwayat";

const TABS: { key: TabKey; label: string }[] = [
  { key: "informasi", label: "Informasi" },
  { key: "riwayat", label: "Riwayat Transaksi" },
];

/** Label status; transaksi lunas (PAID) tidak perlu label. */
const LABEL_STATUS: Partial<Record<TransaksiPaymentStatus, string>> = {
  PENDING: "Menunggu pembayaran",
  CANCELLED: "Dibatalkan",
  REFUND: "Refund",
};

const MAKS_HALAMAN = 20;
const LIMIT = 50;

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

  return (
    [...semua.values()]
      // Jaga-jaga kalau backend belum memfilter berdasarkan pelangganId
      .filter((t) => t.pelanggan?.id === pelangganId)
      .map((t) => ({
        id: t.id,
        kode: t.kode,
        tanggal: t.paidAt ?? t.createdAt,
        metode: t.metodeBayar || "-",
        total: t.total,
        status: t.paymentStatus,
      }))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
  );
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

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await pelangganApi.list();
      setPelanggan(
        (list.find((p) => String(p.id) === id) as PelangganProfilData | undefined) ?? null,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat profil pelanggan");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  // Ganti pelanggan: kosongkan riwayat dan kembali ke tab pertama
  useEffect(() => {
    setTab("informasi");
    setRiwayatDibuka(false);
    setRiwayat(null);
    setRiwayatError(null);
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
  }, [id, riwayatDibuka]);

  const pilihTab = (key: TabKey) => {
    setTab(key);
    if (key === "riwayat") setRiwayatDibuka(true);
  };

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
    { label: "Transaksi", value: pelanggan.totalTransaksi ?? 0 },
    { label: "Total Belanja", value: formatRupiah(pelanggan.totalBelanja ?? 0) },
    { label: "Total Piutang", value: formatRupiah(pelanggan.totalPiutang ?? 0) },
    { label: "Limit Piutang", value: formatRupiah(pelanggan.limitPiutang ?? 0) },
  ];
  const info = [
    { label: "No. HP / WhatsApp", value: pelanggan.telepon },
    { label: "Alamat", value: pelanggan.alamat },
    {
      label: "Bergabung sejak",
      value: pelanggan.createdAt ? formatTanggalSingkat(pelanggan.createdAt) : null,
    },
  ];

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
      <dl
        aria-label="Ringkasan pelanggan"
        className="grid grid-cols-1 overflow-hidden rounded-xl border-l border-t border-app-border sm:grid-cols-2 lg:grid-cols-4"
      >
        {stats.map((st) => (
          <div key={st.label} className="min-w-0 border-b border-r border-app-border p-3 text-center sm:p-4">
            <dt className="text-xs text-app-muted sm:text-sm">{st.label}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums [overflow-wrap:anywhere] sm:text-2xl">
              {st.value}
            </dd>
          </div>
        ))}
      </dl>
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

      {/* 4. Tab */}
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
      ) : !riwayat?.length ? (
        <p className="py-8 text-center text-sm text-app-muted">
          {riwayatError ??
            (riwayat === null ? "Memuat riwayat transaksi..." : "Belum ada transaksi.")}
        </p>
      ) : (
        <ul className="divide-y divide-app-border text-sm">
          {riwayat.map((trx) => {
            const labelStatus = LABEL_STATUS[trx.status];
            const batal = trx.status === "CANCELLED";
            return (
              <li key={trx.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{trx.kode}</p>
                  <p className="text-xs text-app-muted">
                    {formatTanggalSingkat(trx.tanggal)} · {trx.metode}
                  </p>
                  {labelStatus && (
                    <p className="mt-1 text-xs text-app-muted">{labelStatus}</p>
                  )}
                </div>
                <span
                  className={`shrink-0 font-semibold tabular-nums ${
                    batal ? "text-app-muted line-through" : ""
                  }`}
                >
                  {formatRupiah(trx.total)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}