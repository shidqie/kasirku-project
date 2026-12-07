import { formatRupiah, formatTanggal } from "@/lib/format";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { PiutangBon } from "../types";

interface BonPanelProps {
  bon: PiutangBon;
  onPayItem: (bon: PiutangBon) => void;
  onPayNota: (bon: PiutangBon) => void;
}

const STATUS_TONE: Record<PiutangBon["status"], BadgeTone> = {
  BELUM_LUNAS: "danger",
  SEBAGIAN: "warning",
  LUNAS: "success",
};

export function BonPanel({ bon, onPayItem, onPayNota }: BonPanelProps) {
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono-label text-xs font-semibold text-app-text">
              {bon.kodeBon}
            </p>
            <p className="text-xs text-app-muted">
              {formatTanggal(bon.createdAt)}
            </p>
          </div>
          <Badge tone={STATUS_TONE[bon.status]}>
            {bon.status.replace("_", " ")}
          </Badge>
        </div>

        <div className="divide-y divide-app-border text-sm">
          {bon.items.map((item) => (
            <div key={item.id} className="flex items-center justify-between py-1.5">
              <span
                className={
                  item.lunas
                    ? "text-app-muted line-through"
                    : "text-app-text"
                }
              >
                {item.namaItem} × {item.qty}
              </span>
              <span className="font-medium text-app-text">
                {formatRupiah(item.subtotal)}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-app-border pt-3 text-sm">
          <div>
            <span className="text-app-muted">Sisa: </span>
            <span className="font-semibold text-danger">
              {formatRupiah(bon.sisa)}
            </span>
          </div>
          {bon.status !== "LUNAS" && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onPayItem(bon)}
              >
                Bayar per Item
              </Button>
              <Button size="sm" onClick={() => onPayNota(bon)}>
                Bayar Nota
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
