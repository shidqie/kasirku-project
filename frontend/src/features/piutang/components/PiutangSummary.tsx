import { formatRupiah } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/Card";
import { Stat } from "@/components/ui/Stat";

interface PiutangSummaryProps {
  totalSisa: number;
  totalTerbayar: number;
  jumlahPelanggan: number;
}

export function PiutangSummary({
  totalSisa,
  totalTerbayar,
  jumlahPelanggan,
}: PiutangSummaryProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Card>
        <CardContent className="p-4">
          <Stat
            label="Total Sisa Piutang"
            value={
              <span className="text-xl text-danger">{formatRupiah(totalSisa)}</span>
            }
          />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <Stat
            label="Sudah Terbayar"
            value={
              <span className="text-xl text-success">{formatRupiah(totalTerbayar)}</span>
            }
          />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <Stat
            label="Pelanggan Berhutang"
            value={<span className="text-xl">{jumlahPelanggan} orang</span>}
          />
        </CardContent>
      </Card>
    </div>
  );
}
