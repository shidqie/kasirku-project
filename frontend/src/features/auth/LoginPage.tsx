import { useEffect, useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { Eye, EyeOff, Moon, Store, Sun } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Alert, Button, Field, IconButton, Input } from "@/components/ui";
import { apiFetch } from "@/lib/api-client";
import { useAuthStore } from "@/stores/auth.store";
import { useToast } from "@/hooks/useToast";
import { useTheme } from "@/hooks/useTheme";
import { User } from "@/types";

type AuthMode = "login" | "register";
type AuthResponse = { token: string; user: User; isNew?: boolean };

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

/* ---------- Style bersama ---------- */
const inputCls =
  "rounded-none border-x-0 border-t-0 border-b border-app-border bg-transparent px-0 focus:border-app-text";

const linkCls = "underline underline-offset-4";

/* ---------- Notice ---------- */
type NoticeTone = "error" | "warning" | "success" | "info";
type Notice = { tone: NoticeTone; title: string; message?: string };

const NOTICE_TONE_MAP = {
  error: "danger",
  warning: "warning",
  success: "success",
  info: "info",
} as const;

export function LoginPage() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loading, setLoading] = useState(false);

  const { token, setAuth } = useAuthStore();
  const navigate = useNavigate();
  const toast = useToast();
  const uid = useId();
  const { dark, toggle } = useTheme();

  const isLogin = mode === "login";

  useEffect(() => {
    if (token) navigate("/", { replace: true });
  }, [token, navigate]);

  const switchMode = () => {
    setMode(isLogin ? "register" : "login");
    setNotice(null);
    setPassword("");
    setShowPassword(false);
  };

  const onAuthSuccess = (res: AuthResponse, pesan: string) => {
    setAuth(res.token, res.user);
    toast.success(pesan);
    navigate("/", { replace: true });
  };

  /* Menerjemahkan pesan teknis dari server menjadi pesan yang jelas untuk pengguna */
  const onAuthError = (err: unknown) => {
    const raw = err instanceof Error ? err.message : "";

    if (/belum dikonfigurasi/i.test(raw)) {
      setNotice({
        tone: "warning",
        title: "Login Google belum tersedia",
        message: "Silakan masuk dengan email dan password untuk sementara.",
      });
      return;
    }
    if (/failed to fetch|network/i.test(raw)) {
      setNotice({
        tone: "error",
        title: "Tidak bisa terhubung ke server",
        message: "Periksa koneksi internetmu lalu coba lagi.",
      });
      return;
    }
    setNotice({
      tone: "error",
      title: isLogin ? "Gagal masuk" : "Gagal membuat akun",
      message: raw || "Terjadi kesalahan. Coba lagi.",
    });
  };

  /* ---------- Masuk / Daftar dengan email ---------- */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setLoading(true);

    try {
      const endpoint = isLogin ? "/auth/login" : "/auth/register";
      const payload = isLogin
        ? { email: email.trim(), password }
        : { nama: nama.trim(), email: email.trim(), password };

      const res = await apiFetch<AuthResponse>(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      onAuthSuccess(
        res,
        isLogin ? `Selamat datang, ${res.user.nama}` : `Akun ${res.user.nama} berhasil dibuat`
      );
    } catch (err) {
      onAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  /* ---------- Masuk dengan Google ---------- */
  const handleGoogle = async (idToken?: string) => {
    setNotice(null);

    if (!idToken) {
      setNotice({
        tone: "error",
        title: "Login Google gagal",
        message: "Token dari Google tidak diterima. Coba lagi.",
      });
      return;
    }
    setLoading(true);

    try {
      // Backend memverifikasi idToken lalu mencocokkan email dengan user terdaftar
      const res = await apiFetch<AuthResponse>("/auth/google", {
        method: "POST",
        body: JSON.stringify({ idToken }),
      });
      onAuthSuccess(
        res,
        res.isNew
          ? `Akun ${res.user.nama} berhasil dibuat`
          : `Selamat datang, ${res.user.nama}`
      );
    } catch (err) {
      onAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-white dark:bg-neutral-950 lg:grid-cols-2">
      {/* ===== Kiri: form ===== */}
      <div className="flex flex-col px-6 py-6 md:px-10 md:py-8">
        {/* Brand */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-medium text-neutral-900 dark:text-white">
            <Logo className="h-7 w-7" />
            Kasirku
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
              <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
                {isLogin ? "Masuk ke akunmu" : "Buat akun kasir"}
              </h1>
              <p className="text-sm text-neutral-500 dark:text-neutral-400">
                {isLogin
                  ? "Masukkan email dan password untuk masuk"
                  : "Isi data di bawah untuk membuat akun"}
              </p>
            </div>

            {notice && (
              <Alert
                tone={NOTICE_TONE_MAP[notice.tone]}
                title={notice.title}
                onDismiss={() => setNotice(null)}
                className="mb-4"
              >
                {notice.message}
              </Alert>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-5">
              {!isLogin && (
                <Field label="Nama lengkap" htmlFor={`${uid}-nama`}>
                  <Input
                    id={`${uid}-nama`}
                    type="text"
                    required
                    minLength={2}
                    autoComplete="name"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Budi Santoso"
                    className={inputCls}
                  />
                </Field>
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
                  className={inputCls}
                />
              </Field>

              <Field
                label="Password"
                htmlFor={`${uid}-password`}
                aside={
                  isLogin && (
                    <Link
                      to="/lupa-password"
                      tabIndex={0}
                      className="text-xs text-app-muted underline-offset-4 transition-colors hover:text-app-text hover:underline"
                    >
                      Lupa password?
                    </Link>
                  )
                }
              >
                <Input
                  id={`${uid}-password`}
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={isLogin ? 4 : 6}
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isLogin ? "Masukkan password" : "Minimal 6 karakter"}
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

              <Button
                type="submit"
                loading={loading}
                fullWidth
                className="mt-2 h-10 rounded-md"
              >
                {isLogin ? "Masuk" : "Buat akun"}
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
                      text={isLogin ? "signin_with" : "signup_with"}
                      theme={dark ? "filled_black" : "outline"}
                      shape="rectangular"
                      size="medium"
                      width="320"
                      onSuccess={(r) => handleGoogle(r.credential)}
                      onError={() =>
                        setNotice({
                          tone: "info",
                          title: "Login Google dibatalkan",
                          message: "Kamu menutup jendela login sebelum selesai.",
                        })
                      }
                    />
                  </GoogleOAuthProvider>
                </div>
              </>
            )}

            {/* Ganti mode */}
            <p className="mt-6 text-center text-sm text-app-muted">
              {isLogin ? "Belum punya akun? " : "Sudah punya akun? "}
              <Button
                type="button"
                variant="ghost"
                onClick={switchMode}
                className={`h-auto p-0 text-sm font-medium text-app-text ${linkCls}`}
              >
                {isLogin ? "Daftar" : "Masuk"}
              </Button>
            </p>
          </div>
        </div>
      </div>

      {/* ===== Kanan: panel dekoratif (hanya layar besar) ===== */}
      <div
        aria-hidden="true"
        className="relative hidden items-center justify-center overflow-hidden bg-app-subtle lg:flex"
      >
        {/* Untuk memakai gambar sendiri:
            <img src="/login-bg.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" /> */}
        <div className="absolute h-[28rem] w-[28rem] rounded-full border border-app-border/70" />
        <div className="absolute h-72 w-72 rounded-full border border-app-border" />
        <div className="relative flex h-28 w-28 items-center justify-center rounded-full bg-app-surface shadow-sm ring-1 ring-app-border">
          <Store className="h-8 w-8 text-app-muted" strokeWidth={1.5} />
        </div>
      </div>
    </div>
  );
}