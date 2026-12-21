import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff } from "lucide-react";
import { Button, Field, IconButton, Input } from "@/components/ui";
import { useToast } from "@/hooks/useToast";
import { useApi } from "@/hooks/useApi";
import { setPinApi, type PinStatus } from "../api";
import { ApiError } from "@/lib/api-client";

const schema = z.object({
  password: z.string().min(1, "Password akun wajib diisi"),
  pinBaru: z.string().regex(/^\d{4,8}$/, "PIN harus 4–8 digit"),
  pinKonfirmasi: z.string(),
}).refine((v) => v.pinBaru === v.pinKonfirmasi, {
  message: "Konfirmasi PIN tidak cocok",
  path: ["pinKonfirmasi"],
});

type Values = z.infer<typeof schema>;

function FormPin({ configured, onSaved }: { configured: boolean; onSaved: () => void }) {
  const toast = useToast();
  const [show, setShow] = useState(false);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { password: "", pinBaru: "", pinKonfirmasi: "" },
  });

  const submit = async (values: Values) => {
    try {
      await setPinApi(values);
      reset();
      setShow(false);
      toast.success("PIN berhasil diatur.");
      onSaved();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Gagal mengatur PIN.");
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="w-full max-w-md space-y-5" noValidate>
      <Field label="Password akun saat ini" htmlFor="pin-password">
        <Input id="pin-password" {...register("password")} type={show ? "text" : "password"}
          autoComplete="current-password" invalid={!!errors.password}
          trailingIcon={<IconButton type="button" label={show ? "Sembunyikan password" : "Tampilkan password"}
            variant="ghost" size="sm" onClick={() => setShow(!show)}
            icon={show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} />} />
        {errors.password && <p className="text-xs text-app-danger">{errors.password.message}</p>}
      </Field>
      {(["pinBaru", "pinKonfirmasi"] as const).map((key) => (
        <Field key={key} label={key === "pinBaru" ? "PIN baru" : "Konfirmasi PIN"} htmlFor={key}>
          <Input id={key} {...register(key)} type="password" inputMode="numeric" maxLength={8}
            autoComplete="new-password" invalid={!!errors[key]} placeholder="4–8 digit" />
          {errors[key] && <p className="text-xs text-app-danger">{errors[key]?.message}</p>}
        </Field>
      ))}
      <Button type="submit" loading={isSubmitting} responsive={false} fullWidth>
        {configured ? "Ubah PIN" : "Atur PIN"}
      </Button>
    </form>
  );
}

export function AturPinPage() {
  const { data, loading, error, refetch } = useApi<PinStatus>("/auth/pin-status");
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-app-text">Atur PIN</h1>
        <p className="text-sm text-app-muted">Atur PIN 4–8 digit untuk verifikasi cepat akunmu.</p>
      </div>
      {loading ? <p>Memuat status PIN...</p> : error ? (
        <div>
          <p>{error.message}</p>
          <Button type="button" onClick={refetch}>Coba lagi</Button>
        </div>
      ) : data?.canManage ? <FormPin configured={data.configured} onSaved={refetch} /> : (
        <p className="text-sm text-app-muted">Gunakan sesi akun utama untuk mengatur PIN.</p>
      )}
    </div>
  );
}
