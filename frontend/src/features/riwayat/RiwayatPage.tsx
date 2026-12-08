import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "@/lib/api-client";
import { formatRupiah, formatTanggal } from "@/lib/format";
import {
  Badge,
  type BadgeTone,
  Button,
  Card,
  Empty,
  ListRow,
  PageHeader,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
} from "@/components/ui";
import { qrisApi } from "@/features/qris/api";
import type { PaymentStatus, QrisPaymentRecord } from "@/features/qris/types";

interface TransaksiRow {
  id: string;
  kode: string;
  metodeBayar: string;
  paymentStatus?: "PENDING" | "PAID" | "CANCELLED";
  total: number;
  createdAt: string;
}

const METODE_TONE: Record<string, BadgeTone> = {
  TUNAI: "success",
  QRIS: "info",
  KASBON: "warning",
  TRANSFER: "default",
};

const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; tone: BadgeTone }
> = {
  PENDING: { label: "Menunggu Bukti", tone: "default" },
  WAITING_VERIFICATION: { label: "Menunggu Verifikasi", tone: "warning" },
  SUCCESS: { label: "Berhasil", tone: "success" },
  REJECTED: { label: "Ditolak", tone: "danger" },
  EXPIRED: { label: "Kedaluwarsa", tone: "default" },
  CANCELLED: { label: "Dibatalkan", tone: "default" },
};

export function RiwayatPage() {
  const [tab, setTab] = useState("transaksi");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [items, setItems] = useState<TransaksiRow[]>([]);
  const [payments, setPayments] = useState<QrisPaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    setLoading(true);
    if (tab === "transaksi") {
      apiFetch<TransaksiRow[]>("/transaksi")
        .then(setItems)
        .catch(() => setItems([]))
        .finally(() => setLoading(false));
    } else {
      qrisApi
        .getPaymentHistory(statusFilter)
        .then(setPayments)
        .catch(() => setPayments([]))
        .finally(() => setLoading(false));
    }
  }, [tab, statusFilter]);

  const transaksiContent = loading ? (
    <div className="space-y-3">
      <Skeleton className="h-14" />
      <Skeleton className="h-14" />
    </div>
  ) : items.length === 0 ? (
    <Empty title="Belum ada riwayat transaksi" />
  ) : (
    <Card>
      <div className="px-4">
        {items.map((t) => (
          <ListRow
            key={t.id}
            className="items-center"
            title={<span className="font-mono-label text-xs">{t.kode}</span>}
            description={`${formatTanggal(t.createdAt)} · ${t.metodeBayar}${
              t.paymentStatus === "PENDING" ? " (Belum Lunas)" : ""
            }`}
            leading={
              <Badge tone={METODE_TONE[t.metodeBayar] ?? "default"}>
                {t.metodeBayar}
              </Badge>
            }
            trailing={
              <p className="text-sm font-semibold text-app-text">
                {formatRupiah(t.total)}
              </p>
            }
          />
        ))}
      </div>
    </Card>
  );

  const qrisContent = (
    <div className="space-y-4">
      <div className="flex justify-end">
        <div className="w-full max-w-[220px]">
          <Select
            aria-label="Filter status pembayaran"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: "ALL", label: "Semua Status" },
              { value: "WAITING_VERIFICATION", label: "Menunggu Verifikasi" },
              { value: "SUCCESS", label: "Berhasil" },
              { value: "REJECTED", label: "Ditolak" },
            ]}
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : payments.length === 0 ? (
        <Empty title="Belum ada riwayat pembayaran QRIS" />
      ) : (
        <Card className="overflow-hidden p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tanggal</TableHead>
                <TableHead>No. Transaksi</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead>Metode</TableHead>
                <TableHead>Nominal</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Verifikator</TableHead>
                <TableHead className="text-right">Detail</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((p) => {
                const meta = PAYMENT_STATUS_META[p.status];
                return (
                  <TableRow key={p.id}>
                    <TableCell className="text-xs text-app-muted">
                      {formatTanggal(p.createdAt)}
                    </TableCell>
                    <TableCell className="font-mono-label text-xs font-semibold">
                      {p.transaction.kode}
                    </TableCell>
                    <TableCell className="font-mono-label text-xs text-app-muted">
                      {p.paymentReference}
                    </TableCell>
                    <TableCell>
                      <Badge tone="info">QRIS {p.qrisType ?? "STATIC"}</Badge>
                    </TableCell>
                    <TableCell className="font-semibold tabular-nums">
                      {formatRupiah(p.amount)}
                    </TableCell>
                    <TableCell>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-app-muted">
                      {p.verifier?.nama ?? "-"}
                      {p.verifiedAt ? ` · ${formatTanggal(p.verifiedAt)}` : ""}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => navigate(`/qris/${p.id}`)}
                      >
                        Buka
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-10">
      <PageHeader
        title="Riwayat Transaksi & Pembayaran"
        description="Pantau transaksi kasir dan riwayat verifikasi QRIS statis."
      />

      <Tabs
        value={tab}
        onValueChange={setTab}
        items={[
          { id: "transaksi", label: "Transaksi", content: transaksiContent },
          { id: "qris", label: "Pembayaran QRIS", content: qrisContent },
        ]}
      />
    </div>
  );
}
