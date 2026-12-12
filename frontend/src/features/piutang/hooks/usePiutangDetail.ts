import { useCallback, useEffect, useRef, useState } from "react";
import { piutangApi } from "../api";
import type { PiutangDetailResponse } from "../types";

export function usePiutangDetail(pelangganId: string | undefined) {
  const [data, setData] = useState<PiutangDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Hanya respons dari permintaan terakhir yang boleh mengubah state
  // (mencegah data lama menimpa data baru kalau dua reload berdekatan).
  const requestId = useRef(0);

  /**
   * Muat ulang data.
   * - reload()      : tampilkan loading (muat awal / tombol coba lagi).
   * - reload(true)  : diam-diam, setelah aksi (bayar/tambah kasbon). Tidak
   *                   menampilkan loading dan tetap menyimpan data lama kalau gagal.
   */
  const reload = useCallback(
    async (silent = false) => {
      if (!pelangganId) return;
      const id = ++requestId.current;
      if (!silent) setLoading(true);
      try {
        const res = await piutangApi.detail(pelangganId);
        if (id === requestId.current) setData(res);
      } catch {
        // Reload diam-diam yang gagal tidak boleh mengosongkan halaman.
        if (!silent && id === requestId.current) setData(null);
      } finally {
        if (!silent && id === requestId.current) setLoading(false);
      }
    },
    [pelangganId],
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, loading, reload };
}