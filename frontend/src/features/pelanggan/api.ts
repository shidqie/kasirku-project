import { apiFetch } from "@/lib/api-client";
import type {
  PelangganAnggotaPayload,
  PelangganDetail,
  PelangganRow,
} from "@/features/pelanggan/types";

export interface PelangganPayload {
  nama: string;
  telepon?: string | null;
  alamat: string | null;
  limitPiutang?: number;
  catatan?: string | null;
  /** Opsional: hanya dikirim saat daftar anggota ikut diubah. */
  anggota?: PelangganAnggotaPayload[];
}

// Satu-satunya tempat yang bergantung pada bentuk apiFetch (path tanpa "/api",
// body berupa string JSON, sama seperti di AddPelangganForm).
type Method = "GET" | "POST" | "PATCH" | "DELETE";
const kirim = <T>(path: string, method: Method = "GET", body?: unknown) =>
  apiFetch<T>(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

// Toleran terhadap bentuk respons list: array langsung, { items }, atau { data }.
function ambilDaftar<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  const r = res as { items?: T[]; data?: T[] } | null;
  return r?.items ?? r?.data ?? [];
}

/** Event lokal agar daftar/profil pelanggan memuat ulang setelah kasbon berubah. */
export const PELANGGAN_BERUBAH_EVENT = "kasirku:pelanggan-berubah";

export function beritahuPelangganBerubah() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(PELANGGAN_BERUBAH_EVENT));
  }
}

export type PelangganPeriode = "30d" | "90d" | "all";

export const pelangganApi = {
  list: async (
    params?: { periode?: PelangganPeriode; search?: string }
  ): Promise<PelangganRow[]> => {
    const qs = new URLSearchParams();
    if (params?.periode) qs.set("periode", params.periode);
    if (params?.search) qs.set("search", params.search);
    const query = qs.toString();
    return ambilDaftar<PelangganRow>(
      await kirim<unknown>(`/pelanggan${query ? `?${query}` : ""}`)
    );
  },
  get: (id: string) => kirim<PelangganDetail>(`/pelanggan/${id}`),
  create: (body: PelangganPayload) => kirim<PelangganRow>("/pelanggan", "POST", body),
  update: (id: string, body: PelangganPayload) =>
    kirim<PelangganRow>(`/pelanggan/${id}`, "PATCH", body),
  remove: (id: string) => kirim<void>(`/pelanggan/${id}`, "DELETE"),
};