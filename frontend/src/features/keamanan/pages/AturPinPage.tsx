import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, Eye, EyeOff } from "lucide-react";
import { Button, Field, IconButton, Input } from "@/components/ui";
import { useToast } from "@/hooks/useToast";
import { setPinApi } from "@/features/keamanan/api";
import { PageShell } from "@/features/keamanan/components/PageShell";

const schema = z
  .object({
    lama: z.string().min(1, "PIN lama wajib diisi"),
    baru: z
      .string()
      .min(4, "PIN minimal 4 digit")
      .regex(/^\d+$/, "PIN hanya boleh angka"),
    konfirmasi: z.string().min(1, "Konfirmasi wajib diisi"),
  })
  .refine((d) => d.baru === d.konfirmasi, {
    message: "Konfirmasi PIN tidak sama dengan PIN baru",
    path: ["konfirmasi"],
  });

type FormValues = z.infer<typeof schema>;
type FieldKey = keyof FormValues;

const FIELDS: Record<FieldKey, { label: string; placeholder: string; autoComplete: string }> = {
  lama: { label: "PIN lama", placeholder: "Masukkan PIN saat ini", autoComplete: "current-password" },
  baru: { label: "PIN baru", placeholder: "Minimal 4 digit", autoComplete: "new-password" },
  konfirmasi: { label: "Konfirmasi PIN baru", placeholder: "Ulangi PIN baru", autoComplete: "new-password" },
};

const EMPTY_SHOW: Record<FieldKey, boolean> = {
  lama: false,
  baru: false,
  konfirmasi: false,
};

/* Gaya input sama dengan halaman login */
const inputCls =
  "rounded-none border-x-0 border-t-0 border-b border-app-border bg-transparent px-0 pr-10 focus:border-app-text";

export function AturPinPage() {
  const toast = useToast();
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
  const cocok = baru === konfirmasi;

  const toggleShow = (key: FieldKey) =>
    setShow((s) => ({ ...s, [key]: !s[key] }));

  const onSubmit = async (data: FormValues) => {
    try {
      await setPinApi({
        pinLama: data.lama,
        pinBaru: data.baru,
        pinKonfirmasi: data.konfirmasi,
      });
      toast.success("PIN berhasil diatur");
      reset();
      setShow(EMPTY_SHOW);
    } catch (err: any) {
      toast.error(err?.reason ?? "Gagal mengatur PIN");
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
          type={show[key] ? "text" : "password"}
          inputMode="numeric"
          autoComplete={autoComplete}
          placeholder={placeholder}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className={inputCls}
          trailingIcon={
            <IconButton
              label={show[key] ? "Sembunyikan PIN" : "Tampilkan PIN"}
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
    <PageShell
      title="Atur PIN"
      description="PIN dipakai untuk verifikasi transaksi dan akses sensitif."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        {renderField("lama")}

        <div>
          {renderField("baru")}
          {baru.length > 0 && (
            <p
              className={`mt-2 flex items-center gap-1 text-xs ${
                baru.length >= 4 ? "text-app-success" : "text-app-muted"
              }`}
            >
              <Check className="h-3 w-3" />
              Minimal 4 digit
            </p>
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
              {cocok ? "PIN cocok." : "PIN tidak sama."}
            </p>
          )}
        </div>

        <Button
          type="submit"
          loading={isSubmitting}
          fullWidth
          className="mt-2 h-10 rounded-md"
        >
          Simpan PIN
        </Button>
      </form>
    </PageShell>
  );
}