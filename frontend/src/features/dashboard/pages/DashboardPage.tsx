import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/Skeleton";
import { Card, CardContent } from "@/components/ui";
import { qrisApi } from "@/features/qris";
import { usePageScrollLockOnMobile } from "@/features/transaksi/hooks/usePageScrollLockOnMobile";
import { useAuthStore } from "@/stores/auth.store";
import { subscribeTransaksi } from "@/lib/realtime";
import { GreetingHeader } from "../components/GreetingHeader";
import { RevenueSummary } from "../components/RevenueSummary";
import { PriceChangeList } from "../components/PriceChangeList";
import { TransactionList } from "../components/TransactionList";
import { useDashboardSummary } from "../hooks/useDashboard";

/** Sapaan cukup nama depan supaya tidak memakan dua baris di HP. */
const namaDepan = (nama: string) => nama.trim().split(/\s+/)[0] ?? "";

/**
 * Sel yang tingginya dibagi dari sisa layar. Isi yang melebihi tinggi sel
 * dipotong dengan efek memudar di bawah, tanpa scroll.
 */
const SEL_LIST =
  "min-h-0 min-w-0 overflow-hidden [mask-image:linear-gradient(to_bottom,black_calc(100%_-_1.5rem),transparent)]";

export function DashboardPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  usePageScrollLockOnMobile(pageRef);

  const { data, loading, error, refetch } = useDashboardSummary();
  const user = useAuthStore((s) => s.user);
  const [waitingCount, setWaitingCount] = useState<number>(0);

  // Perbarui ringkasan saat ada pembayaran/transaksi baru (SSE). Tanpa SSE,
  // ringkasan tetap dimuat ulang saat halaman dibuka.
  useEffect(() => {
    const unsubscribe = subscribeTransaksi(() => refetch());
    return () => unsubscribe?.();
  }, [refetch]);

  // Tunggu ringkasan selesai dimuat dulu; API QRIS hanya dipanggil jika
  // ringkasan tidak membawa angka verifikasi. Mencegah request ganda dan
  // hasil lama menimpa hasil baru.
  useEffect(() => {
    if (loading) return;
    if (typeof data?.waitingVerificationQris === "number") {
      setWaitingCount(data.waitingVerificationQris);
      return;
    }
    let aktif = true;
    qrisApi
      .getWaitingPayments()
      .then((list) => aktif && setWaitingCount(list.length))
      .catch(() => aktif && setWaitingCount(0));
    return () => {
      aktif = false;
    };
  }, [loading, data?.waitingVerificationQris]);

  const ringkasan = (
    <div className="space-y-4">
      {loading ? (
        <Skeleton className="h-36 w-full" />
      ) : error || !data ? (
        <p className="text-sm text-danger">
          Ringkasan hari ini gagal dimuat. Muat ulang halaman untuk mencoba lagi.
        </p>
      ) : (
        <>
          <RevenueSummary {...data} />
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Link
              to="/persediaan/stok"
              className="rounded-xl border border-app-border bg-app-surface px-3 py-2.5 hover:bg-app-subtle"
            >
              <p className="text-[11px] text-app-muted">Stok menipis</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-warning">
                {data.stokMenipis ?? 0}
              </p>
            </Link>
            <Link
              to="/persediaan/stok"
              className="rounded-xl border border-app-border bg-app-surface px-3 py-2.5 hover:bg-app-subtle"
            >
              <p className="text-[11px] text-app-muted">Stok habis</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-danger">
                {data.stokHabis ?? 0}
              </p>
            </Link>
            <Link
              to="/persediaan/supplier"
              className="rounded-xl border border-app-border bg-app-surface px-3 py-2.5 hover:bg-app-subtle"
            >
              <p className="text-[11px] text-app-muted">Supplier datang</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-app-text">
                {data.supplierDatangHariIni ?? 0}
              </p>
            </Link>
          </div>
        </>
      )}

      {waitingCount > 0 && (
        <Card>
          <CardContent className="flex items-center justify-between gap-3 py-3.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-app-muted">Pembayaran QRIS</p>
              <p className="text-sm font-semibold text-app-text">
                {waitingCount} menunggu verifikasi
              </p>
            </div>
            {/* Link bergaya tombol: tidak lagi <a><button>, yang tidak valid. */}
            <Link
              to="/verifikasi-pembayaran"
              className="inline-flex h-9 shrink-0 items-center rounded-full border border-app-border px-4 text-sm font-medium text-app-text hover:bg-app-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-text"
            >
              Lihat pembayaran
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  );

  return (
    // Halaman setinggi layar, tanpa scroll sama sekali. Sapaan dan ringkasan
    // mengambil tinggi sesuai isinya; sisanya dibagi rata untuk dua list.
    // --page-offset = tinggi header aplikasi + bottom nav (set di layout, default 7rem).
    <div
      ref={pageRef}
      className="mx-auto flex w-full min-w-0 max-w-md flex-col gap-4 overflow-hidden sm:max-w-lg lg:max-w-none lg:gap-6 h-[calc(100dvh-var(--page-offset,7rem))]"
    >
      <div className="shrink-0">
        {loading ? (
          <Skeleton className="h-12 w-48" />
        ) : error || !data ? null : (
          <GreetingHeader nama={namaDepan(data.namaPengguna || user?.nama || "")} />
        )}
      </div>

      {/* Mobile: ringkasan, lalu dua list berbagi sisa tinggi (masing-masing 1/2).
          Desktop (lg): dua baris sama tinggi; atas = ringkasan | perubahan harga,
          bawah = transaksi selebar penuh. */}
      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:grid lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
        <div className="shrink-0 overflow-hidden lg:min-h-0 lg:shrink">{ringkasan}</div>

        <div className="grid min-h-0 flex-1 grid-rows-2 gap-4 lg:contents">
          <div className={SEL_LIST}>
            <PriceChangeList />
          </div>
          <div className={`${SEL_LIST} lg:col-span-2 lg:row-start-2`}>
            <TransactionList />
          </div>
        </div>
      </div>
    </div>
  );
}