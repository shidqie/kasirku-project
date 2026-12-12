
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
  WAITING_VERIFICATION: {
    label: "Menunggu Verifikasi",
    tone: "warning",
  },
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
          strong
            ? "font-semibold text-app-text"
            : "text-app-text"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

const Divider = () => (
  <div className="border-t border-app-border" />
);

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
    qrisPayments.find(
      (p) => p.status === "SUCCESS" && p.proofSignedUrl
    ) ?? qrisPayments.find((p) => p.proofSignedUrl);

  const targetPayment: PaymentDTO | undefined =
    qrisPayments.find((p) => p.status === "SUCCESS") ??
    latestQris;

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
          setLookup({
            paymentId: targetId,
            url: null,
            uploadedAt: null,
          });
        }
      })
      .finally(() => {
        if (aktif) setLookupLoading(false);
      });

    return () => {
      aktif = false;
    };
  }, [open, targetId, dtoBukti]);

  const hasilLookup =
    lookup && lookup.paymentId === targetId ? lookup : null;

  const buktiUrl =
    dtoBukti?.proofSignedUrl ?? hasilLookup?.url ?? null;

  const buktiUploadedAt =
    dtoBukti?.proofUploadedAt ?? hasilLookup?.uploadedAt ?? null;

  const buktiVerifiedAt =
    (dtoBukti ?? targetPayment)?.verifiedAt ?? null;

  const bukanDinamis =
    (dtoBukti ?? targetPayment)?.jenis !== "DINAMIS";

  const isPendingQris =
    transaksi?.paymentStatus === "PENDING" &&
    transaksi.metodeBayar === "QRIS";

  const isPaid = transaksi?.paymentStatus === "PAID";

  const activeQris = qrisPayments.find(
    (p) => p.status === "PENDING"
  );

  const qrMasihAktif = Boolean(
    activeQris &&
      (!activeQris.kedaluwarsaPada ||
        new Date(activeQris.kedaluwarsaPada).getTime() >
          Date.now())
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

            <Button
              size="sm"
              onClick={() => onUlang(transaksi)}
            >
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
            {/* Identitas transaksi */}
            <section className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-label min-w-0 break-all text-sm font-semibold text-app-text">
                  {transaksi.kode}
                </span>

                <Badge
                  tone={TRX_META[transaksi.paymentStatus].tone}
                >
                  {TRX_META[transaksi.paymentStatus].label}
                </Badge>
              </div>

              <p className="text-xs text-app-muted">
                {formatTanggalWaktu(transaksi.createdAt)}
              </p>
            </section>

            <Divider />

            {/* Informasi transaksi */}
            <Section title="Informasi Transaksi">
              <Row
                label="Pelanggan"
                value={transaksi.pelanggan?.nama ?? "Umum"}
              />

              <Row
                label="Kasir"
                value={transaksi.user?.nama ?? "-"}
              />

              <Row
                label="Metode Pembayaran"
                value={
                  <MetodeBayarBadge
                    metode={transaksi.metodeBayar}
                  />
                }
              />
            </Section>

            <Divider />

            {/* Rincian produk */}
            <Section title="Rincian Produk">
              {transaksi.items.length > 0 ? (
                <div className="space-y-3">
                  {transaksi.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-sm font-medium text-app-text">
                          {item.namaProduk}
                        </p>

                        <p className="text-xs text-app-muted">
                          {item.qty} × {formatRupiah(item.harga)}
                        </p>
                      </div>

                      <p className="shrink-0 text-sm font-medium tabular-nums text-app-text">
                        {formatRupiah(item.subtotal)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-app-border px-3 py-5 text-center">
                  <p className="text-sm text-app-muted">
                    Tidak ada rincian produk pada transaksi ini.
                  </p>
                </div>
              )}

              <Divider />

              <Row
                label="Jumlah Item"
                value={`${transaksi.items.reduce(
                  (total, item) => total + item.qty,
                  0
                )} item`}
              />
            </Section>

            <Divider />

            {/* Ringkasan pembayaran */}
            <Section title="Ringkasan Pembayaran">
              <Row
                label="Subtotal"
                value={formatRupiah(transaksi.subtotal)}
              />

              <Row
                label="Diskon"
                value={`-${formatRupiah(transaksi.diskon)}`}
              />

              <Divider />

              <div className="flex items-center justify-between gap-3 py-2">
                <span className="text-sm font-semibold text-app-text">
                  Total Pembayaran
                </span>

                <span className="text-xl font-bold tabular-nums text-app-text">
                  {formatRupiah(transaksi.total)}
                </span>
              </div>

              <Divider />

              <Row
                label="Uang Diterima"
                value={formatRupiah(transaksi.bayar)}
              />

              {transaksi.metodeBayar !== "QRIS" && (
                <Row
                  label="Kembalian"
                  value={formatRupiah(transaksi.kembalian)}
                />
              )}
            </Section>

            {/* Informasi pembayaran QRIS */}
            {transaksi.metodeBayar === "QRIS" &&
              latestQris && (
                <>
                  <Divider />

                  <Section title="Informasi Pembayaran QRIS">
                    <Row
                      label="Status Pembayaran"
                      value={
                        <Badge
                          tone={PAYMENT_META[latestQris.status].tone}
                        >
                          {PAYMENT_META[latestQris.status].label}
                        </Badge>
                      }
                    />

                    <Row
                      label="Nominal"
                      value={formatRupiah(latestQris.amount)}
                    />

                    {latestQris.issuer && (
                      <Row
                        label="Penerbit"
                        value={latestQris.issuer}
                      />
                    )}

                    {latestQris.namaPembayar && (
                      <Row
                        label="Nama Pembayar"
                        value={latestQris.namaPembayar}
                      />
                    )}

                    {(() => {
                      const referensi =
                        latestQris.nomorReferensi ??
                        latestQris.referensiProvider ??
                        latestQris.paymentReference;

                      return referensi ? (
                        <Row
                          label="No. Referensi"
                          value={
                            <span className="inline-flex items-center gap-1">
                              <span className="break-all text-xs tabular-nums">
                                {referensi}
                              </span>

                              <button
                                type="button"
                                onClick={() =>
                                  void salinTeks(referensi)
                                }
                                aria-label="Salin nomor referensi"
                                title="Salin nomor referensi"
                                className="shrink-0 rounded-md p-1 text-app-muted transition-colors hover:bg-app-subtle hover:text-app-text"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            </span>
                          }
                        />
                      ) : null;
                    })()}

                    <Row
                      label="Dibuat"
                      value={formatTanggalWaktu(
                        latestQris.createdAt
                      )}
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

                    {(() => {
                      const dibayar =
                        latestQris.dibayarPada ??
                        latestQris.verifiedAt ??
                        transaksi.paidAt;

                      return dibayar ? (
                        <Row
                          label="Dibayar"
                          value={formatTanggalWaktu(dibayar)}
                        />
                      ) : null;
                    })()}
                  </Section>

                  {/* Riwayat percobaan QRIS */}
                  {qrisPayments.length > 1 && (
                    <>
                      <Divider />

                      <Section title="Riwayat Pembayaran">
                        <div className="space-y-3">
                          {qrisPayments.map((payment, index) => (
                            <div
                              key={payment.id}
                              className="flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <p className="text-sm font-medium text-app-text">
                                  Percobaan {index + 1}
                                </p>

                                <p className="text-xs text-app-muted">
                                  {formatTanggalWaktu(
                                    payment.createdAt
                                  )}
                                </p>

                                <p className="text-xs text-app-muted">
                                  {formatRupiah(payment.amount)}
                                </p>
                              </div>

                              <Badge
                                tone={PAYMENT_META[payment.status].tone}
                              >
                                {PAYMENT_META[payment.status].label}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      </Section>
                    </>
                  )}
                </>
              )}

            {/* Bukti pembayaran */}
            {transaksi.metodeBayar === "QRIS" &&
              latestQris && (
                <>
                  <Divider />

                  <Section title="Bukti Pembayaran">
                    {buktiUploadedAt && (
                      <p className="text-xs text-app-muted">
                        Diunggah {formatTanggal(buktiUploadedAt)}
                      </p>
                    )}

                    {buktiUrl ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setPreviewOpen(true)}
                          aria-label="Lihat bukti pembayaran"
                          className="group relative block w-full overflow-hidden rounded-xl border border-app-border bg-app-subtle"
                        >
                          <img
                            src={buktiUrl}
                            alt="Bukti pembayaran"
                            loading="lazy"
                            className="max-h-64 w-full object-contain"
                          />

                          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/60 px-2 py-1 text-xs font-medium text-white">
                            <ZoomIn className="h-3.5 w-3.5" />
                            Perbesar
                          </span>
                        </button>

                        {buktiVerifiedAt && (
                          <p className="text-xs text-app-muted">
                            Diverifikasi kasir{" "}
                            {formatTanggal(buktiVerifiedAt)}
                          </p>
                        )}
                      </>
                    ) : lookupLoading ? (
                      <Skeleton className="h-40 w-full" />
                    ) : (
                      <div className="rounded-lg border border-dashed border-app-border px-3 py-5 text-center">
                        <p className="text-sm text-app-muted">
                          {bukanDinamis
                            ? "Belum ada foto bukti pembayaran."
                            : "Pembayaran QRIS dinamis dikonfirmasi otomatis oleh penyedia, jadi tidak ada foto bukti."}
                        </p>
                      </div>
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
