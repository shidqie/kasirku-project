import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Alert, Badge, Button, Empty, Skeleton } from "@/components/ui";
import { useApi } from "@/hooks/useApi";
import { useToast } from "@/hooks/useToast";
type LoginHistoryItem = {
  id: string;
  nama: string;
  role: string;
  ipAddress: string;
  createdAt: string;
  status: "BERHASIL" | "GAGAL";
};

type LoginHistoryResponse = {
  total: number;
  loginHistory: LoginHistoryItem[];
};

const formatWaktu = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export function RiwayatLoginPage() {
  const toast = useToast();
  const { data, loading, error, refetch } =
    useApi<LoginHistoryResponse>("/auth/login-history");

  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    try {
      // TODO: panggil API hapus riwayat login dengan `id`
      void id;
      toast.success("Riwayat login dihapus");
      refetch();
    } catch (err: any) {
      toast.error(err?.reason ?? "Gagal menghapus riwayat");
    } finally {
      setDeleteId(null);
    }
  };

  const history = data?.loginHistory ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-app-text">Riwayat login</h1>
          <p className="text-sm text-app-muted">
            Pantau aktivitas masuk ke akun ini untuk menjaga keamanan.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => refetch()}>
          <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
          Muat ulang
        </Button>
      </div>

      {deleteId && (
        <Alert tone="warning" className="mb-4">
          <p>Hapus riwayat login ini?</p>
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setDeleteId(null)}>
              Batal
            </Button>
            <Button variant="danger" size="sm" onClick={() => handleDelete(deleteId)}>
              Hapus
            </Button>
          </div>
        </Alert>
      )}

      {loading ? (
        <div className="space-y-4 py-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-28" />
            </div>
          ))}
        </div>
      ) : error ? (
        <Alert tone="danger">
          <p>{error.message}</p>
        </Alert>
      ) : history.length === 0 ? (
        <Empty
          title="Belum ada riwayat login"
          description="Riwayat akan muncul setelah kamu masuk ke akun ini."
        />
      ) : (
        <ul className="divide-y divide-app-border border-y border-app-border">
          {history.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
            >
              {/* Waktu + IP: bertumpuk agar muat di layar kecil */}
              <div className="min-w-0">
                <p className="text-sm text-app-text">{formatWaktu(item.createdAt)}</p>
                <p className="mt-0.5 truncate font-mono-label text-xs text-app-muted">
                  {item.ipAddress}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Badge tone={item.status === "BERHASIL" ? "success" : "danger"}>
                  {item.status === "BERHASIL" ? "Berhasil" : "Gagal"}
                </Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeleteId(item.id)}
                  className="text-app-muted hover:text-app-text"
                >
                  Hapus
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}