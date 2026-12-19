import { apiFetch } from "@/lib/api-client";

export interface BackendPromo {
  id: string;
  nama: string;
  jenis: string;
  nilai: number;
  minBelanja: number;
  berlakuDari: string;
  berlakuSampai: string;
  aktif: boolean;
}

export interface PromoPayload {
  nama: string;
  jenis: string;
  nilai: number;
  minBelanja: number;
  berlakuDari: string;
  berlakuSampai: string;
  aktif: boolean;
}

export const promoApi = {
  list() {
    return apiFetch<BackendPromo[]>("/promo");
  },

  create(payload: PromoPayload) {
    return apiFetch<BackendPromo>("/promo", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  update(id: string, payload: Partial<PromoPayload>) {
    return apiFetch<BackendPromo>(`/promo/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  remove(id: string) {
    return apiFetch<void>(`/promo/${id}`, { method: "DELETE" });
  },
};
