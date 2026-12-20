import { useId, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import {
  Alert,
  Button,
  Field,
  IconButton,
  Input,
} from "@/components/ui";
import { ApiError } from "@/lib/api-client";
import { authApi } from "@/features/auth/api";
import { useToast } from "@/hooks/useToast";
import { AuthCardLayout } from "../components/AuthCardLayout";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const uid = useId();
  const token = searchParams.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);

    if (password.length < 8) {
      setError("Password minimal 8 karakter.");
      return;
    }
    if (password !== confirm) {
      setError("Konfirmasi password tidak sama.");
      return;
    }

    setLoading(true);
    try {
      await authApi.resetPassword({ token, password });
      setDone(true);
      toast.success("Password berhasil diperbarui.");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Password gagal diperbarui. Periksa koneksi lalu coba lagi."
      );
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthCardLayout
        title="Atur ulang password"
        description="Tautan atur ulang tidak lengkap."
      >
        <Alert tone="danger">
          Tautan atur ulang password tidak valid atau sudah kedaluwarsa. Minta
          tautan baru dari halaman lupa password.
        </Alert>
        <div className="mt-5 space-y-2">
          <Button
            fullWidth
            className="h-10 rounded-md"
            onClick={() => navigate("/lupa-password")}
          >
            Minta tautan baru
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

  if (done) {
    return (
      <AuthCardLayout
        title="Password diperbarui"
        description="Kamu sudah bisa masuk dengan password baru."
      >
        <Alert tone="success">
          Password berhasil diperbarui. Semua sesi lama sudah diakhiri.
        </Alert>
        <Button
          fullWidth
          className="mt-5 h-10 rounded-md"
          onClick={() => navigate("/login", { replace: true })}
        >
          Masuk dengan password baru
        </Button>
      </AuthCardLayout>
    );
  }

  const visibilityButton = (visible: boolean, toggle: () => void) => (
    <IconButton
      label={visible ? "Sembunyikan password" : "Tampilkan password"}
      icon={
        visible ? (
          <EyeOff className="h-4 w-4" strokeWidth={1.75} />
        ) : (
          <Eye className="h-4 w-4" strokeWidth={1.75} />
        )
      }
      onClick={toggle}
      variant="ghost"
      size="sm"
    />
  );

  return (
    <AuthCardLayout
      title="Buat password baru"
      description="Password baru minimal 8 karakter."
    >
      {error && (
        <Alert tone="danger" className="mb-4">
          {error}
        </Alert>
      )}

      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Password baru" htmlFor={`${uid}-password`}>
          <Input
            id={`${uid}-password`}
            type={showPassword ? "text" : "password"}
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimal 8 karakter"
            variant="underline"
            inputSize="lg"
            className="pr-9"
            trailingIcon={visibilityButton(showPassword, () =>
              setShowPassword((v) => !v)
            )}
          />
        </Field>

        <Field label="Konfirmasi password baru" htmlFor={`${uid}-confirm`}>
          <Input
            id={`${uid}-confirm`}
            type={showConfirm ? "text" : "password"}
            required
            minLength={8}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Ulangi password baru"
            variant="underline"
            inputSize="lg"
            className="pr-9"
            trailingIcon={visibilityButton(showConfirm, () =>
              setShowConfirm((v) => !v)
            )}
          />
        </Field>

        <Button
          type="submit"
          fullWidth
          loading={loading}
          loadingLabel="Menyimpan..."
          disabled={loading || password.length < 8 || confirm.length === 0}
          className="mt-2 h-10 rounded-md"
        >
          Simpan password baru
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-app-muted">
        <Link
          to="/login"
          className="font-medium text-app-text underline underline-offset-4"
        >
          Kembali ke halaman masuk
        </Link>
      </p>
    </AuthCardLayout>
  );
}
