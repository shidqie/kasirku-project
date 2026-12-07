import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { ListRow } from "@/components/ui/ListRow";
import type { MetodeBayar, TransactionItem } from "../types";
import { rupiah } from "./RevenueSummary";

const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const METODE_TONE: Record<MetodeBayar, BadgeTone> = {
  TUNAI: "success",
  QRIS: "info",
  KASBON: "warning",
  TRANSFER: "default",
};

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
        <Badge tone={METODE_TONE[trx.metodeBayar]}>{trx.metodeBayar}</Badge>
      }
      trailing={
        <p className="text-base font-bold text-app-text">{rupiah(trx.total)}</p>
      }
    />
  );
}
