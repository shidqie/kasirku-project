import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentType } from "react";
import { Check, Link2, MoreVertical, RefreshCw, X, ZoomIn } from "lucide-react";
import {
  Badge,
  Button,
  ConfirmDialog,
  IconButton,
  Menu,
  Modal,
  Select,
  Textarea,
} from "@/components/ui";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { useToast } from "@/hooks/useToast";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { subscribeTransaksi } from "@/lib/realtime";
import { usePageScrollLockOnMobile } from "@/features/transaksi/hooks/usePageScrollLockOnMobile";
import { qrisApi } from "../api";
import type { QrisPaymentRecord } from "../types";
import { transaksiApi } from "@/features/transaksi/api";
import type { TransaksiDTO } from "@/features/transaksi/types";

/* -------------------------------------------------------------------------- */
/* Konstanta & helper                                                         */
/* -------------------------------------------------------------------------- */

type TabId = "menunggu" | "yatim";

const getPaymentId = (p: QrisPaymentRecord) => p.id;

const MENU_ITEM =
  "flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-app-subtle disabled:opacity-50";

const Dash = () => <span className="text-app-muted/50">–</span>;

const cocok = (q: string, ...fields: Array<string | null | undefined>) =>
  fields.some((f) => (f ?? "").toLowerCase().includes(q));

/* -------------------------------------------------------------------------- */
/* Halaman                                                                    */
/* -------------------------------------------------------------------------- */

