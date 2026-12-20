import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CalendarDays, Phone, Tag, ToggleRight, Truck } from "lucide-react";
import { AddButton, CancelButton, DeleteButton, EditButton, SaveButton } from "@/components/ui/AppButtons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { Input } from "@/components/ui/Input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { toTeleponDigits } from "@/lib/validation";
import { Modal } from "@/components/ui/Modal";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { Stat, StatGroup } from "@/components/ui/Stat";
import { Tooltip } from "@/components/ui/Tooltip";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import { supplierApi, SUPPLIER_BERUBAH_EVENT } from "@/features/supplier/api";
import type { Supplier } from "@/features/supplier/types";
import { buatKolomProduk } from "@/features/produk/columns";
import {
  HARI_OPTIONS,
  type StokRow,
} from "@/features/persediaan/types";
import { INITIAL_KATEGORI } from "@/features/produk/types/produk-menu.types";
import { usePageScrollLockOnMobile } from "@/features/piutang/hooks/usePageScrollLockOnMobile";
import { useOnlineStatus } from "@/offline/useOnlineStatus";
import { useToast } from "@/hooks/useToast";
import { formatTeleponLokal } from "@/features/pelanggan";
import { PersediaanOfflineState } from "@/features/persediaan/components/OfflineState";

interface FormState {
  nama: string;
  telepon: string;
  kategori: string[];
  hari: number[];
  aktif: boolean;
}

const EMPTY_FORM: FormState = { nama: "", telepon: "", kategori: [], hari: [], aktif: true };

function bacaKategori(): string[] {
  try {
    const raw = localStorage.getItem("kasirku_kategori_list");
    const list = raw ? (JSON.parse(raw) as typeof INITIAL_KATEGORI) : INITIAL_KATEGORI;
    const nama = list.filter((k) => k.aktif).sort((a, b) => a.urutan - b.urutan).map((k) => k.nama);
    return nama.length ? nama : INITIAL_KATEGORI.map((k) => k.nama);
  } catch {
    return INITIAL_KATEGORI.map((k) => k.nama);
  }
}

const hariIni = () => (new Date().getDay() + 6) % 7;

const FILTERS: FilterConfig[] = [
  {
    key: "aktif",
    label: "Status",
    icon: <ToggleRight />,
    options: [
      { value: "true", label: "Aktif" },
      { value: "false", label: "Nonaktif" },
    ],
  },
  {
    key: "hari",
    label: "Hari datang",
    icon: <CalendarDays />,
    options: HARI_OPTIONS.map((h) => ({ value: String(h.value), label: h.label })),
  },
  {
    key: "kategori",
    label: "Kategori",
    icon: <Tag />,
    options: [],
  },
];

