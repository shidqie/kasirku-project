import {
  useCallback,
  useDeferredValue,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Copy,
  ExternalLink,
  FileDown,
  Plus,
  ReceiptText,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import { usePageScrollLockOnMobile } from "../hooks/usePageScrollLockOnMobile";
import { AddButton } from "@/components/ui/AppButtons";
import { Tooltip } from "@/components/ui/Tooltip";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import type { PiutangKasbon, PiutangSummaryItem } from "../types";
import { piutangApi } from "../api";
import { Stat, StatGroup } from "@/components/ui/Stat";
import { PiutangHeaderMenu } from "../components/PiutangHeaderMenu";
import { EksporPdfPiutangModal } from "../components/EksporPdfPiutangModal";
import { PiutangRowMenu } from "../components/PiutangRowMenu";
import { AddKasbonForm } from "../components/AddKasbonForm";
import { PayItemModal } from "../components/PayItemModal";
import { usePiutang } from "../hooks/usePiutang";
import { usePayKasbon } from "../hooks/usePayKasbon";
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

  // Kolom input selalu langsung mengikuti ketikan; penyaringan tabel boleh
  // tertinggal sebentar supaya mengetik tetap mulus saat datanya banyak.
  const deferredQuery = useDeferredValue(query);

  const [openAdd, setOpenAdd] = useState(false);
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

  // Pola muat sama dengan Pelanggan: load() biasa, load(true) diam-diam setelah aksi
  const { data, loading, error, reload } = usePiutang("");
  const silentReload = useCallback(() => reload(true), [reload]);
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

  // Klik di mana saja pada baris membuka detail. Klik pada tombol/menu diabaikan.
  const handleRowClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as Element;
    if (target.closest("button, a, input, label, [role='menu'], [role='menuitem']")) return;

    const id = target
      .closest("tbody tr")
      ?.querySelector<HTMLElement>("[data-pelanggan-id]")?.dataset.pelangganId;
    if (id) navigate(`/piutang/${id}`);
  };

  // Aksi menu header.
  const unduhPdf = async () => {
    if (pdfLoading) return;
    // Yang dicetak adalah baris yang sedang tampil (pencarian + filter aktif).
    if (filtered.length === 0) {
      toast.info("Belum ada data untuk diunduh.");
      return;
    }

    // Keterangan filter ikut dicetak supaya isi PDF tidak membingungkan.
    const labelOf = (key: string, value: string) =>
      FILTERS.find((f) => f.key === key)?.options.find((o) => o.value === value)
        ?.label;
    const bagian: string[] = [];
    if (query.trim()) bagian.push(`Pencarian: "${query.trim()}"`);
    for (const [key, value] of Object.entries(filterValues)) {
      if (!value) continue;
      const label = labelOf(key, value);
      if (label) bagian.push(label);
    }
    const keterangan =
      bagian.length > 0 ? `Data terfilter — ${bagian.join(" · ")}` : undefined;

    setPdfLoading(true);
    try {
      await buatPdfDaftarPiutang({
        items: filtered,
        muatKasbon: muatKasbonPelanggan,
        totalSisa: data?.ringkasan.totalSisa ?? 0,
        keterangan,
      });
      toast.success("PDF berhasil diunduh.");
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
      label: pdfLoading ? "Menyiapkan PDF..." : "Unduh PDF (hasil filter)",
      icon: <FileDown className="h-4 w-4" />,
      onClick: unduhPdf,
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
      </div>

      <EksporPdfPiutangModal
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        items={items}
      />

      <AddKasbonForm open={openAdd && canCreatePiutang} onClose={() => setOpenAdd(false)} onSuccess={silentReload} />

      <PayItemModal
        open={Boolean(payTarget && payKasbonGabungan) && canPayPiutang}
        onClose={tutupBayar}
        kasbon={payKasbonGabungan}
        loading={paying}
        onConfirm={async (itemIds, metode, bukti) => {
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
          // Backend PER_ITEM hanya menerima barang dari satu kasbon,
          // jadi barang yang dipilih dipisah per kasbon asalnya.
          for (const [i, kasbon] of payKasbon.entries()) {
            const ids = itemIds.filter((id) =>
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