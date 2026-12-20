/** Kunci dan pembaca preferensi di localStorage, dipakai bersama halaman Preferensi, Produk, dan Kasir. */
export const PRODUK_COLS_KEY = "kasirku_produk_cols";
export { SOUND_BEEP_KEY } from "@/lib/soundPreferences";

export interface ProdukColsPrefs {
  foto: boolean;
  hargaBeli: boolean;
  margin: boolean;
  stok: boolean;
  barcode: boolean;
}

export const DEFAULT_PRODUK_COLS: ProdukColsPrefs = {
  foto: true,
  hargaBeli: true,
  margin: true,
  stok: true,
  barcode: true,
};

export function readProdukCols(): ProdukColsPrefs {
  try {
    const raw = localStorage.getItem(PRODUK_COLS_KEY);
    if (!raw) return DEFAULT_PRODUK_COLS;
    return { ...DEFAULT_PRODUK_COLS, ...(JSON.parse(raw) as Partial<ProdukColsPrefs>) };
  } catch {
    return DEFAULT_PRODUK_COLS;
  }
}

export function readBoolPref(key: string, fallback: boolean): boolean {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val === "true";
  } catch {
    return fallback;
  }
}