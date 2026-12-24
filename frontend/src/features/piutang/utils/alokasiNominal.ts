export type KasbonUntukAlokasi = {
  id: string;
  sisa: number;
  tanggal?: string | null;
};

/**
 * Bagi nominal pembayaran ke kasbon aktif, mulai dari yang paling lama.
 * Dipakai karena backend menerima PER_NOTA per kasbon.
 */
export function alokasiNominal(
  daftar: KasbonUntukAlokasi[],
  nominal: number,
): { id: string; jumlah: number }[] {
  const urut = [...daftar].sort((a, b) => {
    const ta = a.tanggal ? new Date(a.tanggal).getTime() : 0;
    const tb = b.tanggal ? new Date(b.tanggal).getTime() : 0;
    return ta - tb;
  });

  let sisaNominal = Math.max(0, Math.trunc(nominal));
  const hasil: { id: string; jumlah: number }[] = [];
  for (const kasbon of urut) {
    if (sisaNominal <= 0) break;
    const sisaKasbon = Math.max(0, Number(kasbon.sisa) || 0);
    const jumlah = Math.min(sisaKasbon, sisaNominal);
    if (jumlah <= 0) continue;
    hasil.push({ id: kasbon.id, jumlah });
    sisaNominal -= jumlah;
  }
  return hasil;
}
