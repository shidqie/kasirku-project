import { useCallback, useEffect, useState } from "react";
import { piutangApi } from "../api";
import { PiutangListResponse } from "../types";

export function usePiutang(search: string) {
  const [data, setData] = useState<PiutangListResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await piutangApi.list(search);
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, reload };
}
