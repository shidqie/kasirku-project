import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, RefreshCw, Upload, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CancelButton } from "@/components/ui/AppButtons";
import { Alert, Badge, Checkbox, Modal } from "@/components/ui";
import { apiFetch } from "@/lib/api-client";
import { formatRupiah } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import {
  analyzeImportRows,
  downloadTemplateProdukXlsx,
  normalizeText,
  parseProdukFile,
  type ImportAnalysis,
  type ParsedProdukRow,
  type SystemProdukMeta,
} from "@/features/produk/lib/produk-xlsx";

export type HasilImport = {
  berhasil: number;
  gagal: { label: string; pesan: string }[];
};

type ImportMetaResponse = {
  snapshotHash: string;
  kategoriList: string[];
  items: SystemProdukMeta[];
};

type ImportBatchResult = {
  created: number;
  updated: number;
  addedSatuan: number;
  reactivated: number;
  snapshotHash?: string;
};

const IMPORT_CHUNK_SIZE = 15;

type Props = {
  open: boolean;
  onClose: () => void;
  kategoriValid: string[];
  onImported: (newKategoriNames: string[]) => Promise<void> | void;
};

export function ImportProdukModal({
  open,
  onClose,
  kategoriValid,
  onImported,
}: Props) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [files, setFiles] = useState<File[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitProgress, setSubmitProgress] = useState("");
  const [updateStok, setUpdateStok] = useState(false);
  const [snapshotHash, setSnapshotHash] = useState("");
  const [analysis, setAnalysis] = useState<ImportAnalysis | null>(null);
  const [serverError, setServerError] = useState("");

  // Pilihan pengguna untuk tiap item konflik / keputusan.
  const [conflictChoice, setConflictChoice] = useState<Record<string, "update" | "skip">>({});
  const [dupChoice, setDupChoice] = useState<Record<string, "create" | "skip">>({});
  const [reactivateChoice, setReactivateChoice] = useState<Record<string, "reactivate" | "skip">>({});
  const [fileChoice, setFileChoice] = useState<Record<string, number>>({});
  const [catMapping, setCatMapping] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setFiles([]);
    setAnalysis(null);
    setSnapshotHash("");
    setServerError("");
    setUpdateStok(false);
    setConflictChoice({});
    setDupChoice({});
    setReactivateChoice({});
    setFileChoice({});
    setCatMapping({});
  }, [open]);

  const runPreview = async (selectedFiles: File[]) => {
    if (selectedFiles.length === 0) return;
    setAnalyzing(true);
    setServerError("");
    try {
      const meta = await apiFetch<ImportMetaResponse>("/produk/import-meta");
      setSnapshotHash(meta.snapshotHash);

      const allRows: ParsedProdukRow[] = [];
      const allErrors: Array<{ sourceFile: string; rowNumber: number; pesan: string }> = [];

      for (const f of selectedFiles) {
        const res = await parseProdukFile(f);
        allRows.push(...res.rows);
        allErrors.push(...res.errors);
      }

      const mergedCategories = Array.from(
        new Set([...kategoriValid, ...meta.kategoriList])
      );
      const result = analyzeImportRows(allRows, allErrors, meta.items, mergedCategories);
      setAnalysis(result);

      // Set pilihan default yang aman.
      const cInit: Record<string, "update" | "skip"> = {};
      const dInit: Record<string, "create" | "skip"> = {};
      const rInit: Record<string, "reactivate" | "skip"> = {};
      const fInit: Record<string, number> = {};
      for (const item of result.items) {
        if (item.kind === "conflict_existing") cInit[item.key] = "update";
        if (item.kind === "possible_duplicate") dInit[item.key] = "skip";
        if (item.kind === "reactivate") rInit[item.key] = "reactivate";
        if (item.kind === "conflict_file") fInit[item.key] = 0;
      }
      setConflictChoice(cInit);
      setDupChoice(dInit);
      setReactivateChoice(rInit);
      setFileChoice(fInit);

      const catInit: Record<string, string> = {};
      for (const cat of result.newCategories) {
        catInit[cat.normalized] = cat.similarTo ?? cat.raw;
      }
      setCatMapping(catInit);
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Gagal menganalisis file import."
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFilesSelected = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const arr = Array.from(list);
    setFiles(arr);
    void runPreview(arr);
  };

  const resolveKategori = (rawCat: string, fallback: string) => {
    const clean = rawCat.trim().replace(/\s+/g, " ");
    if (!clean) return fallback;
    return catMapping[normalizeText(clean)] ?? clean;
  };

  const summary = useMemo(() => {
    if (!analysis) return null;
    const counts = {
      create: 0,
      update: 0,
      addSatuan: 0,
      reactivate: 0,
      skip: 0,
      conflictFile: 0,
      possibleDup: 0,
    };
    for (const item of analysis.items) {
      if (item.kind === "create") counts.create += 1;
      else if (item.kind === "skip_identical") counts.skip += 1;
      else if (item.kind === "add_satuan") counts.addSatuan += 1;
      else if (item.kind === "conflict_existing") {
        if ((conflictChoice[item.key] ?? "update") === "update") counts.update += 1;
        else counts.skip += 1;
      } else if (item.kind === "possible_duplicate") {
        counts.possibleDup += 1;
        if ((dupChoice[item.key] ?? "skip") === "create") counts.create += 1;
        else counts.skip += 1;
      } else if (item.kind === "reactivate") {
        if ((reactivateChoice[item.key] ?? "reactivate") === "reactivate") counts.reactivate += 1;
        else counts.skip += 1;
      } else if (item.kind === "conflict_file") {
        counts.conflictFile += 1;
      }
    }
    return counts;
  }, [analysis, conflictChoice, dupChoice, reactivateChoice]);

  const handleConfirmImport = async () => {
    if (!analysis || submitting || analysis.errors.length > 0) return;
    setSubmitting(true);
    setServerError("");

    try {
      const operations: Record<string, unknown>[] = [];
      const createdKategoriSet = new Set<string>();

      const pushCreateOp = (r: ParsedProdukRow) => {
        const kategori = resolveKategori(r.kategori, "Umum");
        createdKategoriSet.add(kategori);
        operations.push({
          action: "create",
          sku: r.sku || null,
          nama: r.namaProduk,
          groupName: r.groupName || null,
          variantName: r.variantName || null,
          kategori,
          satuanDasar: r.satuan || "Pcs",
          barcode: r.barcode || null,
          hargaBeli: r.hargaBeli,
          hargaJual: r.hargaJual,
          stok: r.stok,
          stokMin: r.stokMin,
          satuanJual: [
            {
              nama: r.satuan || "Pcs",
              faktorKonversi: Math.max(1, r.isi),
              hargaJual: r.hargaJual,
              barcode: r.barcode || null,
              isDasar: true,
              aktif: true,
              urutan: 0,
            },
          ],
        });
      };

      for (const item of analysis.items) {
        if (item.kind === "create") {
          pushCreateOp(item.row);
        } else if (item.kind === "possible_duplicate") {
          if ((dupChoice[item.key] ?? "skip") === "create") pushCreateOp(item.row);
        } else if (item.kind === "conflict_existing" && item.existing) {
          if ((conflictChoice[item.key] ?? "update") === "update") {
            const kategori = resolveKategori(item.row.kategori, item.existing.kategori);
            createdKategoriSet.add(kategori);
            operations.push({
              action: "update",
              produkId: item.existing.id,
              nama: item.row.namaProduk,
              kategori,
              barcode: item.row.barcode || null,
              hargaBeli: item.row.hargaBeli,
              hargaJual: item.row.hargaJual,
              stok: item.row.stok,
              stokMin: item.row.stokMin,
              satuanId: item.existingSatuan?.id ?? null,
              satuanNama: item.row.satuan,
              isi: Math.max(1, item.row.isi),
              updateStok,
            });
          }
        } else if (item.kind === "add_satuan" && item.existing) {
          operations.push({
            action: "add_satuan",
            produkId: item.existing.id,
            satuanNama: item.row.satuan,
            isi: Math.max(1, item.row.isi),
            hargaJual: item.row.hargaJual,
            barcode: item.row.barcode || null,
          });
        } else if (item.kind === "reactivate" && item.existing) {
          if ((reactivateChoice[item.key] ?? "reactivate") === "reactivate") {
            const kategori = resolveKategori(item.row.kategori, item.existing.kategori);
            createdKategoriSet.add(kategori);
            operations.push({
              action: "reactivate",
              produkId: item.existing.id,
              nama: item.row.namaProduk,
              kategori,
              barcode: item.row.barcode || null,
              hargaBeli: item.row.hargaBeli,
              hargaJual: item.row.hargaJual,
              stok: item.row.stok,
              stokMin: item.row.stokMin,
              updateStok,
            });
          }
        } else if (item.kind === "conflict_file" && item.altRows && item.altRows.length > 0) {
          const picked = item.altRows[fileChoice[item.key] ?? 0] ?? item.altRows[0];
          pushCreateOp(picked);
        }
      }

      if (operations.length === 0) {
        toast.info("Tidak ada perubahan baru untuk diimport.");
        onClose();
        return;
      }

      // Kirim dalam batch kecil agar tidak timeout (P2028) di Vercel + Neon.
      const totalOps = operations.length;
      const totalHasil = { created: 0, updated: 0, addedSatuan: 0, reactivated: 0 };
      let currentHash = snapshotHash;

      for (let i = 0; i < totalOps; i += IMPORT_CHUNK_SIZE) {
        const chunk = operations.slice(i, i + IMPORT_CHUNK_SIZE);
        setSubmitProgress(`Menyimpan ${Math.min(i + chunk.length, totalOps)} / ${totalOps}...`);
        const res = await apiFetch<ImportBatchResult>("/produk/import-batch", {
          method: "POST",
          body: JSON.stringify({
            snapshotHash: currentHash || undefined,
            operations: chunk,
          }),
        });
        totalHasil.created += res.created;
        totalHasil.updated += res.updated;
        totalHasil.addedSatuan += res.addedSatuan;
        totalHasil.reactivated += res.reactivated;
        if (res.snapshotHash) currentHash = res.snapshotHash;
      }

      const parts = [
        totalHasil.created ? `${totalHasil.created} ditambah` : "",
        totalHasil.updated ? `${totalHasil.updated} diperbarui` : "",
        totalHasil.addedSatuan ? `${totalHasil.addedSatuan} satuan baru` : "",
        totalHasil.reactivated ? `${totalHasil.reactivated} diaktifkan kembali` : "",
      ].filter(Boolean);

      toast.success(`Import selesai: ${parts.join(", ")}.`);
      await onImported(Array.from(createdKategoriSet));
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menyimpan hasil import.";
      setServerError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
      setSubmitProgress("");
    }
  };

  const canConfirm =
    Boolean(analysis) &&
    !analyzing &&
    !submitting &&
    (analysis?.errors.length ?? 0) === 0;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="Import Produk & Harga (.xlsx / .csv)"
      description="Pilih satu atau beberapa file .xlsx/.csv untuk digabung dan diperiksa dalam satu pratinjau."
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void downloadTemplateProdukXlsx(kategoriValid)}
          >
            Unduh Template .xlsx
          </Button>
          <div className="flex items-center gap-2">
            <CancelButton onClick={onClose} disabled={submitting} />
            <Button
              type="button"
              onClick={() => void handleConfirmImport()}
              loading={submitting}
              loadingLabel={submitProgress || "Menyimpan..."}
              disabled={!canConfirm}
            >
              Konfirmasi Import
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Picker multi-file */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-app-border bg-app-surface p-4">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="h-6 w-6 text-app-muted" />
            <div>
              <p className="text-sm font-medium text-app-text">
                {files.length > 0
                  ? `${files.length} file dipilih: ${files.map((f) => f.name).join(", ")}`
                  : "Pilih file .xlsx atau .csv (bisa lebih dari 1 file)"}
              </p>
              <p className="text-xs text-app-muted">
                Format .xls lama tidak didukung. Kolom dikenali dari nama header.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {files.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void runPreview(files)}
                disabled={analyzing || submitting}
              >
                Pratinjau Ulang
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              leftIcon={<Upload className="h-4 w-4" />}
              onClick={() => fileInputRef.current?.click()}
              disabled={analyzing || submitting}
            >
              Pilih File
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,.xls"
              multiple
              className="hidden"
              onChange={(e) => handleFilesSelected(e.target.files)}
            />
          </div>
        </div>

        {serverError && <Alert tone="danger">{serverError}</Alert>}

        {analyzing && (
          <p className="py-6 text-center text-sm text-app-muted">
            Menganalisis file &amp; mencocokkan data dengan server...
          </p>
        )}

        {analysis && !analyzing && (
          <div className="space-y-4">
            {/* Ringkasan */}
            {summary && (
              <div className="flex flex-wrap gap-2">
                <Badge tone="success">Tambah baru: {summary.create}</Badge>
                <Badge tone="info">Perbarui: {summary.update}</Badge>
                <Badge tone="info">Satuan baru: {summary.addSatuan}</Badge>
                {summary.reactivate > 0 && (
                  <Badge tone="warning">Aktifkan kembali: {summary.reactivate}</Badge>
                )}
                <Badge tone="neutral">Lewati: {summary.skip}</Badge>
                {analysis.errors.length > 0 && (
                  <Badge tone="danger">Error: {analysis.errors.length}</Badge>
                )}
              </div>
            )}

            {/* Opsi perbarui stok */}
            <div className="rounded-lg border border-app-border px-3 py-2.5">
              <Checkbox
                label="Perbarui stok untuk produk lama (stok diganti sesuai file, bukan dijumlahkan)"
                checked={updateStok}
                onChange={(e) => setUpdateStok(e.target.checked)}
                disabled={submitting}
              />
            </div>

            {/* Warnings */}
            {analysis.warnings.map((w, i) => (
              <Alert key={i} tone="warning">
                {w}
              </Alert>
            ))}

            {/* Hard Errors */}
            {analysis.errors.length > 0 && (
              <div className="space-y-2 rounded-xl border border-danger/30 bg-danger/5 p-3">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-danger">
                  <XCircle className="h-4 w-4" />
                  Perbaiki {analysis.errors.length} error berikut sebelum import
                </p>
                <ul className="max-h-40 space-y-1 overflow-y-auto text-xs text-app-text">
                  {analysis.errors.map((err, i) => (
                    <li key={i}>
                      <strong>{err.sourceFile}</strong>
                      {err.rowNumber > 0 ? ` (baris ${err.rowNumber})` : ""}: {err.pesan}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Kategori Baru + deteksi salah ketik */}
            {analysis.newCategories.length > 0 && (
              <div className="space-y-2 rounded-xl border border-app-border p-3">
                <p className="text-sm font-semibold text-app-text">
                  Kategori Baru ({analysis.newCategories.length})
                </p>
                <div className="space-y-2">
                  {analysis.newCategories.map((cat) => (
                    <div
                      key={cat.normalized}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-app-surface px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-app-text">{cat.raw}</span>{" "}
                        <span className="text-app-muted">({cat.count} produk)</span>
                        {cat.similarTo && (
                          <p className="text-warning">
                            Mirip dengan kategori lama: <strong>{cat.similarTo}</strong>
                          </p>
                        )}
                      </div>
                      {cat.similarTo && (
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant={catMapping[cat.normalized] === cat.similarTo ? "primary" : "outline"}
                            onClick={() =>
                              setCatMapping((m) => ({ ...m, [cat.normalized]: cat.similarTo! }))
                            }
                          >
                            Pakai &ldquo;{cat.similarTo}&rdquo;
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={catMapping[cat.normalized] === cat.raw ? "primary" : "outline"}
                            onClick={() =>
                              setCatMapping((m) => ({ ...m, [cat.normalized]: cat.raw }))
                            }
                          >
                            Buat Baru
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Konflik antar file */}
            {analysis.items
              .filter((it) => it.kind === "conflict_file" && it.altRows)
              .map((item) => (
                <div key={item.key} className="space-y-2 rounded-xl border border-warning/40 bg-warning/5 p-3 text-xs">
                  <p className="flex items-center gap-1.5 font-semibold text-app-text">
                    <AlertTriangle className="h-4 w-4 text-warning" />
                    Konflik antar file: {item.row.sku} / {item.row.satuan}
                  </p>
                  <div className="space-y-1.5">
                    {item.altRows!.map((alt, idx) => (
                      <label key={idx} className="flex cursor-pointer items-center gap-2 rounded bg-app-surface px-2.5 py-1.5">
                        <input
                          type="radio"
                          name={item.key}
                          checked={(fileChoice[item.key] ?? 0) === idx}
                          onChange={() => setFileChoice((p) => ({ ...p, [item.key]: idx }))}
                        />
                        <span>
                          <strong>{alt.sourceFile}</strong> (baris {alt.rowNumber}) — {alt.namaProduk},{" "}
                          {formatRupiah(alt.hargaJual)}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}

            {/* Produk sudah ada, isi berbeda */}
            {analysis.items.some((it) => it.kind === "conflict_existing") && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-app-text">
                  Produk Sudah Ada — Isi Berbeda
                </p>
                <div className="max-h-56 divide-y divide-app-border overflow-y-auto rounded-xl border border-app-border">
                  {analysis.items
                    .filter((it) => it.kind === "conflict_existing")
                    .map((item) => {
                      const choice = conflictChoice[item.key] ?? "update";
                      return (
                        <div key={item.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-app-text">
                              {item.row.namaProduk}{" "}
                              <span className="text-app-muted">({item.row.satuan})</span>
                            </p>
                            <p className="text-app-muted">
                              {item.diffFields
                                ?.map((d) => `${d.field}: ${d.oldVal} → ${d.newVal}`)
                                .join(" · ")}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant={choice === "update" ? "primary" : "outline"}
                              onClick={() => setConflictChoice((p) => ({ ...p, [item.key]: "update" }))}
                            >
                              Perbarui
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={choice === "skip" ? "primary" : "outline"}
                              onClick={() => setConflictChoice((p) => ({ ...p, [item.key]: "skip" }))}
                            >
                              Lewati
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Mungkin duplikat */}
            {analysis.items.some((it) => it.kind === "possible_duplicate") && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-app-text">Mungkin Duplikat</p>
                <div className="max-h-40 divide-y divide-app-border overflow-y-auto rounded-xl border border-warning/40">
                  {analysis.items
                    .filter((it) => it.kind === "possible_duplicate")
                    .map((item) => {
                      const choice = dupChoice[item.key] ?? "skip";
                      return (
                        <div key={item.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                          <div>
                            <p className="font-medium text-app-text">{item.row.namaProduk}</p>
                            <p className="text-app-muted">{item.note}</p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant={choice === "create" ? "primary" : "outline"}
                              onClick={() => setDupChoice((p) => ({ ...p, [item.key]: "create" }))}
                            >
                              Tambah Baru
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={choice === "skip" ? "primary" : "outline"}
                              onClick={() => setDupChoice((p) => ({ ...p, [item.key]: "skip" }))}
                            >
                              Lewati
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Produk direset / nonaktif */}
            {analysis.items.some((it) => it.kind === "reactivate") && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-app-text">
                  Cocok dengan Produk Nonaktif / Direset
                </p>
                <div className="max-h-40 divide-y divide-app-border overflow-y-auto rounded-xl border border-app-border">
                  {analysis.items
                    .filter((it) => it.kind === "reactivate")
                    .map((item) => {
                      const choice = reactivateChoice[item.key] ?? "reactivate";
                      return (
                        <div key={item.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                          <div>
                            <p className="font-medium text-app-text">{item.row.namaProduk}</p>
                            <p className="text-app-muted">{item.note}</p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant={choice === "reactivate" ? "primary" : "outline"}
                              onClick={() => setReactivateChoice((p) => ({ ...p, [item.key]: "reactivate" }))}
                            >
                              Aktifkan Kembali
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={choice === "skip" ? "primary" : "outline"}
                              onClick={() => setReactivateChoice((p) => ({ ...p, [item.key]: "skip" }))}
                            >
                              Lewati
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {analysis.errors.length === 0 && analysis.items.length > 0 && (
              <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Siap diimport. Klik &ldquo;Konfirmasi Import&rdquo; untuk menyimpan semua perubahan dalam satu transaksi aman.</span>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
