import { useCallback, useEffect, useState } from "react";
import { RefreshCw, RotateCw } from "lucide-react";
import { Badge, Button, Empty } from "@/components/ui";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { offlineDb, type OfflineOperation } from "@/offline/db";
import { subscribeQueueChange } from "@/offline/queue";
import { retryOperation, startSyncEngine } from "@/offline/sync";
import { useToast } from "@/hooks/useToast";

interface OfflineSyncDrawerProps {
  open: boolean;
  online: boolean;
  onClose: () => void;
  onSynced: () => Promise<void>;
}

const STATUS_BADGE: Record<
  string,
  { label: string; tone: "warning" | "info" | "danger" | "success" | "neutral" }
> = {
  pending: { label: "Menunggu", tone: "warning" },
  syncing: { label: "Menyinkronkan", tone: "info" },
  failed: { label: "Gagal", tone: "danger" },
  synced: { label: "Tersinkron", tone: "success" },
};

function formatWaktu(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function labelOperasi(type: string): string {
  if (type === "BAYAR_PIUTANG" || type === "BAYAR_PIUTANG_CREATE") {
    return "Bayar Piutang";
  }
  if (type === "TRANSAKSI" || type === "TRANSAKSI_CREATE") {
    return "Transaksi";
  }
  return type;
}

export function OfflineSyncDrawer({
  open,
  online,
  onClose,
  onSynced,
}: OfflineSyncDrawerProps) {
  const toast = useToast();
  const [operations, setOperations] = useState<OfflineOperation[]>([]);
  const [lastSync, setLastSync] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ops, meta] = await Promise.all([
        offlineDb.operations.toArray(),
        offlineDb.syncMetadata.get("latest"),
      ]);
      ops.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
      setOperations(ops);
      setLastSync(meta?.lastSync);
    } catch {
      setOperations([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadData();
    return subscribeQueueChange(() => {
      void loadData();
    });
  }, [open, loadData]);

  const reportSyncResult = (result: Awaited<ReturnType<typeof startSyncEngine>>) => {
    if (result.health === "UNAUTHORIZED") {
      toast.error(result.lastError ?? "Sesi berakhir. Silakan masuk kembali.");
    } else if (result.health === "ERROR" || result.health === "OFFLINE") {
      toast.error("Server tidak terjangkau. Data tetap aman di perangkat.");
    } else if (result.conflicts > 0) {
      toast.error(
        `${result.conflicts} data mengalami konflik dan perlu diperiksa.`
      );
    } else if (result.failed > 0) {
      toast.error(`${result.failed} data gagal disinkronkan. Akan dicoba ulang.`);
    } else if (result.processed > 0) {
      toast.success(`${result.processed} data offline berhasil disinkronkan.`);
    } else {
      toast.info("Semua data sudah tersinkron.");
    }
  };

  const handleSyncNow = async () => {
    if (syncing) return;
    if (!online) {
      toast.info("Sedang offline. Data akan disinkronkan saat koneksi kembali.");
      return;
    }
    setSyncing(true);
    try {
      const result = await startSyncEngine({ forceRetry: true });
      await Promise.all([loadData(), onSynced()]);
      reportSyncResult(result);
    } catch {
      toast.error("Gagal menyinkronkan data offline.");
    } finally {
      setSyncing(false);
    }
  };

  const handleRetryOne = async (id: number) => {
    if (syncing || !online) return;
    setSyncing(true);
    try {
      const result = await retryOperation(id);
      await Promise.all([loadData(), onSynced()]);
      reportSyncResult(result);
    } catch {
      toast.error("Gagal mencoba ulang sinkronisasi.");
    } finally {
      setSyncing(false);
    }
  };

  const pendingCount = operations.filter((o) => o.status === "pending").length;
  const syncedCount = operations.filter((o) => String(o.status) === "synced").length;
  const failedCount = operations.filter((o) => o.status === "failed").length;

  return (
    <SliderDrawer
      open={open}
      onClose={onClose}
      title="Data Offline & Sinkronisasi"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={syncing}>
            Tutup
          </Button>
          <Button
            onClick={handleSyncNow}
            loading={syncing}
            loadingLabel="Menyinkronkan..."
            disabled={!online || syncing}
            leftIcon={<RefreshCw className="h-4 w-4" />}
          >
            Sinkronkan Sekarang
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-app-border pb-3 text-sm">
          <div>
            <p className="font-medium text-app-text">
              Status koneksi:{" "}
              <span className={online ? "text-success" : "text-app-muted"}>
                {online ? "Online" : "Offline"}
              </span>
            </p>
            <p className="mt-0.5 text-xs text-app-muted">
              Sinkron terakhir: {formatWaktu(lastSync)}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center text-xs">
            <div>
              <p className="font-semibold tabular-nums text-warning">{pendingCount}</p>
              <p className="text-app-muted">Menunggu</p>
            </div>
            <div>
              <p className="font-semibold tabular-nums text-success">{syncedCount}</p>
              <p className="text-app-muted">Berhasil</p>
            </div>
            <div>
              <p className="font-semibold tabular-nums text-danger">{failedCount}</p>
              <p className="text-app-muted">Gagal</p>
            </div>
          </div>
        </div>

        {loading && operations.length === 0 ? (
          <p className="py-6 text-center text-sm text-app-muted">
            Memuat data offline...
          </p>
        ) : operations.length === 0 ? (
          <Empty
            title="Tidak ada data offline"
            description="Semua transaksi dan perubahan sudah tersimpan di server."
          />
        ) : (
          <ul className="divide-y divide-app-border">
            {operations.map((op) => {
              const badge = STATUS_BADGE[op.status] ?? {
                label: op.status,
                tone: "neutral" as const,
              };
              const nominal =
                typeof op.payload?.total === "number"
                  ? op.payload.total
                  : typeof op.payload?.nominal === "number"
                    ? op.payload.nominal
                    : null;

              return (
                <li
                  key={op.id ?? op.clientRef}
                  className="space-y-1.5 py-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-app-text">
                      {labelOperasi(op.type)}
                    </span>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-app-muted">
                    <span className="truncate font-mono-label">
                      {op.clientRef}
                    </span>
                    <span className="shrink-0">{formatWaktu(op.createdAt)}</span>
                  </div>
                  {nominal !== null && (
                    <p className="text-xs font-medium tabular-nums text-app-text">
                      Rp {Math.round(nominal).toLocaleString("id-ID")}
                    </p>
                  )}
                  {op.lastError && (
                    <p className="text-xs text-danger">{op.lastError}</p>
                  )}
                  {op.status === "failed" && op.id !== undefined && (
                    <div className="pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!online || syncing}
                        onClick={() => void handleRetryOne(op.id!)}
                        leftIcon={<RotateCw className="h-3.5 w-3.5" />}
                      >
                        Coba lagi
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </SliderDrawer>
  );
}
