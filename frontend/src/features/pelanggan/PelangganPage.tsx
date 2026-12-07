import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { formatRupiah } from "@/lib/format";
import { Pelanggan } from "@/types";
import { Card } from "@/components/ui/Card";
import { Empty } from "@/components/ui/Empty";
import { ListRow } from "@/components/ui/ListRow";

export function PelangganPage() {
  const [items, setItems] = useState<Pelanggan[]>([]);

  useEffect(() => {
    apiFetch<Pelanggan[]>("/pelanggan").then(setItems).catch(() => {});
  }, []);

  if (items.length === 0) {
    return <Empty title="Belum ada pelanggan" />;
  }

  return (
    <Card>
      <div className="px-4">
        {items.map((p) => (
          <ListRow
            key={p.id}
            className="items-center"
            title={p.nama}
            description={p.telepon ?? "-"}
            trailing={
              <p className="text-xs text-app-muted">
                Limit {formatRupiah(p.limitPiutang)}
              </p>
            }
          />
        ))}
      </div>
    </Card>
  );
}
