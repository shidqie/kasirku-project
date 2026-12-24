import { apiFetch } from "@/lib/api-client";
import { beritahuPelangganBerubah } from "@/features/pelanggan/api";
import type {
  PiutangDetailResponse,
  PiutangListResponse,
  PiutangRiwayatPembayaranResponse,
  PiutangRiwayatResponse,
} from "./types";
import type { EncodedImagePayload } from "@/lib/image-upload";

export interface CreateKasbonItemPayload {
  produkId?: string;
  namaItem: string;
  qty: number;
  satuan?: string;
  satuanJualId?: string;
  harga: number;
}

export interface CreateKasbonPayload {
  pelangganId: string;
  namaPengambil: string;
  diambilOleh?: string;
  catatan?: string;
  /** ISO string UTC; server memakainya sebagai createdAt agar masuk hari WIB yang dipilih. */
  tanggal?: string;
  items: CreateKasbonItemPayload[];
}

export const piutangApi = {
  list(search?: string) {
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    return apiFetch<PiutangListResponse>(`/piutang${qs}`);
  },
  detail(pelangganId: string, signal?: AbortSignal) {
    return apiFetch<PiutangDetailResponse>(`/piutang/${pelangganId}`, { signal });
  },
  riwayat() {
    return apiFetch<PiutangRiwayatResponse>("/piutang/riwayat");
  },
  riwayatPembayaran() {
    return apiFetch<PiutangRiwayatPembayaranResponse>("/piutang/pembayaran/riwayat");
  },
  createKasbon(payload: CreateKasbonPayload) {
    return apiFetch("/piutang", {
      method: "POST",
      body: JSON.stringify(payload),
    }).then((res) => {
      beritahuPelangganBerubah();
      return res;
    });
  },
  editKasbon(id: string, payload: {
    tanggal: string; diambilOleh: string; catatan: string;
    items: { id?: string; namaItem: string; qty: number; satuan: string; harga: number }[];
  }) {
    return apiFetch(`/piutang/bon/${id}`, {
      method: "PATCH", body: JSON.stringify(payload),
    }).then((res) => {
      beritahuPelangganBerubah();
      return res;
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
      bukti?: EncodedImagePayload;
    }
  ) {
    return apiFetch(`/piutang/${pelangganId}/bayar`, {
      method: "POST",
      body: JSON.stringify(payload),
    }).then((res) => {
      beritahuPelangganBerubah();
      return res;
    });
  },
  uploadBukti(pembayaranId: string, payload: EncodedImagePayload) {
    return apiFetch<{ id: string; buktiUrl: string | null }>(
      `/piutang/pembayaran/${pembayaranId}/bukti`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },
};
