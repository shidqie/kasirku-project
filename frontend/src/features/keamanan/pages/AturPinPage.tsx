import { useId, useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, Eye, EyeOff } from "lucide-react";
import { Button, Field, IconButton, Input } from "@/components/ui";
import { useToast } from "@/hooks/useToast";
import { setPinApi } from "@/features/keamanan/api";
import { useAuthStore } from "@/stores/auth.store";


const FIELDS = {
  lama: { label: "PIN lama", placeholder: "Masukkan PIN saat ini", autoComplete: "current-password" },
  baru: { label: "PIN baru", placeholder: "Minimal 4 digit", autoComplete: "new-password" },
  konfirmasi: { label: "Konfirmasi PIN baru", placeholder: "Ulangi PIN baru", autoComplete: "new-password" },
};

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

const EMPTY_SHOW = {
  lama: false,
  baru: false,
  konfirmasi: false,
};

export function AturPinPage() {
  const toast = useToast();
  const uid = useId();
  const { user } = useAuthStore();
  const [show, setShow] = useState<Record<"lama" | "baru" | "konfirmasi", boolean>>({
    lama: false,
    baru: false,
    konfirmasi: false,
  });
  const [saved, setSaved] = useState(false);
  const [isFirstTime, setIsFirstTime] = useState(true);

  // Cek apakah PIN sudah pernah di-set
  useEffect(() => {
    const storedPin = localStorage.getItem("kasirku_pin");
    setIsFirstTime(!storedPin);
    if (!storedPin) {
      setShow(EMPTY_SHOW);
    }
  }, []);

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

  // Jika first time, sembunyikan field PIN lama
  const showLama = !isFirstTime;
  const showBaru = true;
  const showKonfirmasi = true;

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
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
      localStorage.setItem("kasirku_pin", "true");
      setIsFirstTime(false);
    } catch (err: any) {
      toast.error(err?.reason ?? "Gagal mengatur PIN");
    }
  };

  const renderField = (key: FieldKey) => {
    const id = `${uid}-${key}`;
    const error = errors[key]?.message;

    const inputType = show[key] ? "text" : "password";

    const trailingIcon = (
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
    );

    return (
      <Field label={FIELDS[key].label} htmlFor={id}>
        <Input
          id={id}
          {...register(key)}
          type={inputType}
          inputMode="numeric"
          autoComplete={FIELDS[key].autoComplete}
          placeholder={FIELDS[key].placeholder}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className="rounded-none border-x-0 border-t-0 border-b-0 border-app-border bg-transparent px-0 pr-10 focus:border-app-text"
          trailingIcon={trailingIcon}
        />
        {error && (
          <p className="mt-1.5 text-xs text-app-danger">{error}</p>
        )}
      </Field>
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-app-text">Atur PIN</h1>
        <p className="text-sm text-app-muted">
          PIN dipakai untuk verifikasi transaksi dan akses sensitif.
        </p>
      </div>
      <div className="w-full max-w-md">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          {/* Field PIN lama hanya tampil jika bukan first time */}
          {showLama && <div className="mb-3">{renderField("lama")}</div>}

          <div>
            {renderField("baru")}
            {baru.length > 0 && (
              <p className="mt-2 flex items-center gap-1 text-xs">
                <Check className="h-3 w-3" /> Minimal 4 digit
              </p>
            )}
          </div>

          <div>
            {renderField("konfirmasi")}
            {baru.length > 0 && konfirmasi.length > 0 && !errors.konfirmasi && (
              <p className="mt-1.5 text-xs">{cocok ? "PIN cocok." : "PIN tidak sama."}</p>
            )}
          </div>

          <Button
            type="submit"
            loading={isSubmitting}
            className="w-full h-10 rounded-md"
          >
            {isFirstTime ? "Set PIN Awal" : "Update PIN"}
          </Button>
        </form>
      </div>
    </div>
  );
}