import { create } from "zustand";
import { Produk } from "@/types";

export interface CartItem {
  produk: Produk;
  qty: number;
}

interface CartState {
  items: CartItem[];
  diskon: number;
  pelangganId: string;
  addItem: (produk: Produk) => void;
  updateQty: (produkId: string, qty: number) => void;
  removeItem: (produkId: string) => void;
  setDiskon: (diskon: number) => void;
  setPelangganId: (pelangganId: string) => void;
  clearCart: () => void;
}

export const useCartStore = create<CartState>((set) => ({
  items: [],
  diskon: 0,
  pelangganId: "",
  addItem: (produk) =>
    set((state) => {
      const idx = state.items.findIndex((i) => i.produk.id === produk.id);
      if (idx >= 0) {
        const next = [...state.items];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return { items: next };
      }
      return { items: [...state.items, { produk, qty: 1 }] };
    }),
  updateQty: (produkId, qty) =>
    set((state) => ({
      items:
        qty <= 0
          ? state.items.filter((i) => i.produk.id !== produkId)
          : state.items.map((i) =>
              i.produk.id === produkId ? { ...i, qty } : i
            ),
    })),
  removeItem: (produkId) =>
    set((state) => ({
      items: state.items.filter((i) => i.produk.id !== produkId),
    })),
  setDiskon: (diskon) => set({ diskon: Math.max(0, diskon) }),
  setPelangganId: (pelangganId) => set({ pelangganId }),
  clearCart: () => set({ items: [], diskon: 0, pelangganId: "" }),
}));
