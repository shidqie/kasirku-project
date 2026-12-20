import { useEffect, useId, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Alert, Button, Field, Input } from "@/components/ui";
import { ApiError } from "@/lib/api-client";
import { authApi } from "@/features/auth/api";
import { useToast } from "@/hooks/useToast";
import { AuthCardLayout } from "../components/AuthCardLayout";

type LocationState = { email?: string; emailSent?: boolean } | null;

const RESEND_COOLDOWN_SECONDS = 60;

export function VerifikasiEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const uid = useId();
  const state = location.state as LocationState;

  const email = (state?.email ?? searchParams.get("email") ?? "").trim();
  const initialEmailSent = state?.emailSent !== false;

  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(
    initialEmailSent ? RESEND_COOLDOWN_SECONDS : 0
  );

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading || resending) return;
    if (code.length !== 6) {
      setError("Masukkan 6 digit kode verifikasi.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await authApi.verifyEmail({ email, code });
      toast.success("Email berhasil diverifikasi.");
      navigate("/daftar/menunggu", { replace: true, state: { email } });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Verifikasi gagal. Periksa koneksi lalu coba lagi."
      );
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    if (resending || loading || cooldown > 0) return;
    setResending(true);
    setError(null);
    try {
      await authApi.resendVerification({ email });
      toast.success("Kode baru telah dikirim ke email kamu.");
      setCode("");
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      if (err instanceof ApiError) {
        const retryAfter = (err.details as { retryAfter?: number } | undefined)
          ?.retryAfter;
        if (err.code === "RESEND_TOO_SOON" && typeof retryAfter === "number") {
          setCooldown(retryAfter);
        }
        setError(err.message);
      } else {
        setError("Gagal mengirim ulang kode. Periksa koneksi lalu coba lagi.");
      }
    } finally {
      setResending(false);
    }
  };

  if (!email) {
    return (
      <AuthCardLayout
        title="Verifikasi email"
        description="Alamat email pendaftaran belum diketahui."
      >
        <Alert tone="warning">
          Buka halaman ini dari tautan pendaftaran atau masukkan email kamu
          terlebih dahulu.
        </Alert>
        <div className="mt-5 space-y-2">
          <Button
            fullWidth
            className="h-10 rounded-md"
            onClick={() => navigate("/daftar")}
          >
            Daftar akun
          </Button>
          <Button
            fullWidth
            variant="outline"
            className="h-10 rounded-md"
            onClick={() => navigate("/login")}
          >
            Kembali ke halaman masuk
          </Button>
        </div>
      </AuthCardLayout>
    );
  }

  return (
    <AuthCardLayout
      title="Verifikasi email"
      description={`Masukkan kode 6 digit yang dikirim ke ${email}.`}
    >
      {!initialEmailSent && (
        <Alert tone="warning" className="mb-4">
          Email verifikasi gagal dikirim. Gunakan tombol kirim ulang kode di
          bawah.
        </Alert>
      )}

      {error && (
        <Alert tone="danger" className="mb-4">
          {error}
        </Alert>
      )}

      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field
          label="Kode verifikasi"
          htmlFor={`${uid}-kode`}
          hint="Kode berlaku 10 menit dan hanya bisa dipakai sekali."
        >
          <Input
            id={`${uid}-kode`}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            autoFocus
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            variant="underline"
            inputSize="lg"
            className="text-center text-2xl font-semibold tracking-[0.45em] tabular-nums"
          />
        </Field>

        <Button
          type="submit"
          fullWidth
          loading={loading}
          loadingLabel="Memverifikasi..."
          disabled={loading || resending || code.length !== 6}
          className="mt-2 h-10 rounded-md"
        >
          Verifikasi email
        </Button>
      </form>

      <div className="mt-4 text-center text-sm text-app-muted">
        {cooldown > 0 ? (
          <p>
            Kirim ulang kode tersedia dalam{" "}
            <span className="tabular-nums text-app-text">{cooldown} detik</span>
            .
          </p>
        ) : (
          <button
            type="button"
            onClick={resend}
            disabled={resending || loading}
            className="font-medium text-app-text underline underline-offset-4 transition-opacity hover:opacity-70 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {resending ? "Mengirim ulang..." : "Kirim ulang kode"}
          </button>
        )}
      </div>

      <p className="mt-6 text-center text-sm text-app-muted">
        Salah alamat email?{" "}
        <Link
          to="/daftar"
          className="font-medium text-app-text underline underline-offset-4"
        >
          Daftar ulang
        </Link>
      </p>
    </AuthCardLayout>
  );
}
