import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Empty } from "@/components/ui/Empty";
import { ListRow } from "@/components/ui/ListRow";

interface TransaksiRow {
  id: string;
  kode: string;
  metodeBayar: string;
  total: number;
  createdAt: string;
}

const METODE_TONE: Record<string, BadgeTone> = {
  TUNAI: "success",
  QRIS: "info",
  KASBON: "warning",
  TRANSFER: "default",
};

export function RiwayatPage() {
  const [items, setItems] = useState<TransaksiRow[]>([]);

  useEffect(() => {
    apiFetch<TransaksiRow[]>("/transaksi").then(setItems).catch(() => {});
  }, []);

  if (items.length === 0) {
    return <Empty title="Belum ada riwayat transaksi" />;
  }

  return (
    <Card>
      <div className="px-4">
        {items.map((t) => (
          <ListRow
            key={t.id}
            className="items-center"
            title={<span className="font-mono-label text-xs">{t.kode}</span>}
            description={`${formatTanggal(t.createdAt)} · ${t.metodeBayar}`}
            leading={<Badge tone={METODE_TONE[t.metodeBayar] ?? "default"}>{t.metodeBayar}</Badge>}
            trailing={
              <p className="text-sm font-semibold text-app-text">
                {formatRupiah(t.total)}
              </p>
            }
          />
        ))}
      </div>
    </Card>
  );
}
