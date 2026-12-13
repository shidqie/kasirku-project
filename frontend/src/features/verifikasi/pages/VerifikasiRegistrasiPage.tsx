import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { formatTanggalWaktu } from "@/lib/format";
import { Badge, PageHeader } from "@/components/ui";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { listRegistrations } from "../api";
import type { Registration } from "../types";

const roleLabel: Record<Registration["role"], string> = {
  KASIR: "Kasir",
  OWNER: "Owner",
};

export function VerifikasiRegistrasiPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get("q") ?? "";

  const [data, setData] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await listRegistrations("pending"));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat daftar pendaftar."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setQuery = (q: string) => {
    const next = new URLSearchParams(searchParams);
    if (q) next.set("q", q);
    else next.delete("q");
    setSearchParams(next, { replace: true });
  };

  const q = query.trim().toLowerCase();
  const tersaring = data.filter(
    (item) =>
      !q ||
      item.nama.toLowerCase().includes(q) ||
      item.email.toLowerCase().includes(q)
  );

  const columns: DataTableColumn<Registration>[] = [
    {
      id: "nama",
      header: "Pendaftar",
      cell: (item) => (
        <>
          <span className="block text-sm font-medium [overflow-wrap:anywhere]">
            {item.nama}
          </span>
          <span className="block text-xs text-app-muted [overflow-wrap:anywhere]">
            {item.email}
          </span>
        </>
      ),
    },
    {
      id: "role",
      header: "Peran",
      width: "7rem",
      cell: (item) => (
        <Badge tone={item.role === "OWNER" ? "warning" : "info"}>
          {roleLabel[item.role]}
        </Badge>
      ),
    },
    {
      id: "waktu",
      header: "Waktu Daftar",
      width: "11rem",
      align: "right",
      nowrap: true,
      hideBelow: "sm",
      mobileLabel: "Daftar",
      className: "text-xs tabular-nums text-app-muted",
      cell: (item) => formatTanggalWaktu(item.createdAt),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Verifikasi Registrasi"
        description="Setujui atau tolak akun kasir dan owner yang mendaftar."
      />

      <DataTable
        columns={columns}
        data={tersaring}
        getRowId={(item) => item.id}
        loading={loading}
        error={error}
        onRetry={load}
        onRowClick={(item) => navigate(`/admin/verifikasi/${item.id}`)}
        search={query}
        onSearchChange={setQuery}
        searchPlaceholder="Cari nama atau email pendaftar..."
        noun="pendaftar"
        emptyTitle="Tidak ada pendaftar yang menunggu"
        emptyDescription="Pendaftaran baru akan muncul di sini untuk diverifikasi."
      />
    </div>
  );
}
