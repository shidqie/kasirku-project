import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { pelangganApi } from "@/features/pelanggan/api";
import { ApiError } from "@/lib/api-client";
import { formatAngka } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { Button } from "@/components/ui/Button";
import { Input, type InputVariant } from "@/components/ui/Input";
import {
  ALAMAT_MAX,
  CATATAN_MAX,
  LIMIT_MAX_DIGITS,
  NAMA_MAX,
  cekAnggota,
  formatTeleponInput,
  toTeleponDigits,
  pelangganFormSchema,
  type AnggotaDraft,
  type PelangganFormField,
} from "@/features/pelanggan/schemas";
import { AnggotaFields } from "@/features/pelanggan/components/AnggotaFields";

export interface AddPelangganPayload {
  nama: string;
  telepon: string;
  alamat?: string;
  limitPiutang: number;
  catatan?: string;
  anggota?: AnggotaDraft[];
}

interface AddPelangganFormProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  /**
   * Kalau diisi, dipakai sebagai pengganti POST /pelanggan.
   * Berguna untuk mode data dummy / tanpa backend.
   */
  onCreate?: (payload: AddPelangganPayload) => void | Promise<void>;
}

type FieldErrors = Partial<Record<PelangganFormField, string>>;

const FIELD_IDS: Record<PelangganFormField, string> = {
  nama: "pelanggan-nama",
  telepon: "pelanggan-telepon",
  alamat: "pelanggan-alamat",
  limitPiutang: "pelanggan-limit",
  catatan: "pelanggan-catatan",
};

// Urutan field di layar, dipakai untuk fokus ke error pertama
const FIELD_ORDER: PelangganFormField[] = ["nama", "telepon", "alamat", "limitPiutang", "catatan"];

// Gaya semua input di form ini. Ganti ke "default" untuk kotak penuh.
const INPUT_VARIANT: InputVariant = "underline";

const TEXTAREA_BASE =
  "w-full resize-none bg-transparent text-sm text-app-text transition-colors duration-200 placeholder:text-app-muted/70 focus:border-app-text focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:border-danger";
const TEXTAREA_CLASS =
  INPUT_VARIANT === "underline"
    ? `${TEXTAREA_BASE} rounded-none border-0 border-b border-app-border px-0 py-2`
    : `${TEXTAREA_BASE} rounded-lg border border-app-border px-3 py-2`;


