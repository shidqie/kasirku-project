import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Section } from "@/components/ui/Section";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatRupiah } from "@/lib/format";
import { usePerubahanHarga } from "../hooks/useDashboard";

export function PriceChangeList() {
  const { data, loading } = usePerubahanHarga();

  return (
    <Section
      title="Perubahan Harga"
      to="/harga"
      className="border-t border-app-border pt-5"
      titleClassName="text-lg font-bold tracking-tight"
      contentClassName="mt-4"
    >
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
    </Section>
  );
}
