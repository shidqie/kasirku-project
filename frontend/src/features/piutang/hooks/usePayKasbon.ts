import { useState } from "react";
import { useToast } from "@/hooks/useToast";
import { piutangApi } from "../api";

export function usePayKasbon(onSuccess: () => void) {
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  const pay = async (
    pelangganId: string,
    payload: Parameters<typeof piutangApi.pay>[1]
  ) => {
    setLoading(true);
    try {
      await piutangApi.pay(pelangganId, payload);
      toast.success("Pembayaran piutang berhasil dicatat");
      onSuccess();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membayar piutang");
    } finally {
      setLoading(false);
    }
  };

  return { pay, loading };
}
