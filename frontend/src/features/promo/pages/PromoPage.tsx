import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { promoApi } from "@/features/promo/api";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  Checkbox,
  Empty,
  Field,
  Grid,
  IconButton,
  Input,
  Modal,
  PageHeader,
  RupiahInput,
  Stack,
  ConfirmDialog,
  type BadgeTone,
} from "@/components/ui";
import { Dropdown } from "@/components/ui/Dropdown";
import {
  INITIAL_KATEGORI,
  type JenisPromo,
  type PromoItem,
  type StatusPromo,
} from "@/features/produk/types/produk-menu.types";
import { formatRupiah } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import { useAuthStore } from "@/stores/auth.store";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";

const FORM_ID = "promo-form";

const JENIS_LABEL: Record<JenisPromo, string> = {
  DISKON_PERSEN: "Diskon Persen (%)",
  DISKON_NOMINAL: "Diskon Nominal (Rp)",
  BELI_X_GRATIS_Y: "Beli X Gratis Y",
  BUNDLING: "Harga Spesial / Bundling",
  MIN_BELANJA: "Diskon Minimal Belanja",
  GROSIR_QTY: "Diskon Grosir (Min. Qty)",
};

const JENIS_OPTIONS = Object.entries(JENIS_LABEL).map(([value, label]) => ({
  value,
  label,
}));

const STATUS_BADGE: Record<StatusPromo, { label: string; tone: BadgeTone }> = {
  AKTIF: { label: "Aktif", tone: "success" },
  TERJADWAL: { label: "Terjadwal", tone: "warning" },
  BERAKHIR: { label: "Berakhir", tone: "danger" },
  NONAKTIF: { label: "Nonaktif", tone: "neutral" },
};

const isPersen = (j: JenisPromo) => j === "DISKON_PERSEN" || j === "GROSIR_QTY";

interface PromoFormState {
  nama: string;
  deskripsi: string;
  kodePromo: string;
  jenis: JenisPromo;
  nilaiDiskon: string;
  beliQty: string;
  gratisQty: string;
  berlakuUntuk: "SEMUA" | "KATEGORI" | "PRODUK";
  targetLabel: string;
  minBelanja: number;
  minQty: string;
  maksPemakaian: string;
  khususMember: boolean;
  tanggalMulai: string;
  tanggalSelesai: string;
  jamMulai: string;
  jamSelesai: string;
  prioritas: string;
  bisaDigabung: boolean;
}

const EMPTY_FORM: PromoFormState = {
  nama: "",
  deskripsi: "",
  kodePromo: "",
  jenis: "DISKON_PERSEN",
  nilaiDiskon: "10",
  beliQty: "2",
  gratisQty: "1",
  berlakuUntuk: "SEMUA",
  targetLabel: "Seluruh transaksi",
  minBelanja: 0,
  minQty: "1",
  maksPemakaian: "100",
  khususMember: false,
  tanggalMulai: "2026-12-13",
  tanggalSelesai: "2026-12-31",
  jamMulai: "",
  jamSelesai: "",
  prioritas: "1",
  bisaDigabung: false,
};

