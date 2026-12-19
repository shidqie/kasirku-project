import { useEffect, useState } from "react";
import { Copy, QrCode, ZoomIn } from "lucide-react";
import { Badge, type BadgeTone, Button, Modal, Skeleton } from "@/components/ui";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { MetodeBayarBadge } from "@/components/shared/MetodeBayarBadge";
import { qrisApi } from "@/features/qris";
import { useToast } from "@/hooks/useToast";
import {
  formatRupiah,
  formatTanggal,
  formatTanggalWaktu,
} from "@/lib/format";
import type {
  PaymentDTO,
  PaymentRecordStatus,
  TransaksiDTO,
  TransaksiPaymentStatus,
} from "../types";

const TRX_META: Record<
  TransaksiPaymentStatus,
  { label: string; tone: BadgeTone }
> = {
  PENDING: { label: "Menunggu bayar", tone: "warning" },
  PAID: { label: "Berhasil", tone: "success" },
  CANCELLED: { label: "Dibatalkan", tone: "default" },
  REFUND: { label: "Refund", tone: "info" },
};

export const PAYMENT_META: Record<
  PaymentRecordStatus,
  { label: string; tone: BadgeTone }
> = {
  PENDING: { label: "Menunggu", tone: "warning" },
  WAITING_VERIFICATION: { label: "Menunggu Verifikasi", tone: "warning" },
  SUCCESS: { label: "Berhasil", tone: "success" },
  REJECTED: { label: "Gagal", tone: "danger" },
  EXPIRED: { label: "Kedaluwarsa", tone: "default" },
  CANCELLED: { label: "Dibatalkan", tone: "default" },
  REFUNDED: { label: "Refund", tone: "info" },
};

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-medium text-app-muted">{title}</h3>
      {children}
    </section>
  );
}

function Row({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="shrink-0 text-app-muted">{label}</span>
      <span className="min-w-0 break-words text-right text-app-text">
        {value}
      </span>
    </div>
  );
}

const Divider = () => <div className="border-t border-app-border" />;

type BuktiLookup = {
  paymentId: string;
  url: string | null;
  uploadedAt: string | null;
};

interface Props {
  open: boolean;
  transaksi: TransaksiDTO | null;
  loading: boolean;
  canRefund: boolean;
  onClose: () => void;
  onTampilkanQr: (t: TransaksiDTO) => void;
  onUlang: (t: TransaksiDTO) => void;
  onCek: (t: TransaksiDTO) => void;
  onBatal: (t: TransaksiDTO) => void;
  onRefund: (t: TransaksiDTO) => void;
  onPrint: (t: TransaksiDTO) => void;
}

