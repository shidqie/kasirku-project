import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Ban,
  CalendarDays,
  CreditCard,
  Download,
  Eye,
  MoreVertical,
  Printer,
  RefreshCw,
  Undo2,
  Users,
} from "lucide-react";
import {
  Alert,
  Badge,
  type BadgeTone,
  Button,
  IconButton,
  Menu,
  Modal,
  PageHeader,
  Tabs,
  Textarea,
} from "@/components/ui";
import { Stat, StatGroup } from "@/components/ui/Stat";
import { HeaderMenu } from "@/features/transaksi/components/HeaderMenu";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import { MetodeBayarBadge } from "@/components/shared/MetodeBayarBadge";
import { qrisApi } from "@/features/qris";
import { useToast } from "@/hooks/useToast";
import { useOnlineStatus } from "@/offline/useOnlineStatus";
import { offlineDb, type OfflineOperation } from "@/offline/db";
import { useAuthStore } from "@/stores/auth.store";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { penggunaApi } from "@/features/pengguna";
import { formatRupiah, formatTanggal, formatTanggalWaktu } from "@/lib/format";
import { subscribeTransaksi } from "@/lib/realtime";
import { usePageScrollLockOnMobile } from "../hooks/usePageScrollLockOnMobile";
import { transaksiApi } from "../api";
import type {
  PaymentDTO,
  TransaksiDTO,
  TransaksiListParams,
  TransaksiPaymentStatus,
  TransaksiRingkasan,
} from "../types";
import { TransaksiDetailDrawer } from "../components/TransaksiDetailDrawer";
import { QrisDinamisDrawer } from "../components/QrisDinamisDrawer";

/* -------------------------------------------------------------------------- */
/* Konstanta                                                                  */
/* -------------------------------------------------------------------------- */

// Pagination memakai bawaan DataTable (sama dengan halaman Pelanggan dan Piutang),
// jadi semua hasil filter dimuat ke klien. Dimuat per 100 baris, maksimal 10 halaman.
const LIMIT = 100;
const MAKS_HALAMAN = 10;

const TAB_STATUS: {
  id: string;
  label: string;
  status: string;
  perluVerifikasi?: boolean;
}[] = [
  { id: "semua", label: "Semua", status: "ALL" },
  { id: "berhasil", label: "Berhasil", status: "BERHASIL" },
  { id: "pending", label: "Pending", status: "PENDING" },
  { id: "dibatalkan", label: "Dibatalkan", status: "DIBATALKAN" },
  { id: "refund", label: "Refund", status: "REFUND" },
  { id: "perlu-verifikasi", label: "Perlu Verifikasi", status: "ALL", perluVerifikasi: true },
];

const STATUS_META: Record<TransaksiPaymentStatus, { label: string; tone: BadgeTone }> = {
  PENDING: { label: "Menunggu", tone: "warning" },
  PAID: { label: "Berhasil", tone: "success" },
  CANCELLED: { label: "Dibatalkan", tone: "default" },
  REFUND: { label: "Refund", tone: "info" },
};

type Periode = "hari-ini" | "kemarin" | "7-hari" | "30-hari" | "bulan-ini";

type KasirOption = { value: string; label: string };

function buildFilters(kasirOptions: KasirOption[]): FilterConfig[] {
  const filters: FilterConfig[] = [
    {
      key: "periode",
      label: "Periode",
      icon: <CalendarDays />,
      options: [
        { value: "hari-ini", label: "Hari ini" },
        { value: "kemarin", label: "Kemarin" },
        { value: "7-hari", label: "7 hari terakhir" },
        { value: "30-hari", label: "30 hari terakhir" },
        { value: "bulan-ini", label: "Bulan ini" },
      ],
    },
    {
      key: "metode",
      label: "Metode",
      icon: <CreditCard />,
      options: [
        { value: "TUNAI", label: "Tunai" },
        { value: "QRIS", label: "QRIS" },
        { value: "KASBON", label: "Kasbon" },
      ],
    },
  ];

  if (kasirOptions.length > 0) {
    filters.push({
      key: "kasirId",
      label: "Kasir",
      icon: <Users />,
      options: kasirOptions,
    });
  }

  return filters;
}

const RINGKASAN_AWAL: TransaksiRingkasan = {
  totalPenjualan: 0,
  jumlahTransaksi: 0,
  totalQris: 0,
  menungguPembayaran: 0,
};

const getTransaksiId = (t: TransaksiDTO) => t.id;

/** Ringkasan produk: nama pertama + "+N lainnya", atau label QRIS cepat. */
function produkRingkas(t: TransaksiDTO): string {
  if (t.items.length === 0) return "Pembayaran QRIS cepat";
  const pertama = t.items[0].namaProduk;
  return t.items.length > 1 ? `${pertama} +${t.items.length - 1} lainnya` : pertama;
}

const jumlahItem = (t: TransaksiDTO) => t.items.reduce((n, i) => n + (i.jumlahJual ?? i.qty), 0);

