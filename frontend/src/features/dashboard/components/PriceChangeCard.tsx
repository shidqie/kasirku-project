import { Card, CardContent } from "@/components/ui/Card";
import { formatRupiah } from "@/lib/format";
import type { PriceChange } from "../types";

export function PriceChangeCard({ nama, hargaBaru, hargaLama }: PriceChange) {
  const naik = hargaBaru > hargaLama;
  const persen =
    hargaLama === 0 ? 0 : (Math.abs(hargaBaru - hargaLama) / hargaLama) * 100;
  const warna = naik ? "text-danger" : "text-success";

  return (
    <Card className="w-40 shrink-0">
      <CardContent className="p-3">
        <h3 className="truncate text-sm font-medium text-app-text">{nama}</h3>
        <p className="mt-2 text-lg font-semibold text-app-text">
          {formatRupiah(hargaBaru)}
        </p>
        <p className="text-xs text-app-muted line-through">
          {formatRupiah(hargaLama)}
        </p>
        <p className={`mt-1 text-sm font-medium ${warna}`}>
          {naik ? "▲" : "▼"}{" "}
          {persen.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%
        </p>
      </CardContent>
    </Card>
  );
}
