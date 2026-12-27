import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpDown,
  ChevronDown,
  Copy,
  ExternalLink,
  FileDown,
  Plus,
  ReceiptText,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import { usePageScrollLockOnMobile } from "../hooks/usePageScrollLockOnMobile";
import { Badge, Button, Input, Modal, Tabs } from "@/components/ui";
import { AddButton } from "@/components/ui/AppButtons";
import { Tooltip } from "@/components/ui/Tooltip";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import type {
  PiutangKasbon,
  PiutangRiwayatBon,
  PiutangRiwayatPembayaran,
  PiutangSummaryItem,
} from "../types";
import { piutangApi } from "../api";
import { Stat, StatGroup } from "@/components/ui/Stat";
import { PiutangHeaderMenu } from "../components/PiutangHeaderMenu";
import { EksporPdfPiutangModal } from "../components/EksporPdfPiutangModal";
import { PiutangRowMenu } from "../components/PiutangRowMenu";
import { AddKasbonForm } from "../components/AddKasbonForm";
import { PayItemModal, type PaySelection } from "../components/PayItemModal";
import { PaymentTable, type PaymentRow } from "../components/PaymentTable";
import { usePiutang } from "../hooks/usePiutang";
import { usePayKasbon } from "../hooks/usePayKasbon";
import { alokasiNominal } from "../utils/alokasiNominal";
import { encodeImageFromUrl } from "@/lib/image-upload";
import { apiFetch } from "@/lib/api-client";
import { useAuthStore } from "@/stores/auth.store";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { buatPdfDaftarPiutang } from "../utils/buatPdfDaftarPiutang";
import { muatKasbonPelanggan } from "../utils/muatKasbonPelanggan";

/* ---------------------------------------------------------------------------
 * Definisi filter
 * Opsi "Semua" sudah disediakan otomatis oleh DataTableToolbar.
 * ------------------------------------------------------------------------- */

const FILTERS: FilterConfig[] = [
  {
    key: "status",
    label: "Status piutang",
    icon: <Wallet />,
    options: [
      { value: "berhutang", label: "Masih ada sisa" },
      { value: "lunas", label: "Lunas" },
    ],
  },
  {
    key: "kasbon",
    label: "Kasbon aktif",
    icon: <ReceiptText />,
    options: [
      { value: "aktif", label: "Punya kasbon aktif" },
      { value: "tidak-ada", label: "Tanpa kasbon aktif" },
    ],
  },
  {
    key: "limit",
    label: "Limit piutang",
    icon: <ShieldAlert />,
    options: [
      { value: "dalam", label: "Dalam limit" },
      { value: "lewat", label: "Melebihi limit" },
    ],
  },
];

const Dash = () => <span className="text-app-muted/50">–</span>;

const RIWAYAT_STATUS_LABEL: Record<PiutangRiwayatBon["status"], string> = {
  BELUM_LUNAS: "Belum lunas",
  SEBAGIAN: "Cicilan",
  LUNAS: "Lunas",
  DIBATALKAN: "Dibatalkan",
};

const riwayatStatusTone = (status: PiutangRiwayatBon["status"]) => {
  if (status === "LUNAS") return "success" as const;
  if (status === "SEBAGIAN") return "warning" as const;
  if (status === "DIBATALKAN") return "default" as const;
  return "danger" as const;
};

