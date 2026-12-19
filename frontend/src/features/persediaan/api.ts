import { apiFetch, apiFetchRaw } from "@/lib/api-client";
import type {
  AlasanKeluar,
  DokumenStok,
  DokumenStokListResponse,
  TipeDokumenStok,
} from "./types";

export interface DokumenStokItemPayload {
  produkId: string;
  qty: number;
  satuan?: string;
  satuanJualId?: string;
  hargaBeli?: number;
  updateHargaBeli?: boolean;
}

export interface BuatDokumenStokPayload {
  tipe: TipeDokumenStok;
  tanggal?: string;
  supplierId?: string | null;
  alasan?: AlasanKeluar;
  nomorFaktur?: string | null;
  catatan?: string | null;
  idempotencyKey?: string;
  kategori?: string;
  items?: DokumenStokItemPayload[];
}

export interface DokumenStokListParams {
  tipe?: TipeDokumenStok;
  status?: "SELESAI" | "DIBATALKAN" | "DRAFT";
  supplierId?: string;
  dari?: string;
  sampai?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export const dokumenStokApi = {
  list(params: DokumenStokListParams = {}) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    }
    const q = qs.toString();
    return apiFetchRaw<DokumenStokListResponse>(
      `/dokumen-stok${q ? `?${q}` : ""}`
    );
  },
  detail(id: string) {
    return apiFetch<DokumenStok>(`/dokumen-stok/${id}`);
  },
  create(payload: BuatDokumenStokPayload) {
    return apiFetch<DokumenStok>("/dokumen-stok", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  patchOpname(
    id: string,
    items: { id?: string; produkId?: string; stokFisik: number | null }[]
  ) {
    return apiFetch<DokumenStok>(`/dokumen-stok/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ items }),
    });
  },
  selesai(id: string) {
    return apiFetchRaw<{
      ok: boolean;
      data: DokumenStok;
      peringatan: { produkId: string; nama: string; stokSistem: number; stokTerkini: number }[];
    }>(`/dokumen-stok/${id}/selesai`, { method: "POST" });
  },
  batal(id: string) {
    return apiFetch<DokumenStok>(`/dokumen-stok/${id}/batal`, { method: "POST" });
  },
};
