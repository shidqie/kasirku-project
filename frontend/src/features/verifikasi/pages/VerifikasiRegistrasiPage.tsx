import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, X } from "lucide-react";
import { formatTanggalWaktu } from "@/lib/format";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { listRegistrations } from "../api";
import type { Registration } from "../types";

const roleLabel: Record<Registration["role"], string> = {
  KASIR: "Kasir",
  OWNER: "Owner",
};

const getRegistrationId = (item: Registration) => item.id;

type Props = {
  /** Dipanggil setiap data dimuat, untuk menampilkan jumlah di label tab induk. */
  onCountChange?: (count: number) => void;
};

/**
 * Dirender sebagai isi tab di halaman Pengguna & Peran, jadi tidak punya
 * header sendiri. Tata letak mengikuti tab "Daftar Pengguna".
 */
export function VerifikasiRegistrasiPage({ onCountChange }: Props) {
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [data, setData] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listRegistrations("pending");
      setData(res);
      onCountChange?.(res.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat daftar pendaftar.");
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    void load();
  }, [load]);

  const tersaring = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.filter(
      (item) =>
        !q || item.nama.toLowerCase().includes(q) || item.email.toLowerCase().includes(q)
    );
  }, [data, query]);

  // Urutan kolom: Pendaftar (+ email), Peran, Waktu Daftar
  //  < sm : Pendaftar + waktu bertumpuk, Peran
  //  sm   : + Waktu Daftar
  const columns: DataTableColumn<Registration>[] = [
    {
      id: "nama",
      header: "Pendaftar",
      className: "min-w-[140px] text-sm",
      cell: (item) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-app-text">{item.nama}</p>
          <p className="truncate text-xs text-app-muted">{item.email}</p>
        </div>
      ),
    },
    {
      id: "role",
      header: "Peran",
      width: "7rem",
      nowrap: true,
      cell: (item) => (
        <Badge tone={item.role === "OWNER" ? "warning" : "info"}>{roleLabel[item.role]}</Badge>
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

  const isEmpty = !loading && !error && data.length === 0;

  return (
    <div className="flex h-full min-h-0 flex-col space-y-3 sm:space-y-4">
      {/* Pencarian */}
      <div className="flex min-w-0 shrink-0 items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-app-border bg-app-surface px-3 focus-within:ring-2 focus-within:ring-app-primary">
          <Search aria-hidden className="h-4 w-4 shrink-0 text-app-muted" />
          <input
            type="search"
            aria-label="Cari pendaftar"
            placeholder="Cari nama atau email pendaftar..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-app-text outline-none placeholder:text-app-muted [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <Button
              type="button"
              variant="outline"
              aria-label="Hapus pencarian"
              onClick={() => setQuery("")}
              className="shrink-0 border-0 bg-transparent p-1.5"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Tabel */}
      <div className="verifikasi-table-area min-h-0 min-w-0 flex-1 [&_tbody_tr]:cursor-pointer">
        <style>{`
          .verifikasi-table-area, .verifikasi-table-area * {
            scrollbar-width: none;
            -ms-overflow-style: none;
          }
          .verifikasi-table-area::-webkit-scrollbar,
          .verifikasi-table-area *::-webkit-scrollbar {
            display: none;
            width: 0;
            height: 0;
          }
        `}</style>
        <DataTable
          columns={columns}
          scrollInside
          data={tersaring}
          getRowId={getRegistrationId}
          loading={loading}
          error={error}
          onRetry={load}
          onRowClick={(item) => navigate(`/admin/verifikasi/${item.id}`)}
          noun="pendaftar"
          emptyTitle={isEmpty ? "Tidak ada pendaftar yang menunggu" : "Pendaftar tidak ditemukan"}
          emptyDescription={
            isEmpty
              ? "Pendaftaran baru akan muncul di sini untuk diverifikasi."
              : `Tidak ada hasil untuk "${query.trim()}".`
          }
        />
      </div>
    </div>
  );
}