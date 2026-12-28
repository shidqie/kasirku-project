import { useCallback, useEffect, useMemo, useState } from "react";
import { produkApi, type ApiProduk } from "@/features/produk/api";
import type {
  ProdukDrawerMode,
  ProdukSubmitPayload,
  VarianSubmitPayload,
} from "@/features/produk/components/ProdukDrawer";
import {
  CATATAN_CONTOH,
  MODE_CONTOH_VARIAN,
  SEED_CONTOH,
  buatIndukContoh,
  sedangContoh,
  ubahProdukContoh,
  ubahStatusContoh,
  ubahVarianContoh,
} from "@/features/produk/lib/produk-contoh";
import { mapGroup } from "@/features/produk/lib/produk-mapper";
import {
  PRODUK_BERUBAH_EVENT,
  ambilMasterProduk,
  beritahuProdukBerubah,
} from "@/features/produk/service";
import { subscribeProduk } from "@/lib/realtime";
import type {
  ProdukGroup,
  ProdukRow,
  StatusFilter,
} from "@/features/produk/types/produk-row.types";
import { useToast } from "@/hooks/useToast";

/** Hasil operasi simpan. Halaman yang memutuskan menutup drawer / menampilkan error. */
export type CrudResult =
  | { ok: true; /** id induk yang sebaiknya dibuka (expand) */ expandId?: string }
  | { ok: false; message: string };

type SimpanProdukContext = {
  mode: ProdukDrawerMode;
  selected: ProdukRow | null;
};

const errMsg = (err: unknown, fallback: string) =>
  err instanceof Error ? err.message : fallback;

/**
 * Semua akses data produk: baca, buat, ubah, varian, nonaktifkan, aktifkan,
 * termasuk jalur mode contoh. Tidak ada state UI (drawer, modal, expand) di sini.
 */
