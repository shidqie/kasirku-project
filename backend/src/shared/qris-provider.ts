/**
 * Adapter provider QRIS dinamis (provider-agnostic).
 *
 * Saat ini belum ada provider terpasang di repo, jadi polling tidak menemukan
 * perubahan apa pun. Sambungkan SDK/HTTP provider di sini dan biarkan kontrak
 * `ProviderResult` tetap sama, sehingga service transaksi/pembayaran tidak perlu
 * diubah saat provider nyata dipasang.
 */

export type ProviderStatus = "PENDING" | "PAID" | "EXPIRED" | "FAILED";

export interface ProviderResult {
  status: ProviderStatus;
  nominal?: number;
  nomorReferensi?: string;
  issuer?: string;
  namaPembayar?: string;
  dibayarPada?: string;
  payloadMentah?: unknown;
}

/** true jika kredensial/endpoint provider sudah dikonfigurasi. */
export function isProviderConfigured(): boolean {
  return Boolean(process.env.QRIS_PROVIDER_BASE_URL);
}

/** Cek status terkini ke provider. `null` berarti tidak ada perubahan / tidak dikonfigurasi. */
export async function cekStatusProvider(
  _referensiProvider: string
): Promise<ProviderResult | null> {
  return null;
}
