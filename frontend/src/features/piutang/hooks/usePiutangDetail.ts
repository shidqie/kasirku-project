import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api-client";
import { piutangApi } from "../api";
import type { PiutangDetailResponse } from "../types";

export function usePiutangDetail(pelangganId: string | undefined) {
  const [data, setData] = useState<PiutangDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [resolvedId, setResolvedId] = useState<string | undefined>();
  const [error, setError] = useState<Error | null>(null);
  const request = useRef<AbortController | null>(null);

  const reload = useCallback(
    async (silent = false) => {
      if (!pelangganId) {
        setLoading(false);
        return;
      }
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await piutangApi.detail(pelangganId, controller.signal);
        if (!controller.signal.aborted) {
          setData(res);
          setResolvedId(pelangganId);
          setError(null);
        }
      } catch (err) {
        if (!controller.signal.aborted && !silent) {
          setData(null);
          setResolvedId(pelangganId);
          setError(err instanceof Error ? err : new Error("Gagal memuat piutang"));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [pelangganId],
  );

  useEffect(() => {
    setData(null);
    setError(null);
    void reload();
    return () => request.current?.abort();
  }, [reload]);

  return {
    data: data?.pelanggan.id === pelangganId ? data : null,
    loading: Boolean(pelangganId) && (loading || resolvedId !== pelangganId),
    error,
    notFound: error instanceof ApiError && error.status === 404,
    reload,
  };
}
