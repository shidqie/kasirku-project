import { Stat, StatGroup } from "@/components/ui/Stat";
import { formatRupiah } from "@/lib/format";

type PiutangSummaryProps = {
  totalPelanggan: number;
  totalSisa: number;
  pelangganBerhutang: number;
  melebihiLimit: number;
};

/**
 * Ringkasan piutang. Memakai StatGroup + Stat dari components/ui,
 * sama dengan ringkasan Riwayat Transaksi (tidak ada Stat lokal lagi).
 */
export function PiutangSummary({
  totalPelanggan,
  totalSisa,
  pelangganBerhutang,
  melebihiLimit,
}: PiutangSummaryProps) {
  return (
    <StatGroup cols={4}>
      <Stat
        label="Total Saldo Piutang"
        value={formatRupiah(totalSisa)}
        valueClassName={totalSisa > 0 ? "text-danger" : undefined}
      />
      <Stat label="Total Pelanggan" value={totalPelanggan} suffix="orang" />
      <Stat
        label="Pelanggan Berutang"
        value={pelangganBerhutang}
        suffix={`dari ${totalPelanggan} orang`}
        valueClassName={pelangganBerhutang > 0 ? "text-warning" : undefined}
      />
      <Stat
        label="Melebihi Limit"
        value={melebihiLimit}
        suffix="orang"
        valueClassName={melebihiLimit > 0 ? "text-danger" : undefined}
      />
    </StatGroup>
  );
}