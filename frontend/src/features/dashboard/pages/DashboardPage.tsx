import { Skeleton } from "@/components/ui/Skeleton";
import { GreetingHeader } from "../components/GreetingHeader";
import { RevenueSummary } from "../components/RevenueSummary";
import { PriceChangeList } from "../components/PriceChangeList";
import { TransactionList } from "../components/TransactionList";
import { useDashboardSummary } from "../hooks/useDashboard";

export function DashboardPage() {
  const { data, loading, error } = useDashboardSummary();

  return (
    <div className="mx-auto max-w-md space-y-6 pb-4 sm:max-w-lg lg:max-w-none lg:space-y-8">
      {loading ? (
        <Skeleton className="h-12 w-48" />
      ) : error || !data ? null : (
        <GreetingHeader nama={data.namaPengguna} />
      )}

      <div className="space-y-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
        {loading ? (
          <Skeleton className="h-36 w-full" />
        ) : error || !data ? (
          <p className="text-sm text-red-600 dark:text-red-400">
            Ringkasan hari ini gagal dimuat. Muat ulang halaman untuk mencoba lagi.
          </p>
        ) : (
          <RevenueSummary {...data} />
        )}
        <PriceChangeList />
      </div>

      <TransactionList />
    </div>
  );
}