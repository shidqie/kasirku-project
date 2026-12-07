import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "@/hooks/useDebounce";
import { formatRupiah } from "@/lib/format";
import { Empty } from "@/components/ui/Empty";
import { Skeleton } from "@/components/ui/Skeleton";
import { usePiutang } from "../hooks/usePiutang";
import { usePayKasbon } from "../hooks/usePayKasbon";
import { PiutangSummary } from "../components/PiutangSummary";
import { PiutangRowMenu } from "../components/PiutangRowMenu";
import { AddKasbonForm } from "../components/AddKasbonForm";

export function PiutangPage() {
  const [search, setSearch] = useState("");
  const [openAdd, setOpenAdd] = useState(false);
  const debounced = useDebounce(search, 250);
  const navigate = useNavigate();

  const { data, loading, reload } = usePiutang(debounced);
  const { pay } = usePayKasbon(reload);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama atau telepon pelanggan..."
          className="w-full max-w-sm rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-neutral-500"
        />
        <button
          type="button"
          onClick={() => setOpenAdd(true)}
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
        >
          + Catat Kasbon
        </button>
      </div>

      <PiutangSummary
        totalSisa={data?.ringkasan.totalSisa ?? 0}
        totalTerbayar={data?.ringkasan.totalTerbayar ?? 0}
        jumlahPelanggan={data?.ringkasan.jumlahPelanggan ?? 0}
      />

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : !data || data.items.length === 0 ? (
        <Empty
          title="Belum ada data piutang"
          description="Catat kasbon baru atau pilih metode Kasbon saat checkout di Kasir."
        />
      ) : (
        <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900">
          {data.items.map((row) => (
            <div
              key={row.pelangganId}
              className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/50"
            >
              <button
                type="button"
                onClick={() => navigate(`/piutang/${row.pelangganId}`)}
                className="min-w-0 flex-1 text-left"
              >
                <p className="font-medium text-neutral-900 dark:text-neutral-100">{row.nama}</p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {row.jumlahBonAktif} bon aktif · Limit {formatRupiah(row.limitPiutang)}
                </p>
              </button>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-sm font-semibold text-red-600 dark:text-red-400">
                    {formatRupiah(row.totalSisa)}
                  </p>
                  <p className="text-[11px] text-neutral-400 dark:text-neutral-500">
                    Terbayar {formatRupiah(row.totalTerbayar)}
                  </p>
                </div>
                <PiutangRowMenu
                  onViewDetail={() => navigate(`/piutang/${row.pelangganId}`)}
                  onPayAll={() =>
                    pay(row.pelangganId, { mode: "SEMUA", metode: "TUNAI" })
                  }
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <AddKasbonForm
        open={openAdd}
        onClose={() => setOpenAdd(false)}
        onSuccess={reload}
      />
    </div>
  );
}
