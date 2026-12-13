import { useId, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { ChevronDown, Eye, EyeOff, Moon, Store, Sun } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import {
  Alert,
  Button,
  Field,
  IconButton,
  Input,
  Menu,
} from "@/components/ui";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useAuthStore } from "@/stores/auth.store";
import { useOnlineStatus } from "@/offline/useOnlineStatus";
import { useTheme } from "@/hooks/useTheme";
import { useToast } from "@/hooks/useToast";
import type { User } from "@/types";

type DaftarRole = "kasir" | "owner";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

const ROLE_OPTIONS: { value: DaftarRole; label: string }[] = [
  { value: "kasir", label: "Kasir" },
  { value: "owner", label: "Owner" },
];

const inputCls =
  "rounded-none border-x-0 border-t-0 border-b border-app-border bg-transparent px-0 focus:border-app-text";

export function DaftarPage() {
  const navigate = useNavigate();
  const uid = useId();
  const online = useOnlineStatus();
  const { dark, toggle } = useTheme();
  const setAuth = useAuthStore((s) => s.setAuth);
  const toast = useToast();

  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<DaftarRole>("kasir");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!online) {
      setError("Pendaftaran membutuhkan koneksi internet. Periksa jaringanmu.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await apiFetch("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          nama: nama.trim(),
          email: email.trim(),
          password,
          role,
        }),
      });
      navigate("/daftar/menunggu", {
        replace: true,
        state: { email: email.trim() },
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === "CONFLICT") {
        setError("Email sudah terdaftar. Gunakan email lain atau masuk.");
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Gagal membuat akun. Coba lagi.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async (idToken?: string) => {
    if (!idToken) {
      setError("Token dari Google tidak diterima. Coba lagi.");
      return;
    }
    if (!online) {
      setError("Pendaftaran membutuhkan koneksi internet. Periksa jaringanmu.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ token?: string; user?: User; isNew?: boolean }>(
        "/auth/google",
        {
          method: "POST",
          body: JSON.stringify({ idToken, role }),
        }
      );
      if (res.token && res.user) {
        setAuth(res.token, res.user);
        toast.success(
          res.isNew
            ? `Akun ${res.user.nama} berhasil dibuat`
            : `Selamat datang, ${res.user.nama}`
        );
        navigate("/", { replace: true });
      } else {
        navigate("/daftar/menunggu", { replace: true });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mendaftar dengan Google."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-app-bg text-app-text lg:grid-cols-2">
      {/* ===== Kiri: form ===== */}
      <div className="flex flex-col px-6 py-6 md:px-10 md:py-8">
        <div className="flex items-center justify-between">
          <Link
            to="/login"
            className="flex items-center gap-2 text-sm font-medium text-app-text"
          >
            <Logo className="h-7 w-7" />
            Kasirku
          </Link>
          <IconButton
            label={dark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
            icon={
              dark ? (
                <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} />
              ) : (
                <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} />
              )
            }
            onClick={toggle}
            variant="ghost"
            size="sm"
            className="rounded-full"
          />
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-xs motion-safe:animate-fade-up">
            <div className="mb-6 space-y-1.5 text-center">
              <h1 className="text-2xl font-bold tracking-tight text-app-text">
                Buat akun
              </h1>
              <p className="text-sm text-app-muted">
                Akun akan aktif setelah disetujui admin.
              </p>
            </div>

            {!online && (
              <Alert tone="warning" className="mb-4">
                Kamu sedang offline. Pendaftaran membutuhkan koneksi internet.
              </Alert>
            )}

            {error && (
              <Alert tone="danger" className="mb-4">
                {error}
              </Alert>
            )}

            <form onSubmit={submit} className="space-y-5">
              <Field label="Nama lengkap" htmlFor={`${uid}-nama`}>
                <Input
                  id={`${uid}-nama`}
                  required
                  minLength={2}
                  autoComplete="name"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Budi Santoso"
                  className={inputCls}
                />
              </Field>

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
                  className={inputCls}
                />
              </Field>

              <Field
                label="Password"
                htmlFor={`${uid}-password`}
                hint="Minimal 8 karakter."
              >
                <Input
                  id={`${uid}-password`}
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className={`${inputCls} pr-10`}
                  trailingIcon={
                    <IconButton
                      label={
                        showPassword ? "Sembunyikan password" : "Lihat password"
                      }
                      icon={
                        showPassword ? (
                          <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                        ) : (
                          <Eye className="h-4 w-4" strokeWidth={1.75} />
                        )
                      }
                      onClick={() => setShowPassword((v) => !v)}
                      variant="ghost"
                      size="sm"
                    />
                  }
                />
              </Field>

              <Field
                label="Daftar sebagai"
                htmlFor={`${uid}-role`}
                hint="Peran admin tidak tersedia untuk pendaftaran publik."
              >
                <Menu
                  className="block w-full"
                  trigger={
                    <button
                      id={`${uid}-role`}
                      type="button"
                      className={`flex h-9 w-full items-center justify-between text-left text-sm text-app-text outline-none ${inputCls}`}
                    >
                      <span>
                        {ROLE_OPTIONS.find((r) => r.value === role)?.label}
                      </span>
                      <ChevronDown className="h-4 w-4 text-app-muted" />
                    </button>
                  }
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setRole(opt.value)}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm transition-colors hover:bg-app-subtle ${
                        role === opt.value
                          ? "font-medium text-app-text"
                          : "text-app-muted"
                      }`}
                    >
                      <span>{opt.label}</span>
                      {role === opt.value && <span className="text-xs">✓</span>}
                    </button>
                  ))}
                </Menu>
              </Field>

              <Button
                type="submit"
                fullWidth
                loading={loading}
                loadingLabel="Mendaftarkan..."
                disabled={loading || !online}
                className="mt-2 h-10 rounded-md"
              >
                Daftar
              </Button>
            </form>

            {GOOGLE_CLIENT_ID && (
              <>
                <div className="my-5 flex items-center gap-3 text-xs text-app-muted">
                  <span className="h-px flex-1 bg-app-border" />
                  Atau daftar dengan
                  <span className="h-px flex-1 bg-app-border" />
                </div>

                <div
                  className={`flex justify-center ${
                    loading || !online ? "pointer-events-none opacity-50" : ""
                  }`}
                >
                  <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
                    <GoogleLogin
                      text="signup_with"
                      theme={dark ? "filled_black" : "outline"}
                      shape="rectangular"
                      size="medium"
                      width="320"
                      onSuccess={(r) => handleGoogle(r.credential)}
                      onError={() =>
                        setError("Pendaftaran Google dibatalkan. Coba lagi.")
                      }
                    />
                  </GoogleOAuthProvider>
                </div>
              </>
            )}

            <p className="mt-6 text-center text-sm text-app-muted">
              Sudah punya akun?{" "}
              <Link
                to="/login"
                className="font-medium text-app-text underline underline-offset-4"
              >
                Masuk
              </Link>
            </p>
          </div>
        </div>
      </div>

      {/* ===== Kanan: panel dekoratif (hanya layar besar) ===== */}
      <div
        aria-hidden="true"
        className="relative hidden items-center justify-center overflow-hidden bg-app-subtle lg:flex"
      >
        <div className="absolute h-[28rem] w-[28rem] rounded-full border border-app-border/70" />
        <div className="absolute h-72 w-72 rounded-full border border-app-border" />
        <div className="relative flex h-28 w-28 items-center justify-center rounded-full bg-app-surface shadow-sm ring-1 ring-app-border">
          <Store className="h-8 w-8 text-app-muted" strokeWidth={1.5} />
        </div>
      </div>
    </div>
  );
}
