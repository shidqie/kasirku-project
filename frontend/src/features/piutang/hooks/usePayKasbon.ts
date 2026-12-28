import { useState } from "react";
import { useToast } from "@/hooks/useToast";
import { piutangApi } from "../api";

export function usePayKasbon(onSuccess?: () => void) {
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  /** true kalau pembayaran tercatat, false kalau gagal (pesan sudah ditampilkan). */
  const pay = async (
    pelangganId: string,
    payload: Parameters<typeof piutangApi.pay>[1],
    opts?: { silent?: boolean; successMessage?: string }
  ): Promise<boolean> => {
    setLoading(true);
    try {
      await piutangApi.pay(pelangganId, payload);
      if (!opts?.silent) {
        toast.success(opts?.successMessage ?? "Pembayaran piutang berhasil dicatat");
        onSuccess?.();
      }
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membayar piutang");
      return false;
    } finally {
      setLoading(false);
    }
  };

  return { pay, loading };
}

export function usePayKasbonWithReload(onSuccess: () => void, reload: () => void) {
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  /** true kalau pembayaran tercatat, false kalau gagal (pesan sudah ditampilkan). */
  const pay = async (
    pelangganId: string,
    payload: Parameters<typeof piutangApi.pay>[1]
  ): Promise<boolean> => {
    setLoading(true);
    try {
      await piutangApi.pay(pelangganId, payload);
      toast.success("Pembayaran piutang berhasil dicatat");
      onSuccess();
      reload();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membayar piutang");
      return false;
    } finally {
      setLoading(false);
    }
  };

  return { pay, loading };
}