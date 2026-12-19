import { useCallback, useEffect, useState } from "react";
import { Database, Download, Plus, RefreshCw, Trash2 } from "lucide-react";
import { backupApi, type BackupItem } from "@/features/backup/api";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/lib/cn";

export function BackupRestorePage() {
  const toast = useToast();
  const [items, setItems] = useState<BackupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<BackupItem | null>(null);

  const loadRiwayat = useCallback(async () => {
    setLoading(true);
    try {
      const res = await backupApi.riwayat();
      setItems(Array.isArray(res) ? res : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRiwayat();
  }, [loadRiwayat]);

  const handleCreateBackup = async () => {
    setCreating(true);
    try {
      await backupApi.buatManual();
      toast.success("Backup manual berhasil dibuat.");
      await loadRiwayat();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membuat backup.");
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await backupApi.hapus(deleting.id);
      toast.success("Backup berhasil dihapus.");
      setDeleting(null);
      await loadRiwayat();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus backup.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-app-text">Backup &amp; Restore Data</h2>
          <p className="text-sm text-app-muted">
            Cadangkan dan pulihkan data transaksi, produk, serta pengaturan toko.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={loadRiwayat}
            aria-label="Muat ulang"
            className="min-h-[44px] px-2.5"
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          </Button>
          <Button
            type="button"
            loading={creating}
            onClick={handleCreateBackup}
            className="min-h-[44px] gap-1.5 rounded-full px-4"
          >
            <Plus className="h-4 w-4" />
            <span>Buat Backup</span>
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="py-10 text-center text-sm text-app-muted">Memuat riwayat backup...</div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-app-border bg-app-surface py-12 text-center">
          <Database className="mb-2 h-8 w-8 text-app-muted/60" />
          <p className="text-sm font-medium text-app-text">Belum ada riwayat backup</p>
          <p className="mt-1 text-xs text-app-muted">
            Klik Buat Backup untuk membuat cadangan database sekarang.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-app-border rounded-xl border border-app-border bg-app-surface">
          {items.map((b) => (
            <div
              key={b.id}
              className="flex flex-col justify-between gap-2 p-4 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-app-text">
                    {b.fileName || `Backup ${b.id.slice(0, 8)}`}
                  </p>
                  <Badge tone={b.status === "berhasil" ? "success" : "neutral"}>
                    {b.status || "selesai"}
                  </Badge>
                </div>
                <p className="text-xs text-app-muted">
                  {b.jenis === "otomatis" ? "Otomatis" : "Manual"} ·{" "}
                  {b.createdAt ? new Date(b.createdAt).toLocaleString("id-ID") : "-"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/backup/${b.id}/unduh`}
                  className="inline-flex items-center gap-1 rounded-lg border border-app-border px-3 py-1.5 text-xs font-medium text-app-text hover:bg-app-subtle"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh</span>
                </a>
                <button
                  type="button"
                  onClick={() => setDeleting(b)}
                  aria-label="Hapus backup"
                  className="rounded-lg p-1.5 text-app-muted hover:bg-app-subtle hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Hapus Backup?"
      >
        <div className="space-y-4">
          <p className="text-sm text-app-muted">
            Yakin ingin menghapus arsip backup ini?
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setDeleting(null)}>
              Batal
            </Button>
            <Button type="button" variant="danger" onClick={handleDelete}>
              Hapus
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
