import { Link } from "react-router-dom";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatRupiah } from "@/lib/format";
import { usePerubahanHarga } from "../hooks/useDashboard";

export function PriceChangeList() {
  const { data, loading } = usePerubahanHarga();

  return (
    <section className="flex h-full min-h-0 flex-col border-t border-app-border pt-5">
      <div className="flex shrink-0 items-baseline justify-between gap-3 pb-3">
        <h2 className="text-lg font-bold tracking-tight text-app-text">
          Perubahan Harga
        </h2>
        <Link
          to="/harga"
          className="shrink-0 text-sm font-medium text-app-text underline-offset-4 hover:underline"
        >
          Lihat semua
        </Link>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {loading ? (
          <Skeleton className="h-24 w-full" />
        ) : !data || data.length === 0 ? (
          <p className="text-sm text-app-muted">Belum ada perubahan harga.</p>
        ) : (
          <ul className="divide-y divide-app-border">
            {data.map((i) => {
              const selisih = i.hargaBaru - i.hargaLama;
              const naik = selisih > 0;
              const turun = selisih < 0;
              const persen =
                i.hargaLama === 0 ? 0 : (Math.abs(selisih) / i.hargaLama) * 100;
              const tone: BadgeTone = naik ? "danger" : turun ? "success" : "default";
              const arah = naik ? "▲" : turun ? "▼" : "–";
              const persenTeks = persen.toLocaleString("id-ID", {
                maximumFractionDigits: 1,
              });

              return (
                <li
                  key={i.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-app-text" title={i.nama}>
                      {i.nama}
                    </p>
                    <p className="text-xs tabular-nums text-app-muted line-through">
                      {formatRupiah(i.hargaLama)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="text-sm font-semibold tabular-nums text-app-text">
                      {formatRupiah(i.hargaBaru)}
                    </span>
                    <Badge tone={tone} className="tabular-nums">
                      <span className="sr-only">
                        {naik ? "Naik" : turun ? "Turun" : "Tidak berubah"}
                      </span>
                      <span aria-hidden="true">
                        {arah} {persenTeks}%
                      </span>
                    </Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
