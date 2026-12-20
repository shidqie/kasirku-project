import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check, X } from "lucide-react";
import { formatTanggalWaktu } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  Field,
  FormError,
  Modal,
  PageHeader,
  Skeleton,
  Textarea,
} from "@/components/ui";
import { approveRegistration, getRegistration, rejectRegistration } from "../api";
import type { Registration } from "../types";

const roleLabel: Record<Registration["role"], string> = {
  KASIR: "Kasir",
  OWNER: "Owner",
};

const statusLabel: Record<Registration["status"], string> = {
  PENDING: "Menunggu verifikasi",
  ACTIVE: "Aktif",
  REJECTED: "Ditolak",
  SUSPENDED: "Dinonaktifkan",
};

export function VerifikasiDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();

  const [data, setData] = useState<Registration | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<"approve" | "reject" | null>(null);
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await getRegistration(id));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat data pendaftar."
      );
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleApprove = async () => {
    setSaving("approve");
    try {
      await approveRegistration(id);
      toast.success("Pendaftaran disetujui.");
      navigate("/admin/verifikasi");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyetujui pendaftaran."
      );
    } finally {
      setSaving(null);
      setConfirmApprove(false);
    }
  };

  const handleReject = async () => {
    const bersih = reason.trim();
    if (bersih.length < 5) {
      setReasonError("Alasan penolakan minimal 5 karakter.");
      return;
    }

    setSaving("reject");
    setReasonError(null);
    try {
      await rejectRegistration(id, bersih);
      toast.success("Pendaftaran ditolak.");
      navigate("/admin/verifikasi");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menolak pendaftaran."
      );
    } finally {
      setSaving(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-3">
        <Button
          variant="ghost"
          size="sm"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          onClick={() => navigate("/admin/verifikasi")}
        >
          Kembali
        </Button>
        <Alert tone="danger" title="Gagal memuat pendaftar">
          {error ?? "Pendaftar tidak ditemukan."}
        </Alert>
        <Button variant="outline" size="sm" onClick={load}>
          Coba lagi
        </Button>
      </div>
    );
  }

  const pending = data.status === "PENDING";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Detail Pendaftar"
        description="Periksa data sebelum menyetujui atau menolak akun."
        actions={
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
            onClick={() => navigate("/admin/verifikasi")}
          >
            Kembali
          </Button>
        }
      />

      <section className="space-y-4 rounded-xl border border-app-border bg-app-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">
              {data.nama}
            </h2>
            <p className="text-sm text-app-muted [overflow-wrap:anywhere]">
              {data.email}
            </p>
          </div>
          <Badge tone={pending ? "warning" : data.status === "ACTIVE" ? "success" : "danger"}>
            {statusLabel[data.status]}
          </Badge>
        </div>

        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-app-muted">Peran</dt>
            <dd className="font-medium">{roleLabel[data.role]}</dd>
          </div>
          <div>
            <dt className="text-xs text-app-muted">Waktu daftar</dt>
            <dd className="tabular-nums">{formatTanggalWaktu(data.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-xs text-app-muted">Verifikasi email</dt>
            <dd>
              {data.emailVerifiedAt ? (
                <Badge tone="success">Terverifikasi</Badge>
              ) : (
                <Badge tone="warning">Belum terverifikasi</Badge>
              )}
            </dd>
          </div>
          {data.verifiedAt && (
            <div>
              <dt className="text-xs text-app-muted">Diverifikasi</dt>
              <dd className="tabular-nums">
                {formatTanggalWaktu(data.verifiedAt)}
              </dd>
            </div>
          )}
          {data.verifiedByUser && (
            <div>
              <dt className="text-xs text-app-muted">Oleh admin</dt>
              <dd>{data.verifiedByUser.nama}</dd>
            </div>
          )}
        </dl>

        {data.rejectionReason && (
          <Alert tone="danger" title="Alasan penolakan">
            {data.rejectionReason}
          </Alert>
        )}

        {pending ? (
          <div className="flex flex-col gap-2 border-t border-app-border pt-4 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              leftIcon={<X className="h-4 w-4" />}
              onClick={() => {
                setReason("");
                setReasonError(null);
                setRejectOpen(true);
              }}
            >
              Tolak
            </Button>
            <Button
              leftIcon={<Check className="h-4 w-4" />}
              onClick={() => setConfirmApprove(true)}
            >
              Setujui
            </Button>
          </div>
        ) : (
          <Alert tone="info">
            Pendaftaran ini sudah diproses dan tidak dapat diubah lagi.
          </Alert>
        )}
      </section>

      <ConfirmDialog
        open={confirmApprove}
        onClose={() => setConfirmApprove(false)}
        onConfirm={() => void handleApprove()}
        title="Setujui pendaftaran?"
        description={`Akun ${data.nama} akan aktif dan dapat masuk ke aplikasi.`}
        confirmLabel="Ya, setujui"
        tone="primary"
        loading={saving === "approve"}
      />

      <Modal
        open={rejectOpen}
        onClose={() => {
          if (saving !== "reject") setRejectOpen(false);
        }}
        title="Tolak pendaftaran"
        description={`Beri alasan agar ${data.nama} tahu mengapa pendaftarannya ditolak.`}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setRejectOpen(false)}
              disabled={saving === "reject"}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              onClick={() => void handleReject()}
              loading={saving === "reject"}
              loadingLabel="Menolak..."
              disabled={saving === "reject"}
            >
              Tolak pendaftaran
            </Button>
          </>
        }
      >
        <Field
          label="Alasan penolakan"
          htmlFor="alasan-penolakan"
          required
          error={reasonError ?? undefined}
          hint="Minimal 5 karakter. Alasan akan ditampilkan saat pendaftar mencoba masuk."
        >
          <Textarea
            id="alasan-penolakan"
            value={reason}
            rows={4}
            maxLength={500}
            invalid={Boolean(reasonError)}
            placeholder="Contoh: Data tidak sesuai dengan pemilik toko."
            onChange={(e) => {
              setReason(e.target.value);
              if (reasonError) setReasonError(null);
            }}
          />
        </Field>
        {reason.trim().length > 0 && reason.trim().length < 5 && (
          <FormError className="mt-1">
            Alasan minimal 5 karakter.
          </FormError>
        )}
      </Modal>
    </div>
  );
}
