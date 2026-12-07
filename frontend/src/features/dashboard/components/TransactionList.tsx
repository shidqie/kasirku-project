import { Section } from "@/components/ui/Section";
import { Skeleton } from "@/components/ui/Skeleton";
import { useRiwayatTransaksi } from "../hooks/useDashboard";
import { TransactionRow } from "./TransactionRow";

export function TransactionList() {
  const { data, loading } = useRiwayatTransaksi();

  return (
    <Section
      title="Riwayat Transaksi"
      to="/riwayat"
      className="border-t border-app-border pt-5"
      titleClassName="text-lg font-bold tracking-tight"
      contentClassName="mt-4"
    >
      {loading ? (
        <Skeleton className="h-40 w-full" />
      ) : !data || data.length === 0 ? (
        <p className="text-sm text-app-muted">Belum ada transaksi.</p>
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
