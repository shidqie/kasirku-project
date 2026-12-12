import { useApi } from "@/hooks/useApi";
import type { DashboardSummary, PriceChange, TransactionItem } from "../types";

export const useDashboardSummary = () =>
  useApi<DashboardSummary>("/dashboard/summary");

export const usePerubahanHarga = () =>
  useApi<PriceChange[]>("/dashboard/price-changes");

export const useRiwayatTransaksi = () =>
  useApi<TransactionItem[]>("/transaksi?status=BERHASIL&limit=5");
