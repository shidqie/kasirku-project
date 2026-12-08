import type { ReactNode } from "react";
import { formatRupiah } from "@/lib/format";
import { Card } from "@/components/ui/Card";

type StatCardProps = {
  label: string;
  value: ReactNode;
  suffix?: ReactNode;
  valueClassName?: string;
};

function StatCard({ label, value, suffix, valueClassName = "" }: StatCardProps) {
  return (
    <Card>
      <div className="flex flex-col gap-2 p-5">
        <span className="text-sm text-app-muted">{label}</span>
        <div className="flex items-baseline gap-1.5">
          <span className={`text-3xl font-semibold tracking-tight ${valueClassName}`}>
            {value}
          </span>
          {suffix && <span className="text-base text-app-muted">{suffix}</span>}
        </div>
      </div>
    </Card>
  );
}

type PiutangSummaryProps = {
  totalPelanggan: number;
  totalSisa: number;
  pelangganBerhutang: number;
};

export function PiutangSummary({
  totalPelanggan,
  totalSisa,
  pelangganBerhutang,
}: PiutangSummaryProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <StatCard label="Total pelanggan" value={totalPelanggan} suffix="orang" />
      <StatCard
        label="Total saldo piutang"
        value={formatRupiah(totalSisa)}
        valueClassName="text-danger"
      />
      <StatCard
        label="Pelanggan berutang"
        value={pelangganBerhutang}
        suffix={`dari ${totalPelanggan} orang`}
        valueClassName="text-warning"
      />
    </div>
  );
}