import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, ClipboardList } from "lucide-react";
import { AddButton, CancelButton, DeleteButton } from "@/components/ui/AppButtons";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { DokumenStokForm } from "@/features/persediaan/components/DokumenStokForm";
import { PersediaanOfflineState } from "@/features/persediaan/components/OfflineState";
import { dokumenStokApi } from "@/features/persediaan/api";
import {
  buatIdempotencyKey,
  type DokumenStok,
} from "@/features/persediaan/types";
import { INITIAL_KATEGORI } from "@/features/produk/types/produk-menu.types";
import { usePageScrollLockOnMobile } from "@/features/piutang/hooks/usePageScrollLockOnMobile";
import { useOnlineStatus } from "@/offline/useOnlineStatus";
import { useToast } from "@/hooks/useToast";
import { formatTanggalSingkat } from "@/lib/format";

function bacaKategori(): string[] {
  try {
    const raw = localStorage.getItem("kasirku_kategori_list");
    const list = raw ? (JSON.parse(raw) as typeof INITIAL_KATEGORI) : INITIAL_KATEGORI;
    return list.filter((k) => k.aktif).sort((a, b) => a.urutan - b.urutan).map((k) => k.nama);
  } catch {
    return INITIAL_KATEGORI.map((k) => k.nama);
  }
}

