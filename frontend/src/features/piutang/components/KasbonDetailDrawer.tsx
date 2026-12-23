import { useRef } from "react";
import { Badge, type BadgeTone, Button } from "@/components/ui";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { formatRupiah, formatTanggal, formatTanggalWaktu } from "@/lib/format";
import type { usePiutangDetail } from "../hooks/usePiutangDetail";

/* ------------------------- Tipe & helper bersama ------------------------- */
export type ItemView = {
  key: string;
  nama: string;
  qty: number;
  satuan: string;
  harga: number;
  subtotal: number;
};

export type PengambilanView = {
  key: string;
  ke: number;
  tanggal: string | null;
  diambilOleh: string;
  kasir: string;
  items: ItemView[];
};

export type KasbonView = {
  raw: unknown;
  id: string;
  kode: string;
  tanggal: string | null;
  pelanggan: string;
  total: number;
  sisa: number;
  dibayar: number;
  pengambilan: PengambilanView[];
  itemCount: number;
};

export type Pembayaran = NonNullable<
  ReturnType<typeof usePiutangDetail>["data"]
>["pembayaranPiutang"][number];

export type Status = "Belum Lunas" | "Cicilan" | "Lunas";

// Status diturunkan dari angka, jadi otomatis berubah setelah pembayaran
export const statusOf = (b: KasbonView): Status =>
  b.sisa <= 0 ? "Lunas" : b.dibayar > 0 ? "Cicilan" : "Belum Lunas";

export const STATUS_TONE: Record<Status, BadgeTone> = {
  "Belum Lunas": "danger",
  Cicilan: "warning",
  Lunas: "success",
};

export const hari = (t: string | null) =>
  t ? new Date(t).toLocaleDateString("id-ID", { weekday: "long" }) : "-";
export const jam = (t: string | null) =>
  t
    ? new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }).replace(":", ".")
    : "-";
export const tgl = (t: string | null) => (t ? formatTanggal(new Date(t)) : "-");

/* ----------------------------- Potongan UI ----------------------------- */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold text-app-text">{title}</h3>
      {children}
    </section>
  );
}

