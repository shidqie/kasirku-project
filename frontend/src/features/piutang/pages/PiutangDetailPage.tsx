import { useCallback, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowUpDown, ChevronDown, FileDown, Plus, Wallet } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import { Alert, Badge, Button, Input, RupiahInput } from "@/components/ui";
import { Empty } from "@/components/ui/Empty";
import { Skeleton } from "@/components/ui/Skeleton";
import { Stat, StatGroup } from "@/components/ui/Stat";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/table/Table";
import { usePiutangDetail } from "../hooks/usePiutangDetail";
import { usePayKasbon } from "../hooks/usePayKasbon";
import { usePageScrollLockOnMobile } from "../hooks/usePageScrollLockOnMobile";
import { PayItemModal, type PaySelection } from "../components/PayItemModal";
import { PiutangHeaderMenu } from "../components/PiutangHeaderMenu";
import { EksporPdfKasbonModal } from "../components/EksporPdfKasbonModal";
import { AddKasbonForm } from "../components/AddKasbonForm";
import { buatPdfPiutang } from "../utils/buatPdfPiutang";
import { PaymentTable, BuktiPembayaran, isQris, type PaymentRow } from "../components/PaymentTable";
import { piutangApi } from "../api";
import { encodeImageFromUrl } from "@/lib/image-upload";
import { useAuthStore } from "@/stores/auth.store";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import {
  STATUS_TONE,
  hari,
  jam,
  statusOf,
  tgl,
  type KasbonView,
  type Pembayaran,
} from "../components/KasbonDetailDrawer";
import type { PiutangKasbon } from "../types";
import { nameOf, pick, toKasbonView, type Loose } from "../utils/kasbonAdapter";
import { alokasiNominal } from "../utils/alokasiNominal";

/* ------------------------------------------------------------------ */
/* Adapter khusus halaman ini (pemetaan kasbon ada di utils/kasbonAdapter)   */
/* ------------------------------------------------------------------ */

/** Pada pembayaran, kasir = penerima pembayaran (field diterimaOleh). */
const kasirBayarOf = (o: unknown) =>
  nameOf(pick(o, ["diterimaOleh", "kasir", "namaKasir"]));

/** Kemungkinan nama field URL foto bukti pembayaran dari API. */
const BUKTI_PATHS = [
  "buktiUrl",
  "buktiPembayaran",
  "bukti",
  "fotoBukti",
  "buktiSignedUrl",
  "proofSignedUrl",
  "proofUrl",
];
const buktiOf = (o: unknown): string | null => {
  const v = pick(o, BUKTI_PATHS);
  return v ? String(v) : null;
};

/** Angka opsional dari API; null jika tidak dikirim (tampil "-"). */
const angkaOpsional = (o: unknown, paths: string[]): number | null => {
  const v = pick(o, paths);
  return v === undefined ? null : Number(v);
};
const rupiahAtauStrip = (n: number | null) => (n === null ? "-" : formatRupiah(n));

/** Barang mentah dari satu kasbon asli (hanya id yang dibutuhkan untuk aksi bayar). */
type RawItem = { id: string };
const rawItems = (b: PiutangKasbon): RawItem[] =>
  (b as unknown as { items?: RawItem[] }).items ?? [];

/** Penanda barang sudah lunas pada data mentah (sama dengan yang dipakai PayItemModal). */
const penandaLunas = (o: unknown): boolean => {
  const x = o as Loose;
  return Boolean(x.lunas || x.isPaid || x.sudahDibayar || x.status === "LUNAS");
};

/** Perubahan satu barang pada edit inline. */
type PerubahanItem = { id: string; nama: string; qty: number; harga: number };

const asListLoose = (v: unknown): Loose[] => (Array.isArray(v) ? (v as Loose[]) : []);

/** Semua barang pada satu kasbon mentah; bisa di kasbon.items atau di kasbon.pengambilan[].items. */
function itemsMentah(kasbon: Loose): Loose[] {
  const grup = asListLoose(kasbon.pengambilan ?? kasbon.pengambilanBon);
  return grup.length
    ? grup.flatMap((g) => asListLoose(g.items ?? g.details))
    : asListLoose(kasbon.items ?? kasbon.details ?? kasbon.detail);
}

/* ------------------- 1 kasbon = 1 hari (penggabungan per tanggal) ------------------- */
type HariKasbon = {
  /** Kunci hari (yyyy-mm-dd, WIB); dipakai sebagai id baris dan parameter ?bon=. */
  id: string;
  /** Tampilan gabungan: total, sisa, dan seluruh pengambilan hari itu. */
  view: KasbonView;
  /** Kasbon asli pada hari itu (dibutuhkan untuk aksi bayar per kasbon). */
  daftarKasbon: KasbonView[];
};

const dayKey = (iso: string | null, fallback: string) =>
  iso
    ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" })
    : `tanpa-tanggal-${fallback}`;

function groupByDay(list: KasbonView[]): HariKasbon[] {
  const map = new Map<string, KasbonView[]>();
  list.forEach((b) => {
    const k = dayKey(b.tanggal, b.id);
    map.set(k, [...(map.get(k) ?? []), b]);
  });

  const time = (b: KasbonView) => (b.tanggal ? new Date(b.tanggal).getTime() : 0);

  return [...map.entries()].map(([id, group]) => {
    // Urut dari yang paling awal, supaya "Pengambilan ke-N" berurutan sepanjang hari
    const daftarKasbon = [...group].sort((a, c) => time(a) - time(c));
    const first = daftarKasbon[0];

    const pengambilan = daftarKasbon
      .flatMap((b) => b.pengambilan.map((g) => ({ ...g, key: `${b.id}-${g.key}` })))
      .sort(
        (a, c) =>
          (a.tanggal ? new Date(a.tanggal).getTime() : 0) -
          (c.tanggal ? new Date(c.tanggal).getTime() : 0),
      )
      .map((g, i) => ({ ...g, ke: i + 1 }));

    const total = daftarKasbon.reduce((a, b) => a + b.total, 0);
    const sisa = daftarKasbon.reduce((a, b) => a + b.sisa, 0);

    return {
      id,
      daftarKasbon,
      view: {
        ...first,
        total,
        sisa,
        dibayar: total - sisa,
        pengambilan,
        itemCount: daftarKasbon.reduce((a, b) => a + b.itemCount, 0),
      },
    };
  });
}

const NUM = "whitespace-nowrap tabular-nums";

const getHariId = (h: HariKasbon) => h.id;

