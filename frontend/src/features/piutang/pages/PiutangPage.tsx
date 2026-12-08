import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "@/hooks/useDebounce";
import { formatRupiah } from "@/lib/format";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Empty } from "@/components/ui/Empty";
import { Input } from "@/components/ui/Input";
import { ListRow } from "@/components/ui/ListRow";
import { Skeleton } from "@/components/ui/Skeleton";
import { usePiutang } from "../hooks/usePiutang";
import { usePayKasbon } from "../hooks/usePayKasbon";
import { PiutangSummary } from "../components/PiutangSummary";
import { PiutangRowMenu } from "../components/PiutangRowMenu";
import { PiutangHeaderMenu } from "../components/PiutangHeaderMenu";
import { AddKasbonForm } from "../components/AddKasbonForm";

export function PiutangPage() {
  const [search, setSearch] = useState("");
  const [openAdd, setOpenAdd] = useState(false);
  const debounced = useDebounce(search, 250);
  const navigate = useNavigate();

  const { data, loading, reload } = usePiutang(debounced);
  const { pay } = usePayKasbon(reload);

  // Asumsi: ringkasan.jumlahPelanggan = total semua pelanggan,
  // sedangkan items = pelanggan yang punya riwayat piutang.
  const pelangganBerhutang = useMemo(
    () => data?.items.filter((r) => r.totalSisa > 0).length ?? 0,
    [data],
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 text-2xl font-bold leading-tight tracking-tight">
          Piutang &amp; Kasbon
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          <PiutangHeaderMenu />
          <Button onClick={() => setOpenAdd(true)}>
            Tambah kasbon
          </Button>
        </div>
      </header>

      {/* Ringkasan */}
      <PiutangSummary
        totalPelanggan={data?.ringkasan.jumlahPelanggan ?? 0}
        totalSisa={data?.ringkasan.totalSisa ?? 0}
        pelangganBerhutang={pelangganBerhutang}
      />

      {/* Pencarian */}
      <div className="w-full sm:max-w-sm">
        <Input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama atau telepon pelanggan..."
          aria-label="Cari pelanggan"
          leadingIcon={
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          }
        />
      </div>

      {/* Daftar */}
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
        <Card>
          <div className="px-4">
            {data.items.map((row) => (
              <ListRow
                key={row.pelangganId}
                className="items-center"
                title={
                  <button
                    type="button"
                    onClick={() => navigate(`/piutang/${row.pelangganId}`)}
                    className="text-left hover:underline"
                  >
                    {row.nama}
                  </button>
                }
                description={
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    <Badge tone="warning">{row.jumlahBonAktif} bon aktif</Badge>
                    <span className="whitespace-nowrap">
                      Limit {formatRupiah(row.limitPiutang)}
                    </span>
                  </span>
                }
                trailing={
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="whitespace-nowrap text-sm font-semibold text-danger">
                        {formatRupiah(row.totalSisa)}
                      </p>
                      <p className="whitespace-nowrap text-[11px] text-app-muted">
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
                }
              />
            ))}
          </div>
        </Card>
      )}

      <AddKasbonForm
        open={openAdd}
        onClose={() => setOpenAdd(false)}
        onSuccess={reload}
      />
    </div>
  );
}