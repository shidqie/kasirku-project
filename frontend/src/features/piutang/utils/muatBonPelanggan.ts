import type { BonView } from "../components/KasbonDetailDrawer";
import type { PiutangSummaryItem } from "../types";
import { piutangApi } from "../api";
import { toBonView } from "./bonAdapter";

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
 * Ambil bon satu pelanggan dari sumber yang sama dengan halaman detail
 * (piutangApi.detail) dan petakan dengan toBonView yang sama persis.
 */
async function ambilBonPelanggan(pelangganId: string): Promise<BonView[]> {
  const res = await piutangApi.detail(pelangganId);
  const nama = res.pelanggan.nama ?? "";
  return (res.bon ?? []).map((b) => toBonView(b, nama));
}

export const muatBonPelanggan = (
  pelanggan: PiutangSummaryItem,
): Promise<BonView[]> => batasi(() => ambilBonPelanggan(pelanggan.pelangganId));