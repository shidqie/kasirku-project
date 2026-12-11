import { useEffect, useId, useState } from "react";
import type { FormEvent } from "react";
import { X } from "lucide-react";
import { CancelButton, SaveButton } from "@/components/ui/AppButtons";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";

export type AddPelangganData = {
  nama: string;
  telepon: string;
  alamat?: string;
  limitPiutang: number;
  catatan?: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  /** Lempar error kalau gagal; pesannya ditampilkan di form. */
  onCreate: (data: AddPelangganData) => Promise<void>;
};

/** Ambil digit saja, buang awalan 0 atau 62 supaya cocok dengan prefix +62. */
function normalizeLocalPhone(raw: string) {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("62")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  return d;
}

export function AddPelangganForm({
  open,
  onClose,
  onSuccess,
  onCreate,
}: Props) {
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;

  const [nama, setNama] = useState("");
  const [telepon, setTelepon] = useState("");
  const [alamat, setAlamat] = useState("");
  const [limitPiutang, setLimitPiutang] = useState("");
  const [catatan, setCatatan] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Kosongkan form setiap drawer dibuka
  useEffect(() => {
    if (!open) return;
    setNama("");
    setTelepon("");
    setAlamat("");
    setLimitPiutang("");
    setCatatan("");
    setError(null);
    setSaving(false);
  }, [open]);

  // Escape menutup drawer, scroll halaman dikunci selama terbuka
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, saving, onClose]);

  if (!open) return null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;

    if (!nama.trim()) {
      setError("Nama pelanggan wajib diisi");
      return;
    }

    const local = normalizeLocalPhone(telepon);
    if (local && (local.length < 8 || local.length > 13)) {
      setError("Nomor HP tidak valid");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onCreate({
        nama: nama.trim(),
        // Kosong dikirim "". Ganti ke `0${local}` kalau backend memakai format 08xx.
        telepon: local ? `+62${local}` : "",
        alamat: alamat.trim() || undefined,
        limitPiutang: Number(limitPiutang || 0),
        catatan: catatan.trim() || undefined,
      });
      // TODO: panggil toast sukses Anda di sini, mis. toast.success("Pelanggan ditambahkan")
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan pelanggan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Tutup"
        onClick={() => !saving && onClose()}
        className="absolute inset-0 bg-black/40"
      />

      {/* Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={id("title")}
        className="relative flex h-full w-full max-w-md flex-col overflow-y-auto bg-white px-6 py-6 shadow-xl sm:px-8"
      >
        <header className="mb-6 flex items-center justify-between gap-3">
          <h2 id={id("title")} className="text-xl font-semibold tracking-tight">
            Tambah Pelanggan
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup"
            className="rounded-full p-1 text-app-muted hover:text-app-text disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <Field label="Nama" htmlFor={id("nama")} required>
            <Input
              id={id("nama")}
              variant="underline"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Nama pelanggan"
              autoComplete="off"
              autoFocus
              disabled={saving}
            />
          </Field>

          <Field label="No. HP / WhatsApp" htmlFor={id("telepon")}>
            <Input
              id={id("telepon")}
              variant="underline"
              type="tel"
              inputMode="tel"
              value={telepon}
              onChange={(e) => setTelepon(e.target.value)}
              placeholder="812 3456 7890"
              disabled={saving}
              leadingIcon={<span className="text-sm font-medium">+62</span>}
              className="pl-12"
            />
          </Field>

          <Field label="Alamat (opsional)" htmlFor={id("alamat")}>
            <Input
              id={id("alamat")}
              variant="underline"
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              placeholder="Alamat pelanggan"
              disabled={saving}
            />
          </Field>

          <Field label="Limit Piutang" htmlFor={id("limit")}>
            <Input
              id={id("limit")}
              variant="underline"
              inputMode="numeric"
              value={limitPiutang}
              onChange={(e) => setLimitPiutang(e.target.value.replace(/\D/g, ""))}
              placeholder="0"
              disabled={saving}
              leadingIcon={<span className="text-sm">Rp</span>}
              className="pl-7"
            />
          </Field>

          <Field label="Catatan (opsional)" htmlFor={id("catatan")}>
            <Textarea
              id={id("catatan")}
              rows={3}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Mis. langganan warung sebelah, bayar tiap akhir bulan"
              disabled={saving}
            />
          </Field>

          {error && <FormError>{error}</FormError>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <CancelButton onClick={onClose} disabled={saving} />
            <SaveButton type="submit" loading={saving} />
          </div>
        </form>
      </aside>
    </div>
  );
}