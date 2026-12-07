import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";

interface ApiState<T> {
  data: T | null;
  loading: boolean;
  error: Error | null;
}

/**
 * Hook GET generik. Pastikan `path` stabil (jangan dibuat ulang tiap render).
 */
export function useApi<T>(path: string): ApiState<T> {
  const [state, setState] = useState<ApiState<T>>({
    data: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true, error: null }));

    apiFetch<T>(path)
      .then((data) => {
        if (active) setState({ data, loading: false, error: null });
      })
      .catch((err: unknown) => {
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
  }, [path]);

  return state;
}