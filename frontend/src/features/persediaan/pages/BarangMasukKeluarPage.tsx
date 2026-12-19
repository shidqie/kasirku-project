import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AddButton, CancelButton, DeleteButton } from "@/components/ui/AppButtons";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { Modal } from "@/components/ui/Modal";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { Tabs, type TabItem } from "@/components/ui/Tabs";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { DokumenStokForm } from "@/features/persediaan/components/DokumenStokForm";
import { PersediaanOfflineState } from "@/features/persediaan/components/OfflineState";
import { dokumenStokApi } from "@/features/persediaan/api";
import {
  LABEL_ALASAN,
  type DokumenStok,
  type TipeDokumenStok,
} from "@/features/persediaan/types";
import { usePageScrollLockOnMobile } from "@/features/piutang/hooks/usePageScrollLockOnMobile";
import { useOnlineStatus } from "@/offline/useOnlineStatus";
import { useToast } from "@/hooks/useToast";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";

const statusTone: Record<string, BadgeTone> = {
  SELESAI: "success",
  DIBATALKAN: "neutral",
  DRAFT: "warning",
};

function RiwayatDokumen({ tipe, versi }: { tipe: TipeDokumenStok; versi: number }) {
  const toast = useToast();
  const [items, setItems] = useState<DokumenStok[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<DokumenStok | null>(null);
  const [batalTarget, setBatalTarget] = useState<DokumenStok | null>(null);
  const [batalBusy, setBatalBusy] = useState(false);
  const [batalError, setBatalError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await dokumenStokApi.list({ tipe, limit: 50 });
      setItems(res.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat dokumen stok");
    } finally {
      setLoading(false);
    }
  }, [tipe]);

  useEffect(() => {
    void load();
  }, [load, versi]);

  async function bukaDetail(doc: DokumenStok) {
    setDetail(doc);
    try {
      const fresh = await dokumenStokApi.detail(doc.id);
      setDetail(fresh);
    } catch {
      // pakai data list sebagai cadangan
    }
  }

  async function konfirmasiBatal() {
    if (!batalTarget || batalBusy) return;
    setBatalBusy(true);
    setBatalError(null);
    try {
      await dokumenStokApi.batal(batalTarget.id);
      toast.success(`Dokumen ${batalTarget.kode} dibatalkan dan stok dikembalikan.`);
      setBatalTarget(null);
      setDetail(null);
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
        width: "7.5rem",
        nowrap: true,
        className: "text-sm text-app-muted",
        cell: (d) => formatTanggalSingkat(d.tanggal),
      },
      {
        id: "supplier",
        header: tipe === "MASUK" ? "Supplier" : "Supplier / asal",
        width: "10rem",
        hideBelow: "md",
        className: "truncate text-sm text-app-muted",
        cell: (d) => d.supplier?.nama ?? "—",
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
      ...(tipe === "KELUAR"
        ? [
            {
              id: "alasan",
              header: "Alasan",
              width: "8rem",
              hideBelow: "lg",
              className: "text-sm text-app-muted",
              cell: (d: DokumenStok) => (d.alasan ? LABEL_ALASAN[d.alasan] : "—"),
            } satisfies DataTableColumn<DokumenStok>,
          ]
        : []),
      {
        id: "status",
        header: "Status",
        width: "6rem",
        cell: (d) => <Badge tone={statusTone[d.status] ?? "neutral"}>{d.status}</Badge>,
      },
      {
        id: "aksi",
        header: "Aksi",
        align: "right",
        headerClassName: "w-24",
        cell: (d) => (
          <Button type="button" variant="outline" size="sm" onClick={() => void bukaDetail(d)}>
            Detail
          </Button>
        ),
      },
    ],
    [tipe]
  );

  return (
    <>
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-app-text">
          Riwayat {tipe === "MASUK" ? "barang masuk" : "barang keluar"}
        </h2>
        <DataTable
          columns={columns}
          data={items}
          getRowId={(d) => d.id}
          loading={loading}
          error={error}
          onRetry={() => void load()}
          noun="dokumen"
          defaultPageSize={10}
          emptyTitle={`Belum ada dokumen ${tipe === "MASUK" ? "barang masuk" : "barang keluar"}`}
        />
      </div>

      <SliderDrawer
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail ? `Dokumen ${detail.kode}` : "Detail Dokumen"}
        description={
          detail
            ? `${detail.tipe === "MASUK" ? "Barang masuk" : "Barang keluar"} · ${formatTanggalSingkat(detail.tanggal)}`
            : undefined
        }
        size="lg"
        footer={
          detail && detail.status === "SELESAI" ? (
            <div className="flex items-center justify-end gap-2">
              <CancelButton onClick={() => setDetail(null)} />
              <DeleteButton
                type="button"
                onClick={() => {
                  setBatalError(null);
                  setBatalTarget(detail);
                }}
              >
                Batalkan dokumen
              </DeleteButton>
            </div>
          ) : undefined
        }
      >
        {detail && (
          <div className="space-y-4 pb-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-app-muted">
              <Badge tone={statusTone[detail.status] ?? "neutral"}>{detail.status}</Badge>
              {detail.supplier && <span>Supplier: {detail.supplier.nama}</span>}
              {detail.nomorFaktur && <span>Faktur: {detail.nomorFaktur}</span>}
              {detail.alasan && <span>Alasan: {LABEL_ALASAN[detail.alasan]}</span>}
            </div>
            {detail.catatan && <p className="text-sm text-app-muted">{detail.catatan}</p>}
            <div className="overflow-x-auto rounded-xl border border-app-border">
              <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                <thead className="bg-app-subtle/50 text-xs text-app-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">Produk</th>
                    <th className="px-3 py-2 font-medium">Qty</th>
                    <th className="px-3 py-2 text-right font-medium">Qty dasar</th>
                    {detail.tipe === "MASUK" && (
                      <th className="px-3 py-2 text-right font-medium">Harga beli</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-app-border">
                  {detail.items.map((i) => (
                    <tr key={i.id}>
                      <td className="px-3 py-2">
                        <p className="font-medium text-app-text">{i.produk.nama}</p>
                        <p className="text-xs text-app-muted">{i.produk.sku}</p>
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {i.qty} {i.satuan}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-app-muted">
                        {i.qtyDasar}
                      </td>
                      {detail.tipe === "MASUK" && (
                        <td className="px-3 py-2 text-right tabular-nums">
                          {i.hargaBeli != null ? formatRupiah(i.hargaBeli) : "—"}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-app-muted">
              Dokumen tersimpan tidak dapat diedit. Jika ada kesalahan, batalkan dokumen agar stok
              kembali seperti sebelumnya.
            </p>
          </div>
        )}
      </SliderDrawer>

      <Modal
        open={batalTarget !== null}
        onClose={() => !batalBusy && setBatalTarget(null)}
        title="Batalkan Dokumen"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-app-muted">
            Batalkan dokumen{" "}
            <strong className="font-semibold text-app-text">{batalTarget?.kode}</strong>? Stok
            produk akan dikembalikan ke kondisi sebelum dokumen ini.
          </p>
          {batalError && <FormError>{batalError}</FormError>}
          <div className="flex items-center justify-end gap-2">
            <CancelButton onClick={() => setBatalTarget(null)} disabled={batalBusy} />
            <DeleteButton loading={batalBusy} onClick={() => void konfirmasiBatal()}>
              Batalkan dokumen
            </DeleteButton>
          </div>
        </div>
      </Modal>
    </>
  );
}

export function BarangMasukKeluarPage() {
  const online = useOnlineStatus();
  const pageRef = useRef<HTMLDivElement>(null);
  usePageScrollLockOnMobile(pageRef);
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab") === "keluar" ? "keluar" : "masuk";
  const prefillProduk = searchParams.get("produk") ?? undefined;
  const prefillSupplier = searchParams.get("supplier") ?? undefined;
  const [versiMasuk, setVersiMasuk] = useState(0);
  const [versiKeluar, setVersiKeluar] = useState(0);

  const pilihTab = (next: string) => {
    const params = new URLSearchParams(searchParams);
    params.set("tab", next === "keluar" ? "keluar" : "masuk");
    params.delete("produk");
    setSearchParams(params, { replace: true });
  };

  if (!online) {
    return (
      <div className="mx-auto flex h-[calc(100dvh-var(--page-offset,7rem))] w-full max-w-7xl flex-col space-y-3">
        <header className="flex shrink-0 items-center justify-between gap-3">
          <h1 className="text-lg font-semibold tracking-tight sm:text-xl lg:text-2xl">
            Barang Masuk &amp; Keluar
          </h1>
        </header>
        <PersediaanOfflineState />
      </div>
    );
  }

  const items: TabItem[] = [
    {
      id: "masuk",
      label: "Barang Masuk",
      content: (
        <div className="space-y-6">
          <section className="rounded-xl border border-app-border bg-app-surface p-4">
            <DokumenStokForm
              tipe="MASUK"
              prefillProdukId={prefillProduk}
              prefillSupplierId={prefillSupplier}
              onSaved={() => setVersiMasuk((v) => v + 1)}
            />
          </section>
          <RiwayatDokumen tipe="MASUK" versi={versiMasuk} />
        </div>
      ),
    },
    {
      id: "keluar",
      label: "Barang Keluar",
      content: (
        <div className="space-y-6">
          <section className="rounded-xl border border-app-border bg-app-surface p-4">
            <DokumenStokForm
              tipe="KELUAR"
              prefillProdukId={prefillProduk}
              prefillSupplierId={prefillSupplier}
              onSaved={() => setVersiKeluar((v) => v + 1)}
            />
          </section>
          <RiwayatDokumen tipe="KELUAR" versi={versiKeluar} />
        </div>
      ),
    },
  ];

  return (
    <div
      ref={pageRef}
      className="mx-auto w-full min-w-0 max-w-7xl space-y-3 pb-6 sm:space-y-4"
    >
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold leading-tight tracking-tight sm:text-xl lg:text-2xl">
            Barang Masuk &amp; Keluar
          </h1>
          <p className="mt-0.5 text-xs text-app-muted sm:text-sm">
            Catat barang masuk, barang keluar, dan lihat riwayatnya.
          </p>
        </div>
        <AddButton
          variant="primary"
          type="button"
          onClick={() => pilihTab(tabParam === "masuk" ? "keluar" : "masuk")}
          className="shrink-0"
        >
          {tabParam === "masuk" ? "Barang keluar" : "Barang masuk"}
        </AddButton>
      </header>

      <Tabs
        items={items}
        value={tabParam}
        onValueChange={pilihTab}
        panelClassName="pt-4"
      />
    </div>
  );
}
