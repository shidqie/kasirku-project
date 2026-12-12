import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Alert,
  Badge,
  Button,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  ListRow,
  PageHeader,
  Skeleton,
} from "@/components/ui";
import {
  EncodedImageFile,
  ImageUploadField,
} from "@/components/shared/ImageUploadField";
import { useToast } from "@/hooks/useToast";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { qrisApi } from "../api";
import type { PaymentStatus, QrisPaymentRecord } from "../types";

const STATUS_BADGE: Record<
  PaymentStatus,
  { label: string; tone: "default" | "success" | "warning" | "danger" | "info" }
> = {
  PENDING: { label: "Menunggu Bukti", tone: "default" },
  WAITING_VERIFICATION: { label: "Menunggu Verifikasi", tone: "warning" },
  SUCCESS: { label: "Berhasil", tone: "success" },
  REJECTED: { label: "Ditolak", tone: "danger" },
  EXPIRED: { label: "Kedaluwarsa", tone: "default" },
  CANCELLED: { label: "Dibatalkan", tone: "default" },
  REFUNDED: { label: "Refund", tone: "info" },
};

export function QrisPage() {
  const { paymentId: paramId } = useParams();
  const [searchParams] = useSearchParams();
  const paymentId = paramId ?? searchParams.get("paymentId");
  const navigate = useNavigate();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [detail, setDetail] = useState<QrisPaymentRecord | null>(null);
  const [pendingList, setPendingList] = useState<QrisPaymentRecord[]>([]);
  const [proofFile, setProofFile] = useState<EncodedImageFile | null>(null);
  const [qrisConfigured, setQrisConfigured] = useState<boolean>(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (paymentId) {
        const res = await qrisApi.getPaymentDetail(paymentId);
        setDetail(res);
        setQrisConfigured(Boolean(res.storeQris?.qrisConfigured));
      } else {
        const [cfg, list] = await Promise.all([
          qrisApi.getQrisConfig(),
          qrisApi.getPaymentHistory("ALL").catch(() => []),
        ]);
        setQrisConfigured(cfg.qrisConfigured);
        setPendingList(
          list.filter((p) => p.status === "PENDING" || p.status === "REJECTED")
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat pembayaran QRIS.");
    } finally {
      setLoading(false);
    }
  }, [paymentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitProof = async () => {
    if (!detail || !proofFile) {
      toast.error("Pilih gambar bukti pembayaran terlebih dahulu.");
      return;
    }
    setSubmitting(true);
    try {
      const updated = await qrisApi.uploadProof(detail.id, {
        filename: proofFile.filename,
        contentType: proofFile.contentType,
        base64: proofFile.base64,
      });
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              status: updated.status,
              proofUrl: updated.proofUrl,
              proofSignedUrl: updated.proofSignedUrl,
              proofUploadedAt: updated.proofUploadedAt,
              rejectionReason: null,
            }
          : prev
      );
      setProofFile(null);
      toast.success("Bukti pembayaran terkirim dan menunggu verifikasi kasir.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengirim bukti pembayaran.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (!paymentId) {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <PageHeader
          title="Pembayaran QRIS"
          description="Pembayaran QRIS Statis + Bukti Pembayaran dengan verifikasi manual."
          actions={
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => navigate("/verifikasi-pembayaran")}>
                Verifikasi Kasir
              </Button>
              <Button size="sm" onClick={() => navigate("/kasir")}>
                Buka Kasir
              </Button>
            </div>
          }
        />

        {!qrisConfigured ? (
          <div className="space-y-3">
            <Empty
              title="QRIS belum diatur."
              description="Silakan unggah QRIS statis toko melalui Pengaturan Pembayaran."
            />
            <div className="flex justify-center">
              <Button size="sm" onClick={() => navigate("/pengaturan/pembayaran")}>
                Atur QRIS Toko
              </Button>
            </div>
          </div>
        ) : pendingList.length === 0 ? (
          <div className="space-y-3">
            <Empty
              title="Belum ada tagihan QRIS yang menunggu bukti"
              description="Buat transaksi dengan metode QRIS di halaman Kasir untuk menampilkan QRIS statis toko."
            />
            <div className="flex justify-center">
              <Button size="sm" onClick={() => navigate("/kasir")}>
                Ke Halaman Kasir
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-app-border">
            <CardHeader>
              <CardTitle>Menunggu Bukti Pembayaran</CardTitle>
              <CardDescription>
                Pilih transaksi QRIS untuk menampilkan QRIS statis dan mengunggah bukti transfer.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-4 py-0">
              {pendingList.map((item) => (
                <ListRow
                  key={item.id}
                  onClick={() => navigate(`/qris/${item.id}`)}
                  className="cursor-pointer"
                  title={<span className="font-mono-label text-xs">{item.transaction?.kode ?? "-"}</span>}
                  description={`${item.paymentReference} · ${formatTanggal(item.createdAt)}`}
                  trailing={
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-app-text">
                        {formatRupiah(item.amount)}
                      </span>
                      <Badge tone={STATUS_BADGE[item.status].tone}>
                        {STATUS_BADGE[item.status].label}
                      </Badge>
                    </div>
                  }
                />
              ))}
            </CardContent>
          </div>
        )}
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="mx-auto max-w-lg">
        <Empty title="Data pembayaran QRIS tidak ditemukan." />
      </div>
    );
  }

  const badge = STATUS_BADGE[detail.status];
  const storeQris = detail.storeQris;
  const canUpload = detail.status === "PENDING" || detail.status === "REJECTED";

  return (
    <div className="mx-auto max-w-lg space-y-5 pb-12">
      <PageHeader
        title="Pembayaran QRIS"
        description="QRIS Statis + Bukti Pembayaran"
        actions={<Badge tone={badge.tone}>{badge.label}</Badge>}
      />

      <div className="rounded-xl border border-app-border">
        <CardContent className="space-y-5 pt-5">
          <div className="text-center">
            <p className="text-xs text-app-muted">Total Pembayaran</p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums text-app-text">
              {formatRupiah(detail.amount)}
            </p>
            <p className="mt-1.5 font-mono-label text-xs text-app-muted">
              {detail.transaction?.kode ?? "-"} · {detail.paymentReference}
            </p>
          </div>

          {!storeQris?.qrisImageUrl ? (
            <Empty
              title="QRIS belum diatur."
              description="Silakan unggah QRIS statis toko melalui Pengaturan Pembayaran."
            />
          ) : (
            <div className="flex flex-col items-center rounded-xl border border-app-border p-4 text-center">
              {storeQris.qrisMerchantName && (
                <p className="mb-2 text-xs font-semibold text-app-text">
                  {storeQris.qrisMerchantName}
                </p>
              )}
              <img
                src={storeQris.qrisImageUrl}
                alt="QRIS Statis Toko"
                className="max-h-64 w-auto rounded-lg object-contain"
              />
              <p className="mt-3 text-xs text-app-muted">{storeQris.qrisInstruction}</p>
            </div>
          )}

          {detail.status === "REJECTED" && detail.rejectionReason && (
            <Alert tone="danger">
              Pembayaran ditolak: {detail.rejectionReason}. Silakan unggah ulang bukti yang valid.
            </Alert>
          )}

          {detail.status === "WAITING_VERIFICATION" && (
            <Alert tone="warning">
              Bukti pembayaran sudah dikirim. Menunggu verifikasi manual oleh kasir.
            </Alert>
          )}

          {detail.status === "SUCCESS" && (
            <Alert tone="success">
              Pembayaran QRIS telah diverifikasi berhasil dan transaksi selesai.
            </Alert>
          )}

          {canUpload ? (
            <div className="space-y-3 border-t border-app-border pt-4">
              <ImageUploadField
                label="Bukti Pembayaran"
                maxSizeMb={storeQris?.qrisMaxFileSizeMb ?? 2}
                initialPreviewUrl={detail.proofSignedUrl}
                disabled={submitting}
                onFileReady={setProofFile}
              />
              <Button
                type="button"
                fullWidth
                loading={submitting}
                disabled={!proofFile}
                onClick={handleSubmitProof}
              >
                Kirim Bukti Pembayaran
              </Button>
            </div>
          ) : (
            detail.proofSignedUrl && (
              <div className="space-y-2 border-t border-app-border pt-4">
                <p className="text-xs font-medium text-app-muted">Bukti Pembayaran Terunggah</p>
                <img
                  src={detail.proofSignedUrl}
                  alt="Bukti pembayaran"
                  className="max-h-56 w-auto rounded-lg border border-app-border object-contain"
                />
              </div>
            )
          )}

          <div className="flex items-center justify-between pt-2 text-xs text-app-muted">
            <Link to="/riwayat" className="hover:text-app-text">
              Lihat Riwayat Pembayaran
            </Link>
            <Link to="/verifikasi-pembayaran" className="hover:text-app-text">
              Verifikasi Kasir →
            </Link>
          </div>
        </CardContent>
      </div>
    </div>
  );
}