import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, Eye, EyeOff } from "lucide-react";
import { Button, Field, IconButton, Input } from "@/components/ui";
import { useToast } from "@/hooks/useToast";
import { changePasswordApi } from "@/features/keamanan/api";
import { useAuthStore } from "@/stores/auth.store";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "@/lib/api-client";

type FieldKey = "lama" | "baru" | "konfirmasi";

const FIELDS: Record<FieldKey, { label: string; placeholder: string; autoComplete: string }> = {
  lama: { label: "Password lama", placeholder: "Masukkan password saat ini", autoComplete: "current-password" },
  baru: { label: "Password baru", placeholder: "Minimal 8 karakter", autoComplete: "new-password" },
  konfirmasi: { label: "Konfirmasi password baru", placeholder: "Ulangi password baru", autoComplete: "new-password" },
};

const schema = z
  .object({
    lama: z.string().min(1, "Password lama wajib diisi"),
    baru: z
      .string()
      .min(8, "Password minimal 8 karakter")
      .refine(
        (v) => /[A-Za-z]/.test(v) && /\d/.test(v),
        "Password harus mengandung huruf dan angka"
      ),
    konfirmasi: z.string().min(1, "Konfirmasi wajib diisi"),
  })
  .refine((d) => d.baru === d.konfirmasi, {
    message: "Konfirmasi password tidak sama dengan password baru",
    path: ["konfirmasi"],
  });

type FormValues = z.infer<typeof schema>;

const EMPTY_SHOW: Record<FieldKey, boolean> = {
  lama: false,
  baru: false,
  konfirmasi: false,
};

function Rule({ ok, children }: { ok: boolean; children: string }) {
  return (
    <span
      className={`flex items-center gap-1 ${ok ? "text-app-success" : "text-app-muted"}`}
    >
      <Check className="h-3 w-3" />
      {children}
    </span>
  );
}

export function UbahPasswordPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);
  const uid = useId();
  const [show, setShow] = useState(EMPTY_SHOW);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { lama: "", baru: "", konfirmasi: "" },
  });

  const baru = watch("baru") ?? "";
  const konfirmasi = watch("konfirmasi") ?? "";

  const okLength = baru.length >= 8;
  const okMix = /[A-Za-z]/.test(baru) && /\d/.test(baru);
  const cocok = baru === konfirmasi;

  const toggleShow = (key: FieldKey) =>
    setShow((s) => ({ ...s, [key]: !s[key] }));

  const onSubmit = async (data: FormValues) => {
    try {
      await changePasswordApi({
        passwordLama: data.lama,
        passwordBaru: data.baru,
        passwordKonfirmasi: data.konfirmasi,
      });
      toast.success("Password berhasil diubah");
      reset();
      setShow(EMPTY_SHOW);
      logout();
      navigate("/login", { replace: true });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Gagal mengubah password");
    }
  };

  const renderField = (key: FieldKey) => {
    const id = `${uid}-${key}`;
    const error = errors[key]?.message;
    const { label, placeholder, autoComplete } = FIELDS[key];

    return (
      <Field label={label} htmlFor={id}>
        <Input
          id={id}
          {...register(key)}
          variant="underline"
          type={show[key] ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder}
          invalid={!!error}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-11 pr-10 text-base md:h-10 md:text-sm"
          trailingIcon={
            <IconButton
              label={show[key] ? "Sembunyikan password" : "Tampilkan password"}
              icon={
                show[key] ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.75} />
                )
              }
              onClick={() => toggleShow(key)}
              variant="ghost"
              size="sm"
            />
          }
        />
        {error && (
          <p id={`${id}-error`} className="mt-1.5 text-xs text-app-danger">
            {error}
          </p>
        )}
      </Field>
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-app-text">Ubah password</h1>
        <p className="text-sm text-app-muted">
          Perbarui password untuk menjaga keamanan akunmu.
        </p>
      </div>
      <div className="w-full max-w-md">
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-4 md:space-y-5"
        noValidate
      >
        {renderField("lama")}

        <div>
          {renderField("baru")}
          {baru.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              <Rule ok={okLength}>Minimal 8 karakter</Rule>
              <Rule ok={okMix}>Huruf dan angka</Rule>
            </div>
          )}
        </div>

        <div>
          {renderField("konfirmasi")}
          {baru.length > 0 && konfirmasi.length > 0 && !errors.konfirmasi && (
            <p
              className={`mt-1.5 text-xs ${
                cocok ? "text-app-success" : "text-app-danger"
              }`}
            >
              {cocok ? "Password cocok." : "Password tidak sama."}
            </p>
          )}
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            variant="primary"
            size="md"
            responsive={false}
            fullWidth
            loading={isSubmitting}
            loadingLabel="Menyimpan..."
          >
            Simpan password
          </Button>
          <p className="mt-4 text-center text-sm text-app-muted">
            <Link
              to="/keamanan/lupa-password"
              className="font-medium text-app-text underline underline-offset-4"
            >
              Lupa kata sandi?
            </Link>
          </p>
        </div>
      </form>
      </div>
    </div>
  );
}