export function StokOpnamePage() {
  const online = useOnlineStatus();
  const toast = useToast();
  const pageRef = useRef<HTMLDivElement>(null);
  usePageScrollLockOnMobile(pageRef);
  const kategoriOptions = useMemo(bacaKategori, []);

  const [docs, setDocs] = useState<DokumenStok[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mulaiOpen, setMulaiOpen] = useState(false);
  const [kategori, setKategori] = useState("");
  const [catatan, setCatatan] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [draft, setDraft] = useState<DokumenStok | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [autoStatus, setAutoStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const autoBusy = useRef(false);

  const [confirmSelesai, setConfirmSelesai] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [peringatan, setPeringatan] = useState<string[]>([]);

  const [batalTarget, setBatalTarget] = useState<DokumenStok | null>(null);
  const [batalBusy, setBatalBusy] = useState(false);
  const [batalError, setBatalError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!online) return;
    setLoading(true);
    setError(null);
    try {
      const res = await dokumenStokApi.list({ tipe: "OPNAME", limit: 50 });
      setDocs(res.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat stok opname");
    } finally {
      setLoading(false);
    }
  }, [online]);

  useEffect(() => {
    void load();
  }, [load]);

  function bukaDraft(doc: DokumenStok) {
    setDraft(doc);
    setPeringatan([]);
    setFinishError(null);
    const initial: Record<string, string> = {};
    for (const item of doc.items) {
      const key = item.id || item.produkId;
      initial[key] = item.stokFisik === null ? "" : String(item.stokFisik);
    }
    setValues(initial);
    setSaved(initial);
    setAutoStatus("idle");
  }

  async function mulaiOpname() {
    if (creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const doc = await dokumenStokApi.create({
        tipe: "OPNAME",
        kategori: kategori || undefined,
        catatan: catatan.trim() || null,
        idempotencyKey: buatIdempotencyKey("opname"),
      });
      setMulaiOpen(false);
      setKategori("");
      setCatatan("");
      toast.success(`Stok opname ${doc.kode} dimulai.`);
      bukaDraft(doc);
      await load();
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : "Gagal memulai stok opname");
    } finally {
      setCreating(false);
    }
  }

  const dirtyItems = useMemo(() => {
    if (!draft) return [];
    return draft.items
      .map((item) => {
        const key = item.id || item.produkId;
        const current = values[key] ?? "";
        const base = saved[key] ?? "";
        if (current === base) return null;
        return { item, key, current };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [draft, values, saved]);

  // Auto-save perubahan stok fisik dengan jeda singkat.
  useEffect(() => {
    if (!draft || dirtyItems.length === 0) return;
    const timer = setTimeout(async () => {
      if (autoBusy.current) return;
      autoBusy.current = true;
      setAutoStatus("saving");
      try {
        const payload = dirtyItems.map(({ item, key, current }) => ({
          id: item.id,
          produkId: item.produkId,
          stokFisik: current === "" ? null : Math.max(0, Math.round(Number(current) || 0)),
        }));
        const updated = await dokumenStokApi.patchOpname(draft.id, payload);
        setDraft(updated);
        setSaved((prev) => {
          const next = { ...prev };
          for (const { key, current } of dirtyItems) {
            next[key] = current;
          }
          return next;
        });
        setAutoStatus("saved");
      } catch {
        setAutoStatus("error");
      } finally {
        autoBusy.current = false;
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [draft, dirtyItems]);

  async function selesaikan() {
    if (!draft || finishing) return;
    setFinishing(true);
    setFinishError(null);
    try {
      if (dirtyItems.length > 0) {
        await dokumenStokApi.patchOpname(
          draft.id,
          dirtyItems.map(({ item, current }) => ({
            id: item.id,
            produkId: item.produkId,
            stokFisik: current === "" ? null : Math.max(0, Math.round(Number(current) || 0)),
          }))
        );
      }
      const res = await dokumenStokApi.selesai(draft.id);
      const pesan = res.peringatan.map(
        (p) =>
          `Stok ${p.nama} berubah saat opname (sistem ${p.stokSistem}, terkini ${p.stokTerkini}); penyesuaian dihitung dari stok terkini.`
      );
      setPeringatan(pesan);
      toast.success(`Stok opname ${res.data.kode} selesai.`);
      setConfirmSelesai(false);
      setDraft(null);
      await load();
    } catch (e) {
      setFinishError(e instanceof Error ? e.message : "Gagal menyelesaikan stok opname");
    } finally {
      setFinishing(false);
    }
  }

  async function konfirmasiBatal() {
    if (!batalTarget || batalBusy) return;
    setBatalBusy(true);
    setBatalError(null);
    try {
      await dokumenStokApi.batal(batalTarget.id);
      toast.success(`Dokumen ${batalTarget.kode} dibatalkan.`);
      if (draft?.id === batalTarget.id) setDraft(null);
      setBatalTarget(null);
      await load();
    } catch (e) {
      setBatalError(e instanceof Error ? e.message : "Gagal membatalkan dokumen");
    } finally {
      setBatalBusy(false);
    }
  }

  const columns: DataTableColumn<DokumenStok>[] = useMemo(
    () => [
      {
        id: "kode",
        header: "Kode",
        className: "text-sm font-medium text-app-text",
        cell: (d) => d.kode,
      },
      {
        id: "tanggal",
        header: "Tanggal",
        width: "8rem",
        nowrap: true,
        className: "text-sm text-app-muted",
        cell: (d) => formatTanggalSingkat(d.tanggal),
      },
      {
        id: "item",
        header: "Item",
        width: "5rem",
        align: "right",
        hideBelow: "sm",
        className: "text-sm tabular-nums",
        cell: (d) => d.jumlahItem,
      },
      {
        id: "status",
        header: "Status",
        width: "6.5rem",
        cell: (d) => (
          <Badge tone={d.status === "SELESAI" ? "success" : d.status === "DRAFT" ? "warning" : "neutral"}>
            {d.status === "DRAFT" ? "Draft" : d.status === "SELESAI" ? "Selesai" : "Dibatalkan"}
          </Badge>
        ),
      },
      {
        id: "aksi",
        header: "Aksi",
        align: "right",
        headerClassName: "w-40",
        cell: (d) => (
          <div className="flex items-center justify-end gap-1">
            {d.status === "DRAFT" && (
              <Button type="button" variant="outline" size="sm" onClick={() => bukaDraft(d)}>
                Lanjutkan
              </Button>
            )}
            {d.status === "DRAFT" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setBatalError(null);
                  setBatalTarget(d);
                }}
              >
                Batalkan
              </Button>
            )}
          </div>
        ),
      },
    ],
    []
  );

  if (!online) {
    return (
      <div className="mx-auto flex h-[calc(100dvh-var(--page-offset,7rem))] w-full max-w-7xl flex-col space-y-3">
        <header className="flex shrink-0 items-center justify-between gap-3">
          <h1 className="text-lg font-semibold tracking-tight sm:text-xl lg:text-2xl">Stok Opname</h1>
        </header>
        <PersediaanOfflineState />
      </div>
    );
  }

  return (
    <>
      <div ref={pageRef} className="mx-auto w-full min-w-0 max-w-7xl space-y-4 pb-6">
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold leading-tight tracking-tight sm:text-xl lg:text-2xl">
              Stok Opname
            </h1>
            <p className="mt-0.5 text-xs text-app-muted sm:text-sm">
              Cocokkan stok fisik di rak dengan stok sistem.
            </p>
          </div>
          {!draft && (
            <AddButton variant="primary" type="button" onClick={() => setMulaiOpen(true)} className="shrink-0">
              Mulai opname
            </AddButton>
          )}
        </header>

        {peringatan.length > 0 && (
          <Alert tone="warning" title="Stok berubah saat opname" onDismiss={() => setPeringatan([])}>
            <ul className="list-disc pl-4 text-sm">
              {peringatan.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </Alert>
        )}

        {draft ? (
          <section className="space-y-4 rounded-xl border border-app-border bg-app-surface p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setDraft(null)}>
                    <ArrowLeft className="h-4 w-4" /> Kembali
                  </Button>
                  <p className="text-sm font-semibold text-app-text">{draft.kode}</p>
                  <Badge tone="warning">Draft</Badge>
                </div>
                <p className="mt-1 text-xs text-app-muted">
                  Isi stok fisik yang dihitung. Perubahan tersimpan otomatis.
                </p>
                {draft.catatan && <p className="mt-1 text-xs text-app-muted">{draft.catatan}</p>}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-app-muted">
                  {autoStatus === "saving"
                    ? "Menyimpan..."
                    : autoStatus === "saved"
                      ? "Tersimpan otomatis"
                      : autoStatus === "error"
                        ? "Gagal simpan otomatis"
                        : ""}
                </span>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => {
                    setFinishError(null);
                    setConfirmSelesai(true);
                  }}
                  disabled={finishing}
                >
                  <CheckCircle2 className="h-4 w-4" /> Selesaikan
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-app-border">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead className="bg-app-subtle/50 text-xs text-app-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">Produk</th>
                    <th className="w-36 px-3 py-2 font-medium">SKU / Barcode</th>
                    <th className="w-16 px-3 py-2 font-medium">Satuan</th>
                    <th className="w-24 px-3 py-2 text-right font-medium">Stok sistem</th>
                    <th className="w-28 px-3 py-2 font-medium">Stok fisik</th>
                    <th className="w-24 px-3 py-2 text-right font-medium">Selisih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-app-border">
                  {draft.items.map((item) => {
                    const key = item.id || item.produkId;
                    const val = values[key] ?? "";
                    const fisik = val === "" ? null : Math.max(0, Math.round(Number(val) || 0));
                    const stokSistem = item.stokSistem ?? 0;
                    const selisih = fisik === null ? null : fisik - stokSistem;
                    return (
                      <tr key={item.id}>
                        <td className="px-3 py-2">
                          <p className="font-medium text-app-text">{item.produk.nama}</p>
                        </td>
                        <td className="px-3 py-2 text-xs text-app-muted">
                          <p>{item.produk.sku}</p>
                          <p>{item.produk.barcode || "—"}</p>
                        </td>
                        <td className="px-3 py-2 text-app-muted">{item.produk.satuan}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{stokSistem}</td>
                        <td className="px-3 py-2">
                          <Input
                            type="number"
                            min={0}
                            inputSize="sm"
                            inputMode="numeric"
                            value={val}
                            onChange={(e) => {
                              const next = e.target.value;
                              setValues((prev) => ({ ...prev, [key]: next }));
                              setAutoStatus("idle");
                            }}
                            placeholder="Belum dihitung"
                            aria-label={`Stok fisik ${item.produk.nama}`}
                            disabled={finishing}
                          />
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-medium tabular-nums ${
                            selisih === null || selisih === 0
                              ? "text-app-muted"
                              : selisih > 0
                                ? "text-success"
                                : "text-danger"
                          }`}
                        >
                          {selisih === null ? "—" : selisih > 0 ? `+${selisih}` : selisih}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <DataTable
            columns={columns}
            data={docs}
            getRowId={(d) => d.id}
            loading={loading}
            error={error}
            onRetry={() => void load()}
            noun="dokumen opname"
            emptyTitle="Belum ada stok opname"
            emptyDescription="Mulai opname untuk mencocokkan stok fisik dengan sistem."
          />
        )}
      </div>

      <Modal open={mulaiOpen} onClose={() => !creating && setMulaiOpen(false)} title="Mulai Stok Opname">
        <div className="space-y-4">
          <p className="text-sm text-app-muted">
            Semua produk aktif akan masuk daftar hitung. Kamu bisa memfilter per kategori agar
            lebih cepat.
          </p>
          <Field label="Kategori (opsional)" htmlFor="opname-kategori">
            <Dropdown
              id="opname-kategori"
              value={kategori}
              onChange={setKategori}
              options={[
                { value: "", label: "Semua kategori" },
                ...kategoriOptions.map((k) => ({ value: k, label: k })),
              ]}
              disabled={creating}
            />
          </Field>
          <Field label="Catatan (opsional)" htmlFor="opname-catatan">
            <Input
              id="opname-catatan"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="mis. Opname akhir bulan"
              disabled={creating}
            />
          </Field>
          {createError && <FormError>{createError}</FormError>}
          <div className="flex items-center justify-end gap-2">
            <CancelButton onClick={() => setMulaiOpen(false)} disabled={creating} />
            <Button type="button" loading={creating} onClick={() => void mulaiOpname()}>
              Mulai opname
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={confirmSelesai}
        onClose={() => !finishing && setConfirmSelesai(false)}
        title="Selesaikan Stok Opname"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-app-muted">
            Selesaikan opname{" "}
            <strong className="font-semibold text-app-text">{draft?.kode}</strong>? Stok sistem
            akan disesuaikan dengan stok fisik yang diisi dan tidak bisa diedit lagi setelahnya.
          </p>
          {finishError && <FormError>{finishError}</FormError>}
          <div className="flex items-center justify-end gap-2">
            <CancelButton onClick={() => setConfirmSelesai(false)} disabled={finishing} />
            <Button type="button" loading={finishing} onClick={() => void selesaikan()}>
              Ya, selesaikan
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={batalTarget !== null}
        onClose={() => !batalBusy && setBatalTarget(null)}
        title="Batalkan Stok Opname"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-app-muted">
            Batalkan draft opname{" "}
            <strong className="font-semibold text-app-text">{batalTarget?.kode}</strong>? Data
            hitung yang belum diselesaikan akan hilang.
          </p>
          {batalError && <FormError>{batalError}</FormError>}
          <div className="flex items-center justify-end gap-2">
            <CancelButton onClick={() => setBatalTarget(null)} disabled={batalBusy} />
            <DeleteButton loading={batalBusy} onClick={() => void konfirmasiBatal()}>
              Batalkan
            </DeleteButton>
          </div>
        </div>
      </Modal>
    </>
  );
}
