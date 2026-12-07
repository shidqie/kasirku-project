import { Section } from "@/components/ui/Section";
import { Skeleton } from "@/components/ui/Skeleton";
import { usePerubahanHarga } from "../hooks/useDashboard";
import { PriceChangeCard } from "./PriceChangeCard";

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
