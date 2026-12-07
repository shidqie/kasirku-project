import { Skeleton } from "@/components/ui/Skeleton";
import { useRiwayatTransaksi } from "../hooks/useDashboard";
import { Section } from "./Section";
import { TransactionRow } from "./TransactionRow";

export function TransactionList() {
  const { data, loading } = useRiwayatTransaksi();

  return (
    <Section judul="Riwayat Transaksi" to="/riwayat">
      {loading ? (
        <Skeleton className="h-40 w-full" />
      ) : !data || data.length === 0 ? (
        <p className="text-sm text-slate-400">Belum ada transaksi.</p>
      ) : (
        <ul>
          {data.map((t) => (
            <TransactionRow key={t.id} trx={t} />
          ))}
        </ul>
      )}
    </Section>
  );
}