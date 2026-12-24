import { useMemo, useRef, useState } from "react";
import { CreditCard, ImagePlus } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import {
  encodeImageFile,
  type EncodedImagePayload,
} from "@/lib/image-upload";
import { Modal } from "@/components/ui";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import { jam, tgl } from "./KasbonDetailDrawer";

/* ------------------------------------------------------------------ */
/* Bukti pembayaran: thumbnail + pratinjau layar penuh                 */
/* ------------------------------------------------------------------ */

/** Metode QRIS (apa pun penulisannya) wajib punya bukti pembayaran. */
export const isQris = (metode: unknown) => String(metode ?? "").toUpperCase().includes("QRIS");

export function BuktiPembayaran({
  url,
  metode,
  size = "md",
}: {
  url: string | null;
  metode: unknown;
  /** sm = thumbnail tabel (40px), md = thumbnail panel detail (64px). */
  size?: "sm" | "md";
}) {
  const [open, setOpen] = useState(false);

  if (!url) {
    if (isQris(metode)) {
      return (
        <span className="text-xs text-app-muted">
          {size === "sm" ? "Belum ada" : "Bukti belum diunggah"}
        </span>
      );
    }
    return size === "sm" ? <span className="text-app-muted/50">–</span> : null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Lihat bukti pembayaran"
        className="inline-flex rounded-md outline-none focus-visible:ring-2 focus-visible:ring-app-primary"
      >
        <img
          src={url}
          alt="Bukti pembayaran"
          loading="lazy"
          className={`rounded-md border border-app-border object-cover ${
            size === "sm" ? "h-10 w-10" : "h-16 w-16"
          }`}
        />
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Bukti Pembayaran" size="lg">
        <div className="flex items-center justify-center">
          <img
            src={url}
            alt="Bukti pembayaran"
            className="max-h-[70dvh] w-full rounded-lg object-contain"
          />
        </div>
      </Modal>
    </>
  );
}

