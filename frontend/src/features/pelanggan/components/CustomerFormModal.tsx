import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { UserPlus } from "lucide-react";
import { pelangganApi } from "@/features/pelanggan/api";
import type { PelangganRow } from "@/features/pelanggan/types";
import {
  ALAMAT_MAX,
  CATATAN_MAX,
  NAMA_MAX,
  formatTeleponInput,
  normalisasiTeleponKunci,
  pelangganCepatSchema,
  toTeleponDigits,
  type PelangganCepatField,
} from "@/features/pelanggan/schemas";
import { ApiError } from "@/lib/api-client";
import { useToast } from "@/hooks/useToast";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Textarea";

export interface CustomerFormModalProps {
  open: boolean;
  onClose: () => void;
  /** Daftar pelanggan yang sudah ada, untuk cek nomor HP duplikat sebelum mengirim. */
  existingCustomers?: PelangganRow[];
  /** Dipanggil setelah pelanggan baru berhasil disimpan di backend. */
  onSaved: (pelanggan: PelangganRow) => void;
  /** Dipanggil saat nomor HP ternyata sudah terdaftar dan kasir memilih pelanggan itu. */
  onSelectExisting?: (pelanggan: PelangganRow) => void;
}

type FieldErrors = Partial<Record<PelangganCepatField, string>>;

const FIELD_IDS: Record<PelangganCepatField, string> = {
  nama: "customer-modal-nama",
  telepon: "customer-modal-telepon",
  alamat: "customer-modal-alamat",
  catatan: "customer-modal-catatan",
};

const FIELD_ORDER: PelangganCepatField[] = ["nama", "telepon", "alamat", "catatan"];

