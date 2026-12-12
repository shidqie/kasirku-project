import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { formatRupiah } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/Card";
import { Stat } from "@/components/ui/Stat";

interface LaporanHarian {
  totalOmzet: number;
  count: number;
}

export function LaporanPage() {
  const [data, setData] = useState<LaporanHarian | null>(null);

  useEffect(() => {
    apiFetch<LaporanHarian>("/laporan/harian").then(setData).catch(() => {});
  }, []);

  return (
    <Card>
      <CardContent className="space-y-2">
        <p className="font-mono-label text-xs uppercase tracking-wider text-app-muted">
          Ringkasan Penjualan
        </p>
        <p className="text-2xl font-semibold tracking-tight text-app-text">
          {formatRupiah(data?.totalOmzet ?? 0)}
        </p>
        <Stat label="Transaksi" value={`${data?.count ?? 0}`} suffix="transaksi terakhir" />
      </CardContent>
    </Card>
  );
}