export function VerifikasiPembayaranPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  usePageScrollLockOnMobile(pageRef);

  const toast = useToast();

  const [items, setItems] = useState<QrisPaymentRecord[]>([]);
  const [orphans, setOrphans] = useState<QrisPaymentRecord[]>([]);
  const [pendingTrx, setPendingTrx] = useState<TransaksiDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const [tab, setTab] = useState<TabId>("menunggu");
  const [query, setQuery] = useState("");

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<QrisPaymentRecord | null>(null);
  const [rejectTarget, setRejectTarget] = useState<QrisPaymentRecord | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [linkTarget, setLinkTarget] = useState<QrisPaymentRecord | null>(null);
  const [linkTrxId, setLinkTrxId] = useState("");

  // Id pembayaran yang sudah pernah tampil, untuk mendeteksi data baru saat refresh otomatis.
  const knownIds = useRef<Set<string>>(new Set());

  // silent = refresh latar belakang: tanpa spinner dan tanpa menimpa tampilan dengan error.
  const loadWaiting = useCallback(
    async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const [list, orphanList, pending] = await Promise.all([
        qrisApi.getWaitingPayments(),
        qrisApi.getOrphanPayments().catch(() => [] as QrisPaymentRecord[]),
        transaksiApi
          .list({ status: "PENDING", metode: "QRIS", limit: 100 })
          .then((res) => res.data)
          .catch(() => [] as TransaksiDTO[]),
      ]);
      if (silent) {
        const baru = list.filter((r) => !knownIds.current.has(r.id));
        if (baru.length > 0) {
          toast.info(
            baru.length === 1
              ? "Ada pembayaran baru menunggu verifikasi."
              : `Ada ${baru.length} pembayaran baru menunggu verifikasi.`
          );
        }
      }
      knownIds.current = new Set(list.map((r) => r.id));
      setItems(list);
      setOrphans(orphanList);
      setPendingTrx(pending);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : "Gagal memuat daftar verifikasi.");
      }
    } finally {
      if (!silent) setLoading(false);
    }
    },
    [toast]
  );

  useEffect(() => {
    loadWaiting();
  }, [loadWaiting]);

  // Data baru masuk otomatis, tanpa perlu muat ulang halaman:
  // 1) realtime (SSE) saat ada perubahan transaksi/pembayaran,
  // 2) polling 10 detik sebagai cadangan (mis. bukti diunggah tanpa event SSE),
  // 3) segarkan saat tab kembali aktif.
  useEffect(() => {
    const unsubscribe = subscribeTransaksi(() => loadWaiting(true));
    return () => unsubscribe?.();
  }, [loadWaiting]);

  useEffect(() => {
    const segarkan = () => {
      if (document.visibilityState === "visible") loadWaiting(true);
    };
    const timer = setInterval(segarkan, 10_000);
    document.addEventListener("visibilitychange", segarkan);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", segarkan);
    };
  }, [loadWaiting]);

  /* ---------- Aksi ---------- */

  const handleConfirmVerify = async () => {
    if (!verifyTarget) return;
    setProcessing(true);
    try {
      await qrisApi.verifyPayment(verifyTarget.id);
      toast.success(`Pembayaran ${verifyTarget.transaction?.kode ?? ""} berhasil diverifikasi.`);
      setVerifyTarget(null);
      await loadWaiting();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memverifikasi pembayaran.");
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 3) {
      toast.error("Alasan penolakan minimal 3 karakter.");
      return;
    }
    setProcessing(true);
    try {
      await qrisApi.rejectPayment(rejectTarget.id, rejectReason.trim());
      toast.info(`Pembayaran ${rejectTarget.transaction?.kode ?? ""} ditolak.`);
      setRejectTarget(null);
      setRejectReason("");
      await loadWaiting();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menolak pembayaran.");
    } finally {
      setProcessing(false);
    }
  };

  const handleLink = async () => {
    if (!linkTarget || !linkTrxId) return;
    setProcessing(true);
    try {
      await qrisApi.linkPayment(linkTarget.id, linkTrxId);
      toast.success("Pembayaran berhasil ditautkan ke transaksi.");
      setLinkTarget(null);
      setLinkTrxId("");
      await loadWaiting();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menautkan pembayaran.");
    } finally {
      setProcessing(false);
    }
  };

  /* ---------- Data tampil ---------- */

  // Tab "yatim" hanya ada kalau datanya ada; kalau habis, kembali ke tab utama.
  const activeTab: TabId = orphans.length > 0 ? tab : "menunggu";

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((r) =>
      cocok(q, r.transaction?.kode, r.transaction?.pelanggan?.nama, r.paymentReference)
    );
  }, [items, query]);

  const filteredOrphans = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orphans;
    return orphans.filter((r) =>
      cocok(q, r.referensiProvider, r.paymentReference, r.namaPembayar, r.issuer)
    );
  }, [orphans, query]);

  /* ---------- Kolom ---------- */
  // Breakpoint (mobile-first), mengikuti halaman Riwayat dan Pelanggan:
  //  < md  : Transaksi (+ pelanggan, waktu, status bertumpuk), Total, Aksi
  //  md    : + Pelanggan
  //  lg    : + Status
  //  xl    : + Waktu upload

  const columnsMenunggu: DataTableColumn<QrisPaymentRecord>[] = [
    {
      id: "transaksi",
      header: "Transaksi",
      className: "min-w-[120px]",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold tabular-nums text-app-text sm:text-sm">
            {r.transaction?.kode ?? "-"}
          </p>
          <p className="truncate text-xs text-app-muted">{r.paymentReference}</p>
        </div>
      ),
    },
    {
      id: "pelanggan",
      header: "Pelanggan",
      width: "10rem",
      hideBelow: "md",
      className: "text-sm",
      cell: (r) => <span className="line-clamp-1">{r.transaction?.pelanggan?.nama ?? "Umum"}</span>,
      mobileCell: (r) => r.transaction?.pelanggan?.nama ?? "Umum",
    },
    {
      id: "waktu",
      header: "Waktu upload",
      width: "9.5rem",
      hideBelow: "xl",
      nowrap: true,
      className: "text-sm text-app-muted",
      cell: (r) => (r.proofUploadedAt ? formatTanggal(r.proofUploadedAt) : <Dash />),
      mobileCell: (r) =>
        r.proofUploadedAt ? (
          <span className="whitespace-nowrap">{formatTanggal(r.proofUploadedAt)}</span>
        ) : null,
    },
    {
      id: "status",
      header: "Status",
      width: "11rem",
      hideBelow: "lg",
      cell: () => <Badge tone="warning">Menunggu Verifikasi</Badge>,
      mobileCell: () => <Badge tone="warning">Menunggu Verifikasi</Badge>,
    },
    {
      id: "total",
      header: "Total",
      align: "right",
      nowrap: true,
      headerClassName: "w-24 lg:w-32",
      className: "whitespace-nowrap text-xs font-medium tabular-nums sm:text-sm",
      cell: (r) => formatRupiah(r.amount),
    },
    {
      id: "aksi",
      header: "Aksi",
      align: "center",
      headerClassName: "w-12 sm:w-32",
      cell: (r) => (
        <RowActions
          label={`Aksi ${r.transaction?.kode ?? r.paymentReference}`}
          actions={[
            {
              label: "Lihat Bukti",
              Icon: ZoomIn,
              run: () => r.proofSignedUrl && setPreviewUrl(r.proofSignedUrl),
              show: Boolean(r.proofSignedUrl),
            },
            {
              label: "Tolak",
              Icon: X,
              run: () => {
                setRejectTarget(r);
                setRejectReason("");
              },
              show: true,
              danger: true,
            },
            {
              label: "Terima Pembayaran",
              Icon: Check,
              run: () => setVerifyTarget(r),
              show: true,
            },
          ]}
        />
      ),
    },
  ];

  const columnsYatim: DataTableColumn<QrisPaymentRecord>[] = [
    {
      id: "referensi",
      header: "Referensi",
      className: "min-w-[120px]",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold tabular-nums text-app-text sm:text-sm">
            {r.referensiProvider ?? r.paymentReference}
          </p>
          <p className="truncate text-xs text-app-muted">{r.namaPembayar ?? "-"}</p>
        </div>
      ),
    },
    {
      id: "penerbit",
      header: "Penerbit",
      width: "9rem",
      hideBelow: "md",
      className: "text-sm",
      cell: (r) => r.issuer || <Dash />,
      mobileCell: (r) => r.issuer ?? null,
    },
    {
      id: "dibayar",
      header: "Dibayar",
      width: "9.5rem",
      hideBelow: "lg",
      nowrap: true,
      className: "text-sm text-app-muted",
      cell: (r) => (r.dibayarPada ? formatTanggal(r.dibayarPada) : <Dash />),
      mobileCell: (r) =>
        r.dibayarPada ? <span className="whitespace-nowrap">{formatTanggal(r.dibayarPada)}</span> : null,
    },
    {
      id: "nominal",
      header: "Nominal",
      align: "right",
      nowrap: true,
      headerClassName: "w-24 lg:w-32",
      className: "whitespace-nowrap text-xs font-medium tabular-nums sm:text-sm",
      cell: (r) => formatRupiah(r.amount),
    },
    {
      id: "aksi",
      header: "Aksi",
      align: "center",
      headerClassName: "w-12 sm:w-20",
      cell: (r) => (
        <RowActions
          label={`Aksi ${r.referensiProvider ?? r.paymentReference}`}
          actions={[
            {
              label: "Tautkan",
              Icon: Link2,
              run: () => {
                setLinkTarget(r);
                setLinkTrxId("");
              },
              show: true,
            },
          ]}
        />
      ),
    },
  ];

  const isYatim = activeTab === "yatim";

  return (
    <>
      {/* Halaman setinggi layar, body tidak scroll. Judul, tab, dan toolbar tetap;
          hanya baris tabel yang scroll di dalam (DataTable scrollInside). */}
      <div
        ref={pageRef}
        className="mx-auto flex w-full min-w-0 max-w-7xl flex-col space-y-3 sm:space-y-6 h-[calc(100dvh-var(--page-offset,7rem))] lg:space-y-4"
      >
        <header className="flex shrink-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold leading-tight tracking-tight sm:text-xl lg:text-2xl">
              Verifikasi Pembayaran
            </h1>
            <p className="hidden truncate text-sm text-app-muted sm:block">
              Periksa bukti transfer QRIS statis sebelum menyelesaikan transaksi.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <IconButton
              label="Muat ulang"
              title="Muat ulang"
              icon={<RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />}
              variant="outline"
              onClick={() => loadWaiting()}
              disabled={loading}
            />
          </div>
        </header>

        {orphans.length > 0 && (
          <div className="flex shrink-0 items-center gap-2">
            <Button
              size="sm"
              variant={isYatim ? "outline" : "primary"}
              onClick={() => setTab("menunggu")}
            >
              Menunggu ({items.length})
            </Button>
            <Button
              size="sm"
              variant={isYatim ? "primary" : "outline"}
              onClick={() => setTab("yatim")}
            >
              Pembayaran Yatim ({orphans.length})
            </Button>
          </div>
        )}

        {isYatim && (
          <p className="shrink-0 text-xs text-app-muted sm:text-sm">
            Dana masuk tanpa transaksi yang cocok. Tautkan manual ke transaksi QRIS yang menunggu.
          </p>
        )}

        <div className="min-h-0 min-w-0 flex-1">
          <DataTable
            key={activeTab}
            columns={isYatim ? columnsYatim : columnsMenunggu}
            scrollInside
            data={isYatim ? filteredOrphans : filteredItems}
            getRowId={getPaymentId}
            loading={loading}
            error={error}
            onRetry={() => loadWaiting()}
            search={query}
            onSearchChange={setQuery}
            searchPlaceholder={
              isYatim
                ? "Cari referensi, pembayar, atau penerbit..."
                : "Cari kode, pelanggan, atau referensi..."
            }
            noun={isYatim ? "pembayaran" : "pembayaran"}
            emptyTitle={
              isYatim
                ? "Tidak ada pembayaran yatim"
                : query.trim()
                  ? "Pembayaran tidak ditemukan"
                  : "Tidak ada pembayaran menunggu verifikasi"
            }
            emptyDescription={
              query.trim()
                ? `Tidak ada hasil untuk "${query.trim()}".`
                : "Pembayaran QRIS yang sudah mengunggah bukti akan muncul di sini."
            }
          />
        </div>
      </div>

      {/* Dialog & modal di luar wrapper, seperti halaman lain */}
      <Modal
        open={Boolean(previewUrl)}
        onClose={() => setPreviewUrl(null)}
        title="Bukti Pembayaran QRIS"
        size="lg"
      >
        {previewUrl && (
          <div className="flex justify-center">
            <img
              src={previewUrl}
              alt="Bukti pembayaran"
              className="max-h-[70vh] w-auto rounded-lg object-contain"
            />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(verifyTarget)}
        onClose={() => setVerifyTarget(null)}
        onConfirm={handleConfirmVerify}
        tone="primary"
        loading={processing}
        title="Terima Pembayaran QRIS"
        description={
          verifyTarget
            ? `Pastikan dana sebesar ${formatRupiah(verifyTarget.amount)} untuk transaksi ${verifyTarget.transaction?.kode ?? ""} sudah masuk ke rekening toko.`
            : undefined
        }
        confirmLabel="Terima Pembayaran"
      />

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => {
          if (!processing) setRejectTarget(null);
        }}
        title="Tolak Pembayaran"
        size="sm"
        footer={
          <>
            <Button variant="outline" disabled={processing} onClick={() => setRejectTarget(null)}>
              Batal
            </Button>
            <Button
              variant="danger"
              loading={processing}
              disabled={rejectReason.trim().length < 3}
              onClick={handleConfirmReject}
            >
              Tolak Pembayaran
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-app-muted">
            Masukkan alasan penolakan agar pelanggan dapat mengunggah ulang bukti yang valid.
          </p>
          <Textarea
            aria-label="Alasan penolakan"
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Contoh: Bukti pembayaran tidak valid atau nominal tidak sesuai"
            className="text-base sm:text-sm"
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(linkTarget)}
        onClose={() => {
          if (!processing) setLinkTarget(null);
        }}
        title="Tautkan Pembayaran Yatim"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setLinkTarget(null)} disabled={processing}>
              Batal
            </Button>
            <Button onClick={handleLink} loading={processing} disabled={!linkTrxId}>
              Tautkan
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-app-muted">
            Pilih transaksi QRIS yang masih menunggu pembayaran. Bila nominal cocok, transaksi
            otomatis menjadi berhasil dan stok berkurang.
          </p>
          {linkTarget && (
            <p className="text-sm text-app-text">
              Nominal dana masuk: <strong>{formatRupiah(linkTarget.amount)}</strong>
            </p>
          )}
          <Select
            aria-label="Pilih transaksi"
            value={linkTrxId}
            onChange={(e) => setLinkTrxId(e.target.value)}
            options={[
              { value: "", label: "-- Pilih transaksi --" },
              ...pendingTrx.map((t) => ({
                value: t.id,
                label: `${t.kode} · ${formatRupiah(t.total)}`,
              })),
            ]}
          />
        </div>
      </Modal>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Sub-komponen                                                               */
