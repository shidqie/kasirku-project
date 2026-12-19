// Public API fitur pelanggan, dipakai kasir/POS dan fitur lain.
export {
  pelangganApi,
  PELANGGAN_BERUBAH_EVENT,
  beritahuPelangganBerubah,
  type PelangganPeriode,
} from "./api";
export { CustomerSelector } from "./components/CustomerSelector";
export { CustomerFormModal } from "./components/CustomerFormModal";
export type {
  Pelanggan,
  PelangganRow,
  PelangganDetail,
  PelangganAnggota,
  PelangganAnggotaPayload,
} from "./types";
export { PELANGGAN_THRESHOLDS } from "./types";

// Utility format nomor telepon Indonesia.
export const formatTeleponLokal = (telepon: string): string => {
  if (!telepon) return "";

  let nomor = telepon.replace(/\D/g, "");

  if (nomor.startsWith("62")) {
    nomor = "0" + nomor.slice(2);
  }

  return nomor;
};