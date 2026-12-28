import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Pencil, Plus, Scale, Search, Trash2 } from "lucide-react";
import { produkApi } from "@/features/produk/api";
import {
  PRODUK_BERUBAH_EVENT,
  ambilMasterProduk,
  beritahuProdukBerubah,
  ratakanMasterAktif,
} from "@/features/produk/service";
import { daftarSatuanJual } from "@/features/produk/utils";
import { subscribeProduk } from "@/lib/realtime";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Empty,
  Field,
  Grid,
  IconButton,
  Input,
  Modal,
  PageHeader,
  RupiahInput,
  Stack,
} from "@/components/ui";
import { Dropdown } from "@/components/ui/Dropdown";
import {
  INITIAL_SATUAN,
  type KonversiSatuanItem,
  type ProdukItem,
  type SatuanItem,
} from "@/features/produk/types/produk-menu.types";
import { formatRupiah } from "@/lib/format";
import { useToast } from "@/hooks/useToast";

const SATUAN_FORM_ID = "satuan-form";
const SATUAN_STORAGE_KEY = "kasirku_satuan_list";

function loadSatuanList(): SatuanItem[] {
  try {
    const raw = localStorage.getItem(SATUAN_STORAGE_KEY);
    if (!raw) return INITIAL_SATUAN;
    const parsed = JSON.parse(raw) as SatuanItem[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_SATUAN;
  } catch {
    return INITIAL_SATUAN;
  }
}

function saveSatuanList(list: SatuanItem[]) {
  try {
    localStorage.setItem(SATUAN_STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event("kasirku:satuan-berubah"));
  } catch {
    // Abaikan bila localStorage penuh atau tidak tersedia
  }
}

export function SatuanKonversiPage() {
  const toast = useToast();

  // Bagian A: Daftar Satuan (disimpan di localStorage agar tidak hilang saat refresh)
  const [satuanList, setSatuanList] = useState<SatuanItem[]>(loadSatuanList);
  const [satuanSearch, setSatuanSearch] = useState("");
  const [satuanModalOpen, setSatuanModalOpen] = useState(false);
  const [editingSatuan, setEditingSatuan] = useState<SatuanItem | null>(null);
  const [satuanNama, setSatuanNama] = useState("");
  const [satuanSingkatan, setSatuanSingkatan] = useState("");
  const [deletingSatuan, setDeletingSatuan] = useState<SatuanItem | null>(null);

  // Bagian B: Konversi Satuan per Produk (sumber: ProdukSatuan di database)
  const [produkList, setProdukList] = useState<ProdukItem[]>([]);
  const [selectedProdukId, setSelectedProdukId] = useState("");
  const [editingKonversiId, setEditingKonversiId] = useState<string | null>(null);
  const [konvSatuanId, setKonvSatuanId] = useState(() => {
    const list = loadSatuanList();
    return list[2]?.id ?? list[0]?.id ?? "";
  });
  const [konvNilai, setKonvNilai] = useState("40");
  const [konvHarga, setKonvHarga] = useState(0);
  const [konvBarcode, setKonvBarcode] = useState("");
  const [menyimpanKonversi, setMenyimpanKonversi] = useState(false);

  const updateSatuanList = useCallback((updater: (prev: SatuanItem[]) => SatuanItem[]) => {
    setSatuanList((prev) => {
      const next = updater(prev);
      saveSatuanList(next);
      return next;
    });
  }, []);

  const reloadProduk = useCallback(async () => {
    try {
      const master = await ambilMasterProduk("aktif");
      const mapped: ProdukItem[] = ratakanMasterAktif(master);
      setProdukList(mapped);
      setSelectedProdukId((prev) =>
        prev && mapped.some((p) => p.id === prev) ? prev : mapped[0]?.id ?? ""
      );
    } catch {
      // biarkan data sebelumnya tetap tampil bila jaringan gagal
    }
  }, []);

  useEffect(() => {
    void reloadProduk();
    const onLocal = () => void reloadProduk();
    window.addEventListener(PRODUK_BERUBAH_EVENT, onLocal);
    const unsubscribe = subscribeProduk(() => void reloadProduk());
    return () => {
      window.removeEventListener(PRODUK_BERUBAH_EVENT, onLocal);
      unsubscribe?.();
    };
  }, [reloadProduk]);

  const selectedProduk = useMemo(
    () => produkList.find((p) => p.id === selectedProdukId),
    [produkList, selectedProdukId]
  );

  const filteredSatuan = useMemo(() => {
    const q = satuanSearch.trim().toLowerCase();
    if (!q) return satuanList;
    return satuanList.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) || s.singkatan.toLowerCase().includes(q)
    );
  }, [satuanList, satuanSearch]);

  const produkKonversi = useMemo<KonversiSatuanItem[]>(() => {
    if (!selectedProduk) return [];
    return daftarSatuanJual(selectedProduk)
      .filter((u) => !u.isDasar)
      .map((u) => ({
        id: u.id,
        produkId: selectedProduk.id,
        satuanId:
          satuanList.find(
            (x) => x.nama.toLowerCase() === u.nama.toLowerCase()
          )?.id ?? "",
        satuanNama: u.nama,
        satuanSingkatan: u.nama,
        nilaiKonversi: u.faktorKonversi,
        hargaJual: u.hargaJual,
        barcode: u.barcode ?? undefined,
      }));
  }, [selectedProduk, satuanList]);

  const payloadSatuan = (p: ProdukItem) => {
    const rows = (p.satuanJual ?? []).length
      ? p.satuanJual!
      : [daftarSatuanJual(p)[0]];
    return rows.map((u, index) => ({
      ...(u.id ? { id: u.id } : {}),
      nama: u.nama,
      faktorKonversi: u.faktorKonversi,
      hargaJual: u.hargaJual,
      barcode: u.barcode ?? null,
      isDasar: u.isDasar,
      aktif: u.aktif ?? true,
      urutan: u.urutan ?? index,
    }));
  };

  const openCreateSatuan = () => {
    setEditingSatuan(null);
    setSatuanNama("");
    setSatuanSingkatan("");
    setSatuanModalOpen(true);
  };

  const openEditSatuan = (s: SatuanItem) => {
    setEditingSatuan(s);
    setSatuanNama(s.nama);
    setSatuanSingkatan(s.singkatan);
    setSatuanModalOpen(true);
  };

  const handleSaveSatuan = (e: React.FormEvent) => {
    e.preventDefault();
    const nama = satuanNama.trim();
    const singkatan = satuanSingkatan.trim();
    if (!nama || !singkatan) {
      toast.error("Nama satuan dan singkatan wajib diisi.");
      return;
    }
    const duplikat = satuanList.some(
      (s) =>
        s.id !== editingSatuan?.id &&
        (s.nama.toLowerCase() === nama.toLowerCase() ||
          s.singkatan.toLowerCase() === singkatan.toLowerCase())
    );
    if (duplikat) {
      toast.error("Nama atau singkatan satuan sudah ada.");
      return;
    }
    if (editingSatuan) {
      updateSatuanList((prev) =>
        prev.map((s) => (s.id === editingSatuan.id ? { ...s, nama, singkatan } : s))
      );
      toast.success("Satuan berhasil diperbarui.");
    } else {
      const baru: SatuanItem = { id: `sat-${Date.now()}`, nama, singkatan };
      updateSatuanList((prev) => [...prev, baru]);
      setKonvSatuanId((prev) => prev || baru.id);
      toast.success("Satuan baru ditambahkan.");
    }
    setSatuanModalOpen(false);
  };

  const handleDeleteSatuan = () => {
    if (!deletingSatuan) return;
    const nama = deletingSatuan.nama.toLowerCase();
    const singkatan = deletingSatuan.singkatan.toLowerCase();
    const dipakaiProduk = produkList.some(
      (p) =>
        p.satuan.toLowerCase() === nama ||
        p.satuan.toLowerCase() === singkatan ||
        (p.satuanJual ?? []).some(
          (u) => u.nama.toLowerCase() === nama || u.nama.toLowerCase() === singkatan
        )
    );
    if (dipakaiProduk) {
      toast.error(
        `Satuan "${deletingSatuan.nama}" sedang digunakan oleh produk dan tidak dapat dihapus.`
      );
      setDeletingSatuan(null);
      return;
    }
    updateSatuanList((prev) => prev.filter((s) => s.id !== deletingSatuan.id));
    setKonvSatuanId((prev) => {
      if (prev !== deletingSatuan.id) return prev;
      const sisa = satuanList.find((s) => s.id !== deletingSatuan.id);
      return sisa?.id ?? "";
    });
    toast.success(`Satuan "${deletingSatuan.nama}" dihapus.`);
    setDeletingSatuan(null);
  };

  const resetKonversiForm = () => {
    setEditingKonversiId(null);
    setKonvNilai("40");
    setKonvHarga(0);
    setKonvBarcode("");
  };

  const startEditKonversi = (k: KonversiSatuanItem) => {
    setEditingKonversiId(k.id);
    const match = satuanList.find(
      (s) => s.nama.toLowerCase() === k.satuanNama.toLowerCase()
    );
    if (match) setKonvSatuanId(match.id);
    setKonvNilai(String(k.nilaiKonversi));
    setKonvHarga(k.hargaJual);
    setKonvBarcode(k.barcode ?? "");
  };

  const handleAddKonversi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduk || menyimpanKonversi) return;
    const nilai = Number(konvNilai);
    const harga = konvHarga;
    if (!Number.isFinite(nilai) || nilai <= 0 || !Number.isInteger(nilai)) {
      toast.error("Nilai konversi harus bilangan bulat positif (> 0).");
      return;
    }
    if (!Number.isFinite(harga) || harga <= 0) {
      toast.error("Harga jual satuan turunan harus lebih dari Rp 0.");
      return;
    }

    const sat = satuanList.find((s) => s.id === konvSatuanId);
    if (!sat) {
      toast.error("Pilih satuan turunan terlebih dahulu.");
      return;
    }
    const namaBaru = sat.nama;
    const baseNama =
      daftarSatuanJual(selectedProduk).find((u) => u.isDasar)?.nama ??
      selectedProduk.satuan;
    if (namaBaru.toLowerCase() === baseNama.toLowerCase()) {
      toast.error("Satuan turunan tidak boleh sama dengan satuan dasar produk.");
      return;
    }
    if (
      produkKonversi.some(
        (k) =>
          k.id !== editingKonversiId &&
          k.satuanNama.toLowerCase() === namaBaru.toLowerCase()
      )
    ) {
      toast.error("Satuan ini sudah ada pada daftar konversi produk tersebut.");
      return;
    }

    const existing = payloadSatuan(selectedProduk);
    const nextSatuanJual = editingKonversiId
      ? existing.map((u) =>
          u.id === editingKonversiId
            ? {
                ...u,
                nama: namaBaru,
                faktorKonversi: Math.round(nilai),
                hargaJual: Math.round(harga),
                barcode: konvBarcode.trim() || null,
              }
            : u
        )
      : [
          ...existing,
          {
            nama: namaBaru,
            faktorKonversi: Math.round(nilai),
            hargaJual: Math.round(harga),
            barcode: konvBarcode.trim() || null,
            isDasar: false,
            aktif: true,
            urutan: Math.max(0, ...existing.map((u) => u.urutan)) + 1,
          },
        ];

    setMenyimpanKonversi(true);
    try {
      await produkApi.update(selectedProduk.id, { satuanJual: nextSatuanJual });
      beritahuProdukBerubah();
      await reloadProduk();
      resetKonversiForm();
      toast.success(
        editingKonversiId
          ? "Konversi satuan berhasil diperbarui."
          : "Konversi satuan ditambahkan."
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan konversi satuan."
      );
    } finally {
      setMenyimpanKonversi(false);
    }
  };

  const handleDeleteKonversi = async (k: KonversiSatuanItem) => {
    if (!selectedProduk || menyimpanKonversi) return;
    const next = payloadSatuan(selectedProduk).filter((u) => u.id !== k.id);
    setMenyimpanKonversi(true);
    try {
      await produkApi.update(selectedProduk.id, { satuanJual: next });
      beritahuProdukBerubah();
      await reloadProduk();
      toast.success("Konversi satuan dihapus.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus konversi satuan.");
    } finally {
      setMenyimpanKonversi(false);
    }
  };

  const isDasarLabel = selectedProduk?.satuan ?? "Pcs";

  return (
    <Stack gap="lg">
      <PageHeader
        title="Satuan & Konversi"
        description="Kelola daftar satuan barang dan aturan konversi grosir per produk."
        actions={
          <Button icon={<Plus className="h-4 w-4" />} iconAnim="rot" onClick={openCreateSatuan}>
            Tambah Satuan
          </Button>
        }
      />

      {/* Bagian A: Daftar Satuan */}
      <Card>
        <CardHeader className="flex-col items-stretch sm:flex-row sm:items-center">
          <CardTitle className="text-base">
            Bagian A · Daftar Satuan ({satuanList.length})
          </CardTitle>
          <div className="w-full sm:max-w-64">
            <Input
              value={satuanSearch}
              onChange={(e) => setSatuanSearch(e.target.value)}
              placeholder="Cari satuan..."
              aria-label="Cari satuan"
              leadingIcon={<Search className="h-4 w-4" />}
            />
          </div>
        </CardHeader>
        <CardContent>
          {filteredSatuan.length === 0 ? (
            <Empty title="Satuan tidak ditemukan." />
          ) : (
            <Grid cols={4} gap="sm">
              {filteredSatuan.map((s) => (
                <Card key={s.id}>
                  <Stack
                    direction="row"
                    justify="between"
                    align="center"
                    className="px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-app-text">{s.nama}</p>
                      <p className="text-xs text-app-muted">Singkatan: {s.singkatan}</p>
                    </div>
                    <Stack direction="row" gap="xs" align="center">
                      <IconButton
                        label={`Edit ${s.nama}`}
                        size="sm"
                        className="h-10 w-10 sm:h-8 sm:w-8"
                        icon={<Pencil className="h-3.5 w-3.5" />}
                        onClick={() => openEditSatuan(s)}
                      />
                      <IconButton
                        label={`Hapus ${s.nama}`}
                        size="sm"
                        className="h-10 w-10 sm:h-8 sm:w-8"
                        variant="dangerOutline"
                        icon={<Trash2 className="h-3.5 w-3.5" />}
                        onClick={() => setDeletingSatuan(s)}
                      />
                    </Stack>
                  </Stack>
                </Card>
              ))}
            </Grid>
          )}
        </CardContent>
      </Card>

      {/* Bagian B: Konversi Satuan per Produk */}
      <Card>
        <CardHeader className="flex-col items-stretch sm:flex-row sm:items-center">
          <Stack direction="row" gap="sm" align="center">
            <Scale className="h-4 w-4 text-app-muted" />
            <CardTitle className="text-base">Bagian B · Konversi Satuan per Produk</CardTitle>
          </Stack>
          <div className="w-full sm:max-w-72">
            <Dropdown
              aria-label="Pilih produk"
              value={selectedProdukId}
              onChange={(id) => {
                setSelectedProdukId(id);
                resetKonversiForm();
              }}
              placeholder="Pilih produk"
              searchable
              searchPlaceholder="Cari produk..."
              options={produkList.map((p) => ({
                value: p.id,
                label: `${p.nama} (Dasar: ${p.satuan})`,
              }))}
            />
          </div>
        </CardHeader>

        <CardContent>
          <Stack gap="lg">
            {/* Form Tambah Konversi */}
            <form onSubmit={handleAddKonversi}>
              <Grid cols={1} gap="sm" className="sm:grid-cols-2 lg:grid-cols-5">
                <Field label="Satuan Turunan" htmlFor="konv-satuan">
                  <Dropdown
                    id="konv-satuan"
                    value={konvSatuanId}
                    onChange={setKonvSatuanId}
                    options={satuanList.map((s) => ({
                      value: s.id,
                      label: `${s.nama} (${s.singkatan})`,
                    }))}
                  />
                </Field>
                <Field label={`Isi (${isDasarLabel})`} htmlFor="konv-nilai">
                  <Input
                    id="konv-nilai"
                    type="number"
                    min={1}
                    value={konvNilai}
                    onChange={(e) => setKonvNilai(e.target.value)}
                  />
                </Field>
                <Field label="Harga Jual (Rp)" htmlFor="konv-harga">
                  <RupiahInput
                    id="konv-harga"
                    value={konvHarga}
                    onValueChange={setKonvHarga}
                    placeholder="120.000"
                  />
                </Field>
                <Field label="Barcode (Opsional)" htmlFor="konv-barcode">
                  <Input
                    id="konv-barcode"
                    value={konvBarcode}
                    onChange={(e) => setKonvBarcode(e.target.value)}
                    placeholder="899..."
                  />
                </Field>
                <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-1">
                  {editingKonversiId && (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={menyimpanKonversi}
                      onClick={resetKonversiForm}
                    >
                      Batal
                    </Button>
                  )}
                  <Button type="submit" fullWidth loading={menyimpanKonversi}>
                    {editingKonversiId ? "Simpan" : "Tambah Konversi"}
                  </Button>
                </div>
              </Grid>
            </form>

            {/* Daftar Konversi Aktif */}
            {produkKonversi.length === 0 ? (
              <Empty title="Belum ada satuan turunan untuk produk ini." />
            ) : (
              <Stack gap="sm">
                {produkKonversi.map((k) => {
                  const perUnit = Math.round(k.hargaJual / k.nilaiKonversi);
                  return (
                    <Card key={k.id}>
                      <Stack
                        direction="row"
                        justify="between"
                        align="center"
                        wrap
                        className="gap-2 p-3 max-sm:flex-col max-sm:items-stretch"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <Stack
                            direction="row"
                            wrap
                            gap="xs"
                            align="center"
                            className="text-sm font-medium text-app-text"
                          >
                            <span>1 {k.satuanSingkatan}</span>
                            <span>=</span>
                            <span>
                              {k.nilaiKonversi} {isDasarLabel}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 text-app-muted" />
                            <span className="font-semibold text-app-primary">
                              {formatRupiah(k.hargaJual)}
                            </span>
                            <span className="text-xs font-normal text-app-muted">
                              ({formatRupiah(perUnit)}/{selectedProduk?.satuan ?? "pcs"})
                            </span>
                          </Stack>
                          {k.barcode && (
                            <p className="font-mono-label text-xs text-app-muted">
                              Barcode: {k.barcode}
                            </p>
                          )}
                        </div>
                        <Stack direction="row" gap="xs" align="center" className="max-sm:w-full">
                          <Button
                            size="sm"
                            variant="outline"
                            icon={<Pencil className="h-4 w-4" />}
                            className="max-sm:flex-1"
                            disabled={menyimpanKonversi}
                            onClick={() => startEditKonversi(k)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="dangerOutline"
                            icon={<Trash2 className="h-4 w-4" />}
                            className="max-sm:flex-1"
                            disabled={menyimpanKonversi}
                            onClick={() => handleDeleteKonversi(k)}
                          >
                            Hapus
                          </Button>
                        </Stack>
                      </Stack>
                    </Card>
                  );
                })}
              </Stack>
            )}
          </Stack>
        </CardContent>
      </Card>

      {/* Modal Tambah/Edit Satuan */}
      <Modal
        open={satuanModalOpen}
        onClose={() => setSatuanModalOpen(false)}
        title={editingSatuan ? "Edit Satuan" : "Tambah Satuan"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSatuanModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form={SATUAN_FORM_ID}>
              Simpan
            </Button>
          </>
        }
      >
        <form id={SATUAN_FORM_ID} onSubmit={handleSaveSatuan} noValidate>
          <Stack gap="md">
            <Field label="Nama Satuan" htmlFor="satuan-nama" required>
              <Input
                id="satuan-nama"
                value={satuanNama}
                onChange={(e) => setSatuanNama(e.target.value)}
                placeholder="Contoh: Karton"
              />
            </Field>
            <Field label="Singkatan" htmlFor="satuan-singkatan" required>
              <Input
                id="satuan-singkatan"
                value={satuanSingkatan}
                onChange={(e) => setSatuanSingkatan(e.target.value)}
                placeholder="Contoh: Krt"
              />
            </Field>
          </Stack>
        </form>
      </Modal>

      {/* Konfirmasi Hapus Satuan */}
      <ConfirmDialog
        open={Boolean(deletingSatuan)}
        onClose={() => setDeletingSatuan(null)}
        onConfirm={handleDeleteSatuan}
        title="Hapus Satuan"
        description={`Yakin ingin menghapus satuan "${deletingSatuan?.nama ?? ""}"?`}
        confirmLabel="Hapus"
        tone="danger"
      />
    </Stack>
  );
}