/** Baris sintetis dari antrean offline yang belum tersinkron. */
function offlineToTransaksi(op: OfflineOperation): TransaksiDTO {
  const p = op.payload as {
    metodeBayar?: string;
    total?: number;
    bayar?: number;
    catatan?: string;
  };
  const metode = p.metodeBayar ?? "TUNAI";
  return {
    id: `offline-${op.clientRef}`,
    kode: op.clientRef,
    metodeBayar: metode,
    paymentStatus: "PENDING",
    perluVerifikasi: false,
    subtotal: p.total ?? p.bayar ?? 0,
    diskon: 0,
    total: p.total ?? p.bayar ?? 0,
    bayar: p.bayar ?? 0,
    kembalian: 0,
    catatan: p.catatan ?? null,
    alasanBatal: null,
    createdAt: op.createdAt,
    paidAt: null,
    pelanggan: null,
    user: null,
    items: [],
    payments: [],
    offline: true,
    clientRef: op.clientRef,
  };
}

/** Sisa waktu QR dalam mm:ss; null bila tidak ada batas waktu. */
function sisaWaktuQr(kadaluwarsa: string | null | undefined): string | null {
  if (!kadaluwarsa) return null;
  const ms = new Date(kadaluwarsa).getTime() - Date.now();
  if (Number.isNaN(ms)) return null;
  if (ms <= 0) return "Kedaluwarsa";
  const total = Math.floor(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Halaman QRIS (QrisPage) menerima id pembayaran, bukan id transaksi. */
const qrisPaymentUrl = (paymentId: string) => `/qris/${encodeURIComponent(paymentId)}`;

/** Singkat kode panjang: TRX-1796881560904 -> TRX-…560904 (lengkapnya ada di detail). */
const singkatKode = (kode: string) => {
  const i = kode.indexOf("-");
  const prefix = i > 0 ? kode.slice(0, i + 1) : "";
  const isi = i > 0 ? kode.slice(i + 1) : kode;
  return isi.length > 6 ? `${prefix}…${isi.slice(-6)}` : kode;
};

const FONT_STACK = '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';

/* -------------------------------------------------------------------------- */
/* Helper                                                                     */
/* -------------------------------------------------------------------------- */

const pad = (n: number) => String(n).padStart(2, "0");
const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Ubah periode menjadi rentang tanggal lokal (YYYY-MM-DD) untuk API. */
function rentangPeriode(periode: string): { dari?: string; sampai?: string } {
  const hariIni = new Date();
  const geser = (hari: number) => {
    const d = new Date(hariIni);
    d.setDate(d.getDate() + hari);
    return d;
  };
  switch (periode as Periode) {
    case "hari-ini":
      return { dari: toYmd(hariIni), sampai: toYmd(hariIni) };
    case "kemarin":
      return { dari: toYmd(geser(-1)), sampai: toYmd(geser(-1)) };
    case "7-hari":
      return { dari: toYmd(geser(-6)), sampai: toYmd(hariIni) };
    case "30-hari":
      return { dari: toYmd(geser(-29)), sampai: toYmd(hariIni) };
    case "bulan-ini":
      return {
        dari: toYmd(new Date(hariIni.getFullYear(), hariIni.getMonth(), 1)),
        sampai: toYmd(hariIni),
      };
    default:
      return {};
  }
}

/** Nama produk/pelanggan berasal dari input pengguna: wajib di-escape sebelum masuk HTML struk. */
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string
  );

function printStruk(t: TransaksiDTO) {
  const win = window.open("", "_blank", "width=380,height=640");
  if (!win) return;

  const rows = t.items
    .map(
      (i) =>
        `<tr><td>${esc(i.namaProduk)}<br/><small>${i.jumlahJual ?? i.qty}${i.satuan ? ` ${esc(i.satuan)}` : ""} x ${formatRupiah(i.hargaSatuan ?? i.harga)}</small></td><td class="r">${formatRupiah(i.subtotal)}</td></tr>`
    )
    .join("");

  win.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Struk ${esc(t.kode)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" />
  <style>
    *{box-sizing:border-box}
    body{font-family:'Plus Jakarta Sans',ui-sans-serif,system-ui,sans-serif;font-size:12px;padding:12px;color:#000;max-width:100%}
    h1{font-size:14px;text-align:center;margin:0 0 6px}
    p{margin:2px 0}
    table{width:100%;border-collapse:collapse;margin-top:8px}
    td{padding:2px 0;vertical-align:top}
    .r{text-align:right;white-space:nowrap}
    .sep{border-top:1px dashed #000;margin:6px 0}
    .b{font-weight:700}
  </style></head><body>
  <h1>Struk Pembayaran</h1>
  <p>${esc(t.kode)}</p>
  <p>${formatTanggal(t.createdAt)}</p>
  <p>Kasir: ${esc(t.user?.nama ?? "-")}</p>
  <p>Pelanggan: ${esc(t.pelanggan?.nama ?? "Umum")}</p>
  <div class="sep"></div>
  <table>${rows || '<tr><td colspan="2">Pembayaran QRIS cepat</td></tr>'}</table>
  <div class="sep"></div>
  <table>
    <tr><td>Subtotal</td><td class="r">${formatRupiah(t.subtotal)}</td></tr>
    <tr><td>Diskon</td><td class="r">${formatRupiah(t.diskon)}</td></tr>
    <tr class="b"><td>Total</td><td class="r">${formatRupiah(t.total)}</td></tr>
    <tr><td>Metode</td><td class="r">${esc(t.metodeBayar)}</td></tr>
    <tr><td>Diterima</td><td class="r">${formatRupiah(t.bayar)}</td></tr>
    ${
      t.metodeBayar !== "QRIS"
        ? `<tr><td>Kembalian</td><td class="r">${formatRupiah(t.kembalian)}</td></tr>`
        : ""
    }
  </table>
  <div class="sep"></div>
  <p class="b" style="text-align:center">Terima kasih</p>
  <script>(document.fonts?document.fonts.ready:Promise.resolve()).then(function(){window.print()})</script>
  </body></html>`);
  win.document.close();
}

const MENU_ITEM =
  "flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-app-subtle disabled:opacity-50";

/* -------------------------------------------------------------------------- */
/* Halaman                                                                    */
/* -------------------------------------------------------------------------- */

export function RiwayatPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const online = useOnlineStatus();
  const user = useAuthStore((s) => s.user);
  const canRefund = hasPermission(user, PERMISSIONS.transaksiCancel);

  const pageRef = useRef<HTMLDivElement>(null);
  usePageScrollLockOnMobile(pageRef);

  const tabParam = searchParams.get("tab") ?? "semua";
  const tab = TAB_STATUS.some((t) => t.id === tabParam) ? tabParam : "semua";
  const activeTab = TAB_STATUS.find((t) => t.id === tab) ?? TAB_STATUS[0];

  const periode = searchParams.get("periode") ?? "";
  const metode = searchParams.get("metode") ?? "";
  const kasirId = searchParams.get("kasirId") ?? "";
  const perluVerifikasi = searchParams.get("perluVerifikasi") ?? "";
  const urlQuery = searchParams.get("q") ?? "";

  const [searchInput, setSearchInput] = useState(urlQuery);
  const [rows, setRows] = useState<TransaksiDTO[]>([]);
  const [offlineRows, setOfflineRows] = useState<TransaksiDTO[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: LIMIT, totalPages: 1 });
  const [ringkasan, setRingkasan] = useState<TransaksiRingkasan>(RINGKASAN_AWAL);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kasirOptions, setKasirOptions] = useState<KasirOption[]>([]);
  const [qrAktif, setQrAktif] = useState<{
    transaksiId: string;
    paymentId: string | null;
    nominal: number;
  } | null>(null);
  const [qrisConfig, setQrisConfig] = useState<{
    merchantName?: string;
    staticQrisUrl?: string;
  }>({});

  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<TransaksiDTO | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [aksi, setAksi] = useState<{ mode: "batal" | "refund"; transaksi: TransaksiDTO } | null>(
    null
  );
  const [alasan, setAlasan] = useState("");
  const [processing, setProcessing] = useState(false);
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);

  /* ---------- URL helpers ---------- */

  const updateParams = useCallback(
    (next: Record<string, string | undefined>) => {
      setSearchParams((prev) => {
        const params = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(next)) {
          if (!value || value === "ALL") params.delete(key);
          else params.set(key, value);
        }
        return params;
      });
    },
    [setSearchParams]
  );

  const filterValues: FilterValues = useMemo(
    () => ({ periode, metode, kasirId }),
    [periode, metode, kasirId]
  );

  const filters = useMemo(() => buildFilters(kasirOptions), [kasirOptions]);

  const onFilterChange = (values: FilterValues) => {
    updateParams({
      periode: values.periode,
      metode: values.metode,
      kasirId: values.kasirId,
      page: undefined,
    });
  };

  // Pencarian debounce ±300 ms, disimpan ke URL.
  useEffect(() => {
    setSearchInput(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    if (searchInput === urlQuery) return;
    const timer = setTimeout(() => {
      updateParams({ q: searchInput || undefined, page: undefined });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, urlQuery, updateParams]);

  /* ---------- Fetch ---------- */

  const params: TransaksiListParams = useMemo(() => {
    const { dari, sampai } = rentangPeriode(periode);
    return {
      q: urlQuery || undefined,
      status: activeTab.status,
      metode: metode || "ALL",
      kasirId: kasirId || undefined,
      perluVerifikasi:
        activeTab.perluVerifikasi || perluVerifikasi === "true" ? true : undefined,
      dari,
      sampai,
      page: 1,
      limit: LIMIT,
      sort: "createdAt",
      order: "desc",
    };
  }, [urlQuery, activeTab.status, activeTab.perluVerifikasi, metode, kasirId, perluVerifikasi, periode]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await transaksiApi.list({ ...params, page: 1, limit: LIMIT });
        let data = res.data;
        const jumlahHalaman = Math.min(res.meta.totalPages, MAKS_HALAMAN);
        if (jumlahHalaman > 1) {
          const lain = await Promise.all(
            Array.from({ length: jumlahHalaman - 1 }, (_, i) =>
              transaksiApi.list({ ...params, page: i + 2, limit: LIMIT })
            )
          );
          // Dedup berdasarkan id: transaksi baru bisa menggeser baris antar halaman.
          const unik = new Map(data.map((t) => [t.id, t]));
          for (const r of lain) for (const t of r.data) unik.set(t.id, t);
          data = Array.from(unik.values());
        }
        setRows(data);
        setMeta(res.meta);
        setRingkasan(res.ringkasan);
        setError(null);
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : "Gagal memuat transaksi.");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [params]
  );

  useEffect(() => {
    load();
  }, [load]);

  /* ---------- Antrean offline + opsi kasir ---------- */

  const loadOffline = useCallback(async () => {
    try {
      const ops = await offlineDb.operations.where("synced").equals(0).toArray();
      setOfflineRows(
        ops.filter((o) => o.type === "TRANSAKSI").map(offlineToTransaksi)
      );
    } catch {
      setOfflineRows([]);
    }
  }, []);

  useEffect(() => {
    loadOffline();
  }, [loadOffline, online]);

  // Opsi kasir: gabungkan daftar pengguna (bila diizinkan) dengan kasir yang
  // muncul pada data yang sedang tampil.
  useEffect(() => {
    if (!hasPermission(user, PERMISSIONS.penggunaRead)) return;
    penggunaApi
      .list()
      .then((list) =>
        setKasirOptions((prev) => {
          // Gabung per id supaya kasir dari baris tabel tidak hilang atau dobel.
          const unik = new Map(prev.map((k) => [k.value, k]));
          for (const u of list) unik.set(u.id, { value: u.id, label: u.nama });
          return Array.from(unik.values());
        })
      )
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    setKasirOptions((prev) => {
      // Dedup per id: satu kasir muncul di banyak baris, tapi opsinya cukup satu.
      const unik = new Map(prev.map((k) => [k.value, k]));
      let berubah = false;
      for (const t of rows) {
        // Id kasir bisa ada di t.user.id atau di field datar (userId/kasirId).
        const loose = t as TransaksiDTO & { userId?: string; kasirId?: string };
        const id = t.user?.id ?? loose.userId ?? loose.kasirId;
        // Tanpa id kasir, opsi tidak bisa dipakai memfilter: lewati.
        if (!id || !t.user?.nama || unik.has(id)) continue;
        unik.set(id, { value: id, label: t.user.nama });
        berubah = true;
      }
      return berubah ? Array.from(unik.values()) : prev;
    });
  }, [rows]);

  /* ---------- Realtime + fallback polling ---------- */

  useEffect(() => {
    const unsubscribe = subscribeTransaksi((event) => {
      if (event.status === "PAID" && event.metode === "QRIS") {
        toast.success(`Pembayaran QRIS ${event.kode ?? ""} diterima`);
      }
      load(true);
    });
    return () => unsubscribe?.();
  }, [load, toast]);

  const hasPending = rows.some((r) => r.paymentStatus === "PENDING");

  useEffect(() => {
    if (!hasPending) return;
    const timer = setInterval(() => load(true), 10_000);
    return () => clearInterval(timer);
  }, [hasPending, load]);

  /* ---------- Aksi ---------- */

  const openDetail = async (t: TransaksiDTO) => {
    setDetailOpen(true);
    setDetail(t);
    setDetailLoading(true);
    try {
      setDetail(await transaksiApi.detail(t.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat detail.");
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshDetail = async (id: string) => {
    try {
      setDetail(await transaksiApi.detail(id));
    } catch {
      // abaikan: list tetap di-refresh
    }
  };

  /** Buka kembali QR dinamis yang masih aktif untuk transaksi PENDING. */
  const handleTampilkanQr = async (t: TransaksiDTO) => {
    const aktif = t.payments.find((p) => p.method === "QRIS" && p.status === "PENDING");
    if (!aktif) {
      toast.info("Tidak ada QR aktif. Buat QR baru untuk melanjutkan pembayaran.");
      return;
    }
    try {
      if (!qrisConfig.staticQrisUrl) {
        const cfg = await qrisApi.getQrisConfig();
        setQrisConfig({
          merchantName: cfg.qrisMerchantName ?? undefined,
          staticQrisUrl: cfg.qrisImageUrl ?? undefined,
        });
      }
      setQrAktif({
        transaksiId: t.id,
        paymentId: aktif.id,
        nominal: aktif.amount,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membuka QRIS.");
    }
  };

  const handleUlang = async (t: TransaksiDTO) => {
    try {
      await transaksiApi.ulangQris(t.id);
      toast.success("QRIS baru dibuat. Tampilkan QR terbaru ke pelanggan.");
      setDetailOpen(false);

      // Buka halaman QRIS untuk pembayaran terbaru supaya QR bisa ditunjukkan ke pelanggan.
      // Id pembayaran baru diambil dari detail transaksi; kalau gagal, buka daftar QRIS.
      let tujuan = "/qris";
      try {
        const terbaru = await transaksiApi.detail(t.id);
        const qris = terbaru.payments.filter((p) => p.method === "QRIS");
        const aktif =
          qris.find((p) => p.status === "PENDING" || p.status === "REJECTED") ?? qris[0];
        if (aktif) tujuan = qrisPaymentUrl(aktif.id);
      } catch {
        // abaikan: tetap pindah ke daftar QRIS
      }
      navigate(tujuan);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membuat QRIS baru.");
    }
  };

  const handleCek = async (t: TransaksiDTO) => {
    try {
      const updated = await transaksiApi.cekQris(t.id);
      setDetail(updated);
      if (updated.paymentStatus === "PAID") toast.success("Pembayaran QRIS sudah diterima.");
      else toast.info("Status pembayaran belum berubah.");
      await load(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengecek status.");
    }
  };

  const bukaAksi = (mode: "batal" | "refund", transaksi: TransaksiDTO) => {
    setAksi({ mode, transaksi });
    setAlasan("");
  };

  const submitAksi = async () => {
    if (!aksi) return;
    if (alasan.trim().length < 3) {
      toast.error("Alasan minimal 3 karakter.");
      return;
    }
    setProcessing(true);
    try {
      if (aksi.mode === "batal") {
        await transaksiApi.batal(aksi.transaksi.id, alasan.trim());
        toast.success("Transaksi dibatalkan.");
      } else {
        await transaksiApi.refund(aksi.transaksi.id, alasan.trim());
        toast.success("Transaksi di-refund dan stok dikembalikan.");
      }
      setAksi(null);
      setAlasan("");
      setDetailOpen(false);
      await load(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Aksi gagal.");
    } finally {
      setProcessing(false);
    }
  };

  // Ekspor memakai filter yang sama dengan tabel, TANPA page/limit,
  // supaya yang terunduh semua transaksi hasil filter, bukan hanya 20 baris halaman ini.
  const handleExport = async (format: "csv" | "pdf") => {
    if (exporting) return;
    if (!online) {
      toast.error("Ekspor membutuhkan koneksi internet.");
      return;
    }
    if (meta.total === 0) {
      toast.info("Tidak ada transaksi untuk diekspor.");
      return;
    }
    setExporting(format);
    try {
      const { page: _page, limit: _limit, ...filter } = params;
      await transaksiApi.download(format, filter);
      toast.success(`${meta.total} transaksi diunduh sebagai ${format.toUpperCase()}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengekspor.");
    } finally {
      setExporting(null);
    }
  };

  /* ---------- Gabungkan antrean offline ---------- */

  const displayRows = useMemo(() => {
    const offlineTampil = offlineRows.filter((t) => {
      if (activeTab.status !== "ALL" && activeTab.status !== "PENDING") return false;
      if (activeTab.perluVerifikasi) return false;
      if (kasirId) return false;
      if (params.metode && params.metode !== "ALL" && params.metode !== t.metodeBayar)
        return false;
      const q = urlQuery.trim().toLowerCase();
      if (q && !t.kode.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...offlineTampil, ...rows];
  }, [
    offlineRows,
    rows,
    activeTab.status,
    activeTab.perluVerifikasi,
    kasirId,
    params.metode,
    urlQuery,
  ]);

  /* ---------- Kolom ---------- */
  // Responsif (mobile-first):
  //  < md  : Transaksi (kode + tanggal + pelanggan + metode + status bertumpuk), Total, Aksi
  //  md    : + Metode, Status
  //  xl    : + Tanggal & Waktu, Pelanggan, Kasir (tidak lagi bertumpuk di bawah kode)

  const HIDE_BELOW_MD = "hidden md:table-cell";
  const HIDE_BELOW_XL = "hidden xl:table-cell";

  const columns: DataTableColumn<TransaksiDTO>[] = [
    {
      id: "kode",
      header: "Transaksi",
      nowrap: true,
      className: "pr-3",
      cell: (t) => (
        <div className="flex min-w-0 flex-col gap-1">
          <span
            title={t.kode}
            className="font-mono-label whitespace-nowrap text-xs font-semibold sm:text-sm"
          >
            <span className="md:hidden">{singkatKode(t.kode)}</span>
            <span className="hidden md:inline">{t.kode}</span>
          </span>

          {/* < xl: tanggal & pelanggan ikut di bawah kode */}
          <span className="block max-w-[14rem] truncate text-[11px] text-app-muted xl:hidden sm:text-xs">
            {formatTanggalWaktu(t.createdAt)} · {t.pelanggan?.nama ?? "Umum"}
          </span>

          {/* < md: metode & status ikut di bawah kode */}
          <div className="flex flex-wrap items-center gap-1 md:hidden">
            <MetodeBayarBadge metode={t.metodeBayar} />
            <StatusBadges t={t} />
          </div>
        </div>
      ),
    },
    {
      id: "tanggal",
      header: "Tanggal & Waktu",
      width: "11rem",
      nowrap: true,
      className: `text-sm text-app-muted ${HIDE_BELOW_XL}`,
      headerClassName: HIDE_BELOW_XL,
      cell: (t) => formatTanggalWaktu(t.createdAt),
    },
    {
      id: "pelanggan",
      header: "Pelanggan",
      width: "10rem",
      className: `text-sm ${HIDE_BELOW_XL}`,
      headerClassName: HIDE_BELOW_XL,
      cell: (t) => (
        <span className="block max-w-[10rem] truncate">{t.pelanggan?.nama ?? "Umum"}</span>
      ),
    },
    {
      id: "kasir",
      header: "Kasir",
      width: "9rem",
      className: `text-sm ${HIDE_BELOW_XL}`,
      headerClassName: HIDE_BELOW_XL,
      cell: (t) => (
        <span className="block max-w-[9rem] truncate" title={t.user?.nama ?? undefined}>
          {t.user?.nama ?? "-"}
        </span>
      ),
    },
    {
      id: "total",
      header: "Total",
      width: "8rem",
      align: "right",
      nowrap: true,
      className:
        "font-mono-label whitespace-nowrap text-xs font-semibold tabular-nums sm:text-sm",
      cell: (t) => formatRupiah(t.total),
    },
    {
      id: "metode",
      header: "Metode",
      width: "8rem",
      nowrap: true,
      className: HIDE_BELOW_MD,
      headerClassName: HIDE_BELOW_MD,
      cell: (t) => <MetodeBayarBadge metode={t.metodeBayar} />,
    },
    {
      id: "status",
      header: "Status",
      width: "10rem",
      className: HIDE_BELOW_MD,
      headerClassName: HIDE_BELOW_MD,
      cell: (t) => <StatusBadges t={t} />,
    },
    {
      id: "aksi",
      header: "Aksi",
      width: "5rem",
      align: "center",
      headerClassName: "text-center",
      cell: (t) => (
        <RowActions
          t={t}
          canRefund={canRefund}
          onDetail={openDetail}
          onCek={handleCek}
          onPrint={printStruk}
          onBatal={(trx) => bukaAksi("batal", trx)}
          onRefund={(trx) => bukaAksi("refund", trx)}
        />
      ),
    },
  ];

  const butuhVerifikasi = rows.some((r) => r.perluVerifikasi);

  return (
    <>
      {/* Halaman setinggi layar, body tidak scroll. Judul, ringkasan, toolbar,
          dan pagination tetap; hanya baris tabel yang scroll (scrollInside). */}
      <div
        ref={pageRef}
        style={{ fontFamily: FONT_STACK }}
        className="mx-auto flex w-full min-w-0 max-w-7xl flex-col space-y-3 sm:space-y-6 h-[calc(100dvh-var(--page-offset,7rem))] lg:space-y-4"
      >
        {/* Judul kiri, tombol menu kanan, tetap satu baris di HP */}
        <PageHeader
          className="shrink-0 !flex-row !items-center !justify-between gap-3"
          title="Riwayat Transaksi"
          actions={
            <div className="ml-auto flex shrink-0 items-center">
              <HeaderMenu
                label="Menu riwayat transaksi"
                items={[
                  {
                    label: exporting === "csv" ? "Mengunduh CSV..." : "Unduh CSV",
                    icon: <Download className="h-4 w-4" />,
                    disabled: exporting !== null,
                    onClick: () => handleExport("csv"),
                  },
                  {
                    label: exporting === "pdf" ? "Mengunduh PDF..." : "Unduh PDF",
                    icon: <Download className="h-4 w-4" />,
                    disabled: exporting !== null,
                    onClick: () => handleExport("pdf"),
                  },
                ]}
              />
            </div>
          }
        />

        {(!online || butuhVerifikasi) && (
          <div className="shrink-0 space-y-2 text-xs sm:space-y-3 sm:text-sm">
            {!online && (
              <Alert tone="warning" title="Anda sedang offline">
                <span className="hidden sm:inline">
                  Data yang tampil mungkin belum terbaru. Pembayaran QRIS dan ekspor membutuhkan
                  koneksi internet.
                </span>
                <span className="sm:hidden">Data mungkin belum terbaru.</span>
              </Alert>
            )}
            {butuhVerifikasi && (
              <Alert tone="warning" title="Ada nominal QRIS yang perlu diverifikasi">
                Buka tab Perlu Verifikasi untuk melihat transaksinya.
              </Alert>
            )}
          </div>
        )}

        {/* Disembunyikan di HP landscape (layar pendek) supaya tabel punya ruang */}
        <div className="shrink-0 [@media(max-height:520px)]:hidden">
          <StatGroup cols={2} className="grid-cols-2">
            <Stat
              label="Total Penjualan"
              value={formatRupiah(ringkasan.totalPenjualan)}
              valueClassName="truncate text-lg sm:text-2xl"
            />
            <Stat
              label="Jumlah Transaksi"
              value={ringkasan.jumlahTransaksi}
              suffix="transaksi"
              valueClassName="text-lg sm:text-2xl"
            />
          </StatGroup>
        </div>

        {/* Enam tab: di HP digeser horizontal, scrollbar disembunyikan */}
        <div className="-mx-1 shrink-0 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="min-w-max">
            <Tabs
              items={TAB_STATUS.map((t) => ({ id: t.id, label: t.label, content: null }))}
              value={tab}
              onValueChange={(next) =>
                updateParams({ tab: next, perluVerifikasi: undefined, page: undefined })
              }
              panelClassName="hidden"
            />
          </div>
        </div>

        <div className="min-h-0 min-w-0 flex-1">
          <DataTable
            columns={columns}
            scrollInside
            data={displayRows}
            getRowId={getTransaksiId}
            loading={loading}
            error={error}
            onRetry={() => load()}
            emptyTitle="Belum ada transaksi"
            emptyDescription="Transaksi yang sesuai filter akan muncul di sini."
            search={searchInput}
            onSearchChange={setSearchInput}
            searchPlaceholder="Cari kode, pelanggan, produk, referensi QRIS..."
            filters={filters}
            filterValues={filterValues}
            onFilterChange={onFilterChange}
            onRowClick={openDetail}
            noun="transaksi"
          />
        </div>
      </div>

      {/* Drawer & modal di luar wrapper, seperti AddKasbonForm di Piutang */}
      <TransaksiDetailDrawer
        open={detailOpen}
        transaksi={detail}
        loading={detailLoading}
        canRefund={canRefund}
        onClose={() => setDetailOpen(false)}
        onTampilkanQr={handleTampilkanQr}
        onUlang={handleUlang}
        onCek={handleCek}
        onBatal={(t) => bukaAksi("batal", t)}
        onRefund={(t) => bukaAksi("refund", t)}
        onPrint={printStruk}
      />

      <QrisDinamisDrawer
        transaksiId={qrAktif?.transaksiId ?? null}
        paymentId={qrAktif?.paymentId}
        nominal={qrAktif?.nominal ?? 0}
        merchantName={qrisConfig.merchantName}
        staticQrisUrl={qrisConfig.staticQrisUrl}
        onClose={() => setQrAktif(null)}
        onPaid={() => {
          setQrAktif(null);
          void load(true);
        }}
      />

      <Modal
        open={Boolean(aksi)}
        onClose={() => {
          if (!processing) setAksi(null);
        }}
        title={aksi?.mode === "refund" ? "Refund Transaksi" : "Batalkan Transaksi"}
        description={
          aksi ? `${aksi.transaksi.kode}, ${formatRupiah(aksi.transaksi.total)}` : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setAksi(null)} disabled={processing}>
              Batal
            </Button>
            <Button variant="danger" loading={processing} onClick={submitAksi}>
              {aksi?.mode === "refund" ? "Ya, Refund" : "Ya, Batalkan"}
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          <p className="text-sm text-app-muted">
            {aksi?.mode === "refund"
              ? "Refund mengembalikan stok dan menandai transaksi sebagai refund. Tindakan ini tercatat di audit log."
              : "Pembatalan menghentikan pembayaran QRIS yang masih menunggu dan tercatat di audit log."}
          </p>
          <Textarea
            aria-label="Alasan"
            placeholder="Alasan (minimal 3 karakter)"
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            className="text-base sm:text-sm"
          />
        </div>
      </Modal>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Sub-komponen                                                               */
/* -------------------------------------------------------------------------- */

/** Sisa waktu QR yang terus berdetak selama baris masih tampil. */
function SisaWaktuQr({ kedaluwarsa }: { kedaluwarsa: string }) {
  const [teks, setTeks] = useState(() => sisaWaktuQr(kedaluwarsa));

  useEffect(() => {
    const timer = setInterval(() => setTeks(sisaWaktuQr(kedaluwarsa)), 1000);
    return () => clearInterval(timer);
  }, [kedaluwarsa]);

  if (!teks) return null;
  return (
    <span
      className={`text-[11px] tabular-nums ${
        teks === "Kedaluwarsa" ? "text-danger" : "text-warning"
      }`}
    >
      {teks}
    </span>
  );
}

function StatusBadges({ t }: { t: TransaksiDTO }) {
  if (t.offline) {
    return (
      <div className="flex flex-wrap items-center gap-1">
        <Badge tone="warning">Belum tersinkron</Badge>
      </div>
    );
  }

  const s = STATUS_META[t.paymentStatus];
  const aktifQris =
    t.metodeBayar === "QRIS" && t.paymentStatus === "PENDING"
      ? t.payments.find((p) => p.status === "PENDING")
      : undefined;
  const label =
    t.paymentStatus === "PENDING" && t.metodeBayar === "QRIS"
      ? "Menunggu bayar"
      : s.label;

  return (
    <div className="flex flex-wrap items-center gap-1">
      <Badge tone={s.tone}>{label}</Badge>
      {aktifQris?.kedaluwarsaPada && (
        <SisaWaktuQr kedaluwarsa={aktifQris.kedaluwarsaPada} />
      )}
      {t.perluVerifikasi && <Badge tone="danger">Cek nominal</Badge>}
    </div>
  );
}

type RowAction = {
  label: string;
  Icon: typeof Eye;
  run: (t: TransaksiDTO) => void;
  danger?: boolean;
};

function RowActions({
  t,
  canRefund,
  onDetail,
  onCek,
  onPrint,
  onBatal,
  onRefund,
}: {
  t: TransaksiDTO;
  canRefund: boolean;
  onDetail: (t: TransaksiDTO) => void;
  onCek: (t: TransaksiDTO) => void;
  onPrint: (t: TransaksiDTO) => void;
  onBatal: (t: TransaksiDTO) => void;
  onRefund: (t: TransaksiDTO) => void;
}) {
  const pendingQris = t.paymentStatus === "PENDING" && t.metodeBayar === "QRIS";
  const paid = t.paymentStatus === "PAID";

  if (t.offline) return <span className="text-xs text-app-muted">Menunggu sinkron</span>;

  // Aksi biasa, lalu aksi berbahaya dipisah garis di menu.
  const primary: RowAction[] = [
    { label: "Lihat Detail", Icon: Eye, run: onDetail },
    { label: "Cetak Ulang Struk", Icon: Printer, run: onPrint },
    { label: "Cek Status QRIS", Icon: RefreshCw, run: onCek },
  ].filter((a) =>
    a.label === "Lihat Detail"
      ? true
      : a.label === "Cetak Ulang Struk"
        ? paid
        : pendingQris
  );

  const destructive: RowAction[] = [
    { label: "Batalkan", Icon: Ban, run: onBatal, danger: true },
    { label: "Refund", Icon: Undo2, run: onRefund, danger: true },
  ].filter((a) =>
    a.label === "Batalkan" ? pendingQris && canRefund : paid && canRefund
  );

  return (
    // Klik tombol aksi tidak boleh ikut membuka detail baris.
    <div onClick={(e) => e.stopPropagation()}>
      {/* Desktop / tablet: ikon langsung tampil, seperti halaman Pelanggan */}
      <div className="hidden items-center justify-center gap-1 whitespace-nowrap sm:flex">
        {primary.map(({ label, Icon, run, danger }) => (
          <IconButton
            key={label}
            label={label}
            title={label}
            icon={<Icon className={`h-4 w-4 ${danger ? "text-danger" : ""}`} />}
            variant="ghost"
            size="sm"
            onClick={() => run(t)}
          />
        ))}
        {primary.length > 0 && destructive.length > 0 && (
          <span aria-hidden="true" className="mx-1 h-4 w-px bg-app-border" />
        )}
        {destructive.map(({ label, Icon, run, danger }) => (
          <IconButton
            key={label}
            label={label}
            title={label}
            icon={<Icon className={`h-4 w-4 ${danger ? "text-danger" : ""}`} />}
            variant="ghost"
            size="sm"
            onClick={() => run(t)}
          />
        ))}
      </div>

      {/* HP: satu tombol titik tiga + dropdown */}
      <div className="flex justify-center sm:hidden">
        <Menu
          trigger={
            <span className="inline-flex">
              <IconButton
                label={`Aksi ${t.kode}`}
                icon={<MoreVertical className="h-4 w-4" />}
                variant="ghost"
                size="sm"
              />
            </span>
          }
        >
          <div className="flex flex-col p-1" onClick={(e) => e.stopPropagation()}>
            {primary.map(({ label, Icon, run, danger }) => (
              <button
                key={label}
                type="button"
                onClick={() => run(t)}
                className={`${MENU_ITEM} ${danger ? "text-danger" : "text-app-text"}`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
            {primary.length > 0 && destructive.length > 0 && (
              <div className="my-1 border-t border-app-border" />
            )}
            {destructive.map(({ label, Icon, run }) => (
              <button
                key={label}
                type="button"
                onClick={() => run(t)}
                className={`${MENU_ITEM} text-danger`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
        </Menu>
      </div>
    </div>
  );
}