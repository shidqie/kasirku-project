import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileText,
  RefreshCw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";
import { useToast } from "@/hooks/useToast";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { cn } from "@/lib/cn";

type BackupScope =
  | "all"
  | "produk_harga"
  | "kategori_satuan"
  | "stok"
  | "pelanggan"
  | "piutang"
  | "pembayaran_piutang"
  | "transaksi"
  | "supplier"
  | "promo_pengaturan";

type RestoreMode = "simulate" | "merge" | "empty";

interface RiwayatEntry {
  id: string;
  aksi: string;
  createdAt: string;
  createdBy: string;
  detail?: Record<string, unknown> | null;
}

interface BackupMetaResponse {
  storeId: string;
  namaToko: string;
  formatVersion: string;
  appVersion: string;
  counts: Record<string, number>;
  lastBackup: RiwayatEntry | null;
  riwayat: RiwayatEntry[];
}

interface ExportBackupResponse {
  fileName: string;
  byteSize: number;
  payload: Record<string, unknown> & {
    backupId: string;
    totalRecords: number;
    checksum: string;
    exportedAtWib: string;
  };
}

interface RestoreValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
  meta: {
    formatVersion: string;
    appVersion: string;
    backupId: string;
    storeId: string;
    namaToko: string;
    exportedAtWib: string;
    scopes: string[];
    checksumValid: boolean;
  } | null;
  preview: Array<{
    table: string;
    incoming: number;
    existing: number;
    conflicts: number;
    toCreate: number;
  }>;
  totalIncoming: number;
  totalConflicts: number;
  totalToCreate: number;
  isTargetEmpty: boolean;
}

const SCOPE_OPTIONS: { id: BackupScope; label: string }[] = [
  { id: "all", label: "Semua data bisnis" },
  { id: "produk_harga", label: "Produk dan harga" },
  { id: "kategori_satuan", label: "Kategori dan satuan" },
  { id: "stok", label: "Stok dan riwayat stok" },
  { id: "pelanggan", label: "Pelanggan" },
  { id: "piutang", label: "Piutang dan kasbon" },
  { id: "pembayaran_piutang", label: "Riwayat pembayaran piutang" },
  { id: "transaksi", label: "Transaksi" },
  { id: "supplier", label: "Supplier" },
  { id: "promo_pengaturan", label: "Promo dan pengaturan bisnis" },
];

const TABLE_LABELS: Record<string, string> = {
  pengguna: "Referensi Pengguna (tanpa rahasia)",
  produk: "Produk",
  produkSatuan: "Satuan Produk",
  riwayatHarga: "Riwayat Harga",
  pergerakanStok: "Riwayat Stok",
  pelanggan: "Pelanggan",
  pelangganAnggota: "Anggota Pelanggan",
  piutang: "Piutang / Kasbon",
  piutangItem: "Item Piutang",
  pembayaranPiutang: "Pembayaran Piutang",
  transaksi: "Transaksi",
  transaksiItem: "Item Transaksi",
  supplier: "Supplier",
  supplierKategori: "Kategori Supplier",
  supplierHari: "Jadwal Supplier",
  promo: "Promo",
  pengaturanToko: "Pengaturan Toko",
};

function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatWib(iso?: string): string {
  if (!iso) return "—";
  try {
    return (
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(iso)) + " WIB"
    );
  } catch {
    return iso;
  }
}