export function PromoPage() {
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canUpdate = hasPermission(user, PERMISSIONS.produkUpdate);
  const canDelete = hasPermission(user, PERMISSIONS.produkDelete);
  const [promos, setPromos] = useState<PromoItem[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | StatusPromo>("");
  const [jenisFilter, setJenisFilter] = useState<"" | JenisPromo>("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PromoItem | null>(null);
  const [form, setForm] = useState<PromoFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<PromoItem | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const setField = <K extends keyof PromoFormState>(
    key: K,
    value: PromoFormState[K]
  ) => setForm((f) => ({ ...f, [key]: value }));

  const loadPromos = useCallback(async () => {
    try {
      const res = await promoApi.list();
      const now = new Date();
      const mapped: PromoItem[] = (Array.isArray(res) ? res : []).map((p) => {
        const start = p.berlakuDari ? p.berlakuDari.slice(0, 10) : "2026-01-01";
        const end = p.berlakuSampai ? p.berlakuSampai.slice(0, 10) : "2026-12-31";
        let status: StatusPromo = p.aktif ? "AKTIF" : "NONAKTIF";
        if (p.aktif && p.berlakuSampai && new Date(p.berlakuSampai) < now) {
          status = "BERAKHIR";
        } else if (p.aktif && p.berlakuDari && new Date(p.berlakuDari) > now) {
          status = "TERJADWAL";
        }
        return {
          id: p.id,
          nama: p.nama,
          deskripsi: `Diskon ${p.jenis === "DISKON_PERSEN" ? `${p.nilai}%` : formatRupiah(p.nilai)}`,
          jenis: (p.jenis as JenisPromo) || "DISKON_PERSEN",
          nilaiDiskon: p.nilai,
          berlakuUntuk: "SEMUA",
          targetIds: [],
          targetLabel: "Seluruh transaksi",
          minBelanja: p.minBelanja ?? 0,
          minQty: 1,
          maksPemakaian: 0,
          jumlahPemakaian: 0,
          khususMember: false,
          tanggalMulai: start,
          tanggalSelesai: end,
          hariTertentu: [],
          prioritas: 1,
          bisaDigabung: false,
          status,
        };
      });
      setPromos(mapped);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat promo.");
    }
  }, [toast]);

  useEffect(() => {
    loadPromos();
  }, [loadPromos]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return promos.filter((p) => {
      if (statusFilter && p.status !== statusFilter) return false;
      if (jenisFilter && p.jenis !== jenisFilter) return false;
      if (!q) return true;
      return (
        p.nama.toLowerCase().includes(q) ||
        (p.kodePromo?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [promos, search, statusFilter, jenisFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setFormOpen(true);
  };

  const openEdit = (p: PromoItem) => {
    setEditing(p);
    setForm({
      nama: p.nama,
      deskripsi: p.deskripsi,
      kodePromo: p.kodePromo ?? "",
      jenis: p.jenis,
      nilaiDiskon: String(p.nilaiDiskon),
      beliQty: String(p.beliQty ?? 2),
      gratisQty: String(p.gratisQty ?? 1),
      berlakuUntuk: p.berlakuUntuk,
      targetLabel: p.targetLabel,
      minBelanja: p.minBelanja,
      minQty: String(p.minQty),
      maksPemakaian: String(p.maksPemakaian),
      khususMember: p.khususMember,
      tanggalMulai: p.tanggalMulai,
      tanggalSelesai: p.tanggalSelesai,
      jamMulai: p.jamMulai ?? "",
      jamSelesai: p.jamSelesai ?? "",
      prioritas: String(p.prioritas),
      bisaDigabung: p.bisaDigabung,
    });
    setFormError("");
    setFormOpen(true);
  };

  const handleDuplicate = async (p: PromoItem) => {
    try {
      await promoApi.create({
        nama: `${p.nama} (Salinan)`,
        jenis: p.jenis,
        nilai: p.nilaiDiskon,
        minBelanja: p.minBelanja,
        berlakuDari: p.tanggalMulai,
        berlakuSampai: p.tanggalSelesai,
        aktif: false,
      });
      toast.success(`Promo "${p.nama}" berhasil diduplikat.`);
      await loadPromos();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menduplikat promo.");
    }
  };

  const toggleStatus = async (p: PromoItem) => {
    const nextAktif = p.status !== "AKTIF";
    try {
      await promoApi.update(p.id, { aktif: nextAktif });
      toast.success(`Promo "${p.nama}" ${nextAktif ? "diaktifkan" : "dinonaktifkan"}.`);
      await loadPromos();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengubah status promo.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await promoApi.remove(deleting.id);
      toast.success(`Promo "${deleting.nama}" dihapus.`);
      setDeleting(null);
      await loadPromos();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus promo.");
    } finally {
      setDeleteLoading(false);
    }
  };

  const pratinjauRingkas = useMemo(() => {
    const nilai = Number(form.nilaiDiskon) || 0;
    const jenisText = isPersen(form.jenis)
      ? `Diskon ${nilai}%`
      : form.jenis === "BELI_X_GRATIS_Y"
        ? `Beli ${form.beliQty || 1} Gratis ${form.gratisQty || 1}`
        : `Diskon ${formatRupiah(nilai)}`;
    const targetText =
      form.berlakuUntuk === "SEMUA"
        ? "untuk seluruh transaksi"
        : `untuk ${form.targetLabel || form.berlakuUntuk.toLowerCase()}`;
    const minText =
      form.minBelanja > 0 ? `, min. belanja ${formatRupiah(form.minBelanja)}` : "";
    return `${jenisText} ${targetText}${minText}.`;
  }, [form]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nama.trim()) {
      setFormError("Nama promo wajib diisi.");
      return;
    }
    if (form.tanggalSelesai < form.tanggalMulai) {
      setFormError("Tanggal selesai tidak boleh sebelum tanggal mulai.");
      return;
    }
    const nilai = Number(form.nilaiDiskon) || 0;
    if (isPersen(form.jenis) && (nilai <= 0 || nilai > 100)) {
      setFormError("Diskon persen harus antara 1% sampai 100%.");
      return;
    }

    const payload = {
      nama: form.nama.trim(),
      jenis: form.jenis,
      nilai: Math.round(nilai),
      minBelanja: Math.round(form.minBelanja),
      berlakuDari: form.tanggalMulai,
      berlakuSampai: form.tanggalSelesai,
      aktif: editing ? editing.status === "AKTIF" : true,
    };

    setSaving(true);
    setFormError("");
    try {
      if (editing) {
        await promoApi.update(editing.id, payload);
        toast.success("Aturan promo berhasil diperbarui.");
      } else {
        await promoApi.create(payload);
        toast.success("Aturan promo baru ditambahkan.");
      }
      setFormOpen(false);
      await loadPromos();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan promo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack gap="lg">
      <PageHeader
        title="Aturan Promo"
        description="Buat diskon, promo beli X gratis Y, dan harga grosir otomatis untuk Kasir POS."
        actions={
          canUpdate ? (
            <Button icon={<Plus className="h-4 w-4" />} iconAnim="rot" onClick={openCreate}>
              Buat Promo
            </Button>
          ) : undefined
        }
      />

      {/* Filter */}
      <Grid cols={3} gap="sm">
        <div className="sm:col-span-2 lg:col-span-1">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama atau kode promo..."
          aria-label="Cari promo"
          leadingIcon={<Search className="h-4 w-4" />}
        />
        </div>
        <Dropdown
          aria-label="Filter status"
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as "" | StatusPromo)}
          options={[
            { value: "", label: "Semua status" },
            { value: "AKTIF", label: "Aktif" },
            { value: "TERJADWAL", label: "Terjadwal" },
            { value: "BERAKHIR", label: "Berakhir" },
            { value: "NONAKTIF", label: "Nonaktif" },
          ]}
        />
        <Dropdown
          aria-label="Filter jenis promo"
          value={jenisFilter}
          onChange={(v) => setJenisFilter(v as "" | JenisPromo)}
          options={[{ value: "", label: "Semua jenis promo" }, ...JENIS_OPTIONS]}
        />
      </Grid>

      {/* Daftar Promo */}
      {filtered.length === 0 ? (
        <Empty title="Belum ada aturan promo yang sesuai filter." />
      ) : (
        <Grid cols={1} gap="sm" className="md:grid-cols-2">
          {filtered.map((p) => {
            const st = STATUS_BADGE[p.status];
            return (
              <Card key={p.id} className="flex flex-col justify-between">
                <CardContent>
                  <Stack gap="sm">
                    <Stack direction="row" justify="between" align="start">
                      <div className="min-w-0">
                        <h3 className="break-words text-sm font-semibold text-app-text">{p.nama}</h3>
                        <p className="text-xs text-app-muted">{JENIS_LABEL[p.jenis]}</p>
                      </div>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </Stack>
                    <p className="text-sm text-app-muted">{p.deskripsi}</p>
                    <Stack
                      direction="row"
                      wrap
                      gap="sm"
                      align="center"
                      className="text-xs text-app-muted"
                    >
                      <span>
                        Periode: {p.tanggalMulai} s/d {p.tanggalSelesai}
                      </span>
                      {p.kodePromo && <Badge tone="default">Kode: {p.kodePromo}</Badge>}
                      <span>Dipakai: {p.jumlahPemakaian}x</span>
                    </Stack>
                  </Stack>
                </CardContent>

                {(canUpdate || canDelete) && (
                  <CardFooter className="flex-wrap justify-between">
                    {canUpdate && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => toggleStatus(p)}
                        loadingLabel={p.status === "AKTIF" ? "Menonaktifkan..." : "Mengaktifkan..."}
                      >
                        {p.status === "AKTIF" ? "Nonaktifkan" : "Aktifkan"}
                      </Button>
                    )}
                    <Stack direction="row" gap="xs" align="center">
                      {canUpdate && (
                        <IconButton
                          label={`Duplikat ${p.nama}`}
                          size="sm"
                          className="h-10 w-10 sm:h-8 sm:w-8"
                          icon={<Copy className="h-4 w-4" />}
                          onClick={() => handleDuplicate(p)}
                        />
                      )}
                      {canUpdate && (
                        <IconButton
                          label={`Edit ${p.nama}`}
                          size="sm"
                          className="h-10 w-10 sm:h-8 sm:w-8"
                          icon={<Pencil className="h-4 w-4" />}
                          onClick={() => openEdit(p)}
                        />
                      )}
                      {canDelete && (
                        <IconButton
                          label={`Hapus ${p.nama}`}
                          size="sm"
                          className="h-10 w-10 sm:h-8 sm:w-8"
                          variant="dangerOutline"
                          icon={<Trash2 className="h-4 w-4" />}
                          onClick={() => setDeleting(p)}
                        />
                      )}
                    </Stack>
                  </CardFooter>
                )}
              </Card>
            );
          })}
        </Grid>
      )}

      {/* Modal Buat / Edit Promo */}
      <Modal
        open={formOpen && canUpdate}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit Aturan Promo" : "Buat Aturan Promo"}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" form={FORM_ID} loading={saving}>
              {editing ? "Simpan Perubahan" : "Simpan Promo"}
            </Button>
          </>
        }
      >
        <form id={FORM_ID} onSubmit={handleSave} noValidate>
          <Stack gap="md">
            {formError && <Alert tone="danger">{formError}</Alert>}

            <Alert tone="info" title="Pratinjau">
              {pratinjauRingkas}
            </Alert>

            <Field label="Nama Promo" htmlFor="promo-nama" required>
              <Input
                id="promo-nama"
                value={form.nama}
                onChange={(e) => setField("nama", e.target.value)}
                placeholder="Contoh: Diskon Akhir Pekan"
              />
            </Field>

            <Grid cols={2} gap="sm">
              <Field label="Jenis Promo" htmlFor="promo-jenis">
                <Dropdown
                  id="promo-jenis"
                  value={form.jenis}
                  onChange={(v) => setField("jenis", v as JenisPromo)}
                  options={JENIS_OPTIONS}
                />
              </Field>
              <Field label="Kode Promo (Opsional)" htmlFor="promo-kode">
                <Input
                  id="promo-kode"
                  value={form.kodePromo}
                  onChange={(e) => setField("kodePromo", e.target.value)}
                  placeholder="SEGAR10"
                />
              </Field>
            </Grid>

            {form.jenis === "BELI_X_GRATIS_Y" ? (
              <Grid cols={2} gap="sm">
                <Field label="Beli (Qty)" htmlFor="promo-beli">
                  <Input
                    id="promo-beli"
                    type="number"
                    min={1}
                    value={form.beliQty}
                    onChange={(e) => setField("beliQty", e.target.value)}
                  />
                </Field>
                <Field label="Gratis (Qty)" htmlFor="promo-gratis">
                  <Input
                    id="promo-gratis"
                    type="number"
                    min={1}
                    value={form.gratisQty}
                    onChange={(e) => setField("gratisQty", e.target.value)}
                  />
                </Field>
              </Grid>
            ) : isPersen(form.jenis) ? (
              <Field label="Nilai Diskon (%)" htmlFor="promo-nilai">
                <Input
                  id="promo-nilai"
                  type="number"
                  min={1}
                  max={100}
                  value={form.nilaiDiskon}
                  onChange={(e) => setField("nilaiDiskon", e.target.value)}
                />
              </Field>
            ) : (
              <Field label="Nilai Diskon (Rp)" htmlFor="promo-nilai">
                <RupiahInput
                  id="promo-nilai"
                  value={Number(form.nilaiDiskon) || 0}
                  onValueChange={(v) => setField("nilaiDiskon", String(v))}
                />
              </Field>
            )}

            <Grid cols={2} gap="sm">
              <Field label="Berlaku Untuk" htmlFor="promo-berlaku">
                <Dropdown
                  id="promo-berlaku"
                  value={form.berlakuUntuk}
                  onChange={(v) =>
                    setField("berlakuUntuk", v as PromoFormState["berlakuUntuk"])
                  }
                  options={[
                    { value: "SEMUA", label: "Seluruh transaksi" },
                    { value: "KATEGORI", label: "Kategori tertentu" },
                    { value: "PRODUK", label: "Produk tertentu" },
                  ]}
                />
              </Field>
              {form.berlakuUntuk === "KATEGORI" && (
                <Field label="Pilih Kategori" htmlFor="promo-kategori">
                  <Dropdown
                    id="promo-kategori"
                    placeholder="Pilih kategori"
                    value={form.targetLabel}
                    onChange={(v) => setField("targetLabel", v)}
                    options={INITIAL_KATEGORI.map((k) => ({
                      value: k.nama,
                      label: k.nama,
                    }))}
                  />
                </Field>
              )}
            </Grid>

            <Grid cols={2} gap="sm">
              <Field label="Tanggal Mulai" htmlFor="promo-mulai">
                <Input
                  id="promo-mulai"
                  type="date"
                  value={form.tanggalMulai}
                  onChange={(e) => setField("tanggalMulai", e.target.value)}
                />
              </Field>
              <Field label="Tanggal Selesai" htmlFor="promo-selesai">
                <Input
                  id="promo-selesai"
                  type="date"
                  value={form.tanggalSelesai}
                  onChange={(e) => setField("tanggalSelesai", e.target.value)}
                />
              </Field>
            </Grid>

            <Grid cols={2} gap="sm">
              <Field label="Minimal Belanja (Rp)" htmlFor="promo-minbelanja">
                <RupiahInput
                  id="promo-minbelanja"
                  value={form.minBelanja}
                  onValueChange={(v) => setField("minBelanja", v)}
                />
              </Field>
              <Field label="Prioritas" htmlFor="promo-prioritas">
                <Input
                  id="promo-prioritas"
                  type="number"
                  min={1}
                  value={form.prioritas}
                  onChange={(e) => setField("prioritas", e.target.value)}
                />
              </Field>
            </Grid>

            <Stack gap="sm">
              <Checkbox
                id="promo-member"
                label="Khusus Member"
                checked={form.khususMember}
                onChange={(e) => setField("khususMember", e.target.checked)}
              />
              <Checkbox
                id="promo-gabung"
                label="Bisa digabung promo lain"
                checked={form.bisaDigabung}
                onChange={(e) => setField("bisaDigabung", e.target.checked)}
              />
            </Stack>
          </Stack>
        </form>
      </Modal>

      {/* Konfirmasi Hapus */}
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleConfirmDelete}
        title="Hapus Promo"
        description={`Yakin ingin menghapus promo "${deleting?.nama ?? ""}"?`}
        confirmLabel="Hapus"
        tone="danger"
        loading={deleteLoading}
      />
    </Stack>
  );
}