/** Waktu baris (ms) untuk pengurutan; baris tanpa tanggal dianggap 0. */
const waktuHari = (h: HariKasbon) => (h.view.tanggal ? new Date(h.view.tanggal).getTime() : 0);

/* ------------------------------ Tab ------------------------------- */
type TabKey = "kasbon" | "pembayaran";

const TABS: { key: TabKey; label: string }[] = [
  { key: "kasbon", label: "Daftar Kasbon" },
  { key: "pembayaran", label: "Riwayat Pembayaran Kasbon" },
];

/* ------------------------------ Halaman ---------------------------- */
type DetailHook = ReturnType<typeof usePiutangDetail>;
type DetailData = NonNullable<DetailHook["data"]>;

export function PiutangDetailPage() {
  const { pelangganId } = useParams();
  const navigate = useNavigate();
  const { data, loading, error, notFound, reload } = usePiutangDetail(pelangganId);

  if (loading && pelangganId) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4" role="status" aria-label="Memuat piutang">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (!data || !pelangganId) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <Button
          variant="ghost"
          size="sm"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          className="-ml-3"
          onClick={() => navigate("/piutang")}
        >
          Piutang
        </Button>
        <Empty
          title={!pelangganId || notFound ? "Data piutang pelanggan tidak ditemukan" : "Gagal memuat piutang"}
        />
        {pelangganId && error && !notFound && (
          <div className="text-center">
            <Button variant="outline" onClick={() => void reload()}>Coba lagi</Button>
          </div>
        )}
      </div>
    );
  }

  // Isi halaman dipisah supaya kunci scroll (usePageScrollLockOnMobile) baru
  // dipasang setelah elemen halamannya benar-benar ada.
  return (
    <PiutangDetailContent
      key={pelangganId}
      data={data}
      pelangganId={pelangganId}
      reload={reload}
    />
  );
}

