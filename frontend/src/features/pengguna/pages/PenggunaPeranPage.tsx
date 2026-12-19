import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
  ToggleRight,
  Users,
  X,
} from "lucide-react";
import { penggunaApi, type PenggunaPayload } from "@/features/pengguna/api";
import { AddButton } from "@/components/ui/AppButtons";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Tooltip } from "@/components/ui/Tooltip";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import { useToast } from "@/hooks/useToast";
import { VerifikasiRegistrasiPage } from "@/features/verifikasi/pages/VerifikasiRegistrasiPage";
import { useAuthStore } from "@/stores/auth.store";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/cn";

type RoleType = "OWNER" | "ADMIN" | "KASIR";

interface UserRow {
  id: string;
  nama: string;
  email: string;
  role: RoleType;
  aktif: boolean;
  createdAt?: string;
}

const ROLE_LABEL: Record<RoleType, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  KASIR: "Kasir",
};

interface UserFormState {
  nama: string;
  email: string;
  password: string;
  role: RoleType;
  aktif: boolean;
}

const EMPTY_FORM: UserFormState = {
  nama: "",
  email: "",
  password: "",
  role: "KASIR",
  aktif: true,
};

const PERMISSION_LABEL: Record<string, string> = {
  "dashboard.read": "Lihat dashboard",
  "transaksi.read": "Lihat riwayat transaksi",
  "transaksi.create": "Buat transaksi / buka kasir",
  "transaksi.cancel": "Batalkan / refund transaksi",
  "qris.create": "Buat pembayaran QRIS",
  "qris.verify": "Verifikasi pembayaran QRIS",
  "produk.read": "Lihat produk",
  "produk.create": "Tambah produk",
  "produk.update": "Ubah produk",
  "produk.delete": "Hapus produk",
  "produk.activate": "Aktifkan / nonaktifkan produk",
  "harga.read": "Lihat harga",
  "harga.update": "Ubah harga",
  "harga.history.read": "Lihat riwayat harga",
  "kategori.read": "Lihat kategori",
  "kategori.create": "Tambah kategori",
  "kategori.update": "Ubah kategori",
  "kategori.delete": "Hapus kategori",
  "satuan.read": "Lihat satuan",
  "satuan.create": "Tambah satuan",
  "satuan.update": "Ubah satuan",
  "satuan.delete": "Hapus satuan",
  "stok.read": "Lihat stok",
  "stok.update": "Ubah stok",
  "stok.opname": "Stok opname",
  "pelanggan.read": "Lihat pelanggan",
  "pelanggan.create": "Tambah pelanggan",
  "pelanggan.update": "Ubah pelanggan",
  "pelanggan.delete": "Hapus pelanggan",
  "piutang.read": "Lihat piutang",
  "piutang.create": "Tambah piutang / kasbon",
  "piutang.pay": "Catat pembayaran piutang",
  "kasir.close": "Tutup kasir",
  "laporan.penjualan.read": "Lihat laporan penjualan",
  "laporan.keuangan.read": "Lihat laporan keuangan",
  "laporan.persediaan.read": "Lihat laporan persediaan",
  "laporan.piutang.read": "Lihat laporan piutang",
  "pengguna.read": "Lihat pengguna",
  "pengguna.create": "Tambah pengguna",
  "pengguna.update": "Ubah pengguna",
  "pengguna.delete": "Hapus pengguna",
  "peran.manage": "Kelola peran pengguna",
  "pengaturan.read": "Lihat pengaturan",
  "pengaturan.update": "Ubah pengaturan",
  "audit.read": "Lihat audit log",
  "*": "Semua izin (akses penuh)",
};

const permissionLabel = (perm: string) => PERMISSION_LABEL[perm] ?? perm;

interface ConfirmSave {
  payload: PenggunaPayload;
  editing: UserRow;
  roleChanged: boolean;
  nonaktifkan: boolean;
}

const getUserId = (u: UserRow) => u.id;

