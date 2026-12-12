import type { DashboardSummary, TransactionItem } from "./types";

const TZ = "Asia/Jakarta";

// Hasil "2026-12-10" di zona waktu WIB
const dayKey = (d: Date | string) =>
  new Date(d).toLocaleDateString("en-CA", { timeZone: TZ });

export type TodaySummary = Pick<
  DashboardSummary,
  "totalHariIni" | "tunai" | "qris" | "jumlahTransaksi"
>;

export function summarizeToday(
  list: TransactionItem[],
  now: Date = new Date()
): TodaySummary {
  const today = dayKey(now);
  const hariIni = list.filter((t) => dayKey(t.createdAt) === today);

  const sumBy = (metode: TransactionItem["metodeBayar"]) =>
    hariIni
      .filter((t) => t.metodeBayar === metode)
      .reduce((acc, t) => acc + t.total, 0);

  return {
    totalHariIni: hariIni.reduce((acc, t) => acc + t.total, 0),
    tunai: sumBy("TUNAI"),
    qris: sumBy("QRIS"),
    jumlahTransaksi: hariIni.length,
  };
}