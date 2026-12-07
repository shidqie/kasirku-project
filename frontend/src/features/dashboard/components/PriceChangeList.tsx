import { Skeleton } from "@/components/ui/Skeleton";
import { usePerubahanHarga } from "../hooks/useDashboard";
import { PriceChangeCard } from "./PriceChangeCard";
import { Section } from "./Section";

export function PriceChangeList() {
  const { data, loading } = usePerubahanHarga();

  return (
    <Section judul="Perubahan Harga" to="/harga">
      {loading ? (
        <Skeleton className="h-24 w-full" />
      ) : !data || data.length === 0 ? (
        <p className="text-sm text-slate-400">Belum ada perubahan harga.</p>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-0 lg:overflow-visible lg:px-0">
          <div className="flex snap-x gap-3 pb-1 lg:flex-wrap">
            {data.map((i) => (
              <PriceChangeCard key={i.id} {...i} />
            ))}
          </div>
        </div>
      )}
    </Section>
  );
}
