import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { Skeleton } from "@/components/ui/Skeleton";
import { Empty } from "@/components/ui/Empty";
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
        <button
          type="button"
          onClick={() => navigate("/piutang")}
          className="inline-flex items-center gap-1.5 text-sm text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali
        </button>
        {data.totalSisa > 0 && pelangganId && (
          <button
            type="button"
            disabled={paying}
            onClick={() => pay(pelangganId, { mode: "SEMUA", metode: "TUNAI" })}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:hover:bg-emerald-600"
          >
            Lunasi Semua ({formatRupiah(data.totalSisa)})
          </button>
        )}
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="text-lg font-medium text-neutral-900 dark:text-white">
          {data.pelanggan.nama}
        </h2>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          {data.pelanggan.telepon ?? "-"} · Limit {formatRupiah(data.pelanggan.limitPiutang)}
        </p>
      </div>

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
