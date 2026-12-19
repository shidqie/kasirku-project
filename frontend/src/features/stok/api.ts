import { apiFetch, apiFetchRaw } from "@/lib/api-client";
import type { MutasiStok, StokRow } from "@/features/persediaan/types";

export interface StokListParams {
  search?: string;
  status?: "HABIS" | "MENIPIS" | "AMAN" | "semua";
  kategori?: string;
  urut?: "nama" | "stok" | "stokMin" | "hargaJual";
  page?: number;
  limit?: number;
}

export interface StokListResponse {
  ok: boolean;
  data: StokRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface MutasiResponse {
  ok: boolean;
  data: {
    produk: StokRow;
    mutasi: MutasiStok[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export const stokApi = {
  list(params: StokListParams = {}) {
    const qs = new URLSearchParams();
    if (params.search) qs.set("search", params.search);
    if (params.status) qs.set("status", params.status);
    if (params.kategori) qs.set("kategori", params.kategori);
    if (params.urut) qs.set("urut", params.urut);
    if (params.page) qs.set("page", String(params.page));
    if (params.limit) qs.set("limit", String(params.limit));
    const q = qs.toString();
    return apiFetchRaw<StokListResponse>(`/stok${q ? `?${q}` : ""}`);
  },
  mutasi(produkId: string, page = 1, limit = 30) {
    return apiFetchRaw<MutasiResponse>(
      `/stok/${produkId}/mutasi?page=${page}&limit=${limit}`
    );
  },
  ubahStokMin(produkId: string, stokMin: number) {
    return apiFetch<StokRow>(`/stok/${produkId}/stok-min`, {
      method: "PATCH",
      body: JSON.stringify({ stokMin }),
    });
  },
};
