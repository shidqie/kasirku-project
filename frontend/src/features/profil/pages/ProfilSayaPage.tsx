import { useState } from "react";
import type { FormEvent } from "react";
import { useAuthStore } from "@/stores/auth.store";
import { profilApi } from "@/features/profil/api";
import { ApiError } from "@/lib/api-client";
import { useToast } from "@/hooks/useToast";
import { Section } from "@/components/ui/Section";
import { cn } from "@/lib/cn";

function ambilInisial(nama: string) {
  return (
    nama
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((k) => k[0]?.toUpperCase())
      .join("") || "?"
  );
}

const inputClass =
  "w-full rounded-lg border border-app-text/15 bg-transparent px-3 py-2 text-sm text-app-text outline-none transition focus:border-app-text/50 disabled:cursor-not-allowed disabled:opacity-60";

const btnPrimary =
  "rounded-lg bg-app-text px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50 dark:text-black";

const btnOutline =
  "rounded-lg border border-app-text/15 px-4 py-2 text-sm font-medium text-app-text transition hover:bg-app-text/5 disabled:opacity-50";

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-app-text">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-app-muted">{hint}</p>}
    </div>
  );
}

export function ProfilSayaPage() {
  const toast = useToast();
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const setAuth = useAuthStore((s) => s.setAuth);
  const logout = useAuthStore((s) => s.logout);

  const [mengedit, setMengedit] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [nama, setNama] = useState(user?.nama ?? "");
  const [email, setEmail] = useState(user?.email ?? "");

  if (!user) return null;

  function mulaiEdit() {
    setNama(user!.nama);
    setEmail(user!.email);
    setMengedit(true);
  }

  function batal() {
    setMengedit(false);
  }

  async function simpan(e: FormEvent) {
    e.preventDefault();
    const namaBersih = nama.trim();
    const emailBersih = email.trim();

    if (!namaBersih) {
      toast.error("Nama wajib diisi.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(emailBersih)) {
      toast.error("Format email tidak valid.");
      return;
    }

    setMenyimpan(true);
    try {
      const updated = await profilApi.update({
        nama: namaBersih,
        email: emailBersih,
      });
      // Perbarui store + localStorage agar Header/Sidebar ikut berubah.
      setAuth(token ?? "", { ...user!, ...updated });
      setMengedit(false);
      toast.success("Profil berhasil diperbarui.");
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Gagal menyimpan profil."
      );
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-app-text">Profil Saya</h1>
        <p className="text-sm text-app-muted">
          Kelola informasi akun dan sesi Anda.
        </p>
      </div>

      {/* Ringkasan akun */}
      <div className="flex items-center gap-4">
        <div
          aria-hidden
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-app-text text-xl font-semibold text-white dark:text-black"
        >
          {ambilInisial(user.nama)}
        </div>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-app-text">
            {user.nama}
          </p>
          <p className="truncate text-sm text-app-muted">{user.email}</p>
          <span className="mt-1 inline-block rounded-full border border-app-text/15 px-2 py-0.5 text-xs capitalize text-app-muted">
            {user.role}
          </span>
        </div>
      </div>

      {/* Informasi akun */}
      <Section
        title="Informasi Akun"
        action={
          !mengedit ? (
            <button type="button" onClick={mulaiEdit} className={btnOutline}>
              Edit
            </button>
          ) : undefined
        }
      >
        <form onSubmit={simpan} className="space-y-4">
          <Field label="Nama" htmlFor="nama">
            <input
              id="nama"
              value={mengedit ? nama : user.nama}
              onChange={(e) => setNama(e.target.value)}
              disabled={!mengedit || menyimpan}
              className={inputClass}
            />
          </Field>

          <Field label="Email" htmlFor="email">
            <input
              id="email"
              type="email"
              value={mengedit ? email : user.email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={!mengedit || menyimpan}
              className={inputClass}
            />
          </Field>

          <Field
            label="Peran"
            htmlFor="role"
            hint="Hanya Admin yang bisa mengubah peran."
          >
            <input
              id="role"
              value={user.role}
              disabled
              className={cn(inputClass, "capitalize")}
            />
          </Field>

          {mengedit && (
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={batal}
                disabled={menyimpan}
                className={btnOutline}
              >
                Batal
              </button>
              <button type="submit" disabled={menyimpan} className={btnPrimary}>
                {menyimpan ? "Menyimpan…" : "Simpan"}
              </button>
            </div>
          )}
        </form>
      </Section>

      {/* Sesi */}
      <Section title="Sesi" description="Keluar dari akun di perangkat ini.">
        <button type="button" onClick={logout} className={btnOutline}>
          Keluar
        </button>
      </Section>
    </div>
  );
}