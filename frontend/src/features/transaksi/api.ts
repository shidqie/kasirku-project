import { apiFetch, apiFetchRaw } from "@/lib/api-client";
import type {
  PaymentDTO,
  TransaksiDTO,
  TransaksiListParams,
  TransaksiListResponse,
} from "./types";

function toQuery(params: TransaksiListParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export const transaksiApi = {
  create(payload: {
    pelangganId?: string;
    metodeBayar: "TUNAI" | "QRIS" | "KASBON";
    diskon?: number;
    bayar?: number;
    catatan?: string;
    clientRef?: string;
    qrisCepat?: boolean;
    nominal?: number;
    items?: { produkId: string; satuanJualId?: string; qty: number }[];
  }) {
    return apiFetch<TransaksiDTO & { payment?: PaymentDTO | null }>("/transaksi", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  list(params: TransaksiListParams) {
    return apiFetchRaw<TransaksiListResponse>(`/transaksi${toQuery(params)}`);
  },
  detail(id: string) {
    return apiFetch<TransaksiDTO>(`/transaksi/${id}`);
  },
  ulangQris(id: string) {
    return apiFetch<PaymentDTO>(`/transaksi/${id}/qris/ulang`, {
      method: "POST",
      body: "{}",
    });
  },
  cekQris(id: string) {
    return apiFetch<TransaksiDTO>(`/transaksi/${id}/qris/cek`, {
      method: "POST",
      body: "{}",
    });
  },
  batal(id: string, alasan: string) {
    return apiFetch<TransaksiDTO>(`/transaksi/${id}/batal`, {
      method: "POST",
      body: JSON.stringify({ alasan, idempotencyKey: `batal-${id}-${Date.now()}` }),
    });
  },
  refund(id: string, alasan: string) {
    return apiFetch<TransaksiDTO>(`/transaksi/${id}/refund`, {
      method: "POST",
      body: JSON.stringify({ alasan, idempotencyKey: `refund-${id}-${Date.now()}` }),
    });
  },
  /** Unduh ekspor (CSV/PDF) lewat fetch ber-token; apiFetch tidak cocok untuk blob. */
  async download(format: "csv" | "pdf", params: TransaksiListParams) {
    const base = import.meta.env.VITE_API_URL || "/api";
    const token = localStorage.getItem("kasirku_token");
    const qs = toQuery(params);
    const res = await fetch(
      `${base}/transaksi/export${qs ? `${qs}&` : "?"}format=${format}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} }
    );
    if (!res.ok) {
      throw new Error(`Ekspor gagal (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `transaksi.${format === "csv" ? "csv" : "html"}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
