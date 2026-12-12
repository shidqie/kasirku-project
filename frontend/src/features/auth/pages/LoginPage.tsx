import { useEffect, useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { Eye, EyeOff, Moon, Store, Sun } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button, Field, IconButton, Input } from "@/components/ui";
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

/* Ambil nama depan agar pesan sambutan singkat */
const namaDepan = (nama: string) => nama.trim().split(/\s+/)[0] || nama;

export function LoginPage() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    setPassword("");
    setShowPassword(false);
  };

  const onAuthSuccess = (res: AuthResponse, pesan: string) => {
    setAuth(res.token, res.user);
    toast.success(pesan);
    // Navigasi ke "/" ditangani useEffect saat token berubah
  };

  /* Menerjemahkan pesan teknis dari server menjadi pesan yang jelas untuk pengguna */
  const onAuthError = (err: unknown) => {
    const raw = err instanceof Error ? err.message : "";

    if (/belum dikonfigurasi/i.test(raw)) {
      toast.info("Login Google belum tersedia. Silakan masuk dengan email dan password.");
      return;
    }
    if (/failed to fetch|network/i.test(raw)) {
      toast.error("Tidak bisa terhubung ke server. Periksa koneksi internetmu.");
      return;
    }
    toast.error(
      raw || (isLogin ? "Gagal masuk. Coba lagi." : "Gagal membuat akun. Coba lagi.")
    );
  };

  /* ---------- Masuk / Daftar dengan email ---------- */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
        isLogin ? `Selamat datang, ${namaDepan(res.user.nama)}` : `Akun ${res.user.nama} berhasil dibuat`
      );
    } catch (err) {
      onAuthError(err);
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
              <h1 className="text-2xl font-bold tracking-tight text-app-text">
                {isLogin ? "Masuk ke akunmu" : "Buat akun kasir"}
              </h1>
              <p className="text-sm text-app-muted">
                {isLogin
                  ? "Masukkan email dan password untuk masuk"
                  : "Isi data di bawah untuk membuat akun"}
              </p>
            </div>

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
                  minLength={isLogin ? undefined : 6}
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
                      onError={() => toast.error("Login Google gagal atau dibatalkan. Coba lagi.")}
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