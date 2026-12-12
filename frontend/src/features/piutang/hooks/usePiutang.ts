import { useCallback, useEffect, useRef, useState } from "react";
import { piutangApi } from "../api";
import type { PiutangListResponse } from "../types";

/**
 * Data piutang dimuat dari server sesuai kata kunci `search`; pagination
 * memakai bawaan DataTable (sama dengan halaman Pelanggan dan Riwayat).
 *
 * Untuk live search, kirim `search` yang sudah di-debounce dari komponen.
 *
 * - loading    : muat pertama kali (atau coba lagi setelah error), data kosong.
 * - refreshing : memuat ulang karena kata kunci berubah. Data lama tetap tampil
 *                sampai hasil baru datang, jadi tabel tidak berkedip ke skeleton.
 * - reload(true) = silent: tidak mengubah loading/refreshing dan data lama tetap
 *   tampil, jadi posisi halaman pagination tidak loncat ke halaman 1 setelah
 *   bayar kasbon / tambah kasbon.
 *
 * Respons yang datang terlambat (dari kata kunci lama) dibuang, supaya hasil
 * tidak tertimpa saat pengguna mengetik cepat.
 */
export function usePiutang(search: string) {
  const [data, setData] = useState<PiutangListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestId = useRef(0);
  const hasData = useRef(false);

  const reload = useCallback(
    async (silent = false) => {
      const id = ++requestId.current;

      if (!silent) {
        setError(null);
        if (hasData.current) setRefreshing(true);
        else setLoading(true);
      }

      try {
        const res = await piutangApi.list(search);
        if (id !== requestId.current) return; // sudah ada permintaan yang lebih baru
        hasData.current = true;
        setData(res);
        setError(null);
      } catch (err) {
        if (id !== requestId.current) return;
        // Gagal saat refresh diam-diam: pertahankan data lama.
        if (!silent) {
          hasData.current = false;
          setData(null);
          setError(err instanceof Error ? err.message : "Gagal memuat data piutang.");
        }
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [search]
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, loading, refreshing, error, reload };
}