function PiutangDetailContent({
  data,
  pelangganId,
  reload,
}: {
  data: DetailData;
  pelangganId: string;
  reload: DetailHook["reload"];
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const canCreatePiutang = hasPermission(user, PERMISSIONS.piutangCreate);
  const canPayPiutang = hasPermission(user, PERMISSIONS.piutangPay);

  // Halaman setinggi layar, body tidak scroll: hanya baris tabel yang scroll
  const pageRef = useRef<HTMLDivElement>(null);
  usePageScrollLockOnMobile(pageRef);

  // Muat ulang diam-diam setelah aksi, supaya data berubah tanpa refresh halaman
  const silentReload = useCallback(() => reload(true), [reload]);
  const { pay, loading: paying } = usePayKasbon(silentReload);

  // Kasbon belum lunas pada hari yang dibuka; dibayar lewat satu tombol "Bayar"
  const [daftarKasbonAktif, setDaftarKasbonAktif] = useState<KasbonView[] | null>(null);
  const [openAdd, setOpenAdd] = useState(false);
  // Simpan hasil edit inline untuk satu kasbon (dipanggil dari tabel detail).
  // PATCH /piutang/kasbon/:id menerima seluruh isi kasbon, jadi barang yang tidak
  // diubah ikut dikirim apa adanya supaya tidak terhapus.
  const simpanEditKasbon = async (kasbonId: string, perubahan: PerubahanItem[]): Promise<boolean> => {
    try {
      const mentah = (data.bon ?? []).find((b) => b.id === kasbonId) as unknown as Loose | undefined;
      const tampilan = kasbonList.find((b) => b.id === kasbonId);
      if (!mentah || !tampilan) throw new Error("Kasbon tidak ditemukan. Muat ulang halaman.");
      if (!tampilan.tanggal) throw new Error("Tanggal kasbon tidak ditemukan.");

      const daftar = itemsMentah(mentah);
      const diubah = new Map(perubahan.map((p) => [p.id, p]));
      for (const id of diubah.keys()) {
        if (!daftar.some((it) => String(it.id) === id)) {
          throw new Error("Barang yang diubah tidak ditemukan pada kasbon.");
        }
      }

      await piutangApi.editKasbon(kasbonId, {
        tanggal: tampilan.tanggal,
        diambilOleh: String(
          mentah.diambilOleh ?? mentah.namaPengambil ?? tampilan.pengambilan[0]?.diambilOleh ?? "",
        ),
        catatan: String(mentah.catatan ?? ""),
        items: daftar.map((it) => {
          const p = diubah.get(String(it.id));
          const produk = (it.produk ?? it.barang ?? {}) as Loose;
          return {
            id: String(it.id),
            namaItem: p?.nama ?? String(it.namaItem ?? it.nama ?? produk.nama ?? "Tanpa nama"),
            qty: p?.qty ?? Number(it.qty ?? it.jumlah ?? 1),
            satuan: String(it.satuan ?? produk.satuan ?? "pcs"),
            harga: p?.harga ?? Number(it.harga ?? it.hargaSatuan ?? produk.harga ?? 0),
          };
        }),
      });

      silentReload();
      toast.success("Perubahan kasbon disimpan.");
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan perubahan kasbon.");
      return false;
    }
  };
  const [filterValues, setFilterValues] = useState<FilterValues>({});
  const [query, setQuery] = useState("");
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfKasbonOpen, setPdfKasbonOpen] = useState(false);
  // HP: telepon disembunyikan, muncul saat nama diketuk
  const [showTelepon, setShowTelepon] = useState(false);

  const tab: TabKey = searchParams.get("tab") === "pembayaran" ? "pembayaran" : "kasbon";
  const kasbonParam = searchParams.get("bon");

  const update = (fn: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(searchParams);
    fn(next);
    setSearchParams(next);
  };
  const setTab = (key: TabKey) =>
    update((p) => {
      p.delete("bon");
      if (key === "kasbon") p.delete("tab");
      else p.set("tab", key);
    });
  // Detail kasbon dibuka sebagai dropdown di bawah barisnya (satu kasbon terbuka sekaligus).
  // Disimpan di parameter ?bon= supaya bisa di-link.
  const toggleDetail = (id: string) =>
    update((p) => {
      if (p.get("bon") === id) p.delete("bon");
      else p.set("bon", id);
    });
  // Dari tab Riwayat Pembayaran: pindah ke Daftar Kasbon dan buka kasbon-nya
  const openKasbonInList = (id: string) => {
    // pastikan kasbon yang dituju tidak tersaring
    setFilterValues({});
    setQuery("");
    update((p) => {
      p.delete("tab");
      p.set("bon", id);
    });
  };

  const kasbonList = useMemo(
    () => (data.bon ?? []).map((b) => toKasbonView(b, data.pelanggan.nama ?? "")),
    [data],
  );

  // 1 kasbon = 1 hari: kasbon pada tanggal yang sama digabung jadi satu baris
  const hariList = useMemo(() => groupByDay(kasbonList), [kasbonList]);

  const hitungFilter = useMemo(
    () => ({
      belum: hariList.filter((h) => h.view.sisa > 0).length,
      lunas: hariList.filter((h) => h.view.sisa <= 0).length,
    }),
    [hariList],
  );

  const hariTersaring = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hasil = hariList.filter((h) => {
      if (filterValues.status === "belum" && h.view.sisa <= 0) return false;
      if (filterValues.status === "lunas" && h.view.sisa > 0) return false;
      if (!q) return true;
      return (
        h.daftarKasbon.some((b) => b.kode.toLowerCase().includes(q)) ||
        `${hari(h.view.tanggal)} ${tgl(h.view.tanggal)}`.toLowerCase().includes(q) ||
        h.view.pengambilan.some((g) =>
          g.items.some((it) => it.nama.toLowerCase().includes(q))
        )
      );
    });

    // Default (dan "Terbaru"): tanggal terbaru di atas. "Terlama": sebaliknya.
    const terlama = filterValues.urutan === "terlama";
    return [...hasil].sort((a, b) =>
      terlama ? waktuHari(a) - waktuHari(b) : waktuHari(b) - waktuHari(a),
    );
  }, [hariList, filterValues, query]);

  // Salinan terurut (tidak mengubah array asli dari data)
  const pembayaranTerurut = useMemo(() => {
    const list = data.pembayaranPiutang ?? [];
    return [...list].sort((a, b) => {
      const aDate = a?.tanggal ? new Date(a.tanggal).getTime() : 0;
      const bDate = b?.tanggal ? new Date(b.tanggal).getTime() : 0;
      return bDate - aDate;
    });
  }, [data.pembayaranPiutang]);

  // Bentuk datar untuk tabel Riwayat Pembayaran (termasuk URL foto bukti)
  const pembayaranRows = useMemo<PaymentRow[]>(
    () =>
      pembayaranTerurut.map((p) => {
        const x = p as unknown as Loose;
        return {
          id: String(p.id ?? p.nomorPembayaran),
          kodeBon: String(p.kodeBon),
          nomor: String(p.nomorPembayaran),
          tanggal: (p.tanggal ?? null) as string | null,
          metode: String(p.metode ?? "-"),
          jumlah: Number(p.jumlah),
          kasir: kasirBayarOf(x),
          catatan: p.catatan ? String(p.catatan) : "",
          buktiUrl: buktiOf(x),
        };
      }),
    [pembayaranTerurut],
  );

  // Satu kasbon gabungan untuk modal bayar: semua barang dari kasbon aktif hari itu.
  // Kalau hanya ada satu kasbon, dipakai apa adanya.
  const activeKasbon = useMemo<PiutangKasbon | null>(() => {
    if (!daftarKasbonAktif || daftarKasbonAktif.length === 0) return null;
    const raws = daftarKasbonAktif.map((b) => b.raw as PiutangKasbon);
    if (raws.length === 1) return raws[0];
    const angka = (r: PiutangKasbon, k: "total" | "sisa") =>
      Number((r as unknown as Loose)[k] ?? 0);
    return {
      ...raws[0],
      items: raws.flatMap((r) =>
        rawItems(r).map((it) => ({
          ...it,
          tanggalPengambilan: r.createdAt,
        }))
      ),
      total: raws.reduce((a, r) => a + angka(r, "total"), 0),
      sisa: raws.reduce((a, r) => a + angka(r, "sisa"), 0),
    } as unknown as PiutangKasbon;
  }, [daftarKasbonAktif]);

  const { pelanggan, totalSisa } = data;
  const limitPiutang = pelanggan.limitPiutang ?? 0;

  /* ----- Daftar Kasbon: filter + kolom (pola sama dengan halaman Piutang) ----- */
  const kasbonFilters: FilterConfig[] = [
    {
      key: "status",
      label: "Status pembayaran",
      icon: <Wallet />,
      options: [
        { value: "belum", label: `Belum lunas (${hitungFilter.belum})` },
        { value: "lunas", label: `Lunas (${hitungFilter.lunas})` },
      ],
    },
    {
      key: "urutan",
      label: "Urutan tanggal",
      icon: <ArrowUpDown />,
      options: [
        { value: "terbaru", label: "Terbaru" },
        { value: "terlama", label: "Terlama" },
      ],
    },
  ];

  //  < sm  : No. Kasbon (+ tanggal & jumlah barang bertumpuk), Sisa tagihan (+ status)
  //  sm    : + Hari/Tanggal, Status
  //  md    : + Jumlah Barang, Total
  const kasbonColumns: DataTableColumn<HariKasbon>[] = [
    {
      id: "kode",
      header: "No. Kasbon",
      headerClassName: "whitespace-nowrap",
      className: "text-sm font-medium [overflow-wrap:anywhere]",
      cell: (h) => h.view.kode,
    },
    {
      id: "tanggal",
      header: "Hari/Tanggal",
      width: "13rem",
      hideBelow: "sm",
      headerClassName: "whitespace-nowrap",
      className: "text-sm",
      cell: (h) => (
        <>
          {hari(h.view.tanggal)}, {tgl(h.view.tanggal)}
          {h.daftarKasbon.length === 1 && (
            <p className="text-xs text-app-muted">{jam(h.view.tanggal)} WIB</p>
          )}
        </>
      ),
      mobileCell: (h) => `${hari(h.view.tanggal)}, ${tgl(h.view.tanggal)}`,
    },
    {
      id: "barang",
      header: "Jumlah Barang",
      width: "9rem",
      hideBelow: "md",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "text-sm tabular-nums",
      cell: (h) => `${h.view.itemCount} barang`,
    },
    {
      id: "total",
      header: "Total",
      width: "9rem",
      hideBelow: "md",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "text-sm tabular-nums",
      cell: (h) => formatRupiah(h.view.total),
      mobileCell: () => null,
    },
    {
      id: "sisa",
      header: "Sisa Tagihan",
      width: "8rem",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "whitespace-nowrap text-xs font-semibold tabular-nums sm:text-sm",
      cell: (h) => {
        const status = statusOf(h.view);
        return (
          <div className="flex flex-col items-end gap-1">
            <span>{formatRupiah(h.view.sisa)}</span>
            {/* Di HP, status ditumpuk di bawah nominal */}
            <span className="sm:hidden">
              <Badge tone={STATUS_TONE[status]}>{status}</Badge>
            </span>
          </div>
        );
      },
    },
    {
      id: "status",
      header: "Status",
      width: "8rem",
      hideBelow: "sm",
      headerClassName: "whitespace-nowrap",
      cell: (h) => {
        const status = statusOf(h.view);
        return <Badge tone={STATUS_TONE[status]}>{status}</Badge>;
      },
      mobileCell: () => null,
    },
    {
      id: "buka",
      header: <span className="sr-only">Detail</span>,
      width: "2.75rem",
      align: "center",
      cell: (h) => (
        <ChevronDown
          aria-hidden="true"
          className={`mx-auto h-4 w-4 text-app-muted transition-transform ${
            kasbonParam === h.id ? "rotate-180" : ""
          }`}
        />
      ),
    },
  ];

  const bayarPerItem = () => {
    if (paying) return;
    const aktif = hariList.flatMap((h) => h.daftarKasbon).filter((b) => b.sisa > 0);
    if (aktif.length === 0) {
      toast.info("Tidak ada sisa piutang untuk dibayar.");
      return;
    }
    setDaftarKasbonAktif(aktif);
  };

  const tutupBayar = () => {
    setDaftarKasbonAktif(null);
  };

  const unduhPdf = async () => {
    if (pdfLoading) return;
    // Unduh seluruh data pelanggan, bukan hanya yang sedang terfilter.
    if (hariList.length === 0) {
      toast.info("Belum ada data untuk diunduh.");
      return;
    }

    setPdfLoading(true);
    toast.info("Menyiapkan PDF...");
    try {
      await buatPdfPiutang({
        pelanggan: {
          nama: pelanggan.nama,
          telepon: pelanggan.telepon,
          limitPiutang,
        },
        totalSisa,
        hariList,
        pembayaran: pembayaranTerurut,
      });
      toast.success("PDF berhasil diunduh.");
    } catch (err) {
      console.error("Gagal membuat PDF piutang:", err);
      toast.error("Gagal membuat PDF. Coba lagi.");
    } finally {
      setPdfLoading(false);
    }
  };

  const headerMenuItems = [
    ...(canCreatePiutang
      ? [
          {
            label: "Tambah kasbon",
            icon: <Plus className="h-4 w-4" />,
            onClick: () => setOpenAdd(true),
          },
        ]
      : []),
    ...(canPayPiutang
      ? [
          {
            label: "Bayar Kasbon",
            icon: <Wallet className="h-4 w-4" />,
            onClick: bayarPerItem,
          },
        ]
      : []),
    {
      label: "Lihat / Cetak / Bagikan PDF Kasbon",
      icon: <FileDown className="h-4 w-4" />,
      onClick: () => setPdfKasbonOpen(true),
    },
    {
      label: pdfLoading ? "Menyiapkan PDF..." : "Unduh PDF",
      icon: <FileDown className="h-4 w-4" />,
      onClick: unduhPdf,
    },
  ];

  return (
    <>
      {/* Halaman setinggi layar. Bagian atas, toolbar, dan pagination tetap;
          hanya baris tabel yang scroll (DataTable scrollInside). */}
      <div
        ref={pageRef}
        className="mx-auto flex h-[calc(100dvh-var(--page-offset,7rem))] w-full min-w-0 max-w-5xl flex-col space-y-3 sm:space-y-4"
      >
        {/* Baris atas. HP: [back] [nama di tengah] [aksi]. sm ke atas: back kiri, aksi kanan. */}
        <div className="grid shrink-0 grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2 sm:flex sm:justify-between sm:gap-3">
          <Button
            variant="ghost"
            size="sm"
            aria-label="Kembali ke daftar piutang"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
            className="-ml-3 shrink-0 justify-self-start"
            onClick={() => navigate("/piutang")}
          >
            {/* HP: hanya ikon panah */}
            <span className="max-sm:sr-only">Piutang</span>
          </Button>

          {/* HP: nama di tengah, ketuk untuk menampilkan/menyembunyikan telepon */}
          <button
            type="button"
            title={pelanggan.nama}
            aria-expanded={showTelepon}
            onClick={() => pelanggan.telepon && setShowTelepon((v) => !v)}
            className="min-w-0 max-w-[55vw] truncate text-center text-base font-semibold leading-tight tracking-tight sm:hidden"
          >
            {pelanggan.nama}
          </button>

          <div className="flex shrink-0 items-center gap-2 justify-self-end">
            <PiutangHeaderMenu items={headerMenuItems} />
          </div>
        </div>

        {/* HP: telepon muncul di bawah nama setelah nama diketuk */}
        {showTelepon && pelanggan.telepon && (
          <p className="-mt-1 shrink-0 truncate text-center text-xs text-app-muted sm:hidden">
            {pelanggan.telepon}
          </p>
        )}

        {/* sm ke atas: judul seperti semula */}
        <header className="hidden min-w-0 shrink-0 sm:block">
          <h1
            title={pelanggan.nama}
            className="truncate text-xl font-semibold leading-tight tracking-tight lg:text-2xl"
          >
            {pelanggan.nama}
          </h1>
          {pelanggan.telepon && (
            <p className="truncate text-sm text-app-muted">{pelanggan.telepon}</p>
          )}
        </header>

        {/* Ringkasan: disembunyikan di layar pendek (HP landscape) supaya tabel tidak terjepit */}
        <section aria-label="Ringkasan kasbon" className="shrink-0 [@media(max-height:520px)]:hidden">
          <StatGroup cols={2} variant="cards" className="grid-cols-2 gap-2 sm:gap-3">
            <Stat
              label="Total Piutang"
              value={formatRupiah(totalSisa)}
            />
            <Stat
              label="Limit Piutang"
              value={formatRupiah(limitPiutang)}
            />
          </StatGroup>
        </section>

        {/* Tab teks dengan garis bawah */}
        <div
          role="tablist"
          aria-label="Modul kasbon"
          className="-mt-1 flex shrink-0 gap-6 overflow-x-auto border-b border-app-border [scrollbar-width:none] sm:gap-8 [&::-webkit-scrollbar]:hidden"
        >
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={[
                  "-mb-px shrink-0 border-b-2 py-3 text-sm transition-colors",
                  active
                    ? "border-app-primary font-semibold text-app-primary"
                    : "border-transparent font-medium text-app-muted hover:text-app-text",
                ].join(" ")}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Area tabel: mengisi sisa tinggi layar */}
        <div className="min-h-0 min-w-0 flex-1">
          {tab === "kasbon" ? (
            <DataTable
              columns={kasbonColumns}
              scrollInside
              data={hariTersaring}
              getRowId={getHariId}
              onRowClick={(h) => toggleDetail(h.id)}
              expandedRowId={kasbonParam}
              renderExpanded={(h) => (
                // pb-6 di HP: isi paling bawah tidak menempel ke footer pagination
                <div className="pb-6 pt-1 sm:pb-1">
                  <KasbonDetailPanel
                    kasbon={h.view}
                    daftarKasbon={h.daftarKasbon}
                    pembayaran={pembayaranTerurut.filter((p) =>
                      h.daftarKasbon.some((x) => x.kode === p.kodeBon),
                    )}
                    paying={paying}
                    canPay={canPayPiutang}
                    onBayar={(list) => {
                      if (canPayPiutang) setDaftarKasbonAktif(list);
                    }}
                    onSimpan={canCreatePiutang ? simpanEditKasbon : undefined}
                  />
                </div>
              )}
              search={query}
              onSearchChange={setQuery}
              searchPlaceholder="Cari nomor kasbon, tanggal, atau nama barang..."
              filters={kasbonFilters}
              filterValues={filterValues}
              onFilterChange={setFilterValues}
              noun="kasbon"
              emptyTitle={hariList.length === 0 ? "Belum ada kasbon" : "Kasbon tidak ditemukan"}
              emptyDescription={
                hariList.length === 0
                  ? "Kasbon pelanggan ini akan tampil di sini."
                  : query.trim()
                    ? `Tidak ada hasil untuk "${query.trim()}" dengan filter yang dipilih.`
                    : "Tidak ada kasbon dengan status ini."
              }
            />
          ) : pembayaranRows.length === 0 ? (
            <Empty title="Belum ada pembayaran kasbon" />
          ) : (
            <PaymentTable
              rows={pembayaranRows}
              onUploadBukti={
                canPayPiutang
                  ? async (pembayaranId, payload) => {
                      await piutangApi.uploadBukti(pembayaranId, payload);
                      silentReload();
                    }
                  : undefined
              }
              onOpenKode={(kode) => {
                const h = hariList.find((x) => x.daftarKasbon.some((y) => y.kode === kode));
                if (h) openKasbonInList(h.id);
              }}
            />
          )}
        </div>
      </div>

      <EksporPdfKasbonModal
        open={pdfKasbonOpen}
        onClose={() => setPdfKasbonOpen(false)}
        pelanggan={{
          nama: pelanggan.nama,
          telepon: pelanggan.telepon,
          limitPiutang,
        }}
        totalSisa={totalSisa}
        hariList={hariList}
        pembayaran={pembayaranTerurut}
      />

      {/* Drawer bayar kasbon per item */}
      <PayItemModal
        open={Boolean(activeKasbon) && canPayPiutang}
        onClose={tutupBayar}
        kasbon={activeKasbon}
        loading={paying}
        onConfirm={async (selection: PaySelection, metode, bukti) => {
          let buktiPayload: Awaited<ReturnType<typeof encodeImageFromUrl>> | undefined;
          try {
            buktiPayload = bukti
              ? await encodeImageFromUrl(bukti.url, bukti.name)
              : undefined;
          } catch (err) {
            toast.error(
              err instanceof Error ? err.message : "Gagal memproses bukti pembayaran.",
            );
            return;
          }
          if (!daftarKasbonAktif) return;

          if (selection.mode === "NOMINAL") {
            const alokasi = alokasiNominal(
              daftarKasbonAktif.map((b) => {
                const raw = b.raw as PiutangKasbon;
                return { id: raw.id, sisa: b.sisa, tanggal: b.tanggal };
              }),
              selection.jumlah,
            );
            let buktiTerpakai = false;
            for (const bagian of alokasi) {
              const berhasil = await pay(
                pelangganId,
                {
                  mode: "PER_NOTA",
                  piutangId: bagian.id,
                  jumlah: bagian.jumlah,
                  metode,
                  ...(!buktiTerpakai && buktiPayload ? { bukti: buktiPayload } : {}),
                },
                { silent: true },
              );
              // Kalau gagal, drawer tetap terbuka supaya bisa dicoba lagi
              if (!berhasil) return;
              if (buktiPayload) buktiTerpakai = true;
            }
            const lunasSemua = selection.jumlah >= totalSisa && totalSisa > 0;
            toast.success(
              lunasSemua
                ? "Utang pelanggan berhasil dilunaskan"
                : "Pembayaran piutang berhasil dicatat",
            );
            silentReload();
            tutupBayar();
            return;
          }

          // Cek apakah seluruh item belum lunas di daftar ini dipilih ("Pilih semua").
          const semuaItemBelumLunasIds = daftarKasbonAktif.flatMap((b) =>
            rawItems(b.raw as PiutangKasbon)
              .filter((x) => !penandaLunas(x))
              .map((x) => String(x.id)),
          );
          const pilihSemua =
            semuaItemBelumLunasIds.length > 0 &&
            semuaItemBelumLunasIds.every((id) => selection.itemIds.includes(id));

          // Kalau "Pilih semua" mencakup seluruh sisa utang pelanggan,
          // kirim 1 request mode SEMUA agar jauh lebih cepat.
          const sisaGrup = daftarKasbonAktif.reduce((acc, b) => acc + b.sisa, 0);
          if (pilihSemua && sisaGrup >= totalSisa && totalSisa > 0) {
            const berhasil = await pay(
              pelangganId,
              {
                mode: "SEMUA",
                metode,
                ...(buktiPayload ? { bukti: buktiPayload } : {}),
              },
              { successMessage: "Utang pelanggan berhasil dilunaskan" },
            );
            if (!berhasil) return;
            tutupBayar();
            return;
          }

          // Backend PER_ITEM hanya menerima barang dari satu kasbon,
          // jadi barang yang dipilih dipisah per kasbon asalnya.
          let buktiTerpakai = false;
          for (const b of daftarKasbonAktif) {
            const raw = b.raw as PiutangKasbon;
            const ids = selection.itemIds.filter((id) =>
              rawItems(raw).some((x) => String(x.id) === id),
            );
            if (ids.length === 0) continue;
            const berhasil = await pay(
              pelangganId,
              {
                mode: "PER_ITEM",
                piutangId: raw.id,
                itemIds: ids,
                metode,
                ...(!buktiTerpakai && buktiPayload ? { bukti: buktiPayload } : {}),
              },
              { silent: true },
            );
            // Kalau gagal, drawer tetap terbuka supaya bisa dicoba lagi
            if (!berhasil) return;
            if (buktiPayload) buktiTerpakai = true;
          }
          toast.success(
            pilihSemua
              ? "Utang pelanggan berhasil dilunaskan"
              : "Pembayaran piutang berhasil dicatat",
          );
          silentReload();
          tutupBayar();
        }}
      />

      <AddKasbonForm
        open={openAdd && canCreatePiutang}
        onClose={() => setOpenAdd(false)}
        onSuccess={silentReload}
        defaultPelangganId={pelangganId}
      />
    </>
  );
}

