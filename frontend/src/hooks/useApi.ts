import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";

interface ApiState<T> {
  data: T | null;
  loading: boolean;
  error: Error | null;
  /** Muat ulang data yang sama (mis. setelah transaksi baru/realtime). */
  refetch: () => void;
}

/**
 * Hook GET generik. Pastikan `path` stabil (jangan dibuat ulang tiap render).
 */
export function useApi<T>(path: string): ApiState<T> {
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<Omit<ApiState<T>, "refetch">>({
    data: null,
    loading: true,
    error: null,
  });

  const refetch = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true, error: null }));

    apiFetch<T>(path)
      .then((data) => {
        if (active) setState({ data, loading: false, error: null });
      })
      .catch((err: unknown) => {
        // Log sementara untuk memudahkan debug di console browser.
        console.error(`[useApi] gagal memuat ${path}:`, err);
        if (active)
          setState({
            data: null,
            loading: false,
            error: err instanceof Error ? err : new Error("Gagal memuat data"),
          });
      });

    return () => {
      active = false;
    };
  }, [path, tick]);

  return { ...state, refetch };
}