export function BackupRestorePage() {
  const toast = useToast();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canRestore =
    (user?.role === "OWNER" || user?.role === "ADMIN") &&
    hasPermission(user, PERMISSIONS.pengaturanUpdate);

  const [meta, setMeta] = useState<BackupMetaResponse | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [metaError, setMetaError] = useState("");

  // Backup state
  const [selectedScopes, setSelectedScopes] = useState<BackupScope[]>(["all"]);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [backupStatus, setBackupStatus] = useState<{
    kind: "idle" | "success" | "error";
    message?: string;
    fileName?: string;
    byteSize?: number;
    totalRecords?: number;
  }>({ kind: "idle" });

  // Restore state
  const fileRef = useRef<HTMLInputElement>(null);
  const [restoreFileName, setRestoreFileName] = useState("");
  const [restoreRawPayload, setRestoreRawPayload] = useState<unknown>(null);
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<RestoreValidation | null>(null);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>("simulate");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const loadMeta = useCallback(async () => {
    setLoadingMeta(true);
    setMetaError("");
    try {
      const res = await apiFetch<BackupMetaResponse>("/backup/meta");
      setMeta(res);
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : "Gagal memuat informasi backup.");
    } finally {
      setLoadingMeta(false);
    }
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const totalDbRecords = useMemo(() => {
    if (!meta?.counts) return 0;
    return Object.values(meta.counts).reduce((a, b) => a + b, 0);
  }, [meta]);

  const toggleScope = (scope: BackupScope) => {
    setSelectedScopes((prev) => {
      if (scope === "all") return ["all"];
      const withoutAll = prev.filter((s) => s !== "all");
      if (withoutAll.includes(scope)) {
        const next = withoutAll.filter((s) => s !== scope);
        return next.length === 0 ? ["all"] : next;
      }
      return [...withoutAll, scope];
    });
  };

  const handleCreateBackup = async () => {
    if (creatingBackup) return;
    setCreatingBackup(true);
    setBackupStatus({ kind: "idle" });
    try {
      const res = await apiFetch<ExportBackupResponse>("/backup/export", {
        method: "POST",
        body: JSON.stringify({ scopes: selectedScopes }),
      });

      const blob = new Blob([JSON.stringify(res.payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.fileName;
      a.click();
      URL.revokeObjectURL(url);

      setBackupStatus({
        kind: "success",
        message: "Backup berhasil dibuat dan diunduh ke perangkat Anda.",
        fileName: res.fileName,
        byteSize: res.byteSize,
        totalRecords: res.payload.totalRecords,
      });
      toast.success("Backup data berhasil diunduh.");
      await loadMeta();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal membuat backup data.";
      setBackupStatus({ kind: "error", message: msg });
      toast.error(msg);
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".json")) {
      toast.error("Format tidak didukung. Pilih file backup .json (PDF bukan format restore).");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Ukuran file maksimal 10 MB.");
      return;
    }

    setRestoreFileName(file.name);
    setValidation(null);
    setValidating(true);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      setRestoreRawPayload(parsed);
      const res = await apiFetch<RestoreValidation>("/backup/restore/validate", {
        method: "POST",
        body: JSON.stringify({ payload: parsed }),
      });
      setValidation(res);
      if (res.valid) {
        toast.success("File backup valid dan siap dipulihkan.");
      } else {
        toast.error(res.errors[0] ?? "File backup tidak valid.");
      }
    } catch (err) {
      setRestoreRawPayload(null);
      setValidation({
        valid: false,
        errors: [
          err instanceof Error
            ? err.message
            : "File JSON rusak atau tidak bisa dibaca.",
        ],
        warnings: [],
        meta: null,
        preview: [],
        totalIncoming: 0,
        totalConflicts: 0,
        totalToCreate: 0,
        isTargetEmpty: false,
      });
    } finally {
      setValidating(false);
    }
  };

  const handleExecuteRestore = async () => {
    if (!restoreRawPayload || !validation?.valid) return;
    setRestoring(true);
    try {
      const res = await apiFetch<{
        message: string;
        simulated: boolean;
        safetyBackup?: {
          fileName: string;
          byteSize: number;
          payload: Record<string, unknown>;
        };
      }>("/backup/restore", {
        method: "POST",
        body: JSON.stringify({
          payload: restoreRawPayload,
          mode: restoreMode,
          confirm: restoreMode !== "simulate",
        }),
      });
      if (res.safetyBackup) {
        // Simpan otomatis salinan kondisi sebelum restore ke perangkat pengguna.
        const blob = new Blob([JSON.stringify(res.safetyBackup.payload, null, 2)], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = res.safetyBackup.fileName;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      toast.success(res.message);
      setConfirmOpen(false);
      if (!res.simulated) {
        await loadMeta();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memulihkan data.");
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Backup & Restore"
        description="Cadangkan data bisnis dalam format JSON terstruktur untuk pemulihan, atau ekspor laporan PDF untuk cetak & bagikan."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={loadMeta}
            disabled={loadingMeta}
            className="min-h-[40px] gap-1.5"
          >
            <RefreshCw className={cn("h-4 w-4", loadingMeta && "animate-spin")} />
            Muat ulang
          </Button>
        }
      />

      {/* Penjelasan Backup vs PDF */}
      <Alert tone="info">
        <strong>Backup JSON</strong> menyimpan struktur data beserta ID dan checksum SHA-256
        untuk memulihkan database (tanpa password, token, atau rahasia server).{" "}
        <strong>Ekspor PDF</strong> digunakan khusus untuk membaca, mencetak, dan membagikan
        laporan — PDF tidak dapat digunakan untuk restore database.
      </Alert>

      {metaError && (
        <Alert tone="danger">
          {metaError}{" "}
          <button type="button" onClick={loadMeta} className="underline">
            Coba lagi
          </button>
        </Alert>
      )}

      {/* Informasi Backup Terakhir */}
      <Section
        title="Informasi Backup Terakhir"
        description="Ringkasan status data toko saat ini."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-app-muted">Toko &amp; Total Record</p>
            <p className="mt-0.5 text-sm font-semibold text-app-text">
              {meta?.namaToko ?? "—"}
            </p>
            <p className="text-xs tabular-nums text-app-muted">
              {totalDbRecords.toLocaleString("id-ID")} record bisnis
            </p>
          </div>
          <div>
            <p className="text-xs text-app-muted">Backup Terakhir</p>
            <p className="mt-0.5 text-sm font-semibold text-app-text">
              {meta?.lastBackup ? formatWib(meta.lastBackup.createdAt) : "Belum pernah backup"}
            </p>
            <p className="text-xs text-app-muted">
              {meta?.lastBackup ? `Oleh ${meta.lastBackup.createdBy}` : "Disarankan backup berkala"}
            </p>
          </div>
          <div>
            <p className="text-xs text-app-muted">Format &amp; Keamanan</p>
            <p className="mt-0.5 text-sm font-semibold text-app-text">
              JSON v{meta?.formatVersion ?? "1.0.0"} · SHA-256
            </p>
            <p className="text-xs text-app-muted">Password &amp; secret dikecualikan</p>
          </div>
        </div>
      </Section>

      {/* Backup Data */}
      <Section
        title="Backup Data"
        description="Pilih cakupan data yang ingin dicadangkan ke file JSON."
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SCOPE_OPTIONS.map((opt) => {
            const checked = selectedScopes.includes(opt.id);
            return (
              <label
                key={opt.id}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors",
                  checked
                    ? "border-app-primary bg-app-primary/5 text-app-text"
                    : "border-app-border text-app-muted hover:bg-app-subtle/40"
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleScope(opt.id)}
                  className="h-4 w-4 accent-app-primary"
                />
                <span>{opt.label}</span>
              </label>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            loading={creatingBackup}
            onClick={handleCreateBackup}
            className="min-h-[44px] gap-2"
          >
            <Download className="h-4 w-4" />
            Buat &amp; Unduh Backup
          </Button>
          {backupStatus.kind === "success" && (
            <span className="inline-flex items-center gap-1.5 text-xs text-success">
              <CheckCircle2 className="h-4 w-4" />
              {backupStatus.fileName} · {backupStatus.totalRecords} record ·{" "}
              {formatBytes(backupStatus.byteSize)}
            </span>
          )}
          {backupStatus.kind === "error" && (
            <span className="inline-flex items-center gap-2 text-xs text-danger">
              <AlertTriangle className="h-4 w-4" />
              {backupStatus.message}
              <button type="button" onClick={handleCreateBackup} className="underline">
                Coba lagi
              </button>
            </span>
          )}
        </div>
      </Section>

      {/* Restore Data */}
      <Section
        title="Restore Data"
        description="Pulihkan data dari file backup JSON. Hanya Owner atau Admin berizin yang dapat menjalankan pemulihan."
      >
        {!canRestore ? (
          <Alert tone="warning">
            Akun Anda tidak memiliki izin untuk memulihkan database. Hubungi Owner atau Admin.
          </Alert>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                onChange={handleSelectRestoreFile}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                loading={validating}
                onClick={() => fileRef.current?.click()}
                className="min-h-[44px] gap-2"
              >
                <Upload className="h-4 w-4" />
                Pilih File Backup JSON
              </Button>
              {restoreFileName && (
                <span className="text-xs text-app-muted">{restoreFileName}</span>
              )}
            </div>

            {validation && (
              <div className="space-y-3 rounded-xl border border-app-border p-4">
                {!validation.valid ? (
                  <Alert tone="danger">
                    <ul className="list-disc space-y-1 pl-4 text-xs">
                      {validation.errors.map((e, idx) => (
                        <li key={idx}>{e}</li>
                      ))}
                    </ul>
                  </Alert>
                ) : (
                  <Alert tone="success">
                    File valid (v{validation.meta?.formatVersion}, checksum SHA-256 cocok).
                    Total <strong>{validation.totalIncoming}</strong> record ·{" "}
                    <strong>{validation.totalToCreate}</strong> baru ·{" "}
                    <strong>{validation.totalConflicts}</strong> sudah ada.
                  </Alert>
                )}

                {validation.warnings.map((w, idx) => (
                  <Alert key={idx} tone="warning">
                    {w}
                  </Alert>
                ))}

                {validation.preview.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-app-border text-app-muted">
                        <tr>
                          <th className="py-2 pr-3">Tabel</th>
                          <th className="px-3 py-2 text-right">Di File</th>
                          <th className="px-3 py-2 text-right">Di DB</th>
                          <th className="px-3 py-2 text-right">Baru</th>
                          <th className="pl-3 py-2 text-right">Konflik ID</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-app-border/50">
                        {validation.preview.map((row) => (
                          <tr key={row.table}>
                            <td className="py-2 pr-3 font-medium text-app-text">
                              {TABLE_LABELS[row.table] ?? row.table}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {row.incoming}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-app-muted">
                              {row.existing}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-success">
                              {row.toCreate}
                            </td>
                            <td className="pl-3 py-2 text-right tabular-nums text-warning">
                              {row.conflicts}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {validation.valid && (
                  <div className="space-y-3 border-t border-app-border pt-3">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {(
                        [
                          {
                            id: "simulate",
                            label: "Simulasi (Dry-run)",
                            desc: "Cek tanpa menulis database.",
                          },
                          {
                            id: "merge",
                            label: "Gabungkan Data",
                            desc: "Tambah record baru, lewati ID yang sudah ada.",
                          },
                          {
                            id: "empty",
                            label: "Database Kosong",
                            desc: "Hanya berjalan jika database target kosong.",
                          },
                        ] as { id: RestoreMode; label: string; desc: string }[]
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setRestoreMode(m.id)}
                          className={cn(
                            "rounded-lg border p-3 text-left transition-colors",
                            restoreMode === m.id
                              ? "border-app-primary bg-app-primary/5"
                              : "border-app-border hover:bg-app-subtle/40"
                          )}
                        >
                          <p className="text-sm font-medium text-app-text">{m.label}</p>
                          <p className="text-xs text-app-muted">{m.desc}</p>
                        </button>
                      ))}
                    </div>

                    <Button
                      type="button"
                      variant={restoreMode === "simulate" ? "outline" : "primary"}
                      loading={restoring}
                      onClick={() => {
                        if (restoreMode === "simulate") {
                          void handleExecuteRestore();
                        } else {
                          setConfirmOpen(true);
                        }
                      }}
                      className="min-h-[44px] gap-2"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      {restoreMode === "simulate"
                        ? "Jalankan Simulasi"
                        : "Lanjutkan Restore"}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Section>

      {/* Ekspor PDF */}
      <Section
        title="Ekspor PDF"
        description="Unduh laporan rapi berformat A4 dengan logo toko, header berulang, dan nomor halaman."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => navigate("/produk")}
            className="flex items-start gap-3 rounded-xl border border-app-border p-4 text-left transition-colors hover:bg-app-subtle/40"
          >
            <FileText className="mt-0.5 h-5 w-5 shrink-0 text-app-primary" />
            <div>
              <p className="text-sm font-semibold text-app-text">PDF Daftar Harga Produk</p>
              <p className="text-xs text-app-muted">
                Filter kategori, merek, produk tunggal/varian, dan opsional harga beli di
                halaman Produk &amp; Harga.
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => navigate("/piutang")}
            className="flex items-start gap-3 rounded-xl border border-app-border p-4 text-left transition-colors hover:bg-app-subtle/40"
          >
            <FileText className="mt-0.5 h-5 w-5 shrink-0 text-app-primary" />
            <div>
              <p className="text-sm font-semibold text-app-text">PDF Piutang &amp; Kasbon</p>
              <p className="text-xs text-app-muted">
                Rekap tagihan aktif seluruh pelanggan atau kasbon terperinci per pelanggan
                beserta nama pengambil barang.
              </p>
            </div>
          </button>
        </div>
      </Section>

      {/* Riwayat Backup */}
      <Section
        title="Riwayat Backup & Restore"
        description="Tercatat otomatis pada audit log sistem."
      >
        {loadingMeta ? (
          <p className="py-6 text-center text-sm text-app-muted">Memuat riwayat...</p>
        ) : !meta?.riwayat.length ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Database className="mb-2 h-7 w-7 text-app-muted/60" />
            <p className="text-sm font-medium text-app-text">Belum ada aktivitas backup</p>
            <p className="text-xs text-app-muted">
              Klik Buat &amp; Unduh Backup untuk membuat cadangan pertama.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-app-border">
            {meta.riwayat.map((entry) => {
              const d = (entry.detail ?? {}) as {
                fileName?: string;
                totalRecords?: number;
                byteSize?: number;
                mode?: string;
              };
              const isRestore = entry.aksi === "BACKUP_RESTORED";
              const isFailed = entry.aksi === "BACKUP_RESTORE_FAILED";
              return (
                <div
                  key={entry.id}
                  className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-app-text">
                        {isFailed
                          ? `Restore Gagal (${d.mode ?? "merge"})`
                          : isRestore
                            ? `Restore Data (${d.mode ?? "merge"})`
                            : d.fileName || "Backup JSON"}
                      </p>
                      <Badge tone={isFailed ? "danger" : isRestore ? "warning" : "success"}>
                        {isFailed ? "Gagal" : isRestore ? "Restore" : "Backup"}
                      </Badge>
                    </div>
                    <p className="text-xs text-app-muted">
                      {formatWib(entry.createdAt)} · Oleh {entry.createdBy}
                      {typeof d.totalRecords === "number"
                        ? ` · ${d.totalRecords} record`
                        : ""}
                      {d.byteSize ? ` · ${formatBytes(d.byteSize)}` : ""}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      {/* Modal Konfirmasi Restore */}
      <Modal
        open={confirmOpen}
        onClose={() => !restoring && setConfirmOpen(false)}
        title="Konfirmasi Restore Database"
      >
        <div className="space-y-4">
          <Alert tone="warning">
            Sistem otomatis membuat <strong>backup kondisi saat ini</strong> sebelum
            pemulihan dan mengunduh salinannya ke perangkat Anda. Proses dijalankan dalam
            transaksi database dan dibatalkan otomatis jika terjadi kegagalan.
          </Alert>
          <p className="text-sm text-app-text">
            Mode: <strong>{restoreMode === "merge" ? "Gabungkan Data" : "Database Kosong"}</strong>
            <br />
            Record yang akan diproses: <strong>{validation?.totalIncoming ?? 0}</strong> (
            {validation?.totalToCreate ?? 0} baru, {validation?.totalConflicts ?? 0} konflik ID).
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={restoring}
              onClick={() => setConfirmOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              loading={restoring}
              onClick={handleExecuteRestore}
            >
              Ya, Pulihkan Data
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