/** Tombol unggah / ganti bukti untuk satu baris pembayaran. */
export function UploadBuktiButton({
  metode,
  hasBukti,
  uploading,
  onPick,
}: {
  metode: unknown;
  hasBukti: boolean;
  uploading: boolean;
  onPick: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const label = hasBukti ? "Ganti bukti" : "Upload bukti";
  if (!hasBukti && !isQris(metode)) {
    // Tetap sediakan cara melampirkan bukti untuk metode apa pun.
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onPick(file);
        }}
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-1 rounded-md border border-app-border px-2 py-1 text-[11px] font-medium text-app-text transition-colors hover:bg-app-subtle disabled:cursor-not-allowed disabled:opacity-50"
      >
        <ImagePlus className="h-3.5 w-3.5" />
        {uploading ? "Mengunggah..." : label}
      </button>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Tabel riwayat pembayaran                                            */
/* ------------------------------------------------------------------ */

export interface PaymentRow {
  id: string;
  kodeBon: string;
  pelangganNama?: string;
  nomor: string;
  tanggal: string | null;
  metode: string;
  jumlah: number;
  kasir: string;
  catatan: string;
  buktiUrl: string | null;
}

const getRowId = (r: PaymentRow) => r.id;

/**
 * Riwayat pembayaran kasbon: DataTable dengan pencarian, filter metode,
 * dan pagination (sama dengan halaman Riwayat). Di HP kolom sekunder
 * ditumpuk di bawah kode kasbon.
 *
 * Memakai `scrollInside`: toolbar dan pagination diam, hanya baris yang scroll.
 * Pemanggil harus membungkusnya dengan elemen bertinggi jelas (`min-h-0 flex-1`).
 */
export function PaymentTable({
  rows,
  onOpenKode,
  onUploadBukti,
  loading = false,
  error = null,
  onRetry,
}: {
  rows: PaymentRow[];
  onOpenKode?: (kode: string) => void;
  onUploadBukti?: (pembayaranId: string, payload: EncodedImagePayload) => Promise<void>;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<FilterValues>({});
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const handleUpload = async (row: PaymentRow, file: File) => {
    if (!onUploadBukti || uploadingId) return;
    setUploadingId(row.id);
    try {
      const payload = await encodeImageFile(file);
      await onUploadBukti(row.id, payload);
      toast.success("Bukti pembayaran berhasil diunggah.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengunggah bukti pembayaran.",
      );
    } finally {
      setUploadingId(null);
    }
  };

  // Opsi filter diambil dari metode yang benar-benar ada; disembunyikan kalau cuma satu.
  const filters = useMemo<FilterConfig[]>(() => {
    const metodes = [...new Set(rows.map((r) => r.metode))].filter(Boolean);
    if (metodes.length < 2) return [];
    return [
      {
        key: "metode",
        label: "Metode",
        icon: <CreditCard />,
        options: metodes.map((m) => ({ value: m, label: m })),
      },
    ];
  }, [rows]);

  const filtered = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter((r) => {
      if (filterValues.metode && r.metode !== filterValues.metode) return false;
      if (tokens.length === 0) return true;
      const hay =
        `${r.kodeBon} ${r.pelangganNama ?? ""} ${r.nomor} ${r.metode} ${r.kasir} ${r.catatan} ${tgl(r.tanggal)} ${jam(r.tanggal)}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
  }, [rows, query, filterValues]);

  const columns: DataTableColumn<PaymentRow>[] = [
    {
      id: "kasbon",
      header: "Kasbon",
      className: "min-w-0",
      cell: (r) => (
        <>
          <button
            type="button"
            onClick={() => onOpenKode?.(r.kodeBon)}
            className="block max-w-full truncate text-left text-sm font-semibold hover:text-app-primary"
          >
            {r.kodeBon}
          </button>
          {r.pelangganNama && (
            <p className="truncate text-xs font-normal text-app-muted">{r.pelangganNama}</p>
          )}
          <p className="hidden truncate text-xs font-normal text-app-muted sm:block">{r.nomor}</p>
        </>
      ),
    },
    {
      id: "tanggal",
      header: "Tanggal dan jam",
      hideBelow: "sm",
      width: "9rem",
      nowrap: true,
      cell: (r) => (
        <>
          {tgl(r.tanggal)}
          <p className="text-xs text-app-muted">{jam(r.tanggal)}</p>
        </>
      ),
      mobileCell: (r) => `${tgl(r.tanggal)} · ${jam(r.tanggal)}`,
    },
    {
      id: "metode",
      header: "Metode",
      hideBelow: "sm",
      width: "6rem",
      cell: (r) => r.metode,
      // Di HP: metode dan kasir digabung dalam satu baris
      mobileCell: (r) => `${r.metode} · ${r.kasir}`,
    },
    {
      id: "kasir",
      header: "Kasir",
      hideBelow: "sm",
      className: "[overflow-wrap:anywhere]",
      cell: (r) => r.kasir,
      mobileCell: () => null,
    },
    {
      id: "catatan",
      header: "Keterangan",
      hideBelow: "md",
      className: "text-app-muted [overflow-wrap:anywhere]",
      cell: (r) => r.catatan || "-",
      mobileCell: (r) => r.catatan || null,
    },
    {
      id: "jumlah",
      header: "Nominal",
      align: "right",
      width: "7rem",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "whitespace-nowrap text-xs font-semibold tabular-nums sm:text-sm",
      cell: (r) => formatRupiah(r.jumlah),
    },
    {
      id: "bukti",
      header: "Bukti",
      align: "center",
      width: "7rem",
      cell: (r) => (
        <div className="flex flex-col items-center gap-1">
          <BuktiPembayaran url={r.buktiUrl} metode={r.metode} size="sm" />
          {onUploadBukti && !r.buktiUrl && (
            <UploadBuktiButton
              metode={r.metode}
              hasBukti={false}
              uploading={uploadingId === r.id}
              onPick={(file) => void handleUpload(r, file)}
            />
          )}
        </div>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      scrollInside
      data={filtered}
      getRowId={getRowId}
      loading={loading}
      error={error}
      onRetry={onRetry}
      search={query}
      onSearchChange={setQuery}
      searchPlaceholder="Cari kasbon, kasir, atau keterangan..."
      filters={filters}
      filterValues={filterValues}
      onFilterChange={setFilterValues}
      noun="pembayaran"
      emptyTitle="Pembayaran tidak ditemukan"
      emptyDescription={
        query.trim()
          ? `Tidak ada hasil untuk "${query.trim()}" dengan filter yang dipilih.`
          : "Tidak ada pembayaran yang cocok dengan filter yang dipilih."
      }
    />
  );
}