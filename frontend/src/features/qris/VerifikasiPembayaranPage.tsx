import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ZoomIn } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Empty,
  Modal,
  PageHeader,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from "@/components/ui";
import { useToast } from "@/hooks/useToast";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { qrisApi } from "./api";
import type { QrisPaymentRecord } from "./types";

export function VerifikasiPembayaranPage() {
  const [items, setItems] = useState<QrisPaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<QrisPaymentRecord | null>(null);
  const [rejectTarget, setRejectTarget] = useState<QrisPaymentRecord | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const toast = useToast();

  const loadWaiting = useCallback(async () => {
    setLoading(true);
    try {
      const list = await qrisApi.getWaitingPayments();
      setItems(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat daftar verifikasi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWaiting();
  }, [loadWaiting]);

  const handleConfirmVerify = async () => {
    if (!verifyTarget) return;
    setProcessing(true);
    try {
      await qrisApi.verifyPayment(verifyTarget.id);
      toast.success(`Pembayaran ${verifyTarget.transaction.kode} berhasil diverifikasi.`);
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
      toast.info(`Pembayaran ${rejectTarget.transaction.kode} ditolak.`);
      setRejectTarget(null);
      setRejectReason("");
      await loadWaiting();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menolak pembayaran.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-10">
      <PageHeader
        title="Verifikasi Pembayaran"
        description="Periksa bukti transfer QRIS statis sebelum menyelesaikan transaksi."
        actions={
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={loadWaiting}
          >
            Muat Ulang
          </Button>
        }
      />

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : items.length === 0 ? (
        <Empty
          title="Tidak ada pembayaran menunggu verifikasi"
          description="Pembayaran QRIS yang sudah mengunggah bukti akan muncul di sini."
        />
      ) : (
        <Card className="overflow-hidden p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Transaksi</TableHead>
                <TableHead>Pelanggan</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Waktu Upload</TableHead>
                <TableHead>Bukti</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <p className="font-mono-label text-xs font-semibold text-app-text">
                      {row.transaction.kode}
                    </p>
                    <p className="text-xs text-app-muted">{row.paymentReference}</p>
                  </TableCell>
                  <TableCell className="text-sm">
                    {row.transaction.pelanggan?.nama ?? "Umum"}
                  </TableCell>
                  <TableCell className="font-semibold tabular-nums">
                    {formatRupiah(row.amount)}
                  </TableCell>
                  <TableCell className="text-xs text-app-muted">
                    {row.proofUploadedAt ? formatTanggal(row.proofUploadedAt) : "-"}
                  </TableCell>
                  <TableCell>
                    {row.proofSignedUrl ? (
                      <button
                        type="button"
                        onClick={() => setPreviewUrl(row.proofSignedUrl)}
                        className="inline-flex items-center gap-1 rounded-md border border-app-border px-2.5 py-1 text-xs font-medium text-app-text hover:bg-app-subtle"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                        Lihat Bukti
                      </button>
                    ) : (
                      <span className="text-xs text-app-muted">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge tone="warning">Menunggu Verifikasi</Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRejectTarget(row);
                          setRejectReason("");
                        }}
                      >
                        Tolak
                      </Button>
                      <Button size="sm" onClick={() => setVerifyTarget(row)}>
                        Terima Pembayaran
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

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
            ? `Pastikan dana sebesar ${formatRupiah(verifyTarget.amount)} untuk transaksi ${verifyTarget.transaction.kode} sudah masuk ke rekening toko.`
            : undefined
        }
        confirmLabel="Terima Pembayaran"
      />

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Tolak Pembayaran"
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              disabled={processing}
              onClick={() => setRejectTarget(null)}
            >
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
          <p className="text-xs text-app-muted">
            Masukkan alasan penolakan agar pelanggan dapat mengunggah ulang bukti yang valid.
          </p>
          <Textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Contoh: Bukti pembayaran tidak valid atau nominal tidak sesuai"
          />
        </div>
      </Modal>
    </div>
  );
}