/* ------------------- Detail kasbon (dropdown di bawah baris) ------------------- */

function KasbonDetailPanel({
  kasbon,
  daftarKasbon,
  pembayaran,
  paying,
  canPay,
  onBayar,
  onSimpan,
}: {
  /** Tampilan gabungan satu hari. */
  kasbon: KasbonView;
  /** Kasbon asli pada hari itu. */
  daftarKasbon: KasbonView[];
  pembayaran: Pembayaran[];
  paying: boolean;
  canPay: boolean;
  /** Dipanggil dengan semua kasbon yang belum lunas pada hari itu. */
  onBayar: (daftarKasbon: KasbonView[]) => void;
  /** Simpan perubahan barang (qty/harga) untuk satu kasbon; true jika berhasil. */
  onSimpan?: (kasbonId: string, items: PerubahanItem[]) => Promise<boolean>;
}) {
  const adaSisa = daftarKasbon.some((x) => x.sisa > 0);

  // Kasbon yang masih boleh diedit: belum ada pembayaran, belum lunas,
  // dan bukan berasal dari transaksi kasir (kasbon manual tetap bisa diedit).
  const bisaEdit = daftarKasbon.filter((b) => {
    const raw = b.raw as Loose;
    return (
      b.dibayar === 0 &&
      b.sisa > 0 &&
      (!raw.transaksiId || raw.manual === true) &&
      raw.status === "BELUM_LUNAS"
    );
  });

  /* ----- Edit inline: nama, qty, dan harga diubah langsung di tabel ----- */
  type DraftItem = {
    kasbonId: string;
    itemId: string;
    nama: string;
    qty: string;
    harga: number;
    namaAwal: string;
    qtyAwal: string;
    hargaAwal: number;
  };
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [galat, setGalat] = useState("");
  const [draft, setDraft] = useState<Record<string, DraftItem>>({});

  const idBisaEdit = new Set(bisaEdit.map((b) => b.id));
  const kasbonAsalOf = (key: string) => daftarKasbon.find((b) => key.startsWith(`${b.id}-`));
  const idItemOf = (it: { key: string }) => String((it as unknown as Loose).id ?? it.key);
  const kunci = (kasbonId: string, itemId: string) => `${kasbonId}:${itemId}`;
  const angkaQty = (v: string) => Number(v.replace(",", "."));

  const mulaiEdit = () => {
    const awal: Record<string, DraftItem> = {};
    kasbon.pengambilan.forEach((g) => {
      const asal = kasbonAsalOf(g.key);
      if (!asal || !idBisaEdit.has(asal.id)) return;
      g.items.forEach((it) => {
        const itemId = idItemOf(it);
        awal[kunci(asal.id, itemId)] = {
          kasbonId: asal.id,
          itemId,
          nama: it.nama,
          qty: String(it.qty),
          harga: it.harga,
          namaAwal: it.nama,
          qtyAwal: String(it.qty),
          hargaAwal: it.harga,
        };
      });
    });
    setDraft(awal);
    setGalat("");
    setEditing(true);
  };

  const batalEdit = () => {
    if (saving) return;
    setEditing(false);
    setDraft({});
    setGalat("");
  };

  const ubah = (k: string, patch: Partial<Pick<DraftItem, "nama" | "qty" | "harga">>) =>
    setDraft((d) => ({ ...d, [k]: { ...d[k], ...patch } }));

  const simpan = async () => {
    if (!onSimpan || saving) return;

    // Kelompokkan barang yang berubah per kasbon asalnya
    const perKasbon = new Map<string, PerubahanItem[]>();
    for (const d of Object.values(draft)) {
      const qty = angkaQty(d.qty);
      if (!d.nama.trim()) {
        setGalat("Nama barang tidak boleh kosong.");
        return;
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        setGalat("Qty harus lebih dari 0.");
        return;
      }
      if (d.harga <= 0) {
        setGalat("Harga harus lebih dari 0.");
        return;
      }
      if (d.nama === d.namaAwal && d.qty === d.qtyAwal && d.harga === d.hargaAwal) continue;
      perKasbon.set(d.kasbonId, [
        ...(perKasbon.get(d.kasbonId) ?? []),
        { id: d.itemId, nama: d.nama.trim(), qty, harga: d.harga },
      ]);
    }

    if (perKasbon.size === 0) {
      batalEdit();
      return;
    }

    setSaving(true);
    setGalat("");
    for (const [kasbonId, items] of perKasbon) {
      const ok = await onSimpan(kasbonId, items);
      if (!ok) {
        // Gagal: tetap di mode edit supaya bisa dicoba lagi
        setSaving(false);
        return;
      }
    }
    setSaving(false);
    setEditing(false);
    setDraft({});
  };

  return (
    // [&_th]:!static: header kolom tabel di dalam dropdown tidak boleh sticky
    // (hanya header tabel utama yang menempel di atas area scroll).
    <div className="space-y-5 sm:space-y-6 [&_th]:!static">
      {/* Barang per pengambilan */}
      <section aria-label="Barang kasbon" className="space-y-4">
        <h3 className="text-center text-xs font-bold uppercase tracking-wide text-app-text">Kasbon</h3>
        {kasbon.pengambilan.length === 0 ? (
          <p className="text-sm text-app-muted">Tidak ada data barang.</p>
        ) : (
          kasbon.pengambilan.map((g) => {
            // Kasbon asal pengambilan ini (key digabung "<idKasbon>-<key>" di groupByDay)
            const kasbonAsal = daftarKasbon.find((b) => g.key.startsWith(`${b.id}-`));
            const kasbonLunas = kasbonAsal ? kasbonAsal.sisa <= 0 : false;
            const mentah = kasbonAsal ? rawItems(kasbonAsal.raw as PiutangKasbon) : [];

            // Jumlah per pengambilan ikut berubah saat qty/harga diedit
            const totalGroup = g.items.reduce((a, it) => {
              const d = editing && kasbonAsal ? draft[kunci(kasbonAsal.id, idItemOf(it))] : undefined;
              if (!d) return a + it.subtotal;
              const q = angkaQty(d.qty);
              return a + Math.round((Number.isFinite(q) ? q : 0) * d.harga);
            }, 0);

            return (
              <div
                key={g.key}
                className="space-y-3 rounded-xl border border-app-border bg-app-surface p-3 sm:p-4"
              >
                {/* HP: 3 kolom, label kecil di atas nilai. sm ke atas: sejajar. */}
                <dl className="grid grid-cols-3 gap-x-3 border-b border-app-border pb-2.5 text-xs sm:flex sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-1 sm:text-sm">
                  <div className="min-w-0 sm:flex sm:items-baseline sm:gap-1.5">
                    <dt className="text-[11px] text-app-muted sm:text-xs">Jam</dt>
                    <dd className="truncate font-semibold text-app-text">{jam(g.tanggal)} WIB</dd>
                  </div>
                  <div className="min-w-0 sm:flex sm:items-baseline sm:gap-1.5">
                    <dt className="text-[11px] text-app-muted sm:text-xs">Diambil oleh</dt>
                    <dd className="truncate font-semibold text-app-text">{g.diambilOleh}</dd>
                  </div>
                  <div className="min-w-0 sm:flex sm:items-baseline sm:gap-1.5">
                    <dt className="text-[11px] text-app-muted sm:text-xs">Kasir</dt>
                    <dd className="truncate font-medium text-app-text/90">{g.kasir}</dd>
                  </div>
                </dl>

                {/* Kolom angka diberi lebar konsisten agar mudah dibaca & sejajar antar pengambilan */}
                <div className="overflow-x-auto text-xs sm:text-sm [&_td:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:first-child]:pl-0 [&_th:last-child]:pr-0">
                  <Table
                    density="compact"
                    stickyHeader={false}
                    className={editing ? "min-w-[40rem]" : "w-full"}
                  >
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Nama Barang</TableHead>
                        <TableHead align="right" className="w-16 sm:w-24">Qty</TableHead>
                        <TableHead align="right" className="w-24 sm:w-28">Harga</TableHead>
                        <TableHead align="right" className="w-24 sm:w-32">Jumlah</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {g.items.map((it) => {
                        // Lunas kalau seluruh kasbonnya lunas, atau barangnya sendiri bertanda lunas
                        // (dicek di data tampilan dan di data mentah dengan id yang sama).
                        const idItem = String((it as unknown as Loose).id ?? it.key);
                        const itemMentah = mentah.find((r) => String(r.id) === idItem);
                        const lunas =
                          kasbonLunas ||
                          penandaLunas(it) ||
                          (itemMentah ? penandaLunas(itemMentah) : false);
                        const coret = lunas ? "text-app-muted line-through" : "";

                        // Draft hanya ada untuk barang pada kasbon yang boleh diedit
                        const kd = kasbonAsal && editing ? draft[kunci(kasbonAsal.id, idItem)] : undefined;
                        const qtyLive = kd ? angkaQty(kd.qty) : it.qty;
                        const subtotalLive = kd
                          ? Math.round((Number.isFinite(qtyLive) ? qtyLive : 0) * kd.harga)
                          : it.subtotal;
                        const kdKey = kasbonAsal ? kunci(kasbonAsal.id, idItem) : "";

                        return (
                          <TableRow
                            key={it.key}
                            className={`hover:bg-transparent ${lunas ? "opacity-60" : ""}`}
                          >
                            <TableCell
                              className={`${kd ? "align-middle" : "align-top"} [overflow-wrap:anywhere] ${coret}`}
                            >
                              {kd ? (
                                <div className="min-w-[10rem]">
                                  <Input
                                    inputSize="sm"
                                    variant="underline"
                                    type="text"
                                    aria-label={`Nama barang ${it.nama}`}
                                    placeholder="Nama barang"
                                    value={kd.nama}
                                    disabled={saving}
                                    invalid={!kd.nama.trim()}
                                    onChange={(e) => ubah(kdKey, { nama: e.target.value })}
                                  />
                                </div>
                              ) : (
                                it.nama
                              )}
                            </TableCell>
                            <TableCell align="right" className={`${kd ? "align-middle" : "align-top"} ${NUM} ${coret}`}>
                              {kd ? (
                                <div className="ml-auto flex items-center justify-end gap-1.5">
                                  <div className="w-20">
                                    <Input
                                      inputSize="sm"
                                    variant="underline"
                                      type="text"
                                      inputMode="decimal"
                                      aria-label={`Qty ${it.nama}`}
                                      className="text-right"
                                      value={kd.qty}
                                      disabled={saving}
                                      invalid={!Number.isFinite(angkaQty(kd.qty)) || angkaQty(kd.qty) <= 0}
                                      onChange={(e) => ubah(kdKey, { qty: e.target.value })}
                                    />
                                  </div>
                                  <span className="text-app-muted">{it.satuan}</span>
                                </div>
                              ) : (
                                <>
                                  {it.qty} {it.satuan}
                                </>
                              )}
                            </TableCell>
                            <TableCell align="right" className={`${kd ? "align-middle" : "align-top"} ${NUM} ${coret}`}>
                              {kd ? (
                                <div className="ml-auto w-36">
                                  <RupiahInput
                                    inputSize="sm"
                                    variant="underline"
                                    aria-label={`Harga ${it.nama}`}
                                    className="text-right"
                                    value={kd.harga}
                                    disabled={saving}
                                    invalid={kd.harga <= 0}
                                    onValueChange={(v) => ubah(kdKey, { harga: v })}
                                  />
                                </div>
                              ) : (
                                formatRupiah(it.harga)
                              )}
                            </TableCell>
                            <TableCell
                              align="right"
                              className={`${kd ? "align-middle" : "align-top"} ${NUM} ${coret}`}
                            >
                              {formatRupiah(subtotalLive)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                    <tfoot className="border-t border-app-border">
                      <TableRow className="hover:bg-transparent">
                        {/* Semua ukuran layar: 4 kolom tampil */}
                        <TableCell colSpan={4}>
                          <div className="flex items-center justify-end gap-6 font-semibold">
                            <span>Jumlah</span>
                            <span className={NUM}>{formatRupiah(totalGroup)}</span>
                          </div>
                        </TableCell>
                      </TableRow>
                    </tfoot>
                  </Table>
                </div>
              </div>
            );
          })
        )}

        {kasbon.pengambilan.length > 0 && (
          <dl className="ml-auto w-full max-w-xs space-y-1 border-t border-app-border pt-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-app-muted">Total</dt>
              <dd className="font-semibold tabular-nums">{formatRupiah(kasbon.total)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-app-muted">Dibayar</dt>
              <dd className="tabular-nums">{formatRupiah(kasbon.dibayar)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-app-muted">Sisa</dt>
              <dd
                className={`font-semibold tabular-nums ${kasbon.sisa > 0 ? "text-danger" : "text-app-muted"}`}
              >
                {formatRupiah(kasbon.sisa)}
              </dd>
            </div>
          </dl>
        )}

        {/* Edit inline: ubah qty/harga langsung di tabel, lalu Simpan.
            HP: berbagi lebar rata. sm ke atas: rata kanan. */}
        {editing && (
          <p className="text-xs text-app-muted">
            Ubah nama, qty, atau harga langsung di tabel, lalu tekan Simpan.
          </p>
        )}
        {galat && <Alert tone="danger">{galat}</Alert>}

        <div className="flex items-center gap-1 [&>*]:flex-1 sm:flex-wrap sm:justify-end sm:[&>*]:flex-none">
          {editing ? (
            <>
              <Button
                size="sm"
                variant="ghost"
                className="!h-8 !rounded-lg !px-3 text-xs font-medium"
                disabled={saving}
                onClick={batalEdit}
              >
                Batal
              </Button>
              <Button
                size="sm"
                variant="primary"
                className="!h-8 !rounded-lg !px-4 text-xs font-medium"
                loading={saving}
                onClick={() => void simpan()}
              >
                Simpan
              </Button>
            </>
          ) : (
            <>
              {/* Hanya muncul kalau ada kasbon hari ini yang masih boleh diedit */}
              {onSimpan && bisaEdit.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="!h-8 !rounded-lg !px-3 text-xs font-medium text-app-muted hover:text-app-text"
                  onClick={mulaiEdit}
                >
                  Edit Kasbon
                </Button>
              )}

              {/* Satu tombol untuk semua kasbon belum lunas pada hari ini */}
              {adaSisa && canPay && (
                <Button
                  size="sm"
                  variant="primary"
                  className="!h-8 !rounded-lg !px-4 text-xs font-medium"
                  disabled={paying}
                  onClick={() => onBayar(daftarKasbon.filter((x) => x.sisa > 0))}
                >
                  Bayar
                </Button>
              )}
            </>
          )}
        </div>
      </section>

      {/* Pembayaran untuk kasbon ini */}
      <section aria-label="Pembayaran kasbon" className="space-y-2">
        <h3 className="text-center text-xs font-medium uppercase tracking-wide text-app-muted">Pembayaran</h3>
        {pembayaran.length === 0 ? (
          <p className="text-sm text-app-muted">Belum ada pembayaran.</p>
        ) : (
          <>
            {/* HP: kartu */}
            <ul className="space-y-2 sm:hidden">
              {pembayaran.map((p) => {
                const x = p as unknown as Loose;
                const buktiUrl = buktiOf(x);
                const kembalian = angkaOpsional(x, ["kembalian", "kembali"]);
                const diterima = angkaOpsional(x, ["uangDiterima", "diterima", "jumlahDiterima"]);
                return (
                  <li key={p.nomorPembayaran} className="rounded-lg border border-app-border p-3 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {hari(p.tanggal ?? null)}, {tgl(p.tanggal ?? null)}
                        </p>
                        <p className="text-xs text-app-muted">
                          {jam(p.tanggal ?? null)} WIB · {p.metode} · {kasirBayarOf(x)}
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums">{formatRupiah(p.jumlah)}</span>
                    </div>
                    <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <dt className="text-app-muted">Uang yang diterima</dt>
                        <dd className="tabular-nums">{rupiahAtauStrip(diterima)}</dd>
                      </div>
                      <div>
                        <dt className="text-app-muted">Kembalian</dt>
                        <dd className="tabular-nums">{rupiahAtauStrip(kembalian)}</dd>
                      </div>
                    </dl>
                    {(isQris(p.metode) || buktiUrl) && (
                      <div className="mt-2">
                        <BuktiPembayaran url={buktiUrl} metode={p.metode} size="md" />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {/* Tablet & desktop: tabel */}
            <div className="hidden sm:block">
              <Table density="compact" stickyHeader={false} className="min-w-[640px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Hari/Tanggal Jam</TableHead>
                    <TableHead>Metode Pembayaran</TableHead>
                    <TableHead>Kasir</TableHead>
                    <TableHead align="right">Nominal</TableHead>
                    <TableHead align="right">Uang yang diterima</TableHead>
                    <TableHead align="right">Kembalian</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pembayaran.map((p) => {
                    const x = p as unknown as Loose;
                    const buktiUrl = buktiOf(x);
                    const kembalian = angkaOpsional(x, ["kembalian", "kembali"]);
                    const diterima = angkaOpsional(x, ["uangDiterima", "diterima", "jumlahDiterima"]);
                    return (
                      <TableRow key={p.nomorPembayaran} className="hover:bg-transparent">
                        <TableCell className="align-top">
                          {hari(p.tanggal ?? null)}, {tgl(p.tanggal ?? null)}
                          <p className="text-xs text-app-muted">{jam(p.tanggal ?? null)} WIB</p>
                        </TableCell>
                        <TableCell className="align-top">
                          {p.metode}
                          {(isQris(p.metode) || buktiUrl) && (
                            <div className="mt-1">
                              <BuktiPembayaran url={buktiUrl} metode={p.metode} size="md" />
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="align-top">{kasirBayarOf(x)}</TableCell>
                        <TableCell align="right" className={`align-top font-semibold ${NUM}`}>
                          {formatRupiah(p.jumlah)}
                        </TableCell>
                        <TableCell align="right" className={`align-top ${NUM}`}>
                          {rupiahAtauStrip(diterima)}
                        </TableCell>
                        <TableCell align="right" className={`align-top ${NUM}`}>
                          {rupiahAtauStrip(kembalian)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}