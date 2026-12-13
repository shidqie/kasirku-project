import { useCallback, useEffect, useState } from "react";
import { listRegistrations } from "./api";

const POLL_INTERVAL = 60_000;

/** Jumlah pendaftar pending untuk badge menu admin. */
export function usePendingVerifikasiCount(enabled: boolean) {
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const data = await listRegistrations("pending");
      setCount(data.length);
    } catch {
      // offline / bukan admin: badge tetap seperti sebelumnya
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setCount(0);
      return;
    }

    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_INTERVAL);

    return () => clearInterval(timer);
  }, [enabled, refresh]);

  return count;
}
