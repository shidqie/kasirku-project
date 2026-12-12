export function formatRupiah(nominal: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(nominal);
}

export function formatAngka(nominal: number): string {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(nominal);
}

export function formatTanggal(iso: string | Date): string {
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Tanggal + jam (mis. "11 Des 2026, 14.05") untuk tabel riwayat transaksi. */
export function formatTanggalWaktu(iso: string | Date): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Tanggal ringkas untuk daftar/tabel. Mengembalikan "-" saat nilai kosong
 * atau tidak valid, sehingga tidak perlu pengecekan di setiap pemanggil.
 */
export function formatTanggalSingkat(iso?: string | Date | null): string {
  if (!iso) return "-";
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
