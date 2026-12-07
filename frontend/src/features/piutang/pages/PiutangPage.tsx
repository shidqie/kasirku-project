import { useState } from "react";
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
        <Input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama atau telepon pelanggan..."
          aria-label="Cari pelanggan"
          className="max-w-sm"
        />
        <Button onClick={() => setOpenAdd(true)}>+ Catat Kasbon</Button>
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
                  <span className="flex items-center gap-1.5">
                    <Badge tone="warning">{row.jumlahBonAktif} bon aktif</Badge>
                    <span>Limit {formatRupiah(row.limitPiutang)}</span>
                  </span>
                }
                trailing={
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-sm font-semibold text-danger">
                        {formatRupiah(row.totalSisa)}
                      </p>
                      <p className="text-[11px] text-app-muted">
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
