/**
 * Istilah baku yang dipakai lintas UI Kasirku.
 * Satu sumber kebenaran agar label Nota/Bon/Struk/Kasbon konsisten.
 *
 * - Nota   : bukti transaksi pembelian atau penjualan.
 * - Bon    : catatan tagihan; pembelian yang belum dibayar.
 * - Struk  : bukti pembayaran yang dicetak dari mesin kasir.
 * - Kasbon : aktivitas dan nama tab untuk bon pelanggan.
 */
export const ISTILAH = {
  nota: "Nota",
  bon: "Bon",
  struk: "Struk",
  kasbon: "Kasbon",
} as const;

export type IstilahKey = keyof typeof ISTILAH;

/** Label istilah dengan fallback aman bila kunci tidak dikenal. */
export function istilah(key: IstilahKey): string {
  return ISTILAH[key];
}
