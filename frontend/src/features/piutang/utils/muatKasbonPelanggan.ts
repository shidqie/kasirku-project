import type { KasbonView } from "../components/KasbonDetailDrawer";
import type { PiutangSummaryItem } from "../types";
import { piutangApi } from "../api";
import { toKasbonView } from "./kasbonAdapter";

/** Batasi jumlah request berjalan bersamaan supaya server tidak kebanjiran. */
function buatLimiter(maks: number) {
  let aktif = 0;
  const antrean: Array<() => void> = [];

  return async function <T>(fn: () => Promise<T>): Promise<T> {
    if (aktif >= maks) {
      await new Promise<void>((resolve) => antrean.push(resolve));
    }
    aktif += 1;
    try {
      return await fn();
    } finally {
      aktif -= 1;
      antrean.shift()?.();
    }
  };
}

const batasi = buatLimiter(4);

/**
 * Ambil kasbon satu pelanggan dari sumber yang sama dengan halaman detail
 * (piutangApi.detail) dan petakan dengan toKasbonView yang sama persis.
 */
async function ambilKasbonPelanggan(pelangganId: string): Promise<KasbonView[]> {
  const res = await piutangApi.detail(pelangganId);
  const nama = res.pelanggan.nama ?? "";
  return (res.bon ?? []).map((b) => toKasbonView(b, nama));
}

export const muatKasbonPelanggan = (
  pelanggan: PiutangSummaryItem,
): Promise<KasbonView[]> => batasi(() => ambilKasbonPelanggan(pelanggan.pelangganId));