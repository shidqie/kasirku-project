import { useEffect, useState, type ComponentProps } from "react";
import { apiFetch } from "@/lib/api-client";
import { QuickQRIS } from "./QuickQRIS";

// Hanya field yang dipakai di sini
interface QrisConfig {
  qrisImageUrl: string | null;
  qrisMerchantName: string | null;
}

// Semua prop QuickQRIS, kecuali dua yang diisi otomatis
type Props = Omit<ComponentProps<typeof QuickQRIS>, "merchantName" | "staticQrisUrl">;

export function QuickQRISContainer(props: Props) {
  const [config, setConfig] = useState<QrisConfig | null>(null);

  // Ambil config setiap sheet dibuka
  useEffect(() => {
    if (!props.open) return;
    let cancelled = false;

    apiFetch<QrisConfig>("/qris/config")
      .then((data) => {
        if (!cancelled) setConfig(data);
      })
      .catch((err) => console.error("Gagal memuat config QRIS:", err));

    return () => {
      cancelled = true;
    };
  }, [props.open]);

  return (
    <QuickQRIS
      {...props}
      merchantName={config?.qrisMerchantName ?? undefined}
      staticQrisUrl={config?.qrisImageUrl ?? undefined}
    />
  );
}