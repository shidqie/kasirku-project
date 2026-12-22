import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpDown,
  ChevronDown,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import { formatRupiah, formatTanggalWaktu } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  Field,
  Input,
  RupiahInput,
  Tooltip,
} from "@/components/ui";
import { AddButton } from "@/components/ui/AppButtons";
import { Stat, StatGroup } from "@/components/ui/Stat";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import { AddKasbonForm } from "../components/AddKasbonForm";
import { PiutangHeaderMenu } from "../components/PiutangHeaderMenu";
import { hari, jam, tgl } from "../components/KasbonDetailDrawer";
import type { CreateKasbonPayload } from "../api";

/* ================================================================== */
/* API owner                                                          */
/* ================================================================== */
const API = `${import.meta.env.VITE_API_URL || "/api"}/owner`;
const TOKEN_KEY = "owner-piutang-token";

type OwnerPelanggan = {
  id: string;
  nama: string;
  telepon?: string | null;
  limitPiutang?: number;
  totalSisa: number;
  jumlahBon: number;
};

type OwnerItem = {
  id: string;
  nama: string;
  qty: number;
  satuan?: string;
  harga: number;
  subtotal?: number;
  terbayar?: number;
  lunas?: boolean;
};

type OwnerRiwayat = {
  id: string;
  aksi: string;
  detail: unknown;
  createdAt: string;
  oleh: string | null;
};

type OwnerBon = {
  id: string;
  kodeBon: string;
  tanggal: string | null;
  total: number;
  terbayar: number;
  sisa: number;
  status: string;
  diambilOleh?: string | null;
  catatan?: string | null;
  /** Bon manual (bukan dari checkout kasir) boleh diubah/dibatalkan dari sini. */
  manual?: boolean;
  bisaEdit?: boolean;
  items: OwnerItem[];
  riwayat?: OwnerRiwayat[];
};

type OwnerPelangganOption = {
  id: string;
  nama: string;
  telepon?: string | null;
};

/** Perubahan satu barang pada edit bon. */
type DraftItem = {
  nama: string;
  qty: string;
  satuan: string;
  harga: number;
};

type OwnerPelangganInfo = {
  id: string;
  nama: string;
  telepon?: string | null;
  limitPiutang?: number;
};

type ApiEnvelope<T> = {
  ok?: boolean;
  data?: T;
  message?: string;
};

class UnauthorizedError extends Error {}

async function ownerFetch<T>(
  path: string,
  token: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401 || res.status === 403) throw new UnauthorizedError();

  const body = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!res.ok) {
    throw new Error(body?.message ?? "Permintaan gagal.");
  }
  if (!body || body.data === undefined) {
    throw new Error("Respons server tidak valid.");
  }
  return body.data;
}

/**
 * Sumber data untuk AddKasbonForm dalam mode owner: pelanggan dan simpan kasbon
 * memakai token owner, bukan sesi kasir.
 */
function useOwnerKasbonApi(token: string, onUnauthorized: () => void) {
  return useMemo(
    () => ({
      muatPelanggan: async () => {
        try {
          const res = await ownerFetch<{ pelanggan: OwnerPelangganOption[] }>(
            "/pelanggan",
            token
          );
          return res.pelanggan.map((p) => ({
            id: p.id,
            nama: p.nama,
            telepon: p.telepon ?? null,
            limitPiutang: 0,
          }));
        } catch (err) {
          if (err instanceof UnauthorizedError) onUnauthorized();
          throw err;
        }
      },
      simpan: (payload: CreateKasbonPayload) =>
        ownerFetch("/piutang", token, {
          method: "POST",
          body: JSON.stringify(payload),
        }),
    }),
    [token, onUnauthorized]
  );
}

