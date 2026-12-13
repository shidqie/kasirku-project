import { apiFetch } from "@/lib/api-client";
import type { PiutangDetailResponse, PiutangListResponse } from "./types";

export interface CreateKasbonItemPayload {
  namaItem: string;
  qty: number;
  satuan?: string;
  harga: number;
}

export interface CreateKasbonPayload {
  pelangganId: string;
  namaPengambil: string;
  diambilOleh?: string;
  catatan?: string;
  items: CreateKasbonItemPayload[];
}

export const piutangApi = {
  list(search?: string) {
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    return apiFetch<PiutangListResponse>(`/piutang${qs}`);
  },
  detail(pelangganId: string) {
    return apiFetch<PiutangDetailResponse>(`/piutang/${pelangganId}`);
  },
  createKasbon(payload: CreateKasbonPayload) {
    return apiFetch("/piutang", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  pay(
    pelangganId: string,
    payload: {
      mode: "PER_ITEM" | "PER_NOTA" | "SEMUA";
      piutangId?: string;
      itemIds?: string[];
      jumlah?: number;
      metode: "TUNAI" | "QRIS";
    }
  ) {
    return apiFetch(`/piutang/${pelangganId}/bayar`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};
