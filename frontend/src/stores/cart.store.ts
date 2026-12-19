import { create } from "zustand";
import type { Produk } from "@/types";

export interface CartItem {
  key: string;
  produk: Produk;
  qty: number;
  satuanJualId?: string;
  namaSatuan: string;
  faktorKonversi: number;
  hargaSatuan: number;
}

export type MetodePembayaran = "TUNAI" | "QRIS" | "KASBON";

export interface PilihanSatuan {
  id?: string;
  nama: string;
  faktorKonversi: number;
  hargaJual: number;
}

const kunciBaris = (produkId: string, satuanJualId: string | undefined, harga: number) =>
  `${produkId}::${satuanJualId ?? "dasar"}::${harga}`;

interface CartState {
  items: CartItem[];
  diskon: number;
  pelangganId: string;
  metode: MetodePembayaran;
  addItem: (produk: Produk, satuan?: PilihanSatuan, qty?: number) => void;
  updateQty: (key: string, qty: number) => void;
  removeItem: (key: string) => void;
  /** Ganti seluruh isi keranjang (hasil validasi harga/stok dari server). */
  setItems: (items: CartItem[]) => void;
  setDiskon: (diskon: number) => void;
  setPelangganId: (pelangganId: string) => void;
  setMetode: (metode: MetodePembayaran) => void;
  clear: () => void;
  clearCart: () => void;
}

export const useCartStore = create<CartState>((set) => ({
  items: [],
  diskon: 0,
  pelangganId: "",
  metode: "TUNAI",
  addItem: (produk, satuan, qty = 1) =>
    set((state) => {
      const satuanJualId = satuan?.id || undefined;
      const hargaSatuan = satuan?.hargaJual ?? produk.hargaJual;
      const key = kunciBaris(produk.id, satuanJualId, hargaSatuan);
      const idx = state.items.findIndex((i) => i.key === key);
      if (idx >= 0) {
        const next = [...state.items];
        next[idx] = { ...next[idx], qty: next[idx].qty + qty };
        return { items: next };
      }
      return {
        items: [
          ...state.items,
          {
            key,
            produk,
            qty,
            satuanJualId,
            namaSatuan: satuan?.nama ?? produk.satuan ?? "pcs",
            faktorKonversi: satuan?.faktorKonversi ?? 1,
            hargaSatuan,
          },
        ],
      };
    }),
  updateQty: (key, qty) =>
    set((state) => ({
      items:
        qty <= 0
          ? state.items.filter((i) => i.key !== key)
          : state.items.map((i) => (i.key === key ? { ...i, qty } : i)),
    })),
  removeItem: (key) =>
    set((state) => ({
      items: state.items.filter((i) => i.key !== key),
    })),
  setItems: (items) => set({ items }),
  setDiskon: (diskon) => set({ diskon: Math.max(0, diskon) }),
  setPelangganId: (pelangganId) => set({ pelangganId }),
  setMetode: (metode) => set({ metode }),
  clear: () => set({ items: [], diskon: 0, pelangganId: "", metode: "TUNAI" }),
  clearCart: () => set({ items: [], diskon: 0, pelangganId: "", metode: "TUNAI" }),
}));