export function PenggunaPeranPage() {
  const toast = useToast();
  const currentUser = useAuthStore((s) => s.user);
  const isOwner = currentUser?.role === "OWNER";
  const canCreate = hasPermission(currentUser, PERMISSIONS.penggunaCreate);
  const canUpdate = hasPermission(currentUser, PERMISSIONS.penggunaUpdate);
  const canDelete = hasPermission(currentUser, PERMISSIONS.penggunaDelete);

  const [activeTab, setActiveTab] = useState<"pengguna" | "verifikasi">("pengguna");
  const [pendingCount, setPendingCount] = useState<number | null>(null);

  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<FilterValues>({});

  const [peranMatrix, setPeranMatrix] = useState<Record<RoleType, string[]> | null>(null);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [matrixRole, setMatrixRole] = useState<RoleType>("KASIR");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [deleting, setDeleting] = useState<UserRow | null>(null);
  const [confirmSave, setConfirmSave] = useState<ConfirmSave | null>(null);

  const loadUsers = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const [res, matrix] = await Promise.all([
          penggunaApi.list(),
          penggunaApi.peran().catch(() => null),
        ]);
        setUsers(Array.isArray(res) ? res : []);
        if (matrix) setPeranMatrix(matrix);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Gagal memuat daftar pengguna.";
        setError(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filters = useMemo<FilterConfig[]>(
    () => [
      {
        key: "role",
        label: "Peran",
        icon: <UserCog />,
        options: [
          { value: "OWNER", label: "Owner" },
          { value: "ADMIN", label: "Admin" },
          { value: "KASIR", label: "Kasir" },
        ],
      },
      {
        key: "status",
        label: "Status",
        icon: <ToggleRight />,
        options: [
          { value: "aktif", label: "Aktif" },
          { value: "nonaktif", label: "Nonaktif" },
        ],
      },
    ],
    []
  );

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const roleFilter = filterValues.role;
    const statusFilter = filterValues.status;
    return users.filter((u) => {
      const matchQuery =
        !q || u.nama.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      const matchRole = !roleFilter || u.role === roleFilter;
      const matchStatus =
        !statusFilter || (statusFilter === "aktif" ? u.aktif : u.aktif === false);
      return matchQuery && matchRole && matchStatus;
    });
  }, [users, query, filterValues]);

  const openCreate = () => {
    if (!canCreate) return;
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (u: UserRow) => {
    if (!canUpdate) return;
    if (u.role === "OWNER" && !isOwner) {
      toast.error("Hanya Owner yang dapat mengubah akun Owner.");
      return;
    }
    setEditing(u);
    setForm({
      nama: u.nama,
      email: u.email,
      password: "",
      role: u.role,
      aktif: u.aktif,
    });
    setFormOpen(true);
  };

  const jalankanSave = async (payload: PenggunaPayload, target: UserRow | null) => {
    setSaving(true);
    try {
      if (target) {
        await penggunaApi.update(target.id, payload);
        toast.success("Pengguna berhasil diperbarui.");
      } else {
        await penggunaApi.create(payload);
        toast.success("Pengguna baru berhasil ditambahkan.");
      }
      setFormOpen(false);
      setConfirmSave(null);
      await loadUsers(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan pengguna.");
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nama.trim() || !form.email.trim()) {
      toast.error("Nama dan email wajib diisi.");
      return;
    }
    if (!editing && form.password.length < 6) {
      toast.error("Password minimal 6 karakter untuk pengguna baru.");
      return;
    }
    if (form.role === "OWNER" && !isOwner) {
      toast.error("Hanya Owner yang dapat memberikan peran Owner.");
      return;
    }

    const payload: PenggunaPayload = {
      nama: form.nama.trim(),
      email: form.email.trim(),
      role: form.role,
      aktif: editing ? form.aktif : undefined,
      ...(form.password.trim() ? { password: form.password.trim() } : {}),
    };

    if (editing) {
      const roleChanged = form.role !== editing.role;
      const nonaktifkan = editing.aktif && !form.aktif;
      if (roleChanged || nonaktifkan) {
        setConfirmSave({ payload, editing, roleChanged, nonaktifkan });
        return;
      }
      await jalankanSave(payload, editing);
    } else {
      await jalankanSave(payload, null);
    }
  };

  const handleDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await penggunaApi.remove(deleting.id);
      toast.success(`Pengguna "${deleting.nama}" dihapus.`);
      setDeleting(null);
      await loadUsers(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus pengguna.");
    } finally {
      setDeleteBusy(false);
    }
  };

  const roleOptions = [
    { value: "KASIR", label: "Kasir" },
    { value: "ADMIN", label: "Admin" },
    ...(isOwner ? [{ value: "OWNER", label: "Owner" }] : []),
  ];

  const matrixPermissions = peranMatrix?.[matrixRole] ?? [];

  /* ----- kolom tabel ----- */

  // Urutan kolom: Nama (+ email bertumpuk di HP), Email, Peran, Status, Aksi
  //  < md : Nama + email + peran bertumpuk, Status, Aksi
  //  md   : + Email
  //  lg   : + Peran
  const columns: DataTableColumn<UserRow>[] = [
    {
      id: "nama",
      header: "Nama",
      className: "min-w-[140px] text-sm",
      cell: (u) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-app-text">{u.nama}</p>
          <p className="truncate text-xs text-app-muted md:hidden">
            {u.email} · {ROLE_LABEL[u.role] ?? u.role}
          </p>
        </div>
      ),
    },
    {
      id: "email",
      header: "Email",
      hideBelow: "md" as const,
      className: "text-sm text-app-muted",
      cell: (u: UserRow) => <span className="truncate">{u.email}</span>,
      mobileCell: () => null,
    },
    {
      id: "role",
      header: "Peran",
      width: "7rem",
      hideBelow: "md" as const,
      nowrap: true,
      cell: (u: UserRow) => <Badge tone="neutral">{ROLE_LABEL[u.role] ?? u.role}</Badge>,
      mobileCell: () => null,
    },
    {
      id: "status",
      header: "Status",
      width: "6.5rem",
      nowrap: true,
      cell: (u: UserRow) => (
        <Badge tone={u.aktif ? "success" : "danger"}>{u.aktif ? "Aktif" : "Nonaktif"}</Badge>
      ),
    },
    {
      id: "aksi",
      header: "Aksi",
      align: "center",
      headerClassName: "w-24",
      cell: (u) => {
        const ownerLocked = u.role === "OWNER" && !isOwner;
        const isSelf = u.id === currentUser?.id;
        return (
          <div className="flex items-center justify-center gap-1">
            {canUpdate && (
              <Tooltip
                content={ownerLocked ? "Hanya Owner yang dapat mengubah akun Owner" : "Edit"}
                side="bottom"
              >
                <Button
                  type="button"
                  variant="outline"
                  disabled={ownerLocked}
                  onClick={() => openEdit(u)}
                  aria-label={`Edit ${u.nama}`}
                  className="rounded-lg border-0 p-1.5 text-app-muted hover:bg-app-subtle hover:text-app-text"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              </Tooltip>
            )}
            {canDelete && (
              <Tooltip
                content={
                  ownerLocked
                    ? "Hanya Owner yang dapat menghapus akun Owner"
                    : isSelf
                      ? "Tidak dapat menghapus akun sendiri"
                      : "Hapus"
                }
                side="bottom"
              >
                <Button
                  type="button"
                  variant="outline"
                  disabled={ownerLocked || isSelf}
                  onClick={() => setDeleting(u)}
                  aria-label={`Hapus ${u.nama}`}
                  className="rounded-lg border-0 p-1.5 text-app-muted hover:bg-app-subtle hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </Tooltip>
            )}
          </div>
        );
      },
    },
  ];

  const isEmpty = !loading && !error && users.length === 0;
  const hasFilter = Boolean(filterValues.role) || Boolean(filterValues.status);

  return (
    <div className="mx-auto flex h-[calc(100dvh-var(--page-offset,7rem))] w-full min-w-0 max-w-7xl flex-col space-y-3 sm:space-y-4">
      {/* Header */}
      <header className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold leading-tight tracking-tight sm:text-xl lg:text-2xl">
            Pengguna &amp; Peran
          </h1>
          <p className="text-sm text-app-muted">
            Kelola akun kasir/admin dan verifikasi pendaftaran pengguna baru.
          </p>
        </div>
        {activeTab === "pengguna" && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setMatrixOpen(true)}
              className="gap-1.5"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Lihat Izin Peran</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => loadUsers(true)}
              aria-label="Muat ulang"
              className="px-2.5"
            >
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            </Button>
            {canCreate && (
              <Tooltip content="Tambah Pengguna" side="bottom" align="end" hideFrom="md">
                <AddButton variant="primary" onClick={openCreate} className="shrink-0">
                  Tambah pengguna
                </AddButton>
              </Tooltip>
            )}
          </div>
        )}
      </header>

      {/* Tabs */}
      <div className="flex shrink-0 gap-4 border-b border-app-border text-sm">
        <button
          type="button"
          onClick={() => setActiveTab("pengguna")}
          className={cn(
            "inline-flex items-center gap-1.5 border-b-2 pb-2.5 font-medium transition-colors",
            activeTab === "pengguna"
              ? "border-app-primary text-app-text"
              : "border-transparent text-app-muted hover:text-app-text"
          )}
        >
          <Users className="h-4 w-4" />
          <span>Daftar Pengguna ({users.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("verifikasi")}
          className={cn(
            "inline-flex items-center gap-1.5 border-b-2 pb-2.5 font-medium transition-colors",
            activeTab === "verifikasi"
              ? "border-app-primary text-app-text"
              : "border-transparent text-app-muted hover:text-app-text"
          )}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>
            Verifikasi Registrasi{pendingCount !== null ? ` (${pendingCount})` : ""}
          </span>
        </button>
      </div>

      {activeTab === "verifikasi" ? (
        <div className="min-h-0 flex-1">
          <VerifikasiRegistrasiPage onCountChange={setPendingCount} />
        </div>
      ) : (
        <>
          {/* Pencarian */}
          <div className="flex min-w-0 shrink-0 items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-app-border bg-app-surface px-3 focus-within:ring-2 focus-within:ring-app-primary">
              <Search aria-hidden className="h-4 w-4 shrink-0 text-app-muted" />
              <input
                type="search"
                aria-label="Cari pengguna"
                placeholder="Cari nama atau email..."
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
          <div className="pengguna-table-area min-h-0 min-w-0 flex-1">
            <style>{`
              .pengguna-table-area, .pengguna-table-area * {
                scrollbar-width: none;
                -ms-overflow-style: none;
              }
              .pengguna-table-area::-webkit-scrollbar,
              .pengguna-table-area *::-webkit-scrollbar {
                display: none;
                width: 0;
                height: 0;
              }
            `}</style>
            <DataTable
              columns={columns}
              scrollInside
              data={filteredUsers}
              getRowId={getUserId}
              loading={loading}
              error={error}
              onRetry={() => loadUsers()}
              filters={filters}
              filterValues={filterValues}
              onFilterChange={setFilterValues}
              noun="pengguna"
              emptyTitle={isEmpty ? "Belum ada pengguna" : "Pengguna tidak ditemukan"}
              emptyDescription={
                isEmpty
                  ? undefined
                  : query.trim()
                    ? `Tidak ada hasil untuk "${query.trim()}"${hasFilter ? " dengan filter yang dipilih" : ""}.`
                    : "Tidak ada pengguna yang cocok dengan filter yang dipilih."
              }
            />
          </div>
        </>
      )}

      {/* Modal Tambah / Edit Pengguna */}
      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? "Edit Pengguna" : "Tambah Pengguna"}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-app-muted">Nama *</label>
            <Input
              value={form.nama}
              onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
              placeholder="Nama lengkap"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-app-muted">Email *</label>
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="nama@toko.id"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-app-muted">
              {editing ? "Password Baru (opsional)" : "Password *"}
            </label>
            <Input
              type="password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder={editing ? "Kosongkan jika tidak diubah" : "Minimal 6 karakter"}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-app-muted">Peran</label>
            <Select
              value={form.role}
              disabled={editing?.role === "OWNER" && !isOwner}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as RoleType }))}
              options={roleOptions}
            />
          </div>
          {editing && (
            <label className="flex items-center gap-2 text-sm text-app-text">
              <input
                type="checkbox"
                checked={form.aktif}
                onChange={(e) => setForm((f) => ({ ...f, aktif: e.target.checked }))}
              />
              <span>Akun aktif</span>
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={() => setFormOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              Simpan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Konfirmasi perubahan sensitif (ganti peran / nonaktifkan) */}
      <Modal
        open={Boolean(confirmSave)}
        onClose={() => !saving && setConfirmSave(null)}
        title="Konfirmasi Perubahan Sensitif"
      >
        <div className="space-y-4">
          <p className="text-sm text-app-text">
            Yakin ingin mengubah akun{" "}
            <span className="font-semibold">{confirmSave?.editing.nama}</span>?
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-app-muted">
            {confirmSave?.roleChanged && (
              <li>
                Peran berubah dari{" "}
                <span className="font-medium text-app-text">
                  {ROLE_LABEL[confirmSave.editing.role]}
                </span>{" "}
                menjadi{" "}
                <span className="font-medium text-app-text">
                  {ROLE_LABEL[confirmSave.payload.role]}
                </span>
                .
              </li>
            )}
            {confirmSave?.nonaktifkan && <li>Akun akan dinonaktifkan dan sesi aktifnya dicabut.</li>}
          </ul>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={() => setConfirmSave(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={saving}
              onClick={() => {
                if (confirmSave) void jalankanSave(confirmSave.payload, confirmSave.editing);
              }}
            >
              Ya, Simpan Perubahan
            </Button>
          </div>
        </div>
      </Modal>

      {/* Konfirmasi Hapus */}
      <Modal
        open={Boolean(deleting)}
        onClose={() => !deleteBusy && setDeleting(null)}
        title="Hapus Pengguna"
      >
        <div className="space-y-4">
          <p className="text-sm text-app-text">
            Yakin ingin menghapus pengguna{" "}
            <span className="font-semibold">{deleting?.nama}</span>? Tindakan ini tidak dapat
            dibatalkan dan tercatat di audit log.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={deleteBusy}
              onClick={() => setDeleting(null)}
            >
              Batal
            </Button>
            <Button type="button" variant="danger" loading={deleteBusy} onClick={handleDelete}>
              Hapus
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Matriks Izin Peran */}
      <Modal
        open={matrixOpen}
        onClose={() => setMatrixOpen(false)}
        title="Izin per Peran"
        size="md"
      >
        <div className="space-y-3">
          <Select
            aria-label="Pilih peran"
            value={matrixRole}
            onChange={(e) => setMatrixRole(e.target.value as RoleType)}
            options={[
              { value: "OWNER", label: "Owner" },
              { value: "ADMIN", label: "Admin" },
              { value: "KASIR", label: "Kasir" },
            ]}
          />
          {!peranMatrix ? (
            <p className="py-4 text-center text-sm text-app-muted">
              Matriks izin belum tersedia.
            </p>
          ) : (
            <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
              {matrixPermissions.map((perm) => (
                <div
                  key={perm}
                  className="flex items-start justify-between gap-2 rounded-lg border border-app-border px-3 py-2 text-xs"
                >
                  <span className="font-medium text-app-text">{permissionLabel(perm)}</span>
                  <code className="shrink-0 text-[10px] text-app-muted">{perm}</code>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}