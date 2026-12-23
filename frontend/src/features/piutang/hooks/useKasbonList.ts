import { useCallback, useEffect, useState } from "react";
import { piutangApi } from "../api";
import { PiutangDetailResponse } from "../types";

export function useKasbonList(pelangganId: string | undefined) {
  const [data, setData] = useState<PiutangDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!pelangganId) return;
    setLoading(true);
    try {
      const res = await piutangApi.detail(pelangganId);
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [pelangganId]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, reload };
}
