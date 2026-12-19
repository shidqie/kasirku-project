import { useCallback, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowUpDown, ChevronDown, FileDown, Wallet } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import { Badge, Button } from "@/components/ui";
import { AddButton } from "@/components/ui/AppButtons";
import { Tooltip } from "@/components/ui/Tooltip";
import { Empty } from "@/components/ui/Empty";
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
import { PayItemModal } from "../components/PayItemModal";
import { PiutangHeaderMenu } from "../components/PiutangHeaderMenu";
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
  type BonView,
  type ItemView,
  type Pembayaran,
  type PengambilanView,
} from "../components/KasbonDetailDrawer";
import type { PiutangBon } from "../types";

/* ------------------------------------------------------------------ */
/* Adapter data: sesuaikan nama field di sini jika berbeda di types.ts */
/* ------------------------------------------------------------------ */
type Loose = Record<string, unknown>;

const str = (v: unknown, fallback = "-") =>
  v === undefined || v === null || v === "" ? fallback : String(v);

/** Ambil nilai bertingkat, mis. get(o, "produk.nama"). */
const get = (o: unknown, path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>((acc, k) => (acc && typeof acc === "object" ? (acc as Loose)[k] : undefined), o);

/** Ambil nilai pertama yang terisi dari beberapa kemungkinan nama field. */
const pick = (o: unknown, paths: string[]): unknown => {
  for (const p of paths) {
    const v = get(o, p);
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
};

/** Nama bisa berupa string atau objek ({ nama } / { name }). */
const nameOf = (v: unknown, fallback = "-"): string => {
  if (v === undefined || v === null || v === "") return fallback;
  if (typeof v === "object") {
    const n = (v as Loose).nama ?? (v as Loose).name ?? (v as Loose).username;
    return n ? String(n) : fallback;
  }
  return String(v);
};

const KASIR_PATHS = [
  "kasir",
  "namaKasir",
  "nama_kasir",
  "kasir.nama",
  "dibuatOleh",
  "createdBy",
  "user",
  "namaUser",
];
const PENGAMBIL_PATHS = [
  "diambilOleh",
  "pengambil",
  "namaPengambil",
  "nama_pengambil",
  "diambil_oleh",
  "penerima",
  "namaPenerima",
];
const kasirOf = (o: unknown, fallback = "-") => nameOf(pick(o, KASIR_PATHS), fallback);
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
const pengambilOf = (o: unknown, fallback = "-") => nameOf(pick(o, PENGAMBIL_PATHS), fallback);

const ITEM_LIST_PATHS = ["items", "details", "detail", "barang", "produk", "itemBon"];
const itemsOf = (o: unknown): Loose[] => {
  const v = pick(o, ITEM_LIST_PATHS);
  return Array.isArray(v) ? (v as Loose[]) : [];
};

/** Barang mentah dari satu bon asli (hanya id yang dibutuhkan untuk aksi bayar). */
type RawItem = { id: string };
const rawItems = (b: PiutangBon): RawItem[] =>
  (b as unknown as { items?: RawItem[] }).items ?? [];

function mapItem(it: Loose, i: number): ItemView {
  const qty = Number(pick(it, ["qty", "jumlah", "kuantitas", "quantity"]) ?? 1);
  const harga = Number(
    pick(it, ["harga", "hargaSatuan", "harga_satuan", "hargaJual", "price", "produk.harga"]) ?? 0,
  );
  return {
    key: String(it.id ?? i),
    nama: nameOf(
      pick(it, [
        "nama",
        "namaProduk",
        "namaBarang",
        "namaItem",
        "nama_produk",
        "nama_barang",
        "produk.nama",
        "barang.nama",
        "product.name",
        "produk",
        "barang",
        "name",
        "deskripsi",
        "keterangan",
      ]),
    ),
    qty,
    satuan: nameOf(pick(it, ["satuan", "unit", "produk.satuan"]), "pcs"),
    harga,
    subtotal: Number(pick(it, ["subtotal", "subTotal", "sub_total", "total"]) ?? qty * harga),
  };
}

function toBonView(b: PiutangBon, namaPelanggan: string): BonView {
  const x = b as unknown as Loose;
  const tanggalBon = (x.tanggal ?? x.createdAt ?? null) as string | null;
  const pengambilBon = pengambilOf(x);
  const kasirBon = kasirOf(x);

  let pengambilan: PengambilanView[] = [];

  const grupList = pick(x, ["pengambilan", "pengambilanBon"]);

  if (Array.isArray(grupList) && grupList.length > 0) {
    // Bentuk 1: bon.pengambilan = [{ tanggal, diambilOleh, kasir, items }]
    pengambilan = (grupList as Loose[]).map((g, gi) => ({
      key: String(g.id ?? gi),
      ke: Number(g.ke ?? g.urutan ?? gi + 1),
      tanggal: (g.tanggal ?? g.createdAt ?? tanggalBon) as string | null,
      diambilOleh: pengambilOf(g, pengambilBon),
      kasir: kasirOf(g, kasirBon),
      items: itemsOf(g).map(mapItem),
    }));
  } else {
    // Bentuk 2: bon.items[] dengan penanda pengambilanKe
    const groups = new Map<number, Loose[]>();
    itemsOf(x).forEach((it) => {
      const ke = Number(it.pengambilanKe ?? it.ke ?? 1);
      groups.set(ke, [...(groups.get(ke) ?? []), it]);
    });
    pengambilan = [...groups.entries()]
      .sort((a, c) => a[0] - c[0])
      .map(([ke, list]) => {
        const f = list[0] ?? {};
        return {
          key: String(ke),
          ke,
          tanggal: (f.tanggal ?? f.createdAt ?? tanggalBon) as string | null,
          diambilOleh: pengambilOf(f, pengambilBon),
          kasir: kasirOf(f, kasirBon),
          items: list.map(mapItem),
        };
      });
  }

  const total = Number(x.total ?? 0);
  const sisa = Number(x.sisa ?? 0);
  return {
    raw: b,
    id: String(b.id),
    kode: str(x.kodeBon, String(b.id)),
    tanggal: tanggalBon,
    pelanggan: namaPelanggan,
    total,
    sisa,
    dibayar: total - sisa,
    pengambilan,
    itemCount: pengambilan.reduce((a, g) => a + g.items.length, 0),
  };
}

/* ------------------- 1 bon = 1 hari (penggabungan per tanggal) ------------------- */
type HariBon = {
  /** Kunci hari (yyyy-mm-dd, WIB); dipakai sebagai id baris dan parameter ?bon=. */
  id: string;
  /** Tampilan gabungan: total, sisa, dan seluruh pengambilan hari itu. */
  view: BonView;
  /** Bon asli pada hari itu (dibutuhkan untuk aksi bayar per bon). */
  bons: BonView[];
};

const dayKey = (iso: string | null, fallback: string) =>
  iso
    ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" })
    : `tanpa-tanggal-${fallback}`;

function groupByDay(list: BonView[]): HariBon[] {
  const map = new Map<string, BonView[]>();
  list.forEach((b) => {
    const k = dayKey(b.tanggal, b.id);
    map.set(k, [...(map.get(k) ?? []), b]);
  });

  const time = (b: BonView) => (b.tanggal ? new Date(b.tanggal).getTime() : 0);

  return [...map.entries()].map(([id, group]) => {
    // Urut dari yang paling awal, supaya "Pengambilan ke-N" berurutan sepanjang hari
    const bons = [...group].sort((a, c) => time(a) - time(c));
    const first = bons[0];

    const pengambilan = bons
      .flatMap((b) => b.pengambilan.map((g) => ({ ...g, key: `${b.id}-${g.key}` })))
      .sort(
        (a, c) =>
          (a.tanggal ? new Date(a.tanggal).getTime() : 0) -
          (c.tanggal ? new Date(c.tanggal).getTime() : 0),
      )
      .map((g, i) => ({ ...g, ke: i + 1 }));

    const total = bons.reduce((a, b) => a + b.total, 0);
    const sisa = bons.reduce((a, b) => a + b.sisa, 0);

    return {
      id,
      bons,
      view: {
        ...first,
        total,
        sisa,
        dibayar: total - sisa,
        pengambilan,
        itemCount: bons.reduce((a, b) => a + b.itemCount, 0),
      },
    };
  });
}

const NUM = "whitespace-nowrap tabular-nums";

/* Ringkasan dirapatkan lewat halaman ini (pakai ! supaya menang atas sm:p-6 / sm:text-3xl
   bawaan Stat, jadi tetap rapat walau Stat.tsx belum punya prop `compact`). */
const STAT_COMPACT = "!p-3 sm:!gap-0.5 sm:!px-4 sm:!py-2.5";
const STAT_VALUE_COMPACT = "sm:!text-xl";
const getHariId = (h: HariBon) => h.id;

/** Waktu baris (ms) untuk pengurutan; baris tanpa tanggal dianggap 0. */
const waktuHari = (h: HariBon) => (h.view.tanggal ? new Date(h.view.tanggal).getTime() : 0);

/* ------------------------------ Tab ------------------------------- */
type TabKey = "bon" | "pembayaran";

const TABS: { key: TabKey; label: string }[] = [
  { key: "bon", label: "Daftar Kasbon" },
  { key: "pembayaran", label: "Riwayat Pembayaran Kasbon" },
];

/* ------------------------------ Halaman ---------------------------- */
type DetailHook = ReturnType<typeof usePiutangDetail>;
type DetailData = NonNullable<DetailHook["data"]>;

export function PiutangDetailPage() {
  const { pelangganId } = useParams();
  const navigate = useNavigate();
  const { data, reload } = usePiutangDetail(pelangganId);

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
        <Empty title="Data piutang pelanggan tidak ditemukan" />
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

  // Bon belum lunas pada hari yang dibuka; dibayar lewat satu tombol "Bayar"
  const [activeBons, setActiveBons] = useState<BonView[] | null>(null);
  const [openSemua, setOpenSemua] = useState(false);
  const [openAdd, setOpenAdd] = useState(false);
  const [filterValues, setFilterValues] = useState<FilterValues>({});
  const [query, setQuery] = useState("");
  const [pdfLoading, setPdfLoading] = useState(false);

  const tab: TabKey = searchParams.get("tab") === "pembayaran" ? "pembayaran" : "bon";
  const bonParam = searchParams.get("bon");

  const update = (fn: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(searchParams);
    fn(next);
    setSearchParams(next);
  };
  const setTab = (key: TabKey) =>
    update((p) => {
      p.delete("bon");
      if (key === "bon") p.delete("tab");
      else p.set("tab", key);
    });
  // Detail bon dibuka sebagai dropdown di bawah barisnya (satu bon terbuka sekaligus).
  // Disimpan di parameter ?bon= supaya bisa di-link.
  const toggleDetail = (id: string) =>
    update((p) => {
      if (p.get("bon") === id) p.delete("bon");
      else p.set("bon", id);
    });
  // Dari tab Riwayat Pembayaran: pindah ke Daftar Kasbon dan buka bon-nya
  const openBonInList = (id: string) => {
    // pastikan bon yang dituju tidak tersaring
    setFilterValues({});
    setQuery("");
    update((p) => {
      p.delete("tab");
      p.set("bon", id);
    });
  };

  const bonList = useMemo(
    () => (data.bon ?? []).map((b) => toBonView(b, data.pelanggan.nama ?? "")),
    [data],
  );

  // 1 bon = 1 hari: bon pada tanggal yang sama digabung jadi satu baris
  const hariList = useMemo(() => groupByDay(bonList), [bonList]);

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
        h.bons.some((b) => b.kode.toLowerCase().includes(q)) ||
        `${hari(h.view.tanggal)} ${tgl(h.view.tanggal)}`.toLowerCase().includes(q)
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

  // Satu bon gabungan untuk modal bayar: semua barang dari bon aktif hari itu.
  // Kalau hanya ada satu bon, dipakai apa adanya.
  const activeBon = useMemo<PiutangBon | null>(() => {
    if (!activeBons || activeBons.length === 0) return null;
    const raws = activeBons.map((b) => b.raw as PiutangBon);
    if (raws.length === 1) return raws[0];
    const angka = (r: PiutangBon, k: "total" | "sisa") =>
      Number((r as unknown as Loose)[k] ?? 0);
    return {
      ...raws[0],
      items: raws.flatMap(rawItems),
      total: raws.reduce((a, r) => a + angka(r, "total"), 0),
      sisa: raws.reduce((a, r) => a + angka(r, "sisa"), 0),
    } as unknown as PiutangBon;
  }, [activeBons]);

  const { pelanggan, totalSisa } = data;
  const limitPiutang = pelanggan.limitPiutang ?? 0;

  /* ----- Daftar Kasbon: filter + kolom (pola sama dengan halaman Piutang) ----- */
  const bonFilters: FilterConfig[] = [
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
  const bonColumns: DataTableColumn<HariBon>[] = [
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
          {h.bons.length === 1 && (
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
            bonParam === h.id ? "rotate-180" : ""
          }`}
        />
      ),
    },
  ];

  const bayarSemua = () => {
    if (paying) return;
    if (totalSisa <= 0) {
      toast.info("Tidak ada sisa piutang untuk dibayar.");
      return;
    }
    // Buka drawer bayar dulu, jangan langsung melunasi
    setOpenSemua(true);
  };

  const tutupBayar = () => {
    setActiveBons(null);
    setOpenSemua(false);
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
    ...(canPayPiutang
      ? [
          {
            label:
              totalSisa > 0
                ? `Bayar semua (${formatRupiah(totalSisa)})`
                : "Bayar Semua Bon",
            icon: <Wallet className="h-4 w-4" />,
            onClick: bayarSemua,
          },
        ]
      : []),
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
        {/* Baris atas: tombol kembali + aksi, sama seperti profil pelanggan */}
        <div className="flex shrink-0 items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="sm"
            aria-label="Kembali ke daftar piutang"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
            className="-ml-3 shrink-0"
            onClick={() => navigate("/piutang")}
          >
            Piutang
          </Button>
          <div className="flex shrink-0 items-center gap-2">
            <PiutangHeaderMenu items={headerMenuItems} />
            {canCreatePiutang && (
              <Tooltip content="Tambah Kasbon" side="bottom" align="end" hideFrom="md">
                <AddButton variant="primary" onClick={() => setOpenAdd(true)} className="shrink-0">
                  Tambah kasbon
                </AddButton>
              </Tooltip>
            )}
          </div>
        </div>

        <header className="min-w-0 shrink-0">
          <h1
            title={pelanggan.nama}
            className="truncate text-lg font-semibold leading-tight tracking-tight sm:text-xl lg:text-2xl"
          >
            {pelanggan.nama}
          </h1>
          {pelanggan.telepon && (
            <p className="truncate text-xs text-app-muted sm:text-sm">{pelanggan.telepon}</p>
          )}
        </header>

        {/* Ringkasan: disembunyikan di layar pendek (HP landscape) supaya tabel tidak terjepit */}
        <section aria-label="Ringkasan kasbon" className="shrink-0 [@media(max-height:520px)]:hidden">
          <StatGroup cols={2}>
            <Stat
              compact
              label="Total Piutang"
              value={formatRupiah(totalSisa)}
              className={STAT_COMPACT}
              valueClassName={STAT_VALUE_COMPACT}
            />
            <Stat
              compact
              label="Limit Piutang"
              value={formatRupiah(limitPiutang)}
              className={STAT_COMPACT}
              valueClassName={STAT_VALUE_COMPACT}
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
          {tab === "bon" ? (
            <DataTable
              columns={bonColumns}
              scrollInside
              data={hariTersaring}
              getRowId={getHariId}
              onRowClick={(h) => toggleDetail(h.id)}
              expandedRowId={bonParam}
              renderExpanded={(h) => (
                // pb-6 di HP: isi paling bawah tidak menempel ke footer pagination
                <div className="pb-6 pt-1 sm:pb-1">
                  <BonDetailPanel
                    bon={h.view}
                    bons={h.bons}
                    pembayaran={pembayaranTerurut.filter((p) =>
                      h.bons.some((x) => x.kode === p.kodeBon),
                    )}
                    paying={paying}
                    canPay={canPayPiutang}
                    onBayar={(list) => {
                      if (canPayPiutang) setActiveBons(list);
                    }}
                    onEdit={() => toast.info("Edit bon segera hadir.")}
                  />
                </div>
              )}
              search={query}
              onSearchChange={setQuery}
              searchPlaceholder="Cari nomor kasbon atau tanggal..."
              filters={bonFilters}
              filterValues={filterValues}
              onFilterChange={setFilterValues}
              noun="kasbon"
              emptyTitle={hariList.length === 0 ? "Belum ada bon" : "Kasbon tidak ditemukan"}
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
                const h = hariList.find((x) => x.bons.some((y) => y.kode === kode));
                if (h) openBonInList(h.id);
              }}
            />
          )}
        </div>
      </div>

      {/* Drawer bayar: per item (activeBon) atau lunasi semua (openSemua) */}
      <PayItemModal
        open={(Boolean(activeBon) || openSemua) && canPayPiutang}
        onClose={tutupBayar}
        bon={activeBon}
        semua={openSemua ? { nama: pelanggan.nama, total: totalSisa } : null}
        loading={paying}
        onConfirm={async (itemIds, metode, bukti) => {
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

          if (openSemua) {
            const berhasil = await pay(pelangganId, {
              mode: "SEMUA",
              metode,
              ...(buktiPayload ? { bukti: buktiPayload } : {}),
            });
            if (berhasil) tutupBayar();
            return;
          }
          if (!activeBons) return;

          // Backend PER_ITEM hanya menerima barang dari satu bon,
          // jadi barang yang dipilih dipisah per bon asalnya.
          for (const [i, b] of activeBons.entries()) {
            const raw = b.raw as PiutangBon;
            const ids = itemIds.filter((id) => rawItems(raw).some((x) => x.id === id));
            if (ids.length === 0) continue;
            const berhasil = await pay(pelangganId, {
              mode: "PER_ITEM",
              piutangId: raw.id,
              itemIds: ids,
              metode,
              // Bukti dilampirkan sekali pada pembayaran pertama.
              ...(i === 0 && buktiPayload ? { bukti: buktiPayload } : {}),
            });
            // Kalau gagal, drawer tetap terbuka supaya bisa dicoba lagi
            if (!berhasil) return;
          }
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

function BonDetailPanel({
  bon,
  bons,
  pembayaran,
  paying,
  canPay,
  onBayar,
  onEdit,
}: {
  /** Tampilan gabungan satu hari. */
  bon: BonView;
  /** Bon asli pada hari itu. */
  bons: BonView[];
  pembayaran: Pembayaran[];
  paying: boolean;
  canPay: boolean;
  /** Dipanggil dengan semua bon yang belum lunas pada hari itu. */
  onBayar: (bons: BonView[]) => void;
  onEdit: () => void;
}) {
  const adaSisa = bons.some((x) => x.sisa > 0);

  return (
    // [&_th]:!static: header kolom tabel di dalam dropdown tidak boleh sticky
    // (hanya header tabel utama yang menempel di atas area scroll).
    <div className="space-y-5 sm:space-y-6 [&_th]:!static">
      {/* Barang per pengambilan */}
      <section aria-label="Barang kasbon" className="space-y-4">
        <h3 className="text-center text-xs font-medium uppercase tracking-wide text-app-muted">Kasbon</h3>
        {bon.pengambilan.length === 0 ? (
          <p className="text-sm text-app-muted">Tidak ada data barang.</p>
        ) : (
          bon.pengambilan.map((g) => {
            const totalGroup = g.items.reduce((a, it) => a + it.subtotal, 0);
            return (
              <div key={g.key} className="space-y-2">
                {/* HP: 3 kolom, label kecil di atas nilai. sm ke atas: sejajar. */}
                <dl className="grid grid-cols-3 gap-x-3 text-sm sm:flex sm:flex-wrap sm:gap-x-6 sm:gap-y-1">
                  <div className="min-w-0 sm:flex sm:gap-1.5">
                    <dt className="text-xs text-app-muted sm:text-sm">Jam</dt>
                    <dd className="truncate font-medium">{jam(g.tanggal)} WIB</dd>
                  </div>
                  <div className="min-w-0 sm:flex sm:gap-1.5">
                    <dt className="text-xs text-app-muted sm:text-sm">Diambil oleh</dt>
                    <dd className="truncate font-medium">{g.diambilOleh}</dd>
                  </div>
                  <div className="min-w-0 sm:flex sm:gap-1.5">
                    <dt className="text-xs text-app-muted sm:text-sm">Kasir</dt>
                    <dd className="truncate font-medium">{g.kasir}</dd>
                  </div>
                </dl>

                {/* Kolom pertama & terakhir dirapatkan ke tepi supaya sejajar dengan teks di atasnya */}
                <div className="text-xs sm:text-sm [&_td:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:first-child]:pl-0 [&_th:last-child]:pr-0">
                  <Table density="compact" stickyHeader={false}>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Nama Barang</TableHead>
                        <TableHead align="right">Qty</TableHead>
                        <TableHead align="right">Harga</TableHead>
                        <TableHead align="right">Jumlah</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {g.items.map((it) => (
                        <TableRow key={it.key} className="hover:bg-transparent">
                          <TableCell className="align-top [overflow-wrap:anywhere]">
                            {it.nama}
                          </TableCell>
                          <TableCell align="right" className={`align-top ${NUM}`}>
                            {it.qty} {it.satuan}
                          </TableCell>
                          <TableCell align="right" className={`align-top ${NUM}`}>
                            {formatRupiah(it.harga)}
                          </TableCell>
                          <TableCell align="right" className={`align-top ${NUM}`}>
                            {formatRupiah(it.subtotal)}
                          </TableCell>
                        </TableRow>
                      ))}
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

        {bon.pengambilan.length > 0 && (
          <dl className="ml-auto w-full max-w-xs space-y-1 border-t border-app-border pt-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-app-muted">Total</dt>
              <dd className="font-semibold tabular-nums">{formatRupiah(bon.total)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-app-muted">Dibayar</dt>
              <dd className="tabular-nums">{formatRupiah(bon.dibayar)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-app-muted">Sisa</dt>
              <dd
                className={`font-semibold tabular-nums ${bon.sisa > 0 ? "text-danger" : "text-app-muted"}`}
              >
                {formatRupiah(bon.sisa)}
              </dd>
            </div>
          </dl>
        )}

        {/* HP: tombol berbagi lebar rata. sm ke atas: rata kanan. */}
        <div className="flex gap-2 [&>*]:flex-1 sm:flex-wrap sm:justify-end sm:[&>*]:flex-none">
          <Button size="sm" variant="outline" onClick={onEdit}>
            Edit Bon
          </Button>
          {/* Satu tombol untuk semua bon belum lunas pada hari ini */}
          {adaSisa && canPay && (
            <Button
              size="sm"
              variant="primary"
              disabled={paying}
              onClick={() => onBayar(bons.filter((x) => x.sisa > 0))}
            >
              Bayar
            </Button>
          )}
        </div>
      </section>

      {/* Pembayaran untuk bon ini */}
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