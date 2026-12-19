/* ---------------------------------------------------------------------------
 * MODE CONTOH VARIAN (sementara, sampai backend mendukung varian)
 *
 * Saat MODE_CONTOH_VARIAN true, produk induk + varian disimpan HANYA di memori
 * (hilang saat refresh). Semua id contoh berawalan "demo-" sehingga tidak
 * pernah dikirim ke API. Bila backend sudah mengembalikan `varian`, set ke
 * false atau hapus file ini beserta pemakaiannya di useProdukCrud.
 *
 * Semua fungsi di sini murni (tanpa state React): menerima list, mengembalikan
 * list baru.
 * ------------------------------------------------------------------------- */
import type { ApiProduk, ApiVarian } from "@/features/produk/api";
import type {
  ProdukSubmitPayload,
  VarianBaruPayload,
  VarianSubmitPayload,
} from "@/features/produk/components/ProdukDrawer";
import { INITIAL_PRODUK_VARIAN_DUMMY } from "@/features/produk/types/produk-menu.types";

export const MODE_CONTOH_VARIAN = false;
export const CATATAN_CONTOH = " (mode contoh: belum tersimpan di server)";
export const sedangContoh = (id: string) => id.startsWith("demo-");

export const SEED_CONTOH: ApiProduk[] = INITIAL_PRODUK_VARIAN_DUMMY.map(
  (pv) =>
    ({
      id: `demo-${pv.id}`,
      nama: pv.nama,
      merek: pv.merek,
      sku: `DEMO-${pv.id}`,
      barcode: "",
      kategori: pv.kategori,
      satuan: "Pcs",
      hargaBeli: 0,
      hargaJual: 0,
      stok: 0,
      stokMin: 5,
      aktif: true,
      varian: pv.varian.map((v) => ({
        id: `demo-${v.id}`,
        nama: v.nama,
        atribut: v.nama,
        sku: v.sku,
        barcode: v.barcode,
        kategori: pv.kategori,
        satuan: "Pcs",
        hargaBeli: v.hargaBeli,
        hargaJual: v.hargaJual,
        stok: v.stok,
        stokMin: 5,
        aktif: true,
      })),
    }) as unknown as ApiProduk
);

export function buatVarianContoh(
  induk: ApiProduk,
  v: VarianBaruPayload,
  urutan: number
): ApiVarian {
  return {
    id: `demo-var-${Date.now()}-${urutan}`,
    nama: v.atribut,
    atribut: v.atribut,
    sku: `${induk.sku}-V${String(urutan + 1).padStart(2, "0")}`,
    barcode: v.barcode ?? "",
    kategori: induk.kategori,
    satuan: induk.satuan,
    hargaBeli: v.hargaBeli,
    hargaJual: v.hargaJual,
    stok: v.stok,
    stokMin: v.stokMin,
    aktif: true,
  } as unknown as ApiVarian;
}

export function buatIndukContoh(payload: ProdukSubmitPayload, jumlahContoh: number): ApiProduk {
  const induk = {
    id: `demo-${Date.now()}`,
    nama: payload.nama,
    merek: payload.merek,
    sku: `DEMO-${String(jumlahContoh + 1).padStart(6, "0")}`,
    barcode: "",
    kategori: payload.kategori,
    satuan: payload.satuan,
    hargaBeli: 0,
    hargaJual: 0,
    stok: 0,
    stokMin: payload.stokMin,
    aktif: true,
  } as unknown as ApiProduk;
  induk.varian = (payload.varian ?? []).map((v, i) => buatVarianContoh(induk, v, i));
  return induk;
}

/** Edit induk (nama/merek/kategori) atau satu varian di dalam list contoh. */
export function ubahProdukContoh(
  list: ApiProduk[],
  id: string,
  payload: ProdukSubmitPayload
): ApiProduk[] {
  return list.map((p) =>
    p.id === id
      ? { ...p, nama: payload.nama, merek: payload.merek, kategori: payload.kategori }
      : {
          ...p,
          varian: p.varian?.map((v) =>
            v.id === id
              ? ({
                  ...v,
                  nama: payload.nama,
                  atribut: payload.nama,
                  barcode: payload.barcode ?? "",
                  satuan: payload.satuan,
                  hargaBeli: payload.hargaBeli,
                  hargaJual: payload.hargaJual,
                  stokMin: payload.stokMin,
                } as ApiVarian)
              : v
          ),
        }
  );
}

export function ubahVarianContoh(
  list: ApiProduk[],
  indukId: string,
  payload: VarianSubmitPayload
): ApiProduk[] {
  return list.map((p) => {
    if (p.id !== indukId) return p;
    const lama = (p.varian ?? []).map((v) => {
      const u = payload.ubah.find((x) => x.id === v.id);
      return u
        ? ({
            ...v,
            barcode: u.barcode ?? "",
            hargaBeli: u.hargaBeli,
            hargaJual: u.hargaJual,
            stokMin: u.stokMin,
          } as ApiVarian)
        : v;
    });
    const baru = payload.baru.map((b, i) => buatVarianContoh(p, b, lama.length + i));
    return { ...p, varian: [...lama, ...baru] };
  });
}

export function ubahStatusContoh(list: ApiProduk[], id: string, aktif: boolean): ApiProduk[] {
  return list.map((p) =>
    p.id === id
      ? { ...p, aktif, varian: p.varian?.map((v) => ({ ...v, aktif }) as ApiVarian) }
      : {
          ...p,
          varian: p.varian?.map((v) => (v.id === id ? ({ ...v, aktif } as ApiVarian) : v)),
        }
  );
}