export function CustomerFormModal({
  open,
  onClose,
  existingCustomers = [],
  onSaved,
  onSelectExisting,
}: CustomerFormModalProps) {
  const toast = useToast();
  const [nama, setNama] = useState("");
  const [teleponDigits, setTeleponDigits] = useState("");
  const [alamat, setAlamat] = useState("");
  const [catatan, setCatatan] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [duplicate, setDuplicate] = useState<PelangganRow | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setNama("");
    setTeleponDigits("");
    setAlamat("");
    setCatatan("");
    setErrors({});
    setFormError("");
    setDuplicate(null);
    setSaving(false);
    savingRef.current = false;
  }, [open]);

  const kunciTelepon = normalisasiTeleponKunci(teleponDigits);

  // Deteksi cepat dari daftar pelanggan yang sudah dimuat.
  const duplicateLokal = useMemo(() => {
    if (!kunciTelepon) return null;
    return (
      existingCustomers.find(
        (p) => normalisasiTeleponKunci(p.telepon) === kunciTelepon
      ) ?? null
    );
  }, [existingCustomers, kunciTelepon]);

  const duplicateAktif = duplicate ?? duplicateLokal;

  const clearError = (field: PelangganCepatField) => {
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    setFormError("");
  };

  const handleClose = () => {
    if (savingRef.current) return;
    onClose();
  };

  const pilihPelanggan = (pelanggan: PelangganRow) => {
    if (savingRef.current) return;
    (onSelectExisting ?? onSaved)(pelanggan);
    onClose();
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (savingRef.current) return;
    setFormError("");

    const teleponLengkap = teleponDigits ? `+62${teleponDigits}` : "";

    const result = pelangganCepatSchema.safeParse({
      nama,
      telepon: teleponLengkap,
      alamat,
      catatan,
    });

    if (!result.success) {
      const next: FieldErrors = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0] as PelangganCepatField;
        if (!next[field]) next[field] = issue.message;
      }
      setErrors(next);
      const first = FIELD_ORDER.find((f) => next[f]);
      if (first) document.getElementById(FIELD_IDS[first])?.focus();
      return;
    }

    if (duplicateAktif) {
      if (duplicateLokal) setDuplicate(duplicateLokal);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const data = result.data;
      const created = await pelangganApi.create({
        nama: data.nama,
        telepon: data.telepon,
        alamat: data.alamat || null,
        catatan: data.catatan || null,
      });
      toast.success("Pelanggan berhasil ditambahkan");
      onSaved(created);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === "PELANGGAN_DUPLIKAT") {
        const existing = (err.details as { existing?: PelangganRow } | undefined)
          ?.existing;
        if (existing) {
          setDuplicate(existing);
          savingRef.current = false;
          setSaving(false);
          return;
        }
      }
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan pelanggan");
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Tambah Pelanggan"
      description="Pelanggan akan langsung dipilih pada transaksi ini."
      size="md"
      closeOnBackdrop={!saving}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field
          label="Nama pelanggan"
          htmlFor={FIELD_IDS.nama}
          error={errors.nama}
          required
        >
          <Input
            id={FIELD_IDS.nama}
            variant="underline"
            type="text"
            value={nama}
            onChange={(e) => {
              setNama(e.target.value);
              clearError("nama");
            }}
            placeholder="Nama pelanggan"
            maxLength={NAMA_MAX}
            autoComplete="off"
            disabled={saving}
            invalid={!!errors.nama}
            aria-describedby={errors.nama ? `${FIELD_IDS.nama}-error` : undefined}
          />
        </Field>

        <Field
          label="Nomor HP"
          htmlFor={FIELD_IDS.telepon}
          error={errors.telepon}
          required
        >
          <Input
            id={FIELD_IDS.telepon}
            variant="underline"
            type="tel"
            inputMode="numeric"
            value={formatTeleponInput(teleponDigits)}
            onChange={(e) => {
              setTeleponDigits(toTeleponDigits(e.target.value));
              setDuplicate(null);
              clearError("telepon");
            }}
            placeholder="812 3456 7890"
            autoComplete="tel-national"
            disabled={saving}
            leadingIcon={<span className="text-sm font-medium">+62</span>}
            invalid={!!errors.telepon}
            aria-describedby={errors.telepon ? `${FIELD_IDS.telepon}-error` : undefined}
          />
        </Field>

        {duplicateAktif && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-lg border border-app-border bg-app-subtle px-3 py-2.5"
          >
            <div className="min-w-0">
              <p className="text-xs text-app-muted">Nomor HP sudah terdaftar</p>
              <p className="truncate text-sm font-medium text-app-text">
                {duplicateAktif.nama}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => pilihPelanggan(duplicateAktif)}
              disabled={saving}
              className="shrink-0"
            >
              Pilih Pelanggan
            </Button>
          </div>
        )}

        <Field label="Alamat (opsional)" htmlFor={FIELD_IDS.alamat} error={errors.alamat}>
          <Input
            id={FIELD_IDS.alamat}
            variant="underline"
            type="text"
            value={alamat}
            onChange={(e) => {
              setAlamat(e.target.value);
              clearError("alamat");
            }}
            placeholder="Alamat pelanggan"
            maxLength={ALAMAT_MAX}
            autoComplete="off"
            disabled={saving}
            invalid={!!errors.alamat}
            aria-describedby={errors.alamat ? `${FIELD_IDS.alamat}-error` : undefined}
          />
        </Field>

        <Field label="Catatan (opsional)" htmlFor={FIELD_IDS.catatan} error={errors.catatan}>
          <Textarea
            id={FIELD_IDS.catatan}
            rows={2}
            className="resize-none rounded-none border-0 border-b border-app-border px-0 py-2 focus:border-app-text"
            value={catatan}
            onChange={(e) => {
              setCatatan(e.target.value);
              clearError("catatan");
            }}
            placeholder="Mis. langganan, bayar tiap akhir bulan"
            maxLength={CATATAN_MAX}
            disabled={saving}
            invalid={!!errors.catatan}
            aria-describedby={errors.catatan ? `${FIELD_IDS.catatan}-error` : undefined}
          />
        </Field>

        {formError ? <FormError>{formError}</FormError> : null}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={saving}
            className="min-h-[44px] sm:min-h-0"
          >
            Batal
          </Button>
          <Button
            type="submit"
            loading={saving}
            loadingLabel="Menyimpan..."
            disabled={saving || Boolean(duplicateAktif)}
            leftIcon={<UserPlus className="h-4 w-4" aria-hidden />}
            className="min-h-[44px] sm:min-h-0"
          >
            {saving ? "Menyimpan..." : "Simpan & Pilih Pelanggan"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