export function SupplierPage() {
  const online = useOnlineStatus();
  const toast = useToast();
  const pageRef = useRef<HTMLDivElement>(null);
  usePageScrollLockOnMobile(pageRef);
  const kategoriOptions = useMemo(bacaKategori, []);

  const [items, setItems] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<FilterValues>({});

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<Supplier | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const [detail, setDetail] = useState<Supplier | null>(null);
  const [detailProduk, setDetailProduk] = useState<StokRow[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!online) return;
    if (!silent) setLoading(true);
    setError(null);
    try {
      setItems(await supplierApi.list());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat supplier");
    } finally {
      setLoading(false);
    }
  }, [online]);

  useEffect(() => {
    if (online) void load();
  }, [load, online]);

  useEffect(() => {
    const onChanged = () => void load(true);
    window.addEventListener(SUPPLIER_BERUBAH_EVENT, onChanged);
    return () => window.removeEventListener(SUPPLIER_BERUBAH_EVENT, onChanged);
  }, [load]);

  const filters = useMemo<FilterConfig[]>(
    () =>
      FILTERS.map((f) =>
        f.key === "kategori"
          ? { ...f, options: kategoriOptions.map((k) => ({ value: k, label: k })) }
          : f
      ),
    [kategoriOptions]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((s) => {
      if (
        q &&
        !s.nama.toLowerCase().includes(q) &&
        !(s.telepon ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (filterValues.aktif && String(s.aktif) !== filterValues.aktif) return false;
      if (filterValues.hari !== undefined && filterValues.hari !== "" && !s.hari.includes(Number(filterValues.hari))) return false;
      if (filterValues.kategori && !s.kategori.includes(filterValues.kategori)) return false;
      return true;
    });
  }, [items, query, filterValues]);

  const hari = hariIni();
  const totalAktif = items.filter((s) => s.aktif).length;
  const datangHariIni = items.filter((s) => s.aktif && s.hari.includes(hari)).length;

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(s: Supplier) {
    setEditing(s);
    setForm({
      nama: s.nama,
      telepon: s.telepon ?? "",
      kategori: [...s.kategori],
      hari: [...s.hari],
      aktif: s.aktif,
    });
    setFormError(null);
    setFormOpen(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!form.nama.trim()) {
      setFormError("Nama supplier wajib diisi");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        nama: form.nama.trim(),
        telepon: form.telepon.trim() || null,
        kategori: form.kategori,
        hari: [...form.hari].sort((a, b) => a - b),
        aktif: form.aktif,
      };
      if (editing) {
        await supplierApi.update(editing.id, payload);
        toast.success("Perubahan supplier disimpan.");
      } else {
        await supplierApi.create(payload);
        toast.success("Supplier berhasil ditambahkan.");
      }
      setFormOpen(false);
      await load(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan supplier");
    } finally {
      setSaving(false);
    }
  }

  async function nonaktifkan(s: Supplier) {
    try {
      await supplierApi.nonaktifkan(s.id);
      toast.success(`Supplier ${s.nama} dinonaktifkan.`);
      await load(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menonaktifkan supplier");
    }
  }

  async function confirmDelete() {
    if (!deleting || deletingBusy) return;
    setDeletingBusy(true);
    setDeleteError(null);
    try {
      await supplierApi.remove(deleting.id);
      toast.success("Supplier dihapus.");
      setDeleting(null);
      await load(true);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Gagal menghapus supplier");
    } finally {
      setDeletingBusy(false);
    }
  }

  async function openDetail(s: Supplier) {
    setDetail(s);
    setDetailProduk([]);
    setDetailLoading(true);
    try {
      const list = await supplierApi.produk(s.id);
      setDetailProduk(list as unknown as StokRow[]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat produk supplier");
    } finally {
      setDetailLoading(false);
    }
  }

  const detailColumns = useMemo(
    () =>
      buatKolomProduk<StokRow>({
        aksi: () => null,
      }).filter((c) => c.id !== "aksi"),
    []
  );

  const columns: DataTableColumn<Supplier>[] = [
    {
      id: "nama",
      header: "Supplier",
      className: "min-w-[140px] text-sm",
      cell: (s) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-app-text">{s.nama}</p>
          <p className="truncate text-xs text-app-muted">
            {s.kategori.length ? s.kategori.join(", ") : "Tanpa kategori"}
          </p>
        </div>
      ),
    },
    {
      id: "telepon",
      header: "Telepon",
      width: "9rem",
      hideBelow: "sm",
      nowrap: true,
      className: "text-sm text-app-muted",
      cell: (s) => (s.telepon ? formatTeleponLokal(s.telepon) : "—"),
    },
    {
      id: "hari",
      header: "Hari datang",
      width: "12rem",
      hideBelow: "md",
      className: "text-xs text-app-muted",
      cell: (s) =>
        s.hari.length
          ? s.hari.map((h) => HARI_OPTIONS.find((o) => o.value === h)?.label).filter(Boolean).join(", ")
          : "—",
    },
    {
      id: "dokumen",
      header: "Dokumen",
      width: "5rem",
      align: "right",
      hideBelow: "lg",
      className: "text-sm tabular-nums",
      cell: (s) => s.jumlahDokumen,
    },
    {
      id: "status",
      header: "Status",
      width: "5.5rem",
      cell: (s) => <Badge tone={s.aktif ? "success" : "neutral"}>{s.aktif ? "Aktif" : "Nonaktif"}</Badge>,
    },
    {
      id: "aksi",
      header: "Aksi",
      align: "right",
      headerClassName: "w-40",
      cell: (s) => (
        <div className="flex items-center justify-end gap-1">
          <Button type="button" variant="outline" size="sm" onClick={() => void openDetail(s)}>
            Produk
          </Button>
          <EditButton type="button" iconOnly onClick={() => openEdit(s)} aria-label={`Edit ${s.nama}`} />
          {s.aktif ? (
            <Button type="button" variant="outline" size="sm" onClick={() => void nonaktifkan(s)}>
              Nonaktifkan
            </Button>
          ) : (
            <DeleteButton type="button" iconOnly onClick={() => { setDeleteError(null); setDeleting(s); }} aria-label={`Hapus ${s.nama}`} />
          )}
        </div>
      ),
    },
  ];

  if (!online) {
    return (
      <div className="mx-auto flex h-[calc(100dvh-var(--page-offset,7rem))] w-full max-w-7xl flex-col space-y-3">
        <header className="flex shrink-0 items-center justify-between gap-3">
          <h1 className="text-lg font-semibold tracking-tight sm:text-xl lg:text-2xl">Supplier</h1>
        </header>
        <PersediaanOfflineState />
      </div>
    );
  }

  return (
    <>
      <div
        ref={pageRef}
        className="mx-auto flex h-[calc(100dvh-var(--page-offset,7rem))] w-full min-w-0 max-w-7xl flex-col space-y-3 sm:space-y-6 lg:space-y-4"
      >
        <header className="flex shrink-0 items-center justify-between gap-3">
          <h1 className="min-w-0 truncate text-lg font-semibold leading-tight tracking-tight sm:text-xl lg:text-2xl">
            Supplier
          </h1>
          <Tooltip content="Tambah Supplier" side="bottom" align="end" hideFrom="md">
            <AddButton variant="primary" onClick={openCreate} className="shrink-0">
              Tambah supplier
            </AddButton>
          </Tooltip>
        </header>

        <div className="shrink-0">
          <StatGroup cols={3} variant="cards" aria-label="Ringkasan supplier">
            <Stat label="Total supplier" value={items.length.toLocaleString("id-ID")} suffix="supplier" />
            <Stat label="Supplier aktif" value={totalAktif.toLocaleString("id-ID")} suffix="supplier" />
            <Stat label="Datang hari ini" value={datangHariIni.toLocaleString("id-ID")} suffix="supplier" />
          </StatGroup>
        </div>

        <div className="min-h-0 min-w-0 flex-1">
          <DataTable
            columns={columns}
            scrollInside
            data={filtered}
            getRowId={(s) => s.id}
            loading={loading}
            error={error}
            onRetry={() => void load()}
            search={query}
            onSearchChange={setQuery}
            searchPlaceholder="Cari nama atau telepon supplier..."
            filters={filters}
            filterValues={filterValues}
            onFilterChange={setFilterValues}
            noun="supplier"
            emptyTitle={items.length === 0 ? "Belum ada supplier" : "Supplier tidak ditemukan"}
          />
        </div>
      </div>

      <SliderDrawer
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? "Edit Supplier" : "Tambah Supplier"}
        description={editing ? `Ubah data ${editing.nama}` : "Catat pemasok barang toko"}
        footer={
          <div className="flex items-center justify-end gap-2">
            <CancelButton onClick={() => setFormOpen(false)} disabled={saving} />
            <SaveButton type="submit" form="supplier-form" loading={saving} />
          </div>
        }
      >
        <form id="supplier-form" onSubmit={submit} noValidate className="space-y-4 pb-2">
          <Field label="Nama supplier" htmlFor="supplier-nama" required>
            <Input
              id="supplier-nama"
              variant="underline"
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
              placeholder="mis. PT Sumber Makmur"
              disabled={saving}
              autoFocus
            />
          </Field>

          <Field label="No. HP / WhatsApp" htmlFor="supplier-telepon">
            <PhoneInput
              id="supplier-telepon"
              variant="underline"
              value={toTeleponDigits(form.telepon)}
              onValueChange={(digits) => setForm((f) => ({ ...f, telepon: digits ? `+62${digits}` : "" }))}
              placeholder="812 3456 7890"
              disabled={saving}
            />
          </Field>

          <div>
            <p className="mb-2 text-sm font-medium text-app-text">Hari datang</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {HARI_OPTIONS.map((h) => {
                const checked = form.hari.includes(h.value);
                return (
                  <label key={h.value} className="flex items-center gap-2 rounded-lg border border-app-border px-2.5 py-2 text-sm">
                    <Checkbox
                      checked={checked}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          hari: e.target.checked
                            ? [...form.hari, h.value]
                            : form.hari.filter((x) => x !== h.value),
                        })
                      }
                      disabled={saving}
                    />
                    {h.label}
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-app-text">Kategori barang yang dipasok</p>
            <div className="flex flex-wrap gap-2">
              {kategoriOptions.map((k) => {
                const checked = form.kategori.includes(k);
                return (
                  <label key={k} className="inline-flex items-center gap-1.5 rounded-full border border-app-border px-3 py-1.5 text-xs">
                    <Checkbox
                      checked={checked}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          kategori: e.target.checked
                            ? [...form.kategori, k]
                            : form.kategori.filter((x) => x !== k),
                        })
                      }
                      disabled={saving}
                    />
                    {k}
                  </label>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-app-text">
            <Checkbox
              checked={form.aktif}
              onChange={(e) => setForm({ ...form, aktif: e.target.checked })}
              disabled={saving}
            />
            Supplier aktif
          </label>

          {formError && <FormError>{formError}</FormError>}
        </form>
      </SliderDrawer>

      <SliderDrawer
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail?.nama ?? "Supplier"}
        description="Produk yang dipasok sesuai kategori supplier"
        size="lg"
      >
        <div className="h-[70dvh] min-h-[320px]">
          <DataTable
            columns={detailColumns}
            data={detailProduk}
            getRowId={(p) => p.id}
            loading={detailLoading}
            scrollInside
            paginated={false}
            noun="produk"
            emptyTitle="Belum ada produk pada kategori supplier ini"
          />
        </div>
      </SliderDrawer>

      <Modal
        open={deleting !== null}
        onClose={() => !deletingBusy && setDeleting(null)}
        title="Hapus Supplier"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-app-muted">
            Hapus supplier <strong className="font-semibold text-app-text">{deleting?.nama}</strong>?
            Supplier yang sudah dipakai dokumen stok tidak dapat dihapus dan hanya bisa dinonaktifkan.
          </p>
          {deleteError && <FormError>{deleteError}</FormError>}
          <div className="flex items-center justify-end gap-2">
            <CancelButton onClick={() => setDeleting(null)} disabled={deletingBusy} />
            <DeleteButton loading={deletingBusy} onClick={() => void confirmDelete()} />
          </div>
        </div>
      </Modal>
    </>
  );
}
