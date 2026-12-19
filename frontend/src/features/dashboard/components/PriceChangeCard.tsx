import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Card, CardContent, CardTitle } from "@/components/ui/Card";
import { formatRupiah } from "@/lib/format";
import type { PriceChange } from "../types";

export function PriceChangeCard({ nama, hargaBaru, hargaLama }: PriceChange) {
  const selisih = hargaBaru - hargaLama;
  const naik = selisih > 0;
  const turun = selisih < 0;
  const persen =
    hargaLama === 0 ? 0 : (Math.abs(selisih) / hargaLama) * 100;

  // Harga naik = merah (modal bertambah), turun = hijau, sama = netral.
  const tone: BadgeTone = naik ? "danger" : turun ? "success" : "default";
  const arah = naik ? "▲" : turun ? "▼" : "–";
  const persenTeks = persen.toLocaleString("id-ID", { maximumFractionDigits: 1 });

  return (
    <Card className="w-40 shrink-0 rounded-xl">
      <CardContent className="space-y-1 p-3">
        <CardTitle className="truncate font-medium" title={nama}>
          {nama}
        </CardTitle>

        <p className="pt-1 text-lg font-semibold tabular-nums text-app-text">
          {formatRupiah(hargaBaru)}
        </p>
        <p className="text-xs tabular-nums text-app-muted line-through">
          {formatRupiah(hargaLama)}
        </p>

        <Badge
          tone={tone}
          className="mt-1 tabular-nums"
        >
          <span className="sr-only">
            {naik ? "Naik" : turun ? "Turun" : "Tidak berubah"}
          </span>
          <span aria-hidden="true">
            {arah} {persenTeks}%
          </span>
        </Badge>
      </CardContent>
    </Card>
  );
}