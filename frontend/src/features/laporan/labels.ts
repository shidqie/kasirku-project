import type { BadgeTone } from "@/components/ui/Badge";

export const LABEL_METODE: Record<string, string> = {
  TUNAI: "Tunai",
  QRIS: "QRIS",
  KASBON: "Kasbon",
  TRANSFER: "Transfer",
};

export const TONE_METODE: Record<string, BadgeTone> = {
  TUNAI: "neutral",
  QRIS: "info",
  KASBON: "warning",
  TRANSFER: "default",
};

export const LABEL_STATUS_TRANSAKSI: Record<string, string> = {
  PAID: "Berhasil",
  PENDING: "Menunggu",
  CANCELLED: "Dibatalkan",
  REFUND: "Retur",
};

export const TONE_STATUS_TRANSAKSI: Record<string, BadgeTone> = {
  PAID: "success",
  PENDING: "warning",
  CANCELLED: "danger",
  REFUND: "info",
};

export const LABEL_STATUS_PIUTANG: Record<string, string> = {
  BELUM_LUNAS: "Belum lunas",
  SEBAGIAN: "Dibayar sebagian",
  LUNAS: "Lunas",
};

export const TONE_STATUS_PIUTANG: Record<string, BadgeTone> = {
  BELUM_LUNAS: "danger",
  SEBAGIAN: "warning",
  LUNAS: "success",
};

export const LABEL_TIPE_PERGERAKAN: Record<string, string> = {
  SALDO_AWAL: "Saldo awal",
  MASUK: "Masuk",
  KELUAR: "Keluar",
  RETUR: "Retur",
  PENYESUAIAN: "Penyesuaian",
};

export function tanggalHariIni(): string {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

export function labelPeriode(dari: string, sampai: string): string {
  if (dari === sampai) return dari;
  return `${dari} s/d ${sampai}`;
}
