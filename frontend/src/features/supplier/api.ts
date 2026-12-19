import { apiFetch } from "@/lib/api-client";
import type { Produk } from "@/types";
import type { Supplier, SupplierPayload } from "./types";

export const SUPPLIER_BERUBAH_EVENT = "kasirku:supplier-berubah";

export function beritahuSupplierBerubah() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SUPPLIER_BERUBAH_EVENT));
  }
}

export interface SupplierListParams {
  search?: string;
  hari?: number;
  kategori?: string;
  aktif?: boolean;
}

export const supplierApi = {
  list(params: SupplierListParams = {}) {
    const qs = new URLSearchParams();
    if (params.search) qs.set("search", params.search);
    if (params.hari !== undefined) qs.set("hari", String(params.hari));
    if (params.kategori) qs.set("kategori", params.kategori);
    if (params.aktif !== undefined) qs.set("aktif", String(params.aktif));
    const q = qs.toString();
    return apiFetch<Supplier[]>(`/supplier${q ? `?${q}` : ""}`);
  },
  get(id: string) {
    return apiFetch<Supplier>(`/supplier/${id}`);
  },
  produk(id: string) {
    return apiFetch<Produk[]>(`/supplier/${id}/produk`);
  },
  create(payload: SupplierPayload) {
    return apiFetch<Supplier>("/supplier", {
      method: "POST",
      body: JSON.stringify(payload),
    }).then((res) => {
      beritahuSupplierBerubah();
      return res;
    });
  },
  update(id: string, payload: Partial<SupplierPayload>) {
    return apiFetch<Supplier>(`/supplier/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }).then((res) => {
      beritahuSupplierBerubah();
      return res;
    });
  },
  nonaktifkan(id: string) {
    return apiFetch<Supplier>(`/supplier/${id}/nonaktifkan`, {
      method: "POST",
    }).then((res) => {
      beritahuSupplierBerubah();
      return res;
    });
  },
  remove(id: string) {
    return apiFetch<{ id: string }>(`/supplier/${id}`, { method: "DELETE" }).then((res) => {
      beritahuSupplierBerubah();
      return res;
    });
  },
};