export function useProdukCrud(statusFilter: StatusFilter) {
  const toast = useToast();

  const [serverGroups, setServerGroups] = useState<ProdukGroup[]>([]);
  const [contoh, setContoh] = useState<ApiProduk[]>(MODE_CONTOH_VARIAN ? SEED_CONTOH : []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  /* ----- READ ----- */

  const reload = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const master = await ambilMasterProduk(statusFilter);
        setServerGroups(master);
      } catch (e) {
        setError(errMsg(e, "Gagal memuat produk"));
      } finally {
        setLoading(false);
      }
    },
    [statusFilter]
  );

  useEffect(() => {
    reload();
  }, [reload]);

  // Sinkronkan daftar saat produk berubah dari halaman/tab/perangkat lain.
  useEffect(() => {
    const onLocal = () => reload(true);
    window.addEventListener(PRODUK_BERUBAH_EVENT, onLocal);
    const unsubscribe = subscribeProduk(() => reload(true));
    return () => {
      window.removeEventListener(PRODUK_BERUBAH_EVENT, onLocal);
      unsubscribe?.();
    };
  }, [reload]);

  const groups = useMemo<ProdukGroup[]>(
    () => [...contoh.map(mapGroup), ...serverGroups],
    [contoh, serverGroups]
  );

  /* ----- CREATE / UPDATE produk ----- */

  const simpanProduk = useCallback(
    async (payload: ProdukSubmitPayload, { mode, selected }: SimpanProdukContext): Promise<CrudResult> => {
      setSaving(true);
      try {
        // Jalur contoh: buat induk berisi varian
        if (MODE_CONTOH_VARIAN && mode === "create" && payload.varian?.length) {
          const induk = buatIndukContoh(payload, contoh.length);
          setContoh((prev) => [induk, ...prev]);
          toast.success("Produk berhasil disimpan." + CATATAN_CONTOH);
          return { ok: true, expandId: induk.id };
        }

        // Jalur contoh: edit induk/varian contoh
        if (mode === "edit" && selected && sedangContoh(selected.id)) {
          setContoh((prev) => ubahProdukContoh(prev, selected.id, payload));
          toast.success("Produk berhasil disimpan." + CATATAN_CONTOH);
          return { ok: true };
        }

        if (mode === "edit" && selected) {
          // Induk tidak punya harga/stok sendiri: kirim data pengelompokan saja
          const body = selected.varianCount
            ? {
                nama: payload.nama,
                merek: payload.merek,
                kategori: payload.kategori,
                foto: payload.foto,
              }
            : {
                nama: payload.nama,
                merek: payload.merek,
                barcode: payload.barcode,
                kategori: payload.kategori,
                satuan: payload.satuan,
                hargaBeli: payload.hargaBeli,
                hargaJual: payload.hargaJual,
                stokMin: payload.stokMin,
                satuanJual: payload.satuanJual,
              };
          await produkApi.update(selected.id, body);
          toast.success("Perubahan produk berhasil disimpan.");
        } else {
          // Produk induk: payload membawa array `varian`; SKU dibuat backend
          await produkApi.create(payload as unknown as Record<string, unknown>);
          toast.success(
            payload.varian?.length
              ? "Produk dan varian berhasil ditambahkan."
              : "Produk berhasil ditambahkan."
          );
        }
        beritahuProdukBerubah();
        await reload(true);
        return { ok: true };
      } catch (err) {
        return { ok: false, message: errMsg(err, "Produk gagal disimpan. Silakan coba kembali.") };
      } finally {
        setSaving(false);
      }
    },
    [contoh.length, reload, toast]
  );

  /* ----- CREATE / UPDATE varian ----- */

  const simpanVarian = useCallback(
    async (indukId: string, payload: VarianSubmitPayload): Promise<CrudResult> => {
      setSaving(true);
      try {
        if (sedangContoh(indukId)) {
          setContoh((prev) => ubahVarianContoh(prev, indukId, payload));
          toast.success("Varian berhasil disimpan." + CATATAN_CONTOH);
          return { ok: true, expandId: indukId };
        }
        // Ubah varian yang ada (PATCH /produk/:id), lalu tambah varian baru
        for (const v of payload.ubah) {
          await produkApi.update(v.id, {
            ...(v.nama ? { nama: v.nama } : {}),
            ...(v.atribut ? { atribut: v.atribut } : {}),
            barcode: v.barcode,
            hargaBeli: v.hargaBeli,
            hargaJual: v.hargaJual,
            stokMin: v.stokMin,
            satuanJual: v.satuanJual,
          });
        }
        if (payload.baru.length > 0) {
          await produkApi.tambahVarian(indukId, payload.baru);
        }
        toast.success("Varian berhasil disimpan.");
        beritahuProdukBerubah();
        await reload(true);
        return { ok: true, expandId: payload.baru.length > 0 ? indukId : undefined };
      } catch (err) {
        return { ok: false, message: errMsg(err, "Varian gagal disimpan. Silakan coba kembali.") };
      } finally {
        setSaving(false);
      }
    },
    [reload, toast]
  );

  /* ----- status aktif ----- */

  const nonaktifkan = useCallback(
    async (p: ProdukRow): Promise<boolean> => {
      try {
        if (sedangContoh(p.id)) {
          setContoh((prev) => ubahStatusContoh(prev, p.id, false));
          toast.success("Produk berhasil dinonaktifkan." + CATATAN_CONTOH);
          return true;
        }
        await produkApi.nonaktifkan(p.id);
        toast.success("Produk berhasil dinonaktifkan.");
        beritahuProdukBerubah();
        await reload(true);
        return true;
      } catch (err) {
        toast.error(errMsg(err, "Gagal menonaktifkan produk."));
        return false;
      }
    },
    [reload, toast]
  );

  const aktifkan = useCallback(
    async (p: ProdukRow): Promise<boolean> => {
      try {
        if (sedangContoh(p.id)) {
          setContoh((prev) => ubahStatusContoh(prev, p.id, true));
          toast.success("Produk berhasil diaktifkan." + CATATAN_CONTOH);
          return true;
        }
        await produkApi.update(p.id, { aktif: true });
        toast.success("Produk berhasil diaktifkan.");
        beritahuProdukBerubah();
        await reload(true);
        return true;
      } catch (err) {
        toast.error(errMsg(err, "Gagal mengaktifkan produk."));
        return false;
      }
    },
    [reload, toast]
  );

  /* ----- hapus produk ----- */

  const hapus = useCallback(
    async (p: ProdukRow): Promise<boolean> => {
      try {
        if (sedangContoh(p.id)) {
          setContoh((prev) =>
            prev.filter(
              (x) => x.id !== p.id && !(x.varian ?? []).some((v) => v.id === p.id)
            )
          );
          toast.success("Produk berhasil dihapus." + CATATAN_CONTOH);
          return true;
        }
        const res = await produkApi.hapus(p.id);
        toast.success(
          res.dihapusPermanen
            ? "Produk berhasil dihapus."
            : "Produk dihapus dari daftar operasional; riwayat transaksi tetap tersimpan."
        );
        beritahuProdukBerubah();
        await reload(true);
        return true;
      } catch (err) {
        toast.error(errMsg(err, "Gagal menghapus produk."));
        return false;
      }
    },
    [reload, toast]
  );

  return {
    groups,
    loading,
    error,
    saving,
    reload,
    simpanProduk,
    simpanVarian,
    nonaktifkan,
    aktifkan,
    hapus,
  };
}
