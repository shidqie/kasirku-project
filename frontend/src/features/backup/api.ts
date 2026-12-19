import { apiFetch } from "@/lib/api-client";

export interface BackupItem {
  id: string;
  fileName?: string;
  jenis?: string;
  status?: string;
  ukuranByte?: number;
  createdAt?: string;
}

export const backupApi = {
  riwayat() {
    return apiFetch<BackupItem[]>("/backup/riwayat");
  },

  buatManual() {
    return apiFetch<void>("/backup/manual", { method: "POST" });
  },

  hapus(id: string) {
    return apiFetch<void>(`/backup/${id}`, { method: "DELETE" });
  },
};
