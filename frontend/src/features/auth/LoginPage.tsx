import { useEffect, useId, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import {
  CircleAlert,
  CircleCheck,
  Eye,
  EyeOff,
  Info,
  Moon,
  Store,
  Sun,
  TriangleAlert,
  X,
} from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { apiFetch } from "@/lib/api-client";
import { useAuthStore } from "@/stores/auth.store";
import { useToast } from "@/hooks/useToast";
import { useTheme } from "@/hooks/useTheme";
import { User } from "@/types";

type AuthMode = "login" | "register";
type AuthResponse = { token: string; user: User; isNew?: boolean };

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

/* Akun demo hanya muncul saat development (npm run dev), tidak ikut ke production */
const DEMO_ACCOUNTS = [
  { label: "Owner", email: "owner@kasirku.id", password: "owner123" },
  { label: "Kasir", email: "kasir@kasirku.id", password: "kasir123" },
];

/* ---------- Style bersama ---------- */
const inputCls =
  "h-10 w-full rounded-none border-0 border-b border-neutral-200 bg-transparent px-0 text-sm text-neutral-900 outline-none transition-colors placeholder:text-neutral-300 focus:border-neutral-900 dark:border-neutral-800 dark:text-white dark:placeholder:text-neutral-700 dark:focus:border-white";

const linkCls =
  "underline underline-offset-4 transition-colors hover:text-neutral-900 dark:hover:text-white";

/* ---------- Field ---------- */
function Field({
  label,
  htmlFor,
  aside,
  children,
}: {
  label: string;
  htmlFor: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <label
          htmlFor={htmlFor}
          className="block text-xs text-neutral-500 dark:text-neutral-400"
        >
          {label}
        </label>
        {aside}
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}

/* ---------- Alert (error / warning / success / info) ---------- */
type NoticeTone = "error" | "warning" | "success" | "info";
type Notice = { tone: NoticeTone; title: string; message?: string };

const NOTICE_STYLE: Record<
  NoticeTone,
  { box: string; icon: string; Icon: typeof Info }
> = {
  error: {
    box: "border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-100",
    icon: "text-red-600 dark:text-red-400",
    Icon: CircleAlert,
  },
  warning: {
    box: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100",
    icon: "text-amber-600 dark:text-amber-400",
    Icon: TriangleAlert,
  },
  success: {
    box: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100",
    icon: "text-emerald-600 dark:text-emerald-400",
    Icon: CircleCheck,
  },
  info: {
    box: "border-neutral-200 bg-neutral-50 text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100",
    icon: "text-neutral-500 dark:text-neutral-400",
    Icon: Info,
  },
};

function Alert({
  notice,
  onClose,
}: {
  notice: Notice;
  onClose: () => void;
}) {
  const { box, icon, Icon } = NOTICE_STYLE[notice.tone];
  return (
    <div
      role={notice.tone === "error" ? "alert" : "status"}
      className={`mb-4 flex items-start gap-3 rounded-lg border px-3 py-3 text-sm ${box}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${icon}`} strokeWidth={2} />
      <div className="min-w-0 flex-1">
        <p className="font-medium leading-snug">{notice.title}</p>
        {notice.message && (
          <p className="mt-0.5 text-[13px] leading-snug opacity-80">
            {notice.message}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup pesan"
        className="-mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded opacity-60 transition hover:opacity-100"
      >
        <X className="h-3.5 w-3.5" strokeWidth={2} />
      </button>
    </div>
  );
}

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

  const fillDemo = (demoEmail: string, demoPass: string) => {
    setMode("login");
    setNotice(null);
    setEmail(demoEmail);
    setPassword(demoPass);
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

          <button
            type="button"
            onClick={toggle}
            aria-label={dark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
            className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-900 active:scale-95 dark:text-neutral-500 dark:hover:bg-neutral-900 dark:hover:text-white"
          >
            {dark ? (
              <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} />
            ) : (
              <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} />
            )}
          </button>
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

            {notice && <Alert notice={notice} onClose={() => setNotice(null)} />}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-5">
              {!isLogin && (
                <Field label="Nama lengkap" htmlFor={`${uid}-nama`}>
                  <input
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
                <input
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
                      className="text-xs text-neutral-500 underline-offset-4 transition-colors hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-white"
                    >
                      Lupa password?
                    </Link>
                  )
                }
              >
                <input
                  id={`${uid}-password`}
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={isLogin ? 4 : 6}
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isLogin ? "Masukkan password" : "Minimal 6 karakter"}
                  className={`${inputCls} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                  className="absolute right-0 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-neutral-400 transition-colors hover:text-neutral-900 dark:hover:text-white"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                  ) : (
                    <Eye className="h-4 w-4" strokeWidth={1.75} />
                  )}
                </button>
              </Field>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 h-10 w-full rounded-md bg-neutral-900 text-sm font-medium text-white transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-neutral-900"
              >
                {loading ? "Memproses…" : isLogin ? "Masuk" : "Buat akun"}
              </button>
            </form>

            {/* Google */}
            {GOOGLE_CLIENT_ID && (
              <>
                <div className="my-5 flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                  Atau lanjutkan dengan
                  <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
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
            <p className="mt-6 text-center text-sm text-neutral-500 dark:text-neutral-400">
              {isLogin ? "Belum punya akun? " : "Sudah punya akun? "}
              <button
                type="button"
                onClick={switchMode}
                className={`font-medium text-neutral-900 dark:text-white ${linkCls}`}
              >
                {isLogin ? "Daftar" : "Masuk"}
              </button>
            </p>

            {/* Akun demo (development saja) */}
            {import.meta.env.DEV && isLogin && (
              <p className="mt-4 text-center text-xs text-neutral-400 dark:text-neutral-500">
                Demo:{" "}
                {DEMO_ACCOUNTS.map((d, i) => (
                  <span key={d.label}>
                    {i > 0 && " · "}
                    <button
                      type="button"
                      onClick={() => fillDemo(d.email, d.password)}
                      className={linkCls}
                    >
                      {d.label}
                    </button>
                  </span>
                ))}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ===== Kanan: panel dekoratif (hanya layar besar) ===== */}
      <div
        aria-hidden="true"
        className="relative hidden items-center justify-center overflow-hidden bg-neutral-100 dark:bg-neutral-900 lg:flex"
      >
        {/* Untuk memakai gambar sendiri:
            <img src="/login-bg.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" /> */}
        <div className="absolute h-[28rem] w-[28rem] rounded-full border border-neutral-200/70 dark:border-neutral-800" />
        <div className="absolute h-72 w-72 rounded-full border border-neutral-200 dark:border-neutral-800" />
        <div className="relative flex h-28 w-28 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-neutral-200 dark:bg-neutral-800 dark:ring-neutral-700">
          <Store className="h-8 w-8 text-neutral-400 dark:text-neutral-500" strokeWidth={1.5} />
        </div>
      </div>
    </div>
  );
}