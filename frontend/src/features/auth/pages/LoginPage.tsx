import { useEffect, useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { Eye, EyeOff, Moon, Store, Sun } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { useProfilToko } from "@/lib/profileToko";
import { Alert, Button, Checkbox, Field, IconButton, Input } from "@/components/ui";
import { authApi, type AuthResponse } from "@/features/auth/api";
import { ApiError } from "@/lib/api-client";
import { useAuthStore } from "@/stores/auth.store";
import { useToast } from "@/hooks/useToast";
import { useTheme } from "@/hooks/useTheme";

type LoginError = {
  tone: "warning" | "danger";
  title: string;
  message: string;
  reason?: string | null;
  daftarUlang?: boolean;
  verifikasiEmail?: string;
};

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

/* ---------- Style bersama ---------- */
const inputCls =
  "rounded-none border-x-0 border-t-0 border-b border-app-border bg-transparent px-0 focus:border-app-text";

/* Ambil nama depan agar pesan sambutan singkat */
const namaDepan = (nama: string) => nama.trim().split(/\s+/)[0] || nama;

/** Status akun dari server ditampilkan sebagai pesan, bukan toast generik. */
function toLoginError(err: unknown, identifier: string): LoginError | null {
  if (!(err instanceof ApiError)) return null;

  if (err.code === "EMAIL_NOT_VERIFIED") {
    return {
      tone: "warning",
      title: "Email belum diverifikasi",
      message: "Masukkan kode verifikasi yang dikirim ke email kamu.",
      verifikasiEmail: identifier.includes("@") ? identifier.trim() : "",
    };
  }
  if (err.code === "PENDING") {
    return {
      tone: "warning",
      title: "Menunggu persetujuan admin",
      message: "Akun Anda masih menunggu persetujuan admin.",
    };
  }
  if (err.code === "REJECTED") {
    return {
      tone: "danger",
      title: "Pendaftaran ditolak",
      message: "Pendaftaran Anda ditolak.",
      reason: err.reason,
      daftarUlang: true,
    };
  }
  if (err.code === "SUSPENDED") {
    return {
      tone: "danger",
      title: "Akun dinonaktifkan",
      message: "Akun Anda dinonaktifkan. Hubungi admin.",
    };
  }
  return null;
}

export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState<LoginError | null>(null);

  const { token, user, hydrated, setAuth } = useAuthStore();
  const navigate = useNavigate();
  const toast = useToast();
  const uid = useId();
  const { dark, toggle } = useTheme();
  const namaToko = useProfilToko().namaToko.trim() || "Kasirku";

  useEffect(() => {
    if (token && user && hydrated) navigate("/", { replace: true });
  }, [token, user, hydrated, navigate]);

  const onAuthSuccess = (res: AuthResponse, pesan: string) => {
    setAuth(res.token, res.user);
    toast.success(pesan);
    // Navigasi ke "/" ditangani useEffect saat token berubah
  };

  /* Menerjemahkan pesan teknis dari server menjadi pesan yang jelas untuk pengguna */
  const onAuthError = (err: unknown, identifier = email) => {
    const statusError = toLoginError(err, identifier);
    if (statusError) {
      setLoginError(statusError);
      return;
    }

    const raw = err instanceof Error ? err.message : "";

    if (/belum dikonfigurasi/i.test(raw)) {
      toast.info("Login Google belum tersedia. Silakan masuk dengan email dan password.");
      return;
    }
    if (/failed to fetch|network/i.test(raw)) {
      toast.error("Tidak bisa terhubung ke server. Periksa koneksi internetmu.");
      return;
    }
    toast.error(raw || "Gagal masuk. Coba lagi.");
  };

  /* ---------- Masuk dengan email ---------- */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setLoginError(null);

    try {
      const res = await authApi.login({
        identifier: email.trim(),
        password,
        rememberMe,
      });

      onAuthSuccess(res, `Selamat datang, ${namaDepan(res.user.nama)}`);
    } catch (err) {
      onAuthError(err, email);
    } finally {
      setLoading(false);
    }
  };

  /* ---------- Masuk dengan Google ---------- */
  const handleGoogle = async (idToken?: string) => {
    if (!idToken) {
      toast.error("Token dari Google tidak diterima. Coba lagi.");
      return;
    }
    setLoading(true);
    setLoginError(null);

    try {
      // Backend memverifikasi idToken lalu mencocokkan email dengan user terdaftar
      const res = (await authApi.google({ idToken, rememberMe })) as AuthResponse;
      onAuthSuccess(
        res,
        res.isNew
          ? `Akun ${res.user.nama} berhasil dibuat`
          : `Selamat datang, ${namaDepan(res.user.nama)}`
      );
    } catch (err) {
      onAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-app-bg text-app-text lg:grid-cols-2">
      {/* ===== Kiri: form ===== */}
      <div className="flex flex-col px-6 py-6 md:px-10 md:py-8">
        {/* Brand */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-medium text-app-text">
            <Logo className="h-7 w-7" />
            {namaToko}
          </div>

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
            {/* Judul */}
            <div className="mb-6 space-y-1.5 text-center">
              <h1 className="text-2xl font-bold tracking-tight text-app-text">
                Masuk ke akunmu
              </h1>
              <p className="text-sm text-app-muted">
                Masukkan email/username dan password/PIN untuk masuk
              </p>
            </div>

            {loginError && (
              <Alert
                tone={loginError.tone}
                title={loginError.title}
                className="mb-4 text-left"
              >
                <p>{loginError.message}</p>
                {loginError.tone === "danger" && loginError.reason && (
                  <p className="mt-1">
                    Alasan: <span className="font-medium">{loginError.reason}</span>
                  </p>
                )}
                {loginError.daftarUlang && (
                  <p className="mt-2">
                    <Link
                      to="/daftar"
                      className="font-medium underline underline-offset-4"
                    >
                      Daftar ulang
                    </Link>
                  </p>
                )}
                {loginError.verifikasiEmail !== undefined && (
                  <p className="mt-2">
                    <Link
                      to={`/daftar/verifikasi-email${
                        loginError.verifikasiEmail
                          ? `?email=${encodeURIComponent(loginError.verifikasiEmail)}`
                          : ""
                      }`}
                      className="font-medium underline underline-offset-4"
                    >
                      Verifikasi email
                    </Link>
                  </p>
                )}
                {loginError.tone === "warning" &&
                  loginError.verifikasiEmail === undefined && (
                    <p className="mt-2">
                      <Link
                        to="/daftar/menunggu"
                        className="font-medium underline underline-offset-4"
                      >
                        Lihat status pendaftaran
                      </Link>
                    </p>
                  )}
              </Alert>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-5">
              <Field label="Email atau username" htmlFor={`${uid}-email`}>
                <Input
                  id={`${uid}-email`}
                  type="text"
                  required
                  autoComplete="username"
                  inputMode="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@toko.id atau username"
                  className={inputCls}
                />
              </Field>

              <Field
                label="Password atau PIN"
                htmlFor={`${uid}-password`}
                aside={
                  <Link
                    to="/lupa-password"
                    tabIndex={0}
                    className="text-xs text-app-muted underline-offset-4 transition-colors hover:text-app-text hover:underline"
                  >
                    Lupa kata sandi?
                  </Link>
                }
              >
                <Input
                  id={`${uid}-password`}
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={4}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password atau PIN"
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

              <Checkbox
                label="Ingat saya selama 1 bulan (30 hari)"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                disabled={loading}
              />

              <Button
                type="submit"
                loading={loading}
                fullWidth
                className="mt-2 h-10 rounded-md"
              >
                Masuk
              </Button>
            </form>

            {/* Google */}
            {GOOGLE_CLIENT_ID && (
              <>
                <div className="my-5 flex items-center gap-3 text-xs text-app-muted">
                  <span className="h-px flex-1 bg-app-border" />
                  Atau lanjutkan dengan
                  <span className="h-px flex-1 bg-app-border" />
                </div>

                <div className={`flex justify-center ${loading ? "pointer-events-none opacity-50" : ""}`}>
                  <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
                    <GoogleLogin
                      text="signin_with"
                      theme={dark ? "filled_black" : "outline"}
                      shape="rectangular"
                      size="medium"
                      width="320"
                      onSuccess={(r) => handleGoogle(r.credential)}
                      onError={() => toast.error("Login Google gagal atau dibatalkan. Coba lagi.")}
                    />
                  </GoogleOAuthProvider>
                </div>
              </>
            )}

            {/* Daftar */}
            <p className="mt-6 text-center text-sm text-app-muted">
              Belum punya akun?{" "}
              <Link
                to="/daftar"
                className="font-medium text-app-text underline underline-offset-4"
              >
                Daftar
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
