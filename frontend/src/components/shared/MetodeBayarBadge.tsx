import { Badge, type BadgeTone } from "@/components/ui/Badge";

const METODE_TONE: Record<string, BadgeTone> = {
  TUNAI: "success",
  QRIS: "info",
  KASBON: "warning",
  TRANSFER: "default",
};

/**
 * Badge metode pembayaran yang dipakai bersama oleh Dashboard dan Riwayat.
 * Satu sumber warna supaya label metode tetap konsisten di seluruh aplikasi.
 */
export function MetodeBayarBadge({ metode }: { metode: string }) {
  return <Badge tone={METODE_TONE[metode] ?? "default"}>{metode}</Badge>;
}
