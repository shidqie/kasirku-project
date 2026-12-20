import { useId, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Alert, Button, Field, Input } from "@/components/ui";
import { ApiError } from "@/lib/api-client";
import { authApi } from "@/features/auth/api";
import { AuthCardLayout } from "../components/AuthCardLayout";

export function LupaPasswordPage() {
  const uid = useId();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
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
    <AuthCardLayout
      title="Lupa password"
      description="Masukkan email akun Kasirku. Kami kirim tautan untuk membuat password baru."
    >
      {sent ? (
        <div className="space-y-4">
          <Alert tone="success" title="Periksa email kamu">
            Jika email terdaftar dan akun sudah aktif, tautan atur ulang
            password sudah dikirim. Tautan berlaku 15 menit.
          </Alert>
          <Button
            fullWidth
            variant="outline"
            className="h-10 rounded-md"
            onClick={() => {
              setSent(false);
              setEmail("");
            }}
          >
            Kirim ke email lain
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && (
            <Alert tone="danger" className="mb-4">
              {error}
            </Alert>
          )}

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
              inputSize="lg"
            />
          </Field>

          <Button
            type="submit"
            fullWidth
            loading={loading}
            loadingLabel="Mengirim tautan..."
            disabled={loading || email.trim().length === 0}
            className="mt-2 h-10 rounded-md"
          >
            Kirim tautan atur ulang
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-app-muted">
        Ingat password?{" "}
        <Link
          to="/login"
          className="font-medium text-app-text underline underline-offset-4"
        >
          Masuk
        </Link>
      </p>
    </AuthCardLayout>
  );
}