/* -------------------------------------------------------------------------- */

type RowAction = {
  label: string;
  Icon: ComponentType<{ className?: string }>;
  run: () => void;
  show: boolean;
  danger?: boolean;
};

/** Ikon langsung tampil mulai sm, di HP jadi satu tombol titik tiga + dropdown. */
function RowActions({ label, actions }: { label: string; actions: RowAction[] }) {
  const visible = actions.filter((a) => a.show);

  return (
    // Klik tombol aksi tidak boleh ikut memicu klik baris.
    <div onClick={(e) => e.stopPropagation()}>
      <div className="hidden items-center justify-center gap-1 whitespace-nowrap sm:flex">
        {visible.map(({ label: l, Icon, run, danger }) => (
          <IconButton
            key={l}
            label={l}
            title={l}
            icon={<Icon className={`h-4 w-4 ${danger ? "text-danger" : ""}`} />}
            variant="ghost"
            size="sm"
            onClick={run}
          />
        ))}
      </div>

      <div className="flex justify-center sm:hidden">
        <Menu
          trigger={
            <span className="inline-flex">
              <IconButton
                label={label}
                icon={<MoreVertical className="h-4 w-4" />}
                variant="ghost"
                size="sm"
              />
            </span>
          }
        >
          <div className="flex flex-col p-1" onClick={(e) => e.stopPropagation()}>
            {visible.map(({ label: l, Icon, run, danger }) => (
              <button
                key={l}
                type="button"
                onClick={run}
                className={`${MENU_ITEM} ${danger ? "text-danger" : "text-app-text"}`}
              >
                <Icon className="h-4 w-4" />
                {l}
              </button>
            ))}
          </div>
        </Menu>
      </div>
    </div>
  );
}