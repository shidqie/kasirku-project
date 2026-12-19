import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { GripVertical, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { produkApi } from "@/features/produk/api";
import { toProdukItem } from "@/features/produk/utils";
import {
  Button, Input, Select, Badge, Modal, PageHeader, Field,
  Checkbox, IconButton, Empty, ListRow,
} from "@/components/ui";
import {
  INITIAL_KATEGORI,
  type KategoriItem,
  type ProdukItem,
} from "@/features/produk/types/produk-menu.types";
import { formatRupiah } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import { useAuthStore } from "@/stores/auth.store";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";

const WARNA_OPSI = [
  "#3B82F6",
  "#16A34A",
  "#D97706",
  "#8B5CF6",
  "#EC4899",
  "#DC2626",
];

export const KATEGORI_STORAGE_KEY = "kasirku_kategori_list";

export function KategoriProdukPage() {
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canCreate = hasPermission(user, PERMISSIONS.kategoriCreate);
  const canUpdate = hasPermission(user, PERMISSIONS.kategoriUpdate);
  const canDelete = hasPermission(user, PERMISSIONS.kategoriDelete);
  const [kategoriList, setKategoriList] = useState<KategoriItem[]>(() => {
    try {
      const raw = localStorage.getItem(KATEGORI_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as KategoriItem[]) : INITIAL_KATEGORI;
    } catch {
      return INITIAL_KATEGORI;
    }
  });
  const [produkList, setProdukList] = useState<ProdukItem[]>([]);
  const [produkReady, setProdukReady] = useState(false);
  const [produkError, setProdukError] = useState(false);
  const [deletingBusy, setDeletingBusy] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(KATEGORI_STORAGE_KEY, JSON.stringify(kategoriList));
    } catch {
      // ignore storage error
    }
  }, [kategoriList]);

  useEffect(() => {
    produkApi
      .list()
      .then((res) => {
        if (!Array.isArray(res)) throw new Error("Format daftar produk tidak sesuai.");
        setProdukList(res.map(toProdukItem));
        setProdukReady(true);
      })
      .catch(() => setProdukError(true));
  }, []);
  const [search, setSearch] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // Modal CRUD
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<KategoriItem | null>(null);
  const [nama, setNama] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [warna, setWarna] = useState(WARNA_OPSI[0]);
  const [aktif, setAktif] = useState(true);

  // Modal Hapus & Pindah Produk
  const [deleting, setDeleting] = useState<KategoriItem | null>(null);
  const [targetMoveId, setTargetMoveId] = useState("");

  // Modal Lihat Produk dalam Kategori
  const [viewingKategori, setViewingKategori] = useState<KategoriItem | null>(null);

  const countByKategori = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of produkList) {
      const key = p.kategori.toLowerCase();
      map[key] = (map[key] ?? 0) + 1;
    }
    return map;
  }, [produkList]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return kategoriList
      .filter((k) => !q || k.nama.toLowerCase().includes(q))
      .sort((a, b) => a.urutan - b.urutan);
  }, [kategoriList, search]);

  const openCreate = () => {
    setEditing(null);
    setNama("");
    setDeskripsi("");
    setWarna(WARNA_OPSI[0]);
    setAktif(true);
    setModalOpen(true);
  };

  const openEdit = (k: KategoriItem) => {
    setEditing(k);
    setNama(k.nama);
    setDeskripsi(k.deskripsi);
    setWarna(k.warna);
    setAktif(k.aktif);
    setModalOpen(true);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) {
      toast.error("Nama kategori wajib diisi.");
      return;
    }
    if (editing) {
      setKategoriList((prev) =>
        prev.map((k) =>
          k.id === editing.id
            ? { ...k, nama: nama.trim(), deskripsi: deskripsi.trim(), warna, aktif }
            : k
        )
      );
      toast.success("Kategori berhasil diperbarui.");
    } else {
      setKategoriList((prev) => [
        ...prev,
        {
          id: `kat-${Date.now()}`,
          nama: nama.trim(),
          deskripsi: deskripsi.trim(),
          warna,
          ikon: "Package",
          urutan: prev.length + 1,
          aktif,
          parentId: null,
        },
      ]);
      toast.success("Kategori baru ditambahkan.");
    }
    setModalOpen(false);
  };

  const openDelete = (k: KategoriItem) => {
    const other = kategoriList.find((x) => x.id !== k.id && x.aktif);
    setTargetMoveId(other?.id ?? "");
    setDeleting(k);
  };

  const handleDelete = async () => {
    if (!deleting || !produkReady || deletingBusy) return;
    const jumlahProduk = countByKategori[deleting.nama.toLowerCase()] ?? 0;
    if (jumlahProduk > 0) {
      if (!targetMoveId) {
        toast.error("Pilih kategori tujuan untuk memindahkan produk.");
        return;
      }
      const targetKat = kategoriList.find((k) => k.id === targetMoveId);
      if (!targetKat || targetKat.id === deleting.id || !targetKat.aktif) {
        toast.error("Pilih kategori tujuan yang aktif.");
        return;
      }
      const targetNama = targetKat.nama;
      const affected = produkList.filter(
        (p) => p.kategori.toLowerCase() === deleting.nama.toLowerCase()
      );
      setDeletingBusy(true);
      const results = await Promise.allSettled(
        affected.map((p) => produkApi.update(p.id, { kategori: targetNama }))
      );
      setDeletingBusy(false);
      const movedIds = new Set(
        affected.filter((_, index) => results[index].status === "fulfilled").map((p) => p.id)
      );
      setProdukList((prev) =>
        prev.map((p) => movedIds.has(p.id)
          ? { ...p, kategoriId: targetMoveId, kategori: targetNama }
          : p)
      );
      if (movedIds.size !== affected.length) {
        toast.error("Sebagian produk gagal dipindahkan. Kategori belum dihapus.");
        return;
      }
    }
    setKategoriList((prev) => prev.filter((k) => k.id !== deleting.id));
    toast.success(`Kategori "${deleting.nama}" dihapus.`);
    setDeleting(null);
  };

  const handleDrop = (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const sorted = [...kategoriList].sort((a, b) => a.urutan - b.urutan);
    const fromIdx = sorted.findIndex((k) => k.id === draggedId);
    const toIdx = sorted.findIndex((k) => k.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = sorted.splice(fromIdx, 1);
    sorted.splice(toIdx, 0, moved);
    setKategoriList(sorted.map((k, idx) => ({ ...k, urutan: idx + 1 })));
    setDraggedId(null);
    toast.success("Urutan kategori diperbarui.");
  };

  const produkInViewing = useMemo(() => {
    if (!viewingKategori) return [];
    return produkList.filter(
      (p) => p.kategori.toLowerCase() === viewingKategori.nama.toLowerCase()
    );
  }, [produkList, viewingKategori]);


  return (
    <div className="space-y-5">
      <PageHeader
        title="Kategori Produk"
        description="Atur kategori dan urutan tampilannya di Kasir."
        actions={
          canCreate ? (
            <Button icon={<Plus className="h-4 w-4" />} responsive={false} onClick={openCreate}>
              Tambah Kategori
            </Button>
          ) : undefined
        }
      />

      {produkError && (
        <p role="alert" className="text-sm text-danger">
          Daftar produk gagal dimuat. Muat ulang halaman sebelum menghapus kategori.
        </p>
      )}
      <div className="max-w-md">
        <Input
          aria-label="Cari kategori"
          leadingIcon={<Search className="h-4 w-4" />}
          placeholder="Cari kategori..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <Empty
          title={search.trim() ? "Kategori tidak ditemukan" : "Belum ada kategori"}
          description={search.trim() ? "Coba kata pencarian lain." : "Tambahkan kategori untuk mengelompokkan produk."}
        />
      ) : (
        <div className="divide-y divide-app-border rounded-xl border border-app-border bg-app-surface">
          {filtered.map((k) => (
            <div
              key={k.id}
              draggable={canUpdate}
              onDragStart={() => canUpdate && setDraggedId(k.id)}
              onDragEnd={() => setDraggedId(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(k.id)}
              className="flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-app-muted" aria-hidden />
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: k.warna }} />
                <button type="button" onClick={() => setViewingKategori(k)} className="min-w-0 text-left">
                  <span className="block font-medium text-app-text hover:underline">{k.nama}</span>
                  <span className="block text-xs text-app-muted">{k.deskripsi || "Tidak ada deskripsi"}</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-app-muted">{countByKategori[k.nama.toLowerCase()] ?? 0} produk</span>
                <Badge tone={k.aktif ? "success" : "neutral"}>{k.aktif ? "Aktif" : "Nonaktif"}</Badge>
                {canUpdate && (
                  <IconButton size="sm" label={`Edit ${k.nama}`} icon={<Pencil className="h-4 w-4" />} onClick={() => openEdit(k)} />
                )}
                {canDelete && (
                  <IconButton size="sm" label={`Hapus ${k.nama}`} icon={<Trash2 className="h-4 w-4" />} onClick={() => openDelete(k)} />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen && (editing ? canUpdate : canCreate)}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Kategori" : "Tambah Kategori"}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit" form="kategori-form">Simpan</Button>
          </>
        }
      >
        <form id="kategori-form" onSubmit={handleSave} className="space-y-4">
          <Field label="Nama kategori" htmlFor="kategori-nama" required>
            <Input id="kategori-nama" value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Contoh Minuman Dingin" required />
          </Field>
          <Field label="Deskripsi" htmlFor="kategori-deskripsi">
            <Input id="kategori-deskripsi" value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} placeholder="Keterangan singkat kategori" />
          </Field>
          <div className="space-y-2">
            <p className="text-sm font-medium text-app-text">Warna label</p>
            <div className="flex flex-wrap gap-2">
              {WARNA_OPSI.map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-label={`Pilih warna ${w}`}
                  aria-pressed={warna === w}
                  onClick={() => setWarna(w)}
                  className={`h-8 w-8 rounded-full border-2 ${warna === w ? "border-app-text" : "border-transparent"}`}
                  style={{ backgroundColor: w }}
                />
              ))}
            </div>
          </div>
          <Checkbox label="Kategori aktif" checked={aktif} onChange={(e) => setAktif(e.target.checked)} />
        </form>
      </Modal>

      <Modal
        open={Boolean(deleting) && canDelete}
        onClose={() => { if (!deletingBusy) setDeleting(null); }}
        title="Hapus Kategori"
        size="sm"
        footer={
          <>
            <Button variant="outline" disabled={deletingBusy} onClick={() => setDeleting(null)}>Batal</Button>
            <Button variant="danger" disabled={!produkReady} loading={deletingBusy} onClick={handleDelete}>Hapus</Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-app-text">Yakin ingin menghapus kategori <strong>{deleting?.nama}</strong>?</p>
          {(countByKategori[deleting?.nama.toLowerCase() ?? ""] ?? 0) > 0 && (
            <Field
              label="Kategori tujuan"
              htmlFor="kategori-tujuan"
              hint="Pindahkan produk ke kategori lain sebelum menghapus kategori ini."
            >
              <Select
                id="kategori-tujuan"
                value={targetMoveId}
                onChange={(e) => setTargetMoveId(e.target.value)}
                options={[
                  { value: "", label: "Pilih kategori tujuan" },
                  ...kategoriList.filter((k) => k.id !== deleting?.id && k.aktif)
                    .map((k) => ({ value: k.id, label: k.nama })),
                ]}
              />
            </Field>
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(viewingKategori)}
        onClose={() => setViewingKategori(null)}
        title={`Produk di ${viewingKategori?.nama ?? ""}`}
      >
        {produkInViewing.length === 0 ? (
          <Empty title="Belum ada produk" description="Kategori ini belum memiliki produk." />
        ) : (
          <div className="space-y-1">
            {produkInViewing.map((p) => (
              <ListRow
                key={p.id}
                title={p.nama}
                description={p.sku}
                trailing={<span className="text-sm font-semibold tabular-nums text-app-text">{formatRupiah(p.hargaJual)}</span>}
              />
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