function Row({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-sm">
      <span className="shrink-0 text-app-muted">{label}</span>
      <span
        className={`min-w-0 break-words text-right ${
          strong ? "font-semibold text-app-text" : "text-app-text"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

const Divider = () => <div className="border-t border-app-border" />;

/* ------------------------------- Drawer -------------------------------- */
interface Props {
  open: boolean;
  kasbon: KasbonView | null;
  pembayaran: Pembayaran[];
  paying: boolean;
  onClose: () => void;
  onLunasi: (kasbon: KasbonView) => void;
  onPartial: (kasbon: KasbonView) => void;
}

export function KasbonDetailDrawer({
  open,
  kasbon,
  pembayaran,
  paying,
  onClose,
  onLunasi,
  onPartial,
}: Props) {
  // Simpan kasbon terakhir supaya isi drawer tidak kosong saat animasi tutup
  const last = useRef<KasbonView | null>(null);
  if (kasbon) last.current = kasbon;
  const b = kasbon ?? last.current;

  const status = b ? statusOf(b) : null;
  const lunas = status === "Lunas";
  const pct = b && b.total > 0 ? Math.min(100, Math.round((b.dibayar / b.total) * 100)) : 0;

  const footer =
    b && !lunas ? (
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => onLunasi(b)} disabled={paying}>
          Lunasi Sekarang
        </Button>
        <Button size="sm" variant="outline" onClick={() => onPartial(b)} disabled={paying}>
          Bayar Sebagian
        </Button>
      </div>
    ) : undefined;

  return (
    <SliderDrawer open={open} onClose={onClose} title="Detail Kasbon" footer={footer}>
      {b && status && (
        <div className="space-y-5 pb-2">
          {/* Identitas kasbon */}
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono-label min-w-0 break-all text-sm font-semibold text-app-text">
                {b.kode}
              </span>
              <Badge tone={STATUS_TONE[status]}>{status}</Badge>
            </div>
            <p className="text-xs text-app-muted">
              {b.tanggal ? formatTanggalWaktu(b.tanggal) : "-"}
            </p>
          </section>

          <Divider />

          {/* Informasi kasbon */}
          <Section title="Informasi Kasbon">
            <Row label="Pelanggan" value={b.pelanggan || "-"} />
            <Row label="Hari/Tanggal" value={`${hari(b.tanggal)}, ${tgl(b.tanggal)}`} />
            <Row label="Jumlah Barang" value={`${b.itemCount} barang`} />
          </Section>

          <Divider />

          {/* Rincian barang per pengambilan */}
          <Section title="Rincian Barang">
            {b.pengambilan.length === 0 ? (
              <div className="rounded-lg border border-dashed border-app-border px-3 py-5 text-center">
                <p className="text-sm text-app-muted">Belum ada barang pada kasbon ini.</p>
              </div>
            ) : (
              <div className="space-y-5">
                {b.pengambilan.map((g) => (
                  <div key={g.key} className="space-y-3">
                    <div className="space-y-0.5 rounded-lg bg-app-subtle px-3 py-2 text-xs text-app-muted">
                      <p className="font-medium text-app-text">
                        Pengambilan {g.ke} · {jam(g.tanggal)} WIB
                      </p>
                      <p>
                        Diambil oleh {g.diambilOleh} · Kasir {g.kasir}
                      </p>
                    </div>

                    {g.items.map((item) => (
                      <div key={item.key} className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-sm font-medium text-app-text">{item.nama}</p>
                          <p className="text-xs text-app-muted">
                            {item.qty} {item.satuan} × {formatRupiah(item.harga)}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-medium tabular-nums text-app-text">
                          {formatRupiah(item.subtotal)}
                        </p>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Divider />

          {/* Ringkasan pembayaran */}
          <Section title="Ringkasan Pembayaran">
            <Row label="Total Kasbon" value={formatRupiah(b.total)} />
            <Row label={`Sudah Dibayar (${pct}%)`} value={formatRupiah(b.dibayar)} />

            <Divider />

            <div className="flex items-center justify-between gap-3 py-2">
              <span className="text-sm font-semibold text-app-text">Sisa Tagihan</span>
              <span
                className={`text-xl font-bold tabular-nums ${
                  lunas ? "text-green-600 dark:text-green-400" : "text-app-primary"
                }`}
              >
                {formatRupiah(b.sisa)}
              </span>
            </div>

            <div
              className="h-1.5 overflow-hidden rounded-full bg-app-border"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Persentase terbayar"
            >
              <div className="h-full bg-app-primary" style={{ width: `${pct}%` }} />
            </div>
          </Section>

          <Divider />

          {/* Riwayat pembayaran */}
          <Section title="Riwayat Pembayaran">
            {pembayaran.length === 0 ? (
              <div className="rounded-lg border border-dashed border-app-border px-3 py-5 text-center">
                <p className="text-sm text-app-muted">Belum ada pembayaran untuk kasbon ini.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {pembayaran.map((p) => {
                  const x = p as unknown as Record<string, unknown>;
                  const kasir = String(x.kasir ?? x.namaKasir ?? "-");
                  return (
                    <div key={p.nomorPembayaran} className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-medium tabular-nums text-app-text">
                          {formatRupiah(p.jumlah)}
                        </p>
                        <p className="text-xs text-app-muted">
                          {p.tanggal ? formatTanggalWaktu(p.tanggal) : "-"}
                        </p>
                        <p className="text-xs text-app-muted">
                          {p.metode} · Kasir {kasir}
                        </p>
                        {p.catatan && <p className="text-xs text-app-muted">{p.catatan}</p>}
                      </div>
                      <span className="shrink-0 break-all text-right text-xs tabular-nums text-app-muted">
                        {p.nomorPembayaran}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>
        </div>
      )}
    </SliderDrawer>
  );
}