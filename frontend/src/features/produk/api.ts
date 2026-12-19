import { apiFetch } from "@/lib/api-client";
import type { Produk } from "@/types";

/** Varian menyimpan atribut pembeda di samping kolom produk biasa. */
export type ApiVarian = Produk & { atribut?: string };

/** Produk induk hanya mengelompokkan varian; tidak dijual langsung. */
export type ApiProduk = Produk & { merek?: string | null; varian?: ApiVarian[] };

export type ProdukStatusFilter = "aktif" | "nonaktif" | "semua";

export const produkApi = {
  list(status: ProdukStatusFilter = "semua") {
    return apiFetch<ApiProduk[]>(`/produk?status=${status}`);
  },

  create(payload: Record<string, unknown>) {
    return apiFetch<ApiProduk>("/produk", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  update(id: string, payload: Record<string, unknown>) {
    return apiFetch<ApiProduk>(`/produk/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  /** Nonaktifkan produk tanpa menghapusnya dari daftar nonaktif. */
  nonaktifkan(id: string) {
    return apiFetch<ApiProduk>(`/produk/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ aktif: false }),
    });
  },

  /** Hapus produk dari daftar operasional (permanen bila belum punya riwayat). */
  hapus(id: string) {
    return apiFetch<{ dihapusPermanen: boolean }>(`/produk/${id}`, { method: "DELETE" });
  },

  tambahVarian(indukId: string, varian: readonly unknown[]) {
    return apiFetch<ApiProduk>(`/produk/${indukId}/varian`, {
      method: "POST",
      body: JSON.stringify({ varian }),
    });
  },
};
