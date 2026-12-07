import { ArrowLeft } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { useState } from "react";
import { formatRupiah } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Empty } from "@/components/ui/Empty";
import { Skeleton } from "@/components/ui/Skeleton";
import { useBonList } from "../hooks/useBonList";
import { usePayKasbon } from "../hooks/usePayKasbon";
import { BonPanel } from "../components/BonPanel";
import { PayItemModal } from "../components/PayItemModal";
import { PiutangBon } from "../types";

export function PiutangDetailPage() {
  const { pelangganId } = useParams();
  const navigate = useNavigate();
  const { data, loading, reload } = useBonList(pelangganId);
  const { pay, loading: paying } = usePayKasbon(reload);
  const [activeBon, setActiveBon] = useState<PiutangBon | null>(null);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-20" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  if (!data) {
    return <Empty title="Data piutang pelanggan tidak ditemukan" />;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          onClick={() => navigate("/piutang")}
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          className="px-2"
        >
          Kembali
        </Button>
        {data.totalSisa > 0 && pelangganId && (
          <Button
            variant="primary"
            loading={paying}
            onClick={() => pay(pelangganId, { mode: "SEMUA", metode: "TUNAI" })}
          >
            Lunasi Semua ({formatRupiah(data.totalSisa)})
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-4">
          <h2 className="text-lg font-medium text-app-text">
            {data.pelanggan.nama}
          </h2>
          <p className="text-xs text-app-muted">
            {data.pelanggan.telepon ?? "-"} · Limit{" "}
            {formatRupiah(data.pelanggan.limitPiutang)}
          </p>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {data.bon.map((bon) => (
          <BonPanel
            key={bon.id}
            bon={bon}
            onPayItem={(b) => setActiveBon(b)}
            onPayNota={(b) =>
              pelangganId &&
              pay(pelangganId, {
                mode: "PER_NOTA",
                piutangId: b.id,
                metode: "TUNAI",
              })
            }
          />
        ))}
      </div>

      <PayItemModal
        open={Boolean(activeBon)}
        onClose={() => setActiveBon(null)}
        bon={activeBon}
        loading={paying}
        onConfirm={async (itemIds) => {
          if (!pelangganId || !activeBon) return;
          await pay(pelangganId, {
            mode: "PER_ITEM",
            piutangId: activeBon.id,
            itemIds,
            metode: "TUNAI",
          });
          setActiveBon(null);
        }}
      />
    </div>
  );
}