function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-app-text">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function AddPelangganForm({
  open,
  onClose,
  onSuccess,
  onCreate,
}: AddPelangganFormProps) {
  const toast = useToast();
  const [nama, setNama] = useState("");
  const [telepon, setTelepon] = useState("");
  const [alamat, setAlamat] = useState("");
  const [limitDigits, setLimitDigits] = useState("");
  const [catatan, setCatatan] = useState("");
  const [anggota, setAnggota] = useState<AnggotaDraft[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Reset setiap form dibuka
  useEffect(() => {
    if (!open) return;
    setNama("");
    setTelepon("");
    setAlamat("");
    setLimitDigits("");
    setCatatan("");
    setAnggota([]);
    setErrors({});
    setFormError("");
    setSaving(false);
  }, [open]);

  const limit = Number(limitDigits) || 0;

  // Hapus pesan error field yang sedang diedit
  const clearError = (field: PelangganFormField) => {
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    setFormError("");
  };

  const describedBy = (field: PelangganFormField) =>
    errors[field] ? `${FIELD_IDS[field]}-error` : undefined;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;

    setFormError("");

    const anggotaErrors = cekAnggota(anggota);
    if (Object.keys(anggotaErrors).length > 0) {
      const pertama = Number(Object.keys(anggotaErrors)[0]);
      document.getElementById(`${FIELD_IDS.nama}-anggota-${pertama}`)?.focus();
      return;
    }

    const result = pelangganFormSchema.safeParse({
      nama,
      telepon: telepon ? `+62${telepon}` : "",
      alamat,
      limitPiutang: limit,
      catatan,
    });
    if (!result.success) {
      const next: FieldErrors = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0] as PelangganFormField;
        if (!next[field]) next[field] = issue.message;
      }
      setErrors(next);
      // Fokus ke field pertama yang error
      const first = FIELD_ORDER.find((f) => next[f]);
      if (first) document.getElementById(FIELD_IDS[first])?.focus();
      return;
    }

    const data = result.data;
    setSaving(true);
    try {
      const payload: AddPelangganPayload = {
        nama: data.nama,
        telepon: data.telepon,
        alamat: data.alamat || undefined,
        limitPiutang: data.limitPiutang,
        catatan: data.catatan || undefined,
        anggota: anggota.map((a) => ({ nama: a.nama.trim() })),
      };

      if (onCreate) {
        await onCreate(payload);
      } else {
        await pelangganApi.create({
          nama: payload.nama,
          telepon: payload.telepon,
          alamat: payload.alamat ?? null,
          limitPiutang: payload.limitPiutang,
          catatan: payload.catatan ?? null,
          anggota: payload.anggota,
        });
      }
      toast.success("Pelanggan berhasil ditambahkan.");
      onSuccess();
      onClose();
    } catch (err) {
      // Error ditampilkan inline di form, bukan toast
      setFormError(err instanceof ApiError ? err.message : "Gagal menambah pelanggan.");
      setSaving(false);
    }
  }

  return (
    <SliderDrawer open={open} onClose={onClose} title="Tambah Pelanggan">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field label="Nama" htmlFor={FIELD_IDS.nama} error={errors.nama}>
          <Input
            id={FIELD_IDS.nama}
            variant={INPUT_VARIANT}
            type="text"
            value={nama}
            onChange={(e) => {
              setNama(e.target.value);
              clearError("nama");
            }}
            placeholder="Nama pelanggan"
            maxLength={NAMA_MAX}
            autoComplete="off"
            autoFocus
            disabled={saving}
            invalid={!!errors.nama}
            aria-describedby={describedBy("nama")}
          />
        </Field>
         
         <AnggotaFields
          idPrefix={FIELD_IDS.nama}
          value={anggota}
          onChange={setAnggota}
          disabled={saving}
          variant={INPUT_VARIANT}
        />

        <Field
          label="No. HP / WhatsApp"
          htmlFor={FIELD_IDS.telepon}
          error={errors.telepon}
        >
          <Input
            id={FIELD_IDS.telepon}
            variant={INPUT_VARIANT}
            type="tel"
            inputMode="numeric"
            value={formatTeleponInput(telepon)}
            onChange={(e) => {
              // "+62" sudah tetap di depan: buang 0 / 62 / +62 yang diketik atau di-paste
              setTelepon(toTeleponDigits(e.target.value));
              clearError("telepon");
            }}
            placeholder="812 3456 7890"
            autoComplete="tel-national"
            disabled={saving}
            leadingIcon={<span className="text-sm font-medium">+62</span>}
            className={INPUT_VARIANT === "underline" ? undefined : "pl-11"}
            invalid={!!errors.telepon}
            aria-describedby={describedBy("telepon")}
          />
        </Field>

        <Field label="Alamat (opsional)" htmlFor={FIELD_IDS.alamat} error={errors.alamat}>
          <Input
            id={FIELD_IDS.alamat}
            variant={INPUT_VARIANT}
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
            aria-describedby={describedBy("alamat")}
          />
        </Field>

        <Field
          label="Limit Piutang"
          htmlFor={FIELD_IDS.limitPiutang}
          error={errors.limitPiutang}
        >
          <Input
            id={FIELD_IDS.limitPiutang}
            variant={INPUT_VARIANT}
            type="text"
            inputMode="numeric"
            value={limit ? formatAngka(limit) : ""}
            onChange={(e) => {
              setLimitDigits(e.target.value.replace(/\D/g, "").slice(0, LIMIT_MAX_DIGITS));
              clearError("limitPiutang");
            }}
            placeholder="0"
            disabled={saving}
            leadingIcon={<span className="text-sm">Rp</span>}
            className={INPUT_VARIANT === "underline" ? "pl-7" : undefined}
            invalid={!!errors.limitPiutang}
            aria-describedby={describedBy("limitPiutang")}
          />
        </Field>

        <Field
          label="Catatan (opsional)"
          htmlFor={FIELD_IDS.catatan}
          error={errors.catatan}
        >
          <textarea
            id={FIELD_IDS.catatan}
            rows={3}
            value={catatan}
            onChange={(e) => {
              setCatatan(e.target.value);
              clearError("catatan");
            }}
            placeholder="Mis. langganan warung sebelah, bayar tiap akhir bulan"
            maxLength={CATATAN_MAX}
            disabled={saving}
            aria-invalid={!!errors.catatan}
            aria-describedby={describedBy("catatan")}
            className={TEXTAREA_CLASS}
          />
        </Field>


        {formError ? (
          <p role="alert" className="text-xs text-danger">
            {formError}
          </p>
        ) : null}

        <div className="flex gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={saving}
            className="h-11 flex-1"
          >
            Batal
          </Button>
          <Button type="submit" disabled={saving} className="h-11 flex-[2]">
            {saving ? "Menyimpan…" : "Simpan"}
          </Button>
        </div>
      </form>
    </SliderDrawer>
  );
}