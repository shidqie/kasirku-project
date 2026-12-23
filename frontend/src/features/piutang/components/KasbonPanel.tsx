import { formatRupiah, formatTanggal } from "@/lib/format";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { PiutangKasbon } from "../types";

interface KasbonPanelProps {
  kasbon: PiutangKasbon;
  onPayItem: (kasbon: PiutangKasbon) => void;
  onPayNota: (kasbon: PiutangKasbon) => void;
}

const STATUS_TONE: Record<PiutangKasbon["status"], BadgeTone> = {
  BELUM_LUNAS: "danger",
  SEBAGIAN: "warning",
  LUNAS: "success",
};

export function KasbonPanel({ kasbon, onPayItem, onPayNota }: KasbonPanelProps) {
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono-label text-xs font-semibold text-app-text">
              {kasbon.kodeBon}
            </p>
            <p className="text-xs text-app-muted">
              {formatTanggal(kasbon.createdAt)}
            </p>
          </div>
          <Badge tone={STATUS_TONE[kasbon.status]}>
            {kasbon.status.replace("_", " ")}
          </Badge>
        </div>

        <div className="divide-y divide-app-border text-sm">
          {kasbon.items.map((item) => (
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
              {formatRupiah(kasbon.sisa)}
            </span>
          </div>
          {kasbon.status !== "LUNAS" && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onPayItem(kasbon)}
              >
                Bayar per Item
              </Button>
              <Button size="sm" onClick={() => onPayNota(kasbon)}>
                Bayar Nota
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
