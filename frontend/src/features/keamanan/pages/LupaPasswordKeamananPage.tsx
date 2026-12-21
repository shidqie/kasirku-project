import { useId, useState, type FormEvent } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { ApiError } from "@/lib/api-client";
import { authApi } from "@/features/auth/api";
import { useAuthStore } from "@/stores/auth.store";

export function LupaPasswordKeamananPage() {
  const uid = useId();
  const userEmail = useAuthStore((s) => s.user?.email ?? "");
  const [email, setEmail] = useState(userEmail);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading || !email.trim()) return;
    setLoading(true);
    setError(null);
    try {
      await authApi.forgotPassword({ email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Permintaan gagal dikirim. Periksa koneksi lalu coba lagi."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-app-text">Lupa kata sandi</h1>
        <p className="text-sm text-app-muted">
          Kirim tautan untuk mengatur ulang kata sandi melalui email akunmu.
        </p>
      </div>

      <div className="w-full max-w-md">
        {sent ? (
          <div className="space-y-4">
            <Alert tone="success" title="Periksa email kamu">
              Jika email terdaftar dan akun sudah aktif, tautan atur ulang kata
              sandi sudah dikirim ke{" "}
              <span className="font-medium">{email.trim()}</span>. Tautan
              berlaku 15 menit.
            </Alert>
            <Button
              fullWidth
              variant="outline"
              onClick={() => {
                setSent(false);
                setError(null);
              }}
            >
              Kirim ulang
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            {error && <Alert tone="danger">{error}</Alert>}

            <Field label="Email" htmlFor={`${uid}-email`}>
              <Input
                id={`${uid}-email`}
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@toko.id"
                variant="underline"
                className="h-11 text-base md:h-10 md:text-sm"
              />
            </Field>

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                responsive={false}
                fullWidth
                loading={loading}
                loadingLabel="Mengirim tautan..."
                disabled={loading || email.trim().length === 0}
              >
                Kirim tautan atur ulang
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
