import { apiFetch } from "@/lib/api-client";

export interface HargaRiwayatItem {
  id: string;
  produkId: string | null;
  namaProduk: string;
  namaSatuan?: string | null;
  hargaJualLama: number;
  hargaJualBaru: number;
  diubahOleh?: string | null;
  createdAt: string;
}

export interface UpdateHargaPayload {
  hargaJual?: number;
  hargaBeli?: number;
  satuanJual?: { id: string; hargaJual: number }[];
}

export const hargaApi = {
  /** Riwayat perubahan harga; kosong bila backend belum menyediakannya. */
  async riwayat() {
    try {
      return await apiFetch<HargaRiwayatItem[]>("/harga/riwayat");
    } catch {
      return [] as HargaRiwayatItem[];
    }
  },

  update(produkId: string, payload: number | UpdateHargaPayload) {
    const body = typeof payload === "number" ? { hargaJual: payload } : payload;
    return apiFetch<void>(`/harga/${produkId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
};
