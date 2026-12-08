import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button, Card, CardContent } from "@/components/ui";
import { qrisApi } from "@/features/qris/api";
import { useAuthStore } from "@/stores/auth.store";
import { GreetingHeader } from "../components/GreetingHeader";
import { RevenueSummary } from "../components/RevenueSummary";
import { PriceChangeList } from "../components/PriceChangeList";
import { TransactionList } from "../components/TransactionList";
import { useDashboardSummary } from "../hooks/useDashboard";

export function DashboardPage() {
  const { data, loading, error } = useDashboardSummary();
  const user = useAuthStore((s) => s.user);
  const [waitingCount, setWaitingCount] = useState<number>(0);

  useEffect(() => {
    if (typeof data?.waitingVerificationQris === "number") {
      setWaitingCount(data.waitingVerificationQris);
      return;
    }
    qrisApi
      .getWaitingPayments()
      .then((list) => setWaitingCount(list.length))
      .catch(() => {});
  }, [data?.waitingVerificationQris]);

  return (
    <div className="mx-auto max-w-md space-y-6 pb-4 sm:max-w-lg lg:max-w-none lg:space-y-8">
      {/* Sapaan */}
      {loading ? (
        <Skeleton className="h-12 w-48" />
      ) : error || !data ? null : (
        <GreetingHeader nama={data.namaPengguna || user?.nama || ""} />
      )}

      {/* Mobile: satu kolom. Desktop (lg): ringkasan di kiri, perubahan harga di kanan. */}
      <div className="space-y-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
        <div className="space-y-6">
          {loading ? (
            <Skeleton className="h-36 w-full" />
          ) : error || !data ? (
            <p className="text-sm text-danger">
              Ringkasan hari ini gagal dimuat. Muat ulang halaman untuk mencoba
              lagi.
            </p>
          ) : (
            <RevenueSummary {...data} />
          )}

          {waitingCount > 0 && (
            <Card>
              <CardContent className="flex items-center justify-between gap-3 py-3.5">
                <div>
                  <p className="text-xs font-medium text-app-muted">
                    Pembayaran QRIS
                  </p>
                  <p className="text-sm font-semibold text-app-text">
                    {waitingCount} Menunggu Verifikasi
                  </p>
                </div>
                <Link to="/verifikasi-pembayaran">
                  <Button size="sm" variant="outline">
                    Lihat Pembayaran
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}
        </div>

        <PriceChangeList />
      </div>

      <TransactionList />
    </div>
  );
}