async function loginOwner(pin: string, slug: string | null): Promise<string> {  const res = await fetch(`${API}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // slug = kode rahasia dari link (?k=...), divalidasi juga oleh backend
    body: JSON.stringify({ pin, slug }),
  });

  const body = (await res.json().catch(() => null)) as
    | ApiEnvelope<{ token?: string }>
    | null;

  if (!res.ok) {
    throw new Error(body?.message ?? "PIN salah.");
  }
  const token = body?.data?.token;
  if (!token) throw new Error("Respons login tidak valid.");
  return token;
}

/** Sembunyikan halaman rahasia dari mesin pencari. */
function useOwnerNoindex() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Piutang Owner — Kasirku";

    const existing = document.querySelector('meta[name="robots"]');
    const meta = existing ?? document.createElement("meta");
    const previousContent = existing?.getAttribute("content") ?? null;

    if (!existing) {
      meta.setAttribute("name", "robots");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", "noindex, nofollow");

    return () => {
      document.title = previousTitle;
      if (!existing) {
        meta.remove();
      } else if (previousContent !== null) {
        meta.setAttribute("content", previousContent);
      } else {
        meta.removeAttribute("content");
      }
    };
  }, []);
}

/* ------------------------------ Gerbang PIN ------------------------------ */
function PinGate({ onSuccess }: { onSuccess: (token: string) => void }) {
  const [searchParams] = useSearchParams();
  const [pin, setPin] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const slug = searchParams.get("k");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading || !pin) return;
    setLoading(true);
    setError("");
    try {
      const token = await loginOwner(pin, slug);
      sessionStorage.setItem(TOKEN_KEY, token);
      onSuccess(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Password salah.");
      setPin("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-sm flex-col justify-center px-1 pb-[env(safe-area-inset-bottom)]">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1 text-center">
          <Lock className="mx-auto h-6 w-6 text-app-muted" aria-hidden="true" />
          <h1 className="text-lg font-semibold">Piutang Owner</h1>
          <p className="text-sm text-app-muted">
            Masukkan password akun owner untuk melihat data piutang.
          </p>
        </div>

        <Field label="Password Owner" htmlFor="owner-password">
          <Input
            id="owner-password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            autoFocus
            inputSize="lg"
            invalid={Boolean(error)}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Masukkan password owner"
            aria-label="Password owner"
            trailingIcon={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                className="text-app-muted hover:text-app-text"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            }
          />
        </Field>

        {!slug && !error && (
          <Alert tone="warning">
            Link owner tidak lengkap. Pastikan Anda membuka tautan dengan kode
            rahasia.
          </Alert>
        )}

        {error && <Alert tone="danger">{error}</Alert>}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          loading={loading}
          loadingLabel="Memeriksa..."
          disabled={loading || !pin}
        >
          Masuk
        </Button>
      </form>
    </div>
  );
}

/* ------------------------------ Status bon ------------------------------ */
const STATUS_LABEL: Record<string, string> = {
  BELUM_LUNAS: "Belum lunas",
  SEBAGIAN: "Cicilan",
  LUNAS: "Lunas",
  DIBATALKAN: "Dibatalkan",
};

const statusTone = (status: string) => {
  if (status === "LUNAS") return "success" as const;
  if (status === "SEBAGIAN") return "warning" as const;
  if (status === "DIBATALKAN") return "default" as const;
  return "danger" as const;
};

const statusLabel = (status: string) => STATUS_LABEL[status] ?? status;

/* ------------------------------ Pencarian ------------------------------ */
const normalizeText = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

const normalizePhone = (s: string) => {
  const digits = s.replace(/\D/g, "");
  return digits.startsWith("62") ? `0${digits.slice(2)}` : digits;
};

function buildMatcher(rawQuery: string): ((p: OwnerPelanggan) => boolean) | null {
  const tokens = normalizeText(rawQuery).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;

  const phoneTokens = tokens.map((t) => {
    const d = normalizePhone(t);
    return /^\+?[\d\s-]+$/.test(t) && d.length >= 2 ? d : null;
  });

  return (p) => {
    const text = normalizeText(`${p.nama} ${p.telepon ?? ""}`);
    const phone = normalizePhone(p.telepon ?? "");
    return tokens.every(
      (t, i) =>
        text.includes(t) || (phoneTokens[i] !== null && phone.includes(phoneTokens[i]!))
    );
  };
}

/* ------------------- Detail pelanggan (satu halaman penuh) ------------------- */
function PelangganDetail({
  pelanggan,
  token,
  onBack,
  onChanged,
  onUnauthorized,
}: {
  pelanggan: OwnerPelangganInfo;
  token: string;
  onBack: () => void;
  /** Dipanggil setelah harga diubah, supaya total di daftar ikut diperbarui. */
  onChanged: () => void;
  onUnauthorized: () => void;
}) {
  const toast = useToast();
  const ownerKasbon = useOwnerKasbonApi(token, onUnauthorized);
  const [bons, setBons] = useState<OwnerBon[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<FilterValues>({});
  const [showTelepon, setShowTelepon] = useState(false);

  // Baris bon yang terbuka + draft inline edit berisi nama, qty, satuan, dan harga.
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, DraftItem>>({});
  const [saving, setSaving] = useState(false);
  const [galat, setGalat] = useState("");
  const [openAdd, setOpenAdd] = useState(false);
  const [batalTarget, setBatalTarget] = useState<OwnerBon | null>(null);
  const [menghapus, setMenghapus] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await ownerFetch<{ pelanggan: OwnerPelangganInfo; bon: OwnerBon[] }>(
          `/piutang/${pelanggan.id}`,
          token
        );
        setBons(res.bon);
      } catch (err) {
        if (err instanceof UnauthorizedError) return onUnauthorized();
        setError(err instanceof Error ? err.message : "Gagal memuat detail.");
        setBons(null);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [pelanggan.id, token, onUnauthorized]
  );

  useEffect(() => {
    load();
  }, [load]);

  const daftar = bons ?? [];

  const hitung = useMemo(
    () => ({
      belum: daftar.filter((b) => b.sisa > 0).length,
      lunas: daftar.filter((b) => b.sisa <= 0).length,
    }),
    [daftar]
  );

  const tersaring = useMemo(() => {
    const q = normalizeText(query);
    const hasil = daftar.filter((b) => {
      if (filterValues.status === "belum" && b.sisa <= 0) return false;
      if (filterValues.status === "lunas" && b.sisa > 0) return false;
      if (!q) return true;
      return (
        normalizeText(b.kodeBon).includes(q) ||
        normalizeText(`${hari(b.tanggal)} ${tgl(b.tanggal)}`).includes(q)
      );
    });

    const terlama = filterValues.urutan === "terlama";
    const waktu = (b: OwnerBon) => (b.tanggal ? new Date(b.tanggal).getTime() : 0);
    return [...hasil].sort((a, b) => (terlama ? waktu(a) - waktu(b) : waktu(b) - waktu(a)));
  }, [daftar, filterValues, query]);

  const totalSisa = useMemo(
    () => daftar.reduce((a, b) => a + Math.max(0, b.sisa), 0),
    [daftar]
  );
  const limitPiutang = pelanggan.limitPiutang ?? 0;

  /** Kembalikan isian tabel ke nilai bon tersimpan. */
  const resetDraft = () => {
    if (saving) return;
    setDraft({});
    setGalat("");
  };

  const simpan = async (bon: OwnerBon) => {
    if (saving) return;

    const items = bon.items.map((it) => {
      const d = draft[it.id] ?? {
        nama: it.nama,
        qty: String(it.qty),
        satuan: it.satuan ?? "pcs",
        harga: it.harga,
      };
      return {
        id: it.id,
        namaItem: d.nama.trim(),
        qty: Number(d.qty.replace(",", ".")),
        satuan: d.satuan.trim() || "pcs",
        harga: d.harga,
      };
    });

    if (items.some((it) => !it.namaItem)) {
      setGalat("Nama barang tidak boleh kosong.");
      return;
    }
    if (items.some((it) => !Number.isFinite(it.qty) || it.qty <= 0)) {
      setGalat("Qty harus lebih dari 0.");
      return;
    }
    if (items.some((it) => !Number.isFinite(it.harga) || it.harga < 0)) {
      setGalat("Harga tidak valid.");
      return;
    }

    // Tidak ada perubahan: jangan buat riwayat baru.
    const berubah = bon.items.some((it, index) => {
      const baru = items[index];
      return (
        baru.namaItem !== it.nama ||
        baru.qty !== it.qty ||
        baru.satuan !== (it.satuan ?? "pcs") ||
        baru.harga !== it.harga
      );
    });
    if (!berubah) {
      resetDraft();
      return;
    }

    setSaving(true);
    setGalat("");
    try {
      await ownerFetch(`/piutang/bon/${bon.id}`, token, {
        method: "PATCH",
        body: JSON.stringify({
          tanggal: bon.tanggal ?? new Date().toISOString(),
          diambilOleh: bon.diambilOleh ?? "",
          catatan: bon.catatan ?? "",
          items,
        }),
      });
      setSaving(false);
      setDraft({});
      toast.success("Perubahan bon disimpan.");
      await load(true);
      onChanged();
    } catch (err) {
      if (err instanceof UnauthorizedError) return onUnauthorized();
      setGalat(err instanceof Error ? err.message : "Gagal menyimpan perubahan bon.");
      setSaving(false);
    }
  };

  const batalkan = async () => {
    if (!batalTarget || menghapus) return;
    setMenghapus(true);
    try {
      await ownerFetch(`/piutang/bon/${batalTarget.id}`, token, {
        method: "DELETE",
        body: JSON.stringify({ alasan: "Dibatalkan oleh owner" }),
      });
      toast.success("Bon dibatalkan.");
      setBatalTarget(null);
      if (openId === batalTarget.id) setOpenId(null);
      setDraft({});
      setGalat("");
      await load(true);
      onChanged();
    } catch (err) {
      if (err instanceof UnauthorizedError) return onUnauthorized();
      toast.error(err instanceof Error ? err.message : "Gagal membatalkan bon.");
    } finally {
      setMenghapus(false);
    }
  };

  const toggleDetail = (bon: OwnerBon) => {
    if (saving) return;
    // Satu bon terbuka pada satu waktu; draft bon sebelumnya dibuang.
    setOpenId((cur) => (cur === bon.id ? null : bon.id));
    setDraft({});
    setGalat("");
  };

  const bonFilters: FilterConfig[] = [
    {
      key: "status",
      label: "Status pembayaran",
      icon: <Wallet />,
      options: [
        { value: "belum", label: `Belum lunas (${hitung.belum})` },
        { value: "lunas", label: `Lunas (${hitung.lunas})` },
      ],
    },
    {
      key: "urutan",
      label: "Urutan tanggal",
      icon: <ArrowUpDown />,
      options: [
        { value: "terbaru", label: "Terbaru" },
        { value: "terlama", label: "Terlama" },
      ],
    },
  ];

  const columns: DataTableColumn<OwnerBon>[] = [
    {
      id: "kode",
      header: "No. Kasbon",
      headerClassName: "whitespace-nowrap",
      className: "text-sm font-medium [overflow-wrap:anywhere]",
      cell: (b) => b.kodeBon,
    },
    {
      id: "tanggal",
      header: "Hari/Tanggal",
      width: "13rem",
      hideBelow: "sm",
      headerClassName: "whitespace-nowrap",
      className: "text-sm",
      cell: (b) => (
        <>
          {hari(b.tanggal)}, {tgl(b.tanggal)}
          <p className="text-xs text-app-muted">{jam(b.tanggal)} WIB</p>
        </>
      ),
      mobileCell: (b) => `${hari(b.tanggal)}, ${tgl(b.tanggal)}`,
    },
    {
      id: "barang",
      header: "Jumlah Barang",
      width: "9rem",
      hideBelow: "md",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "text-sm tabular-nums",
      cell: (b) => `${b.items.length} barang`,
    },
    {
      id: "total",
      header: "Total",
      width: "9rem",
      hideBelow: "md",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "text-sm tabular-nums",
      cell: (b) => formatRupiah(b.total),
      mobileCell: () => null,
    },
    {
      id: "sisa",
      header: "Sisa Tagihan",
      width: "8rem",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "whitespace-nowrap text-xs font-semibold tabular-nums sm:text-sm",
      cell: (b) => (
        <div className="flex flex-col items-end gap-1">
          <span>{formatRupiah(b.sisa)}</span>
          <span className="sm:hidden">
            <Badge tone={statusTone(b.status)}>{statusLabel(b.status)}</Badge>
          </span>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      width: "8rem",
      hideBelow: "sm",
      headerClassName: "whitespace-nowrap",
      cell: (b) => <Badge tone={statusTone(b.status)}>{statusLabel(b.status)}</Badge>,
      mobileCell: () => null,
    },
    {
      id: "buka",
      header: <span className="sr-only">Detail</span>,
      width: "2.75rem",
      align: "center",
      cell: (b) => (
        <ChevronDown
          aria-hidden="true"
          className={`mx-auto h-4 w-4 text-app-muted transition-transform ${
            openId === b.id ? "rotate-180" : ""
          }`}
        />
      ),
    },
  ];

  return (
    <div className="mx-auto flex min-h-0 w-full min-w-0 max-w-5xl flex-1 flex-col space-y-3 sm:space-y-4">
      {/* Baris atas. HP: [back] [nama di tengah] [aksi]. sm ke atas: back kiri, nama sendiri. */}
      <div className="grid shrink-0 grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2 sm:flex sm:justify-between sm:gap-3">
        <Button
          variant="ghost"
          size="sm"
          aria-label="Kembali ke daftar piutang"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          className="-ml-3 shrink-0 justify-self-start"
          onClick={onBack}
        >
          <span className="max-sm:sr-only">Piutang</span>
        </Button>

        <button
          type="button"
          title={pelanggan.nama}
          aria-expanded={showTelepon}
          onClick={() => pelanggan.telepon && setShowTelepon((v) => !v)}
          className="min-w-0 max-w-[55vw] truncate text-center text-base font-semibold leading-tight tracking-tight sm:hidden"
        >
          {pelanggan.nama}
        </button>

        <div className="-mr-2 flex shrink-0 items-center justify-end gap-2 justify-self-end">
          <div className="hidden sm:block">
            <Tooltip content="Tambah kasbon" side="bottom" align="end" hideFrom="sm">
              <AddButton
                variant="primary"
                onClick={() => setOpenAdd(true)}
                className="shrink-0"
              >
                Tambah kasbon
              </AddButton>
            </Tooltip>
          </div>
          <div className="sm:hidden">
            <PiutangHeaderMenu
              items={[
                {
                  label: "Tambah kasbon",
                  icon: <Plus className="h-4 w-4" />,
                  onClick: () => setOpenAdd(true),
                },
              ]}
            />
          </div>
        </div>
      </div>

      {showTelepon && pelanggan.telepon && (
        <p className="-mt-1 shrink-0 truncate text-center text-xs text-app-muted sm:hidden">
          {pelanggan.telepon}
        </p>
      )}

      <header className="hidden min-w-0 shrink-0 sm:block">
        <h1
          title={pelanggan.nama}
          className="truncate text-xl font-semibold leading-tight tracking-tight lg:text-2xl"
        >
          {pelanggan.nama}
        </h1>
        {pelanggan.telepon && (
          <p className="truncate text-sm text-app-muted">{pelanggan.telepon}</p>
        )}
      </header>

      <section aria-label="Ringkasan kasbon" className="shrink-0 [@media(max-height:520px)]:hidden">
        <StatGroup cols={2} variant="cards" className="grid-cols-2 gap-2 sm:gap-3">
          <Stat label="Total Piutang" value={formatRupiah(totalSisa)} />
          <Stat label="Limit Piutang" value={formatRupiah(limitPiutang)} />
        </StatGroup>
      </section>

      {error && (
        <Alert tone="danger" title="Gagal memuat detail kasbon">
          {error}
        </Alert>
      )}

      <div className="min-h-0 min-w-0 flex-1">
        <DataTable
          columns={columns}
          scrollInside
          data={tersaring}
          getRowId={(b) => b.id}
          loading={loading}
          error={error}
          onRetry={() => load()}
          onRowClick={toggleDetail}
          expandedRowId={openId}
          renderExpanded={(b) => (
            <div className="pb-6 pt-1 sm:pb-1">
              <BonPanel
                bon={b}
                draft={draft}
                saving={saving}
                galat={openId === b.id ? galat : ""}
                onDraft={(itemId, patch) =>
                  setDraft((d) => ({ ...d, [itemId]: { ...d[itemId], ...patch } }))
                }
                onCancel={resetDraft}
                onSave={() => void simpan(b)}
                onHapus={() => setBatalTarget(b)}
              />
            </div>
          )}
          search={query}
          onSearchChange={setQuery}
          searchPlaceholder="Cari nomor kasbon atau tanggal..."
          filters={bonFilters}
          filterValues={filterValues}
          onFilterChange={setFilterValues}
          noun="kasbon"
          emptyTitle={daftar.length === 0 ? "Belum ada bon" : "Kasbon tidak ditemukan"}
          emptyDescription={
            daftar.length === 0
              ? "Kasbon pelanggan ini akan tampil di sini."
              : query.trim()
                ? `Tidak ada hasil untuk "${query.trim()}" dengan filter yang dipilih.`
                : "Tidak ada kasbon dengan status ini."
          }
        />
      </div>

      <AddKasbonForm
        open={openAdd}
        onClose={() => setOpenAdd(false)}
        onSuccess={() => {
          void load(true);
          onChanged();
        }}
        owner={ownerKasbon}
        defaultPelangganId={pelanggan.id}
      />

      <ConfirmDialog
        open={Boolean(batalTarget)}
        onClose={() => setBatalTarget(null)}
        onConfirm={() => void batalkan()}
        title="Batalkan bon?"
        description={
          batalTarget
            ? `Bon ${batalTarget.kodeBon} akan berstatus dibatalkan dan tidak dihitung lagi sebagai piutang. Stok barang katalog dikembalikan.`
            : undefined
        }
        confirmLabel="Ya, batalkan"
        loading={menghapus}
      />
    </div>
  );
}

/* ------------------- Panel bon (dropdown di bawah baris) ------------------- */
function BonPanel({
  bon,
  draft,
  saving,
  galat,
  onDraft,
  onCancel,
  onSave,
  onHapus,
}: {
  bon: OwnerBon;
  draft: Record<string, DraftItem>;
  saving: boolean;
  galat: string;
  onDraft: (itemId: string, patch: Partial<DraftItem>) => void;
  onCancel: () => void;
  onSave: () => void;
  onHapus: () => void;
}) {
  // Bon manual yang belum dibayar boleh diedit langsung di tabel.
  const bisaUbah = Boolean(bon.bisaEdit);
  const draftOf = (it: OwnerItem): DraftItem =>
    draft[it.id] ?? {
      nama: it.nama,
      qty: String(it.qty),
      satuan: it.satuan ?? "pcs",
      harga: it.harga,
    };
  const angkaQty = (v: string) => Number(v.replace(",", "."));

  /** Draft baris selalu lengkap, supaya perubahan satu kolom tidak menghapus kolom lain. */
  const ubah = (it: OwnerItem, patch: Partial<DraftItem>) =>
    onDraft(it.id, { ...draftOf(it), ...patch });

  const berubah = bon.items.some((it) => {
    const d = draftOf(it);
    return (
      d.nama.trim() !== it.nama ||
      angkaQty(d.qty) !== it.qty ||
      (d.satuan.trim() || "pcs") !== (it.satuan ?? "pcs") ||
      d.harga !== it.harga
    );
  });

  const totalLive = bon.items.reduce((a, it) => {
    const d = draftOf(it);
    const qty = angkaQty(d.qty);
    const harga = d.harga;
    return a + Math.round((Number.isFinite(qty) ? qty : 0) * (Number.isFinite(harga) ? harga : 0));
  }, 0);

  // Sisa mengikuti isian yang sedang diubah, bukan nilai tersimpan.
  const sisaLive = bisaUbah ? Math.max(0, totalLive - bon.terbayar) : bon.sisa;

  return (
    <div className="space-y-5">
      <section aria-label="Barang kasbon" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="text-xs font-bold uppercase tracking-wide text-app-text">Kasbon</h3>
          <p className="text-xs text-app-muted">
            {bon.kodeBon} · {hari(bon.tanggal)}, {tgl(bon.tanggal)} · {jam(bon.tanggal)} WIB
          </p>
        </div>

        {bon.items.length === 0 ? (
          <p className="text-sm text-app-muted">Tidak ada data barang.</p>
        ) : (
          <div className="text-xs sm:text-sm">
            {/* Desktop: header kolom. HP: label kecil per kolom. */}
            <div className="hidden gap-3 border-b border-app-border pb-2 text-xs font-medium text-app-muted sm:grid sm:grid-cols-[minmax(0,1fr)_7rem_9rem_8rem]">
              <span>Nama Barang</span>
              <span className="text-right">Qty</span>
              <span className="text-right">Harga</span>
              <span className="text-right">Jumlah</span>
            </div>

            <div className="divide-y divide-app-border">
              {bon.items.map((it) => {
                const d = draftOf(it);
                const qty = angkaQty(d.qty);
                const harga = d.harga;
                return (
                  <div
                    key={it.id}
                    className="grid grid-cols-2 gap-x-3 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_7rem_9rem_8rem] sm:items-center sm:gap-3"
                  >
                    <div className="col-span-2 min-w-0 sm:col-span-1">
                      {bisaUbah ? (
                        <Input
                          inputSize="sm"
                          variant="underline"
                          type="text"
                          aria-label={`Nama barang ${it.nama}`}
                          value={d.nama}
                          disabled={saving}
                          invalid={!d.nama.trim()}
                          onChange={(e) => ubah(it, { nama: e.target.value })}
                        />
                      ) : (
                        <span className="[overflow-wrap:anywhere]">{it.nama}</span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <span className="mb-1 block text-[11px] text-app-muted sm:hidden">Qty</span>
                      {bisaUbah ? (
                        <div className="flex items-center justify-start gap-1.5 sm:justify-end">
                          <div className="w-16">
                            <Input
                              inputSize="sm"
                              variant="underline"
                              type="text"
                              inputMode="decimal"
                              aria-label={`Qty ${it.nama}`}
                              className="text-left sm:text-right"
                              value={d.qty}
                              disabled={saving}
                              invalid={!Number.isFinite(qty) || qty <= 0}
                              onChange={(e) => ubah(it, { qty: e.target.value })}
                            />
                          </div>
                          <span className="text-app-muted">{d.satuan || "pcs"}</span>
                        </div>
                      ) : (
                        <span className="block whitespace-nowrap text-left tabular-nums sm:text-right">
                          {it.qty} {it.satuan ?? "pcs"}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <span className="mb-1 block text-[11px] text-app-muted sm:hidden">Harga</span>
                      {bisaUbah ? (
                        <RupiahInput
                          inputSize="sm"
                          variant="underline"
                          aria-label={`Harga ${it.nama}`}
                          className="pl-8 text-left sm:pl-9 sm:text-right"
                          value={d.harga}
                          disabled={saving}
                          invalid={!Number.isFinite(harga) || harga < 0}
                          onValueChange={(h) => ubah(it, { harga: h })}
                        />
                      ) : (
                        <span className="block whitespace-nowrap text-left tabular-nums sm:text-right">
                          {formatRupiah(it.harga)}
                        </span>
                      )}
                    </div>

                    <div className="col-span-2 flex items-baseline justify-end gap-2 sm:col-span-1">
                      <span className="text-[11px] text-app-muted sm:hidden">Jumlah</span>
                      <span className="whitespace-nowrap tabular-nums">
                        {formatRupiah(
                          Math.round(
                            (Number.isFinite(qty) ? qty : 0) *
                              (Number.isFinite(harga) ? harga : 0)
                          )
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-6 border-t border-app-border pt-3 font-semibold">
              <span>Jumlah</span>
              <span className="tabular-nums">{formatRupiah(totalLive)}</span>
            </div>
          </div>
        )}

        <dl className="ml-auto w-full max-w-xs space-y-1 border-t border-app-border pt-3 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-app-muted">Dibayar</dt>
            <dd className="tabular-nums">{formatRupiah(bon.terbayar)}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-app-muted">Sisa</dt>
            <dd
              className={`font-semibold tabular-nums ${
                sisaLive > 0 ? "text-danger" : "text-app-muted"
              }`}
            >
              {formatRupiah(sisaLive)}
            </dd>
          </div>
        </dl>

        {bisaUbah && (
          <p className="text-xs text-app-muted">
            Ubah nama, qty, atau harga langsung, lalu tekan Simpan.
          </p>
        )}
        {galat && <Alert tone="danger">{galat}</Alert>}

        <div className="flex items-center gap-1 [&>*]:flex-1 sm:flex-wrap sm:justify-end sm:[&>*]:flex-none">
          {bisaUbah &&
            (berubah ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  className="!h-8 !rounded-lg !px-3 text-xs font-medium"
                  disabled={saving}
                  onClick={onCancel}
                >
                  Batal
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  className="!h-8 !rounded-lg !px-4 text-xs font-medium"
                  loading={saving}
                  onClick={onSave}
                >
                  Simpan
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="!h-8 !rounded-lg !px-3 text-xs font-medium text-danger hover:text-danger"
                onClick={onHapus}
              >
                Batalkan bon
              </Button>
            ))}
        </div>
      </section>

      <RiwayatBon riwayat={bon.riwayat ?? []} />
    </div>
  );
}

/* ---------------------------- Riwayat perubahan bon ---------------------------- */
type RiwayatDetail = {
  alasan?: string | null;
  totalSebelum?: number;
  totalSesudah?: number;
  perubahan?: {
    jenis: string;
    namaItem: string;
    qty?: number;
    harga?: number;
    namaItemSebelum?: string;
    qtySebelum?: number;
    qtySesudah?: number;
    hargaSebelum?: number;
    hargaSesudah?: number;
  }[];
  dihapus?: { namaItem: string; qty: number; harga: number }[];
};

const labelAksi = (aksi: string, detail: RiwayatDetail) => {
  if (aksi === "BON_DIBUAT") return "Bon dibuat";
  if (aksi === "BON_DIBATALKAN") {
    return detail.alasan ? `Bon dibatalkan · ${detail.alasan}` : "Bon dibatalkan";
  }
  if (aksi === "BON_DIEDIT") {
    return `Bon diedit · ${formatRupiah(detail.totalSebelum ?? 0)} → ${formatRupiah(
      detail.totalSesudah ?? 0
    )}`;
  }
  return aksi;
};

const ringkasPerubahan = (p: NonNullable<RiwayatDetail["perubahan"]>[number]) => {
  if (p.jenis === "DITAMBAH") {
    return `+ ${p.namaItem} ${p.qty ?? 0} × ${formatRupiah(p.harga ?? 0)}`;
  }
  const bagian: string[] = [];
  if (p.namaItemSebelum && p.namaItemSebelum !== p.namaItem) {
    bagian.push(`${p.namaItemSebelum} → ${p.namaItem}`);
  }
  if (p.qtySebelum !== p.qtySesudah) {
    bagian.push(`qty ${p.qtySebelum} → ${p.qtySesudah}`);
  }
  if (p.hargaSebelum !== p.hargaSesudah) {
    bagian.push(
      `${formatRupiah(p.hargaSebelum ?? 0)} → ${formatRupiah(p.hargaSesudah ?? 0)}`
    );
  }
  return `${p.namaItem}${bagian.length ? ` · ${bagian.join(" · ")}` : ""}`;
};

function RiwayatBon({ riwayat }: { riwayat: OwnerRiwayat[] }) {
  if (riwayat.length === 0) return null;

  return (
    <section aria-label="Riwayat perubahan bon" className="space-y-2 border-t border-app-border pt-3">
      <h3 className="text-center text-xs font-medium uppercase tracking-wide text-app-muted">
        Riwayat Perubahan
      </h3>
      <ul className="space-y-2 text-sm">
        {riwayat.map((r) => {
          const detail = (r.detail ?? {}) as RiwayatDetail;
          return (
            <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <div className="min-w-0">
                <p className="font-medium">{labelAksi(r.aksi, detail)}</p>
                {(detail.perubahan?.length || detail.dihapus?.length) && (
                  <ul className="mt-1 space-y-0.5 text-xs text-app-muted">
                    {detail.perubahan?.map((p, i) => (
                      <li key={`ubah-${i}`}>{ringkasPerubahan(p)}</li>
                    ))}
                    {detail.dihapus?.map((p, i) => (
                      <li key={`hapus-${i}`}>
                        − {p.namaItem} {p.qty} × {formatRupiah(p.harga)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="shrink-0 text-xs text-app-muted">
                {formatTanggalWaktu(r.createdAt)}
                {r.oleh ? ` · ${r.oleh}` : ""}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------ Daftar semua piutang ------------------------------ */
function OwnerContent({ token, onLogout }: { token: string; onLogout: () => void }) {
  const toast = useToast();
  const ownerKasbon = useOwnerKasbonApi(token, onLogout);
  const [searchParams, setSearchParams] = useSearchParams();
  const [list, setList] = useState<OwnerPelanggan[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<OwnerPelanggan | null>(null);
  const [openAdd, setOpenAdd] = useState(false);
  const query = searchParams.get("q") ?? "";
  const deferredQuery = useDeferredValue(query);

  const setQuery = (q: string) => {
    const next = new URLSearchParams(searchParams);
    if (q) next.set("q", q);
    else next.delete("q");
    setSearchParams(next, { replace: true });
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ownerFetch<{ pelanggan: OwnerPelanggan[] }>(
        "/piutang",
        token
      );
      setList(res.pelanggan);
    } catch (err) {
      if (err instanceof UnauthorizedError) return onLogout();
      setError(err instanceof Error ? err.message : "Gagal memuat data.");
      setList([]);
      toast.error(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, [token, onLogout, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const matcher = useMemo(() => buildMatcher(deferredQuery), [deferredQuery]);

  const tersaring = useMemo(() => {
    return (list ?? [])
      .filter((p) => p.totalSisa > 0)
      .filter((p) => !matcher || matcher(p))
      .sort((a, b) => b.totalSisa - a.totalSisa);
  }, [list, matcher]);

  const totalSemua = useMemo(
    () => (list ?? []).reduce((a, p) => a + p.totalSisa, 0),
    [list]
  );
  const jumlahBerutang = useMemo(
    () => (list ?? []).filter((p) => p.totalSisa > 0).length,
    [list]
  );

  const columns: DataTableColumn<OwnerPelanggan>[] = [
    {
      id: "nama",
      header: "Nama pelanggan",
      headerClassName: "whitespace-nowrap",
      className: "min-w-[8rem] text-sm font-medium [overflow-wrap:anywhere]",
      cell: (p) => (
        <button
          type="button"
          onClick={() => setSelected(p)}
          className="min-w-0 text-left [overflow-wrap:anywhere] hover:underline"
        >
          {p.nama}
        </button>
      ),
    },
    {
      id: "telepon",
      header: "No. HP / WA",
      width: "10rem",
      hideBelow: "sm",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "text-sm text-app-muted",
      cell: (p) => p.telepon || <span className="text-app-muted/50">–</span>,
      mobileCell: (p) =>
        p.telepon ? <span className="whitespace-nowrap">{p.telepon}</span> : null,
    },
    {
      id: "sisa",
      header: "Sisa piutang",
      align: "right",
      nowrap: true,
      headerClassName: "w-28 whitespace-nowrap lg:w-36",
      className: "whitespace-nowrap text-xs font-medium tabular-nums sm:text-sm",
      cell: (p) => (
        <span className={p.totalSisa > 0 ? "text-danger" : "text-app-muted"}>
          {formatRupiah(p.totalSisa)}
        </span>
      ),
    },
    {
      id: "limit",
      header: "Limit",
      width: "9rem",
      hideBelow: "md",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "text-sm tabular-nums text-app-muted",
      cell: (p) => formatRupiah(p.limitPiutang ?? 0),
      mobileCell: () => null,
    },
  ];

  if (selected) {
    return (
      <PelangganDetail
        pelanggan={selected}
        token={token}
        onBack={() => setSelected(null)}
        onChanged={load}
        onUnauthorized={onLogout}
      />
    );
  }

  const kosong = !list || list.length === 0;

  return (
    <div className="mx-auto flex min-h-0 w-full min-w-0 max-w-7xl flex-1 flex-col space-y-3 sm:space-y-4">
      <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div />
        <h1 className="min-w-0 truncate text-center text-base font-semibold leading-tight tracking-tight sm:text-xl lg:text-2xl">
          Piutang &amp; Kasbon
        </h1>
        <div className="-mr-2 flex shrink-0 items-center justify-end gap-2">
          <div className="hidden sm:block">
            <Tooltip content="Tambah kasbon" side="bottom" align="end" hideFrom="sm">
              <AddButton
                variant="primary"
                onClick={() => setOpenAdd(true)}
                className="shrink-0"
              >
                Tambah kasbon
              </AddButton>
            </Tooltip>
          </div>
          <div className="sm:hidden">
            <PiutangHeaderMenu
              items={[
                {
                  label: "Tambah kasbon",
                  icon: <Plus className="h-4 w-4" />,
                  onClick: () => setOpenAdd(true),
                },
              ]}
            />
          </div>
          <Tooltip content="Keluar" side="bottom" align="end" hideFrom="sm">
            <Button
              variant="ghost"
              size="sm"
              aria-label="Keluar"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={onLogout}
            >
              <span className="hidden sm:inline">Keluar</span>
            </Button>
          </Tooltip>
        </div>
      </header>

      <section
        aria-label="Ringkasan piutang"
        className="shrink-0 [@media(max-height:520px)]:hidden"
      >
        <StatGroup cols={2} variant="cards" className="grid-cols-2 gap-2 sm:gap-3">
          <Stat label="Total piutang" value={formatRupiah(totalSemua)} />
          <Stat
            label="Pelanggan berhutang"
            value={jumlahBerutang.toLocaleString("id-ID")}
            suffix="pelanggan"
          />
        </StatGroup>
      </section>

      <div className="min-h-0 min-w-0 flex-1">
        <DataTable
          columns={columns}
          scrollInside
          data={tersaring}
          getRowId={(p) => p.id}
          loading={loading}
          error={error}
          onRetry={load}
          onRowClick={(p) => setSelected(p)}
          search={query}
          onSearchChange={setQuery}
          searchPlaceholder="Cari nama atau WhatsApp pelanggan..."
          noun="pelanggan"
          emptyTitle={kosong ? "Belum ada piutang" : "Pelanggan tidak ditemukan"}
          emptyDescription={
            kosong
              ? "Pelanggan yang punya kasbon akan tampil di sini."
              : `Tidak ada hasil untuk "${query.trim()}".`
          }
        />
      </div>

      <AddKasbonForm
        open={openAdd}
        onClose={() => setOpenAdd(false)}
        onSuccess={() => void load()}
        owner={ownerKasbon}
      />
    </div>
  );
}

/* --------------------------------- Halaman --------------------------------- */
export function PiutangPageOwner() {
  useOwnerNoindex();
  const [token, setToken] = useState<string | null>(() =>
    sessionStorage.getItem(TOKEN_KEY)
  );

  const logout = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
  }, []);

  return (
    <div className="min-h-dvh bg-app-bg text-app-text">
      <div className="mx-auto flex h-[calc(100dvh-2rem)] w-full max-w-7xl flex-col px-4 py-4 sm:h-[calc(100dvh-3rem)] sm:px-6 sm:py-6">
        {token ? (
          <OwnerContent token={token} onLogout={logout} />
        ) : (
          <PinGate onSuccess={setToken} />
        )}
      </div>
    </div>
  );
}

export default PiutangPageOwner;