const RIWAYAT_FILTERS: FilterConfig[] = [
  {
    key: "status",
    label: "Status pembayaran",
    icon: <Wallet />,
    options: [
      { value: "belum", label: "Belum lunas" },
      { value: "lunas", label: "Lunas" },
      { value: "batal", label: "Dibatalkan" },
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

const getPiutangId = (p: PiutangSummaryItem) => p.pelangganId;

/** Aturan "melebihi limit" untuk filter Limit piutang. */
const isLewatLimit = (p: PiutangSummaryItem) =>
  p.limitPiutang > 0 && p.totalSisa > p.limitPiutang;

/** true kalau lebar layar di bawah breakpoint md (768px). */
function useIsMobile() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia("(max-width: 767px)");
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(max-width: 767px)").matches,
    () => false
  );
}

/* ---------------------------------------------------------------------------
 * Live search
 * - Tidak peka huruf besar/kecil dan aksen.
 * - Beberapa kata: semua kata harus cocok (di nama atau alamat), urutan bebas.
 *   Contoh: "budi jakarta" menemukan Budi yang beralamat di Jakarta.
 * - Nomor HP dinormalisasi: "0812", "+62812", dan "62812" dianggap sama.
 * ------------------------------------------------------------------------- */

const normalizeText = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

/** Hanya angka, awalan 62 diubah jadi 0 (+62812… -> 0812…). */
const normalizePhone = (s: string) => {
  const digits = s.replace(/\D/g, "");
  return digits.startsWith("62") ? `0${digits.slice(2)}` : digits;
};

/** Siapkan sekali per query (bukan per baris) supaya pencarian tetap ringan. */
function buildMatcher(rawQuery: string): ((p: PiutangSummaryItem) => boolean) | null {
  const tokens = normalizeText(rawQuery).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;

  const phoneTokens = tokens.map((t) => {
    const d = normalizePhone(t);
    // Hanya dianggap pencarian nomor kalau token benar-benar angka (boleh diawali +)
    return /^\+?[\d\s-]+$/.test(t) && d.length >= 2 ? d : null;
  });

  return (p) => {
    const text = normalizeText(`${p.nama} ${p.alamat ?? ""}`);
    const phone = normalizePhone(p.telepon ?? "");
    return tokens.every(
      (t, i) =>
        text.includes(t) || (phoneTokens[i] !== null && phone.includes(phoneTokens[i]!))
    );
  };
}

export function PiutangPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const isMobile = useIsMobile();
  const user = useAuthStore((s) => s.user);
  const canCreatePiutang = hasPermission(user, PERMISSIONS.piutangCreate);
  const canPayPiutang = hasPermission(user, PERMISSIONS.piutangPay);
  const canSeeOwnerLink =
    (user?.role === "OWNER" || user?.role === "ADMIN") &&
    hasPermission(user, PERMISSIONS.penggunaRead);

  const pageRef = useRef<HTMLDivElement>(null);
  usePageScrollLockOnMobile(pageRef);

  // Pencarian + filter (dikelola DataTableToolbar), sama dengan Pelanggan
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<FilterValues>({});
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [unduhPilihanOpen, setUnduhPilihanOpen] = useState(false);
  const [unduhDipilih, setUnduhDipilih] = useState<string[]>([]);
  const [unduhCari, setUnduhCari] = useState("");

  // Kolom input selalu langsung mengikuti ketikan; penyaringan tabel boleh
  // tertinggal sebentar supaya mengetik tetap mulus saat datanya banyak.
  const deferredQuery = useDeferredValue(query);

  const [openAdd, setOpenAdd] = useState(false);
  const [tab, setTab] = useState<"daftar" | "riwayat" | "pembayaran">("daftar");
  const [riwayat, setRiwayat] = useState<PiutangRiwayatBon[] | null>(null);
  const [loadingRiwayat, setLoadingRiwayat] = useState(false);
  const [errorRiwayat, setErrorRiwayat] = useState<string | null>(null);
  const [riwayatQuery, setRiwayatQuery] = useState("");
  const [riwayatFilter, setRiwayatFilter] = useState<FilterValues>({});
  const [riwayatOpenId, setRiwayatOpenId] = useState<string | null>(null);
  const deferredRiwayatQuery = useDeferredValue(riwayatQuery);
  const [riwayatPembayaran, setRiwayatPembayaran] = useState<
    PiutangRiwayatPembayaran[] | null
  >(null);
  const [loadingPembayaran, setLoadingPembayaran] = useState(false);
  const [errorPembayaran, setErrorPembayaran] = useState<string | null>(null);
  // Pelanggan yang sedang membayar + daftar kasbon aktifnya (mode per item)
  const [payTarget, setPayTarget] = useState<PiutangSummaryItem | null>(null);
  const [payKasbon, setPayKasbon] = useState<PiutangKasbon[]>([]);
  const [loadingPayKasbon, setLoadingPayKasbon] = useState(false);

  const bukaBayarKasbon = async (p: PiutangSummaryItem) => {
    if (!canPayPiutang || loadingPayKasbon) return;
    setLoadingPayKasbon(true);
    try {
      const detail = await piutangApi.detail(p.pelangganId);
      const aktif = (detail.bon ?? []).filter((b) => Number(b.sisa ?? 0) > 0);
      if (aktif.length === 0) {
        toast.info("Tidak ada sisa piutang untuk dibayar.");
        return;
      }
      setPayKasbon(aktif);
      setPayTarget(p);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat rincian kasbon.");
    } finally {
      setLoadingPayKasbon(false);
    }
  };

  const payKasbonGabungan = useMemo<PiutangKasbon | null>(() => {
    if (payKasbon.length === 0) return null;
    if (payKasbon.length === 1) return payKasbon[0];
    return {
      ...payKasbon[0],
      kodeBon: payTarget?.nama ?? payKasbon[0].kodeBon,
      items: payKasbon.flatMap((b) =>
        (b.items ?? []).map((it) => ({
          ...it,
          tanggalPengambilan: b.createdAt,
        }))
      ),
      total: payKasbon.reduce((a, b) => a + Number(b.total ?? 0), 0),
      sisa: payKasbon.reduce((a, b) => a + Number(b.sisa ?? 0), 0),
    };
  }, [payKasbon, payTarget]);

  const tutupBayar = () => {
    setPayTarget(null);
    setPayKasbon([]);
  };

  const loadRiwayat = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoadingRiwayat(true);
        setErrorRiwayat(null);
      }
      try {
        const res = await piutangApi.riwayat();
        setRiwayat(res.bon ?? []);
        setErrorRiwayat(null);
      } catch (err) {
        if (!silent) {
          setErrorRiwayat(
            err instanceof Error ? err.message : "Gagal memuat riwayat bon.",
          );
          setRiwayat([]);
        }
      } finally {
        if (!silent) setLoadingRiwayat(false);
      }
    },
    [],
  );

  const loadRiwayatPembayaran = useCallback(async (silent = false) => {
    if (!silent) {
      setLoadingPembayaran(true);
      setErrorPembayaran(null);
    }
    try {
      const res = await piutangApi.riwayatPembayaran();
      setRiwayatPembayaran(res.pembayaran ?? []);
      setErrorPembayaran(null);
    } catch (err) {
      if (!silent) {
        setErrorPembayaran(
          err instanceof Error ? err.message : "Gagal memuat riwayat pembayaran.",
        );
        setRiwayatPembayaran([]);
      }
    } finally {
      if (!silent) setLoadingPembayaran(false);
    }
  }, []);

  useEffect(() => {
    if (tab === "riwayat") void loadRiwayat();
    if (tab === "pembayaran") void loadRiwayatPembayaran();
  }, [tab, loadRiwayat, loadRiwayatPembayaran]);

  // Pola muat sama dengan Pelanggan: load() biasa, load(true) diam-diam setelah aksi
  const { data, loading, error, reload } = usePiutang("");
  const silentReload = useCallback(() => reload(true), [reload]);
  const refreshAll = useCallback(() => {
    reload(true);
    if (tab === "riwayat") void loadRiwayat(true);
    if (tab === "pembayaran") void loadRiwayatPembayaran(true);
  }, [reload, tab, loadRiwayat, loadRiwayatPembayaran]);
  const { pay, loading: paying } = usePayKasbon(silentReload);

  const items = useMemo(() => data?.items ?? [], [data]);

  // Pelanggan berhutang = sisa piutang lebih dari 0
  const pelangganBerhutang = useMemo(
    () => items.filter((r) => r.totalSisa > 0).length,
    [items]
  );

  const matcher = useMemo(() => buildMatcher(deferredQuery), [deferredQuery]);

  const filtered = useMemo(() => {
    return items.filter((p) => {
      if (matcher && !matcher(p)) return false;

      if (filterValues.status === "berhutang" && p.totalSisa <= 0) return false;
      if (filterValues.status === "lunas" && p.totalSisa > 0) return false;

      if (filterValues.kasbon === "aktif" && p.jumlahBonAktif <= 0) return false;
      if (filterValues.kasbon === "tidak-ada" && p.jumlahBonAktif > 0) return false;

      const lewatLimit = isLewatLimit(p);
      if (filterValues.limit === "lewat" && !lewatLimit) return false;
      if (filterValues.limit === "dalam" && lewatLimit) return false;

      return true;
    });
  }, [items, matcher, filterValues]);

  const riwayatTersaring = useMemo(() => {
    const q = normalizeText(deferredRiwayatQuery);
    const hasil = (riwayat ?? []).filter((b) => {
      if (riwayatFilter.status === "belum" && b.status !== "BELUM_LUNAS" && b.status !== "SEBAGIAN") {
        return false;
      }
      if (riwayatFilter.status === "lunas" && b.status !== "LUNAS") return false;
      if (riwayatFilter.status === "batal" && b.status !== "DIBATALKAN") return false;
      if (!q) return true;
      return (
        normalizeText(b.kodeBon).includes(q) ||
        normalizeText(b.pelangganNama).includes(q) ||
        normalizeText(b.kasir ?? "").includes(q) ||
        normalizeText(formatTanggal(b.tanggal)).includes(q) ||
        normalizeText(b.diambilOleh ?? "").includes(q)
      );
    });

    const terlama = riwayatFilter.urutan === "terlama";
    const waktu = (b: PiutangRiwayatBon) => (b.tanggal ? new Date(b.tanggal).getTime() : 0);
    return [...hasil].sort((a, b) => (terlama ? waktu(a) - waktu(b) : waktu(b) - waktu(a)));
  }, [riwayat, riwayatFilter, deferredRiwayatQuery]);

  const totalBon = useMemo(
    () =>
      (riwayat ?? [])
        .filter((b) => b.status === "LUNAS")
        .reduce((a, b) => a + b.total, 0),
    [riwayat],
  );
  const jumlahBon = useMemo(
    () => (riwayat ?? []).filter((b) => b.status !== "DIBATALKAN").length,
    [riwayat],
  );

  const paymentRows = useMemo<PaymentRow[]>(
    () =>
      (riwayatPembayaran ?? []).map((p) => ({
        id: p.id,
        kodeBon: p.kodeBon,
        pelangganNama: p.pelangganNama,
        nomor: p.nomorPembayaran,
        tanggal: p.tanggal,
        metode: p.metode,
        jumlah: p.jumlah,
        kasir: p.diterimaOleh,
        catatan: p.catatan ?? "",
        buktiUrl: p.buktiUrl ?? null,
      })),
    [riwayatPembayaran],
  );

  const totalPembayaran = useMemo(
    () => (riwayatPembayaran ?? []).reduce((a, p) => a + p.jumlah, 0),
    [riwayatPembayaran],
  );
  const jumlahPembayaran = riwayatPembayaran?.length ?? 0;

  // Klik di mana saja pada baris membuka detail. Klik pada tombol/menu diabaikan.
  const handleRowClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as Element;
    if (target.closest("button, a, input, label, [role='menu'], [role='menuitem']")) return;

    const id = target
      .closest("tbody tr")
      ?.querySelector<HTMLElement>("[data-pelanggan-id]")?.dataset.pelangganId;
    if (id) navigate(`/piutang/${id}`);
  };

  const daftarUnduhPilihan = useMemo(() => {
    const q = normalizeText(unduhCari);
    if (!q) return items;
    return items.filter(
      (p) =>
        normalizeText(p.nama).includes(q) ||
        normalizePhone(p.telepon ?? "").includes(normalizePhone(unduhCari))
    );
  }, [items, unduhCari]);

  const terpilihUnduh = useMemo(
    () => items.filter((p) => unduhDipilih.includes(p.pelangganId)),
    [items, unduhDipilih]
  );

  const bukaUnduhPilihan = () => {
    if (items.length === 0) {
      toast.info("Belum ada data pelanggan untuk diunduh.");
      return;
    }
    setUnduhCari("");
    setUnduhDipilih(filtered.map((p) => p.pelangganId));
    setUnduhPilihanOpen(true);
  };

  const toggleUnduhPelanggan = (id: string) =>
    setUnduhDipilih((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );

  // Aksi menu header.
  const unduhPdf = async () => {
    if (pdfLoading) return;
    if (terpilihUnduh.length === 0) {
      toast.info("Pilih minimal satu pelanggan untuk diunduh.");
      return;
    }

    const totalTerpilih = terpilihUnduh.reduce((a, p) => a + p.totalSisa, 0);
    const keterangan =
      terpilihUnduh.length < items.length
        ? `${terpilihUnduh.length} pelanggan dipilih`
        : undefined;

    setPdfLoading(true);
    try {
      await buatPdfDaftarPiutang({
        items: terpilihUnduh,
        muatKasbon: muatKasbonPelanggan,
        totalSisa: totalTerpilih,
        keterangan,
      });
      toast.success("PDF berhasil diunduh.");
      setUnduhPilihanOpen(false);
    } catch (err) {
      console.error("Gagal membuat PDF daftar piutang:", err);
      toast.error("Gagal membuat PDF. Coba lagi.");
    } finally {
      setPdfLoading(false);
    }
  };

  const ambilOwnerLink = async (): Promise<string | null> => {
    try {
      const res = await apiFetch<{ path: string }>("/owner/link");
      if (!res?.path) throw new Error("Link owner tidak tersedia.");
      return res.path;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengambil link akses owner.");
      return null;
    }
  };

  const bukaLinkOwner = async () => {
    const path = await ambilOwnerLink();
    if (path) navigate(path);
  };

  const salinLinkOwner = async () => {
    const path = await ambilOwnerLink();
    if (!path) return;
    const url = `${window.location.origin}${path}`;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
      } else {
        const input = document.createElement("textarea");
        input.value = url;
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        input.remove();
      }
      toast.success("Link akses owner berhasil disalin.");
    } catch {
      toast.error("Gagal menyalin link. Coba salin manual dari halaman akses owner.");
    }
  };

  const headerMenuItems = [
    // Di mobile, "Tambah kasbon" pindah ke menu titik tiga
    ...(isMobile && canCreatePiutang
      ? [
          {
            label: "Tambah kasbon",
            icon: <Plus className="h-4 w-4" />,
            onClick: () => setOpenAdd(true),
          },
        ]
      : []),
    {
      label: "Ekspor PDF (pilih pelanggan / ZIP)",
      icon: <FileDown className="h-4 w-4" />,
      onClick: () => setPdfModalOpen(true),
    },
    {
      label: pdfLoading ? "Menyiapkan PDF..." : "Unduh PDF (pilihan)",
      icon: <FileDown className="h-4 w-4" />,
      onClick: bukaUnduhPilihan,
    },
    ...(canSeeOwnerLink
      ? [
          {
            label: "Akses cepat owner",
            icon: <ExternalLink className="h-4 w-4" />,
            onClick: () => void bukaLinkOwner(),
          },
          {
            label: "Salin link akses owner",
            icon: <Copy className="h-4 w-4" />,
            onClick: () => void salinLinkOwner(),
          },
        ]
      : []),
  ];

  // Kolom: Nama, No. HP / WA, Sisa piutang, Limit, Aksi
  //  < sm  : Nama (+ No. HP bertumpuk), Sisa piutang, Aksi
  //  sm    : + No. HP
  //  md    : + Limit
  const columns: DataTableColumn<PiutangSummaryItem>[] = [
    {
      id: "nama",
      header: "Nama pelanggan",
      headerClassName: "whitespace-nowrap",
      className: "min-w-[8rem] text-sm font-medium [overflow-wrap:anywhere]",
      cell: (p) => (
        <button
          type="button"
          data-pelanggan-id={p.pelangganId}
          onClick={() => navigate(`/piutang/${p.pelangganId}`)}
          className="min-w-0 text-left [overflow-wrap:anywhere] hover:underline"
        >
          {p.nama}
        </button>
      ),
    },
    {
      id: "telepon",
      header: "No. HP / WA",
      width: "10rem",
      hideBelow: "sm",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "text-sm text-app-muted",
      cell: (p) => p.telepon || <Dash />,
      mobileCell: (p) =>
        p.telepon ? <span className="whitespace-nowrap">{p.telepon}</span> : null,
    },
    {
      id: "sisa",
      header: "Sisa piutang",
      align: "right",
      nowrap: true,
      headerClassName: "w-28 whitespace-nowrap lg:w-36",
      className: "whitespace-nowrap text-xs font-medium tabular-nums sm:text-sm",
      cell: (p) => (
        <span className={p.totalSisa > 0 ? "text-danger" : "text-app-muted"}>
          {formatRupiah(p.totalSisa)}
        </span>
      ),
    },
    {
      id: "limit",
      header: "Limit",
      width: "9rem",
      hideBelow: "md",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "text-sm tabular-nums text-app-muted",
      cell: (p) => formatRupiah(p.limitPiutang),
      mobileCell: () => null,
    },
    {
      id: "aksi",
      header: "Aksi",
      align: "center",
      headerClassName: "w-12 sm:w-24",
      cell: (p) => (
        <PiutangRowMenu
          onViewDetail={() => navigate(`/piutang/${p.pelangganId}`)}
          canPayAll={canPayPiutang && p.totalSisa > 0}
          onPayAll={() => {
            if (canPayPiutang) void bukaBayarKasbon(p);
          }}
        />
      ),
    },
  ];

  // Responsif: kolom rincian (kasir, tanggal, total) baru tampil sebagai kolom
  // mulai xl. Di bawah xl kasir & tanggal ringkas tampil di bawah nama pelanggan.
   const riwayatColumns: DataTableColumn<PiutangRiwayatBon>[] = [
    {
      id: "bon",
      header: "Pelanggan",
      headerClassName: "whitespace-nowrap",
      className: "min-w-[9rem]",
      cell: (b) => (
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-semibold text-app-text [overflow-wrap:anywhere]">
            {b.pelangganNama}
          </p>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-app-muted">
            <span className="xl:hidden">
              {formatTanggal(b.tanggal)}
              {b.kasir && ` · ${b.kasir.trim().split(/\s+/)[0]}`}
            </span>
            <span className="whitespace-nowrap">{b.kodeBon}</span>
          </p>
        </div>
      ),
    },
    {
      id: "kasir",
      header: "Kasir",
      width: "9rem",
      hideBelow: "xl",
      headerClassName: "whitespace-nowrap",
      className: "text-sm",
      cell: (b) => (
        <span className="block max-w-[9rem] truncate" title={b.kasir ?? undefined}>
          {b.kasir || "-"}
        </span>
      ),
      mobileCell: () => null,
    },
    {
      id: "tanggal",
      header: "Tanggal",
      width: "9rem",
      hideBelow: "xl",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "text-sm text-app-muted",
      cell: (b) => formatTanggal(b.tanggal),
      mobileCell: () => null,
    },
    {
      id: "total",
      header: "Total",
      width: "8.5rem",
      hideBelow: "xl",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "text-sm tabular-nums text-app-muted",
      cell: (b) => formatRupiah(b.total),
      mobileCell: () => null,
    },
    {
      id: "sisa",
      header: "Sisa",
      width: "8rem",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "whitespace-nowrap text-xs font-semibold tabular-nums sm:text-sm",
      cell: (b) => (
        <div className="flex flex-col items-end gap-1">
          <span>{formatRupiah(b.sisa)}</span>
          <span className="sm:hidden">
            <Badge tone={riwayatStatusTone(b.status)}>
              {RIWAYAT_STATUS_LABEL[b.status]}
            </Badge>
          </span>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      width: "7.5rem",
      hideBelow: "sm",
      headerClassName: "whitespace-nowrap",
      cell: (b) => (
        <Badge tone={riwayatStatusTone(b.status)}>
          {RIWAYAT_STATUS_LABEL[b.status]}
        </Badge>
      ),
      mobileCell: () => null,
    },
    {
      id: "buka",
      header: <span className="sr-only">Detail</span>,
      width: "2.75rem",
      align: "center",
      cell: (b) => (
        <ChevronDown
          aria-hidden="true"
          className={`mx-auto h-4 w-4 text-app-muted transition-transform ${
            riwayatOpenId === b.id ? "rotate-180" : ""
          }`}
        />
      ),
    },
  ];

  // Sama dengan Pelanggan: "kosong" hanya kalau tidak sedang error
  const isEmpty = !loading && !error && items.length === 0;

  return (
    <>
      {/* Halaman setinggi layar, body tidak scroll. Judul, toolbar, dan pagination
          tetap; hanya baris tabel yang scroll (DataTable scrollInside). */}
      <div
        ref={pageRef}
        className="mx-auto flex w-full min-w-0 max-w-7xl flex-col space-y-3 sm:space-y-6 h-[calc(100dvh-var(--page-offset,7rem))] lg:space-y-4"
      >
        {/* Grid 3 kolom (1fr auto 1fr): kiri = back, tengah = judul, kanan = aksi.
            Kolom kiri dan kanan sama lebar sehingga judul selalu tepat di tengah. */}
        <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex justify-start">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Kembali"
              className="-ml-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-app-text hover:bg-app-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-text"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          </div>

          <h1 className="min-w-0 truncate text-center text-base font-semibold leading-tight tracking-tight sm:text-xl lg:text-2xl">
            Piutang &amp; Kasbon
          </h1>

          <div className="-mr-2 flex shrink-0 items-center justify-end gap-2">
            <PiutangHeaderMenu items={headerMenuItems} />
            {canCreatePiutang && !isMobile && (
              <Tooltip content="Tambah Kasbon" side="bottom" align="end" hideFrom="md">
                <AddButton variant="primary" onClick={() => setOpenAdd(true)} className="shrink-0">
                  Tambah kasbon
                </AddButton>
              </Tooltip>
            )}
          </div>
        </header>

        <Tabs
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          panelClassName="flex min-h-0 min-w-0 flex-1 flex-col gap-3 pt-3 sm:gap-4"
          value={tab}
          onValueChange={(value) =>
            setTab(value === "riwayat" || value === "pembayaran" ? value : "daftar")
          }
          items={[
            {
              id: "daftar",
              label: "Daftar Piutang",
              content: (
                <>
                  {/* Ringkasan disembunyikan di layar pendek (HP landscape) supaya area tabel
                      dan pagination tidak terjepit, sama seperti Riwayat. */}
                  <div className="shrink-0 [@media(max-height:520px)]:hidden">
                    <StatGroup cols={2} variant="cards" className="grid-cols-2 gap-2 sm:gap-3" aria-label="Ringkasan piutang">
                      <Stat
                        label="Total piutang"
                        value={formatRupiah(data?.ringkasan.totalSisa ?? 0)}
                      />
                      <Stat
                        label="Pelanggan berhutang"
                        value={pelangganBerhutang.toLocaleString("id-ID")}
                        suffix="pelanggan"
                      />
                    </StatGroup>
                  </div>

                  <div
                    onClick={handleRowClick}
                    className="min-h-0 min-w-0 flex-1 [&_tbody_tr:has([data-pelanggan-id])]:cursor-pointer [&_*]:[scrollbar-width:none] [&_*]:[-ms-overflow-style:none] [&_*::-webkit-scrollbar]:!hidden"
                  >
                    <DataTable
                      columns={columns}
                      scrollInside
                      data={filtered}
                      getRowId={getPiutangId}
                      loading={loading}
                      error={error}
                      onRetry={() => reload()}
                      search={query}
                      onSearchChange={setQuery}
                      searchPlaceholder="Cari nama, WhatsApp, atau alamat..."
                      filters={FILTERS}
                      filterValues={filterValues}
                      onFilterChange={setFilterValues}
                      noun="piutang"
                      emptyTitle={isEmpty ? "Belum ada data piutang" : "Piutang tidak ditemukan"}
                      emptyDescription={
                        isEmpty
                          ? "Catat kasbon baru atau pilih metode Kasbon saat checkout di Kasir."
                          : query.trim()
                            ? `Tidak ada hasil untuk "${query.trim()}" dengan filter yang dipilih.`
                            : "Tidak ada piutang yang cocok dengan filter yang dipilih."
                      }
                    />
                  </div>
                </>
              ),
            },
            {
              id: "riwayat",
              label: "Riwayat Bon",
              content: (
                <>
                  <div className="shrink-0 [@media(max-height:520px)]:hidden">
                    <StatGroup cols={2} variant="cards" className="grid-cols-2 gap-2 sm:gap-3" aria-label="Ringkasan riwayat bon">
                      <Stat label="Total Bon Terbayar" value={formatRupiah(totalBon)} />
                      <Stat
                        label="Jumlah bon"
                        value={jumlahBon.toLocaleString("id-ID")}
                        suffix="bon"
                      />
                    </StatGroup>
                  </div>

                  <div className="min-h-0 min-w-0 flex-1 [&_*]:[scrollbar-width:none] [&_*]:[-ms-overflow-style:none] [&_*::-webkit-scrollbar]:!hidden">
                    <DataTable
                      columns={riwayatColumns}
                      scrollInside
                      data={riwayatTersaring}
                      getRowId={(b) => b.id}
                      loading={loadingRiwayat}
                      error={errorRiwayat}
                      onRetry={() => void loadRiwayat()}
                      onRowClick={(b) =>
                        setRiwayatOpenId((cur) => (cur === b.id ? null : b.id))
                      }
                      expandedRowId={riwayatOpenId}
                      renderExpanded={(b) => (
                        <div
                          className="pb-6 pt-1 sm:pb-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <section aria-label={`Detail bon ${b.kodeBon}`} className="space-y-3">
                            <div className="flex flex-col gap-1 text-xs text-app-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
                              <span>
                                Diambil oleh{" "}
                                <span className="font-medium text-app-text">
                                  {b.diambilOleh || "-"}
                                </span>
                                {" · "}Kasir{" "}
                                <span className="font-medium text-app-text">
                                  {b.kasir || "-"}
                                </span>
                              </span>
                              {b.catatan && <span>Catatan: {b.catatan}</span>}
                            </div>
                            {b.items.length === 0 ? (
                              <p className="rounded-lg border border-dashed border-app-border px-3 py-4 text-center text-sm text-app-muted">
                                Tidak ada barang pada bon ini.
                              </p>
                            ) : (
                              <ul className="divide-y divide-app-border rounded-lg border border-app-border">
                                {b.items.map((it) => (
                                  <li
                                    key={it.id}
                                    className="flex items-start justify-between gap-3 px-3 py-2 text-sm"
                                  >
                                    <div className="min-w-0">
                                      <p className="font-medium text-app-text [overflow-wrap:anywhere]">
                                        {it.nama}
                                      </p>
                                      <p className="text-xs text-app-muted">
                                        {it.qty} {it.satuan} × {formatRupiah(it.harga)}
                                      </p>
                                    </div>
                                    <div className="flex shrink-0 flex-col items-end gap-1">
                                      <span className="font-medium tabular-nums">
                                        {formatRupiah(it.subtotal)}
                                      </span>
                                      {it.lunas && <Badge tone="success">Lunas</Badge>}
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs text-app-muted">
                                Terbayar {formatRupiah(b.terbayar)} dari {formatRupiah(b.total)}
                              </p>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => navigate(`/piutang/${b.pelangganId}`)}
                              >
                                Lihat detail pelanggan
                              </Button>
                            </div>
                          </section>
                        </div>
                      )}
                      search={riwayatQuery}
                      onSearchChange={setRiwayatQuery}
                      searchPlaceholder="Cari nomor bon, pelanggan, kasir, atau tanggal..."
                      filters={RIWAYAT_FILTERS}
                      filterValues={riwayatFilter}
                      onFilterChange={setRiwayatFilter}
                      noun="bon"
                      emptyTitle={
                        riwayat && riwayat.length > 0
                          ? "Riwayat bon tidak ditemukan"
                          : "Belum ada riwayat bon"
                      }
                      emptyDescription={
                        riwayat && riwayat.length > 0
                          ? riwayatQuery.trim()
                            ? `Tidak ada hasil untuk "${riwayatQuery.trim()}" dengan filter yang dipilih.`
                            : "Tidak ada bon dengan status ini."
                          : "Bon kasbon yang dibuat akan tampil di sini."
                      }
                    />
                  </div>
                </>
              ),
            },
            {
              id: "pembayaran",
              label: "Riwayat Pembayaran",
              content: (
                <>
                  <div className="shrink-0 [@media(max-height:520px)]:hidden">
                    <StatGroup cols={2} variant="cards" className="grid-cols-2 gap-2 sm:gap-3" aria-label="Ringkasan riwayat pembayaran">
                      <Stat label="Total pembayaran" value={formatRupiah(totalPembayaran)} />
                      <Stat
                        label="Jumlah pembayaran"
                        value={jumlahPembayaran.toLocaleString("id-ID")}
                        suffix="transaksi"
                      />
                    </StatGroup>
                  </div>

                  <div className="min-h-0 min-w-0 flex-1 [&_*]:[scrollbar-width:none] [&_*]:[-ms-overflow-style:none] [&_*::-webkit-scrollbar]:!hidden">
                    <PaymentTable
                      rows={paymentRows}
                      loading={loadingPembayaran}
                      error={errorPembayaran}
                      onRetry={() => void loadRiwayatPembayaran()}
                      onUploadBukti={
                        canPayPiutang
                          ? async (pembayaranId, payload) => {
                              await piutangApi.uploadBukti(pembayaranId, payload);
                              await loadRiwayatPembayaran(true);
                            }
                          : undefined
                      }
                      onOpenKode={(kode) => {
                        const row = riwayatPembayaran?.find((p) => p.kodeBon === kode);
                        if (row) navigate(`/piutang/${row.pelangganId}`);
                      }}
                    />
                  </div>
                </>
              ),
            },
          ]}
        />
      </div>

      <EksporPdfPiutangModal
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        items={items}
      />

      <Modal
        open={unduhPilihanOpen}
        onClose={() => !pdfLoading && setUnduhPilihanOpen(false)}
        title="Unduh PDF Pilihan"
        description="Pilih pelanggan yang ingin disertakan dalam PDF."
        size="md"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-app-muted">
              <strong className="text-app-text">{terpilihUnduh.length}</strong> pelanggan ·{" "}
              <strong className="text-app-text">
                {formatRupiah(terpilihUnduh.reduce((a, p) => a + p.totalSisa, 0))}
              </strong>
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={pdfLoading}
                onClick={() => setUnduhPilihanOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                loading={pdfLoading}
                loadingLabel="Menyiapkan..."
                disabled={pdfLoading || terpilihUnduh.length === 0}
                leftIcon={<FileDown className="h-4 w-4" />}
                onClick={() => void unduhPdf()}
              >
                Unduh PDF
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-[12rem] flex-1">
              <Input
                placeholder="Cari nama atau WhatsApp..."
                value={unduhCari}
                disabled={pdfLoading}
                onChange={(e) => setUnduhCari(e.target.value)}
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pdfLoading}
              onClick={() => setUnduhDipilih(items.map((p) => p.pelangganId))}
            >
              Pilih semua
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pdfLoading}
              onClick={() => setUnduhDipilih([])}
            >
              Kosongkan
            </Button>
          </div>

          <div className="max-h-72 divide-y divide-app-border overflow-y-auto rounded-xl border border-app-border">
            {daftarUnduhPilihan.length === 0 ? (
              <p className="py-6 text-center text-xs text-app-muted">
                Tidak ada pelanggan yang cocok.
              </p>
            ) : (
              daftarUnduhPilihan.map((p) => (
                <label
                  key={p.pelangganId}
                  className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-app-subtle"
                >
                  <input
                    type="checkbox"
                    checked={unduhDipilih.includes(p.pelangganId)}
                    onChange={() => toggleUnduhPelanggan(p.pelangganId)}
                    disabled={pdfLoading}
                    className="h-4 w-4 shrink-0 accent-app-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-app-text">
                      {p.nama}
                    </span>
                    {p.telepon && (
                      <span className="block truncate text-xs text-app-muted">
                        {p.telepon}
                      </span>
                    )}
                  </span>
                  <span
                    className={`shrink-0 text-xs font-medium tabular-nums ${
                      p.totalSisa > 0 ? "text-danger" : "text-app-muted"
                    }`}
                  >
                    {formatRupiah(p.totalSisa)}
                  </span>
                </label>
              ))
            )}
          </div>
        </div>
      </Modal>

      <AddKasbonForm open={openAdd && canCreatePiutang} onClose={() => setOpenAdd(false)} onSuccess={refreshAll} />

      <PayItemModal
        open={Boolean(payTarget && payKasbonGabungan) && canPayPiutang}
        onClose={tutupBayar}
        kasbon={payKasbonGabungan}
        loading={paying}
        onConfirm={async (selection: PaySelection, metode, bukti) => {
          if (!payTarget || payKasbon.length === 0) return;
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
          if (selection.mode === "NOMINAL") {
            const alokasi = alokasiNominal(
              payKasbon.map((k) => ({
                id: k.id,
                sisa: Number(k.sisa),
                tanggal: k.createdAt,
              })),
              selection.jumlah,
            );
            let buktiTerpakai = false;
            for (const bagian of alokasi) {
              const berhasil = await pay(payTarget.pelangganId, {
                mode: "PER_NOTA",
                piutangId: bagian.id,
                jumlah: bagian.jumlah,
                metode,
                ...(!buktiTerpakai && buktiPayload ? { bukti: buktiPayload } : {}),
              });
              // Kalau gagal, drawer tetap terbuka supaya bisa dicoba lagi
              if (!berhasil) return;
              if (buktiPayload) buktiTerpakai = true;
            }
            tutupBayar();
            return;
          }
          // Backend PER_ITEM hanya menerima barang dari satu kasbon,
          // jadi barang yang dipilih dipisah per kasbon asalnya.
          for (const [i, kasbon] of payKasbon.entries()) {
            const ids = selection.itemIds.filter((id) =>
              (kasbon.items ?? []).some((x) => x.id === id)
            );
            if (ids.length === 0) continue;
            const berhasil = await pay(payTarget.pelangganId, {
              mode: "PER_ITEM",
              piutangId: kasbon.id,
              itemIds: ids,
              metode,
              ...(i === 0 && buktiPayload ? { bukti: buktiPayload } : {}),
            });
            // Kalau gagal, drawer tetap terbuka supaya bisa dicoba lagi
            if (!berhasil) return;
          }
          tutupBayar();
        }}
      />
    </>
  );
}