export function TransaksiDetailDrawer({
  open,
  transaksi,
  loading,
  canRefund,
  onClose,
  onTampilkanQr,
  onUlang,
  onCek,
  onBatal,
  onRefund,
  onPrint,
}: Props) {
  const toast = useToast();

  const [previewOpen, setPreviewOpen] = useState(false);
  const [lookup, setLookup] = useState<BuktiLookup | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  const qrisPayments = (transaksi?.payments ?? []).filter(
    (p) => p.method === "QRIS"
  );

  const latestQris: PaymentDTO | undefined = qrisPayments[0];

  const dtoBukti: PaymentDTO | undefined =
    qrisPayments.find((p) => p.status === "SUCCESS" && p.proofSignedUrl) ??
    qrisPayments.find((p) => p.proofSignedUrl);

  const targetPayment: PaymentDTO | undefined =
    qrisPayments.find((p) => p.status === "SUCCESS") ?? latestQris;

  const targetId = targetPayment?.id;

  useEffect(() => {
    if (!open || !targetId || dtoBukti) return;

    let aktif = true;
    setLookupLoading(true);

    qrisApi
      .getPaymentDetail(targetId)
      .then((res) => {
        if (!aktif) return;
        setLookup({
          paymentId: targetId,
          url: res.proofSignedUrl ?? null,
          uploadedAt: res.proofUploadedAt ?? null,
        });
      })
      .catch(() => {
        if (aktif) {
          setLookup({ paymentId: targetId, url: null, uploadedAt: null });
        }
      })
      .finally(() => {
        if (aktif) setLookupLoading(false);
      });

    return () => {
      aktif = false;
    };
  }, [open, targetId, dtoBukti]);

  const hasilLookup = lookup && lookup.paymentId === targetId ? lookup : null;

  const buktiUrl = dtoBukti?.proofSignedUrl ?? hasilLookup?.url ?? null;
  const buktiUploadedAt =
    dtoBukti?.proofUploadedAt ?? hasilLookup?.uploadedAt ?? null;
  const buktiVerifiedAt = (dtoBukti ?? targetPayment)?.verifiedAt ?? null;
  const bukanDinamis = (dtoBukti ?? targetPayment)?.jenis !== "DINAMIS";

  const isPendingQris =
    transaksi?.paymentStatus === "PENDING" && transaksi.metodeBayar === "QRIS";

  const isPaid = transaksi?.paymentStatus === "PAID";

  const activeQris = qrisPayments.find((p) => p.status === "PENDING");

  const qrMasihAktif = Boolean(
    activeQris &&
      (!activeQris.kedaluwarsaPada ||
        new Date(activeQris.kedaluwarsaPada).getTime() > Date.now())
  );

  const salinTeks = async (teks: string) => {
    try {
      if (!navigator.clipboard) {
        throw new Error("Clipboard tidak tersedia");
      }
      await navigator.clipboard.writeText(teks);
      toast.success("Referensi disalin.");
    } catch {
      toast.error("Gagal menyalin referensi.");
    }
  };

  const footer =
    !loading && transaksi && (isPendingQris || isPaid) ? (
      <div className="flex flex-wrap gap-2">
        {isPendingQris && (
          <>
            {qrMasihAktif && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onTampilkanQr(transaksi)}
              >
                <QrCode className="h-4 w-4" />
                Tampilkan QR
              </Button>
            )}
            <Button size="sm" onClick={() => onUlang(transaksi)}>
              Buat QR Baru
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onCek(transaksi)}
            >
              Cek Status
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => onBatal(transaksi)}
            >
              Batalkan
            </Button>
          </>
        )}

        {isPaid && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onPrint(transaksi)}
            >
              Cetak Ulang Struk
            </Button>
            {canRefund && (
              <Button
                size="sm"
                variant="danger"
                onClick={() => onRefund(transaksi)}
              >
                Refund
              </Button>
            )}
          </>
        )}
      </div>
    ) : undefined;

  const jumlahItem = (transaksi?.items ?? []).reduce(
    (total, item) => total + (item.jumlahJual ?? item.qty),
    0
  );

  const referensi = latestQris
    ? (latestQris.nomorReferensi ??
      latestQris.referensiProvider ??
      latestQris.paymentReference)
    : null;

  const dibayar = latestQris
    ? (latestQris.dibayarPada ?? latestQris.verifiedAt ?? transaksi?.paidAt)
    : null;

  return (
    <>
      <SliderDrawer
        open={open}
        onClose={onClose}
        title="Detail Transaksi"
        footer={footer}
      >
        {loading || !transaksi ? (
          <div className="space-y-4">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : (
          <div className="space-y-5 pb-2">
            {/* Identitas + total */}
            <section className="space-y-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-label min-w-0 break-all text-sm font-medium text-app-text">
                    {transaksi.kode}
                  </span>
                  <Badge tone={TRX_META[transaksi.paymentStatus].tone}>
                    {TRX_META[transaksi.paymentStatus].label}
                  </Badge>
                </div>
                <p className="text-xs text-app-muted">
                  {formatTanggalWaktu(transaksi.createdAt)}
                </p>
              </div>

              <p className="text-3xl font-semibold tracking-tight tabular-nums text-app-text">
                {formatRupiah(transaksi.total)}
              </p>
            </section>

            <Divider />

            {/* Info ringkas */}
            <section className="space-y-1.5">
              <Row
                label="Pelanggan"
                value={transaksi.pelanggan?.nama ?? "Umum"}
              />
              <Row label="Kasir" value={transaksi.user?.nama ?? "-"} />
              <Row
                label="Metode"
                value={<MetodeBayarBadge metode={transaksi.metodeBayar} />}
              />
            </section>

            <Divider />

            {/* Produk */}
            <Section title={`Produk (${jumlahItem} item)`}>
              {transaksi.items.length > 0 ? (
                <div className="space-y-2.5">
                  {transaksi.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-app-text">
                          {item.namaProduk}
                        </p>
                        <p className="text-xs text-app-muted tabular-nums">
                          {item.jumlahJual ?? item.qty}
                          {item.satuan ? ` ${item.satuan}` : ""} ×{" "}
                          {formatRupiah(item.hargaSatuan ?? item.harga)}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm tabular-nums text-app-text">
                        {formatRupiah(item.subtotal)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-app-muted">
                  Tidak ada rincian produk pada transaksi ini.
                </p>
              )}
            </Section>

            <Divider />

            {/* Pembayaran */}
            <section className="space-y-1.5">
              {transaksi.diskon > 0 && (
                <>
                  <Row
                    label="Subtotal"
                    value={formatRupiah(transaksi.subtotal)}
                  />
                  <Row
                    label="Diskon"
                    value={`-${formatRupiah(transaksi.diskon)}`}
                  />
                </>
              )}
              <Row
                label="Uang diterima"
                value={formatRupiah(transaksi.bayar)}
              />
              {transaksi.metodeBayar !== "QRIS" && (
                <Row
                  label="Kembalian"
                  value={formatRupiah(transaksi.kembalian)}
                />
              )}
            </section>

            {/* QRIS */}
            {transaksi.metodeBayar === "QRIS" && latestQris && (
              <>
                <Divider />

                <Section title="Pembayaran QRIS">
                  <div className="space-y-1.5">
                    <Row
                      label="Status"
                      value={
                        <Badge tone={PAYMENT_META[latestQris.status].tone}>
                          {PAYMENT_META[latestQris.status].label}
                        </Badge>
                      }
                    />

                    {latestQris.amount !== transaksi.total && (
                      <Row
                        label="Nominal"
                        value={formatRupiah(latestQris.amount)}
                      />
                    )}

                    {latestQris.issuer && (
                      <Row label="Penerbit" value={latestQris.issuer} />
                    )}

                    {latestQris.namaPembayar && (
                      <Row
                        label="Pembayar"
                        value={latestQris.namaPembayar}
                      />
                    )}

                    {referensi && (
                      <Row
                        label="No. referensi"
                        value={
                          <span className="inline-flex items-center gap-1">
                            <span className="break-all text-xs tabular-nums">
                              {referensi}
                            </span>
                            <button
                              type="button"
                              onClick={() => void salinTeks(referensi)}
                              aria-label="Salin nomor referensi"
                              title="Salin nomor referensi"
                              className="shrink-0 rounded-md p-1 text-app-muted transition-colors hover:bg-app-subtle hover:text-app-text"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        }
                      />
                    )}

                    <Row
                      label="Dibuat"
                      value={formatTanggalWaktu(latestQris.createdAt)}
                    />

                    {latestQris.kedaluwarsaPada &&
                      transaksi.paymentStatus === "PENDING" && (
                        <Row
                          label="Kedaluwarsa"
                          value={formatTanggalWaktu(
                            latestQris.kedaluwarsaPada
                          )}
                        />
                      )}

                    {dibayar && (
                      <Row
                        label="Dibayar"
                        value={formatTanggalWaktu(dibayar)}
                      />
                    )}
                  </div>
                </Section>

                {/* Riwayat percobaan */}
                {qrisPayments.length > 1 && (
                  <>
                    <Divider />

                    <Section title="Riwayat percobaan">
                      <div className="space-y-2">
                        {qrisPayments.map((payment, index) => (
                          <div
                            key={payment.id}
                            className="flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm text-app-text">
                                Percobaan {index + 1}
                              </p>
                              <p className="text-xs text-app-muted">
                                {formatTanggalWaktu(payment.createdAt)}
                              </p>
                            </div>
                            <Badge tone={PAYMENT_META[payment.status].tone}>
                              {PAYMENT_META[payment.status].label}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </Section>
                  </>
                )}

                <Divider />

                {/* Bukti pembayaran */}
                <Section title="Bukti pembayaran">
                  {buktiUrl ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setPreviewOpen(true)}
                        aria-label="Lihat bukti pembayaran"
                        className="group relative block w-full overflow-hidden rounded-lg border border-app-border bg-app-subtle"
                      >
                        <img
                          src={buktiUrl}
                          alt="Bukti pembayaran"
                          loading="lazy"
                          className="max-h-56 w-full object-contain"
                        />
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/60 px-2 py-1 text-xs font-medium text-white">
                          <ZoomIn className="h-3.5 w-3.5" />
                          Perbesar
                        </span>
                      </button>

                      {(buktiUploadedAt || buktiVerifiedAt) && (
                        <p className="text-xs text-app-muted">
                          {buktiUploadedAt &&
                            `Diunggah ${formatTanggal(buktiUploadedAt)}`}
                          {buktiUploadedAt && buktiVerifiedAt && ", "}
                          {buktiVerifiedAt &&
                            `diverifikasi ${formatTanggal(buktiVerifiedAt)}`}
                        </p>
                      )}
                    </>
                  ) : lookupLoading ? (
                    <Skeleton className="h-40 w-full" />
                  ) : (
                    <p className="text-sm text-app-muted">
                      {bukanDinamis
                        ? "Belum ada foto bukti pembayaran."
                        : "QRIS dinamis dikonfirmasi otomatis oleh penyedia, jadi tidak ada foto bukti."}
                    </p>
                  )}
                </Section>
              </>
            )}
          </div>
        )}
      </SliderDrawer>

      {/* Preview bukti pembayaran */}
      <Modal
        open={previewOpen && Boolean(buktiUrl)}
        onClose={() => setPreviewOpen(false)}
        title="Bukti Pembayaran"
        size="lg"
      >
        {buktiUrl && (
          <div className="flex justify-center">
            <img
              src={buktiUrl}
              alt="Bukti pembayaran"
              className="max-h-[70vh] w-auto rounded-lg object-contain"
            />
          </div>
        )}
      </Modal>
    </>
  );
}