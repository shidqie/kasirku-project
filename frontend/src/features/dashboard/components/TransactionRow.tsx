import { ListRow } from "@/components/ui/ListRow";
import { MetodeBayarBadge } from "@/components/shared/MetodeBayarBadge";
import { formatRupiah } from "@/lib/format";
import type { TransactionItem } from "../types";

const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function formatWaktu(iso: string) {
  const d = new Date(iso);
  const jj = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}, ${jj}.${mm}`;
}

export function TransactionRow({ trx }: { trx: TransactionItem }) {
  return (
    <ListRow
      className="items-center py-3"
      title={trx.kode}
      description={<span>{formatWaktu(trx.createdAt)}</span>}
      leading={
        <MetodeBayarBadge metode={trx.metodeBayar} />
      }
      trailing={
        <p className="text-base font-bold text-app-text">{formatRupiah(trx.total)}</p>
      }
    />
  );
}
