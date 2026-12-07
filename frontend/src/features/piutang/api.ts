import { apiFetch } from "@/lib/api-client";
import { PiutangDetailResponse, PiutangListResponse } from "./types";

export const piutangApi = {
  list(search?: string) {
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    return apiFetch<PiutangListResponse>(`/piutang${qs}`);
  },
  detail(pelangganId: string) {
    return apiFetch<PiutangDetailResponse>(`/piutang/${pelangganId}`);
  },
  createKasbon(payload: {
    pelangganId: string;
    catatan?: string;
    items: { namaItem: string; qty: number; harga: number }[];
  }) {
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
