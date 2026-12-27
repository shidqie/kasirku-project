import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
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
  Tabs,
  Tooltip,
} from "@/components/ui";
import { AddButton } from "@/components/ui/AppButtons";
import { Stat, StatGroup } from "@/components/ui/Stat";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/table/Table";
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

type OwnerKasbon = {
  id: string;
  kodeBon: string;
  tanggal: string | null;
  total: number;
  terbayar: number;
  sisa: number;
  status: string;
  diambilOleh?: string | null;
  /** Kasir yang mencatat kasbon (atau kasir transaksi untuk kasbon checkout). */
  kasir?: string | null;
  catatan?: string | null;
  /** Kasbon manual (bukan dari checkout kasir) boleh diubah/dibatalkan dari sini. */
  manual?: boolean;
  bisaEdit?: boolean;
  items: OwnerItem[];
  riwayat?: OwnerRiwayat[];
};

/** Kasbon pada tab Riwayat Kasbon: semua pelanggan, membawa nama pelanggan. */
type OwnerRiwayatKasbon = OwnerKasbon & {
  pelangganId: string;
  pelangganNama: string;
};

type OwnerRiwayatHari = HariGabungan<OwnerRiwayatKasbon>;

type OwnerPelangganOption = {
  id: string;
  nama: string;
  telepon?: string | null;
};

/** Perubahan satu barang pada edit kasbon. */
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

/* ------------------------------ Status kasbon ------------------------------ */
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

/* ------------------- Satu baris = satu hari (kasbon digabung per tanggal) ------------------- */
type HariGabungan<T extends OwnerKasbon> = {
  /** Kunci hari (yyyy-mm-dd WIB), dipakai sebagai id baris dan penanda baris terbuka. */
  id: string;
  /** Kasbon asli pada hari itu, urut dari jam paling awal. */
  daftarKasbon: T[];
  tanggal: string | null;
  total: number;
  terbayar: number;
  sisa: number;
  itemCount: number;
  status: string;
};

type OwnerHari = HariGabungan<OwnerKasbon>;

const dayKey = (iso: string | null, fallback: string) =>
  iso
    ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" })
    : `tanpa-tanggal-${fallback}`;

function groupByDay<T extends OwnerKasbon>(list: T[]): HariGabungan<T>[] {
  const map = new Map<string, T[]>();
  list.forEach((b) => {
    const k = dayKey(b.tanggal, b.id);
    map.set(k, [...(map.get(k) ?? []), b]);
  });

  const waktu = (b: T) => (b.tanggal ? new Date(b.tanggal).getTime() : 0);

  return [...map.entries()].map(([id, group]) => {
    const daftarKasbon = [...group].sort((a, b) => waktu(a) - waktu(b));
    // Kasbon batal tidak dihitung sebagai piutang hari itu.
    const aktif = daftarKasbon.filter((b) => b.status !== "DIBATALKAN");
    const total = aktif.reduce((a, b) => a + b.total, 0);
    const terbayar = aktif.reduce((a, b) => a + b.terbayar, 0);
    const sisa = aktif.reduce((a, b) => a + b.sisa, 0);
    const status =
      aktif.length === 0
        ? "DIBATALKAN"
        : sisa <= 0
          ? "LUNAS"
          : terbayar > 0
            ? "SEBAGIAN"
            : "BELUM_LUNAS";

    return {
      id,
      daftarKasbon,
      tanggal: daftarKasbon[0].tanggal,
      total,
      terbayar,
      sisa,
      itemCount: aktif.reduce((a, b) => a + b.items.length, 0),
      status,
    };
  });
}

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
  const [daftarKasbon, setDaftarKasbon] = useState<OwnerKasbon[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<FilterValues>({});
  const [showTelepon, setShowTelepon] = useState(false);

  // Baris kasbon yang terbuka + draft inline edit berisi nama, qty, satuan, dan harga.
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, DraftItem>>({});
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [galat, setGalat] = useState("");
  const [openAdd, setOpenAdd] = useState(false);
  const [batalTarget, setBatalTarget] = useState<OwnerKasbon | null>(null);
  const [menghapus, setMenghapus] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await ownerFetch<{ pelanggan: OwnerPelangganInfo; bon: OwnerKasbon[] }>(
          `/piutang/${pelanggan.id}`,
          token
        );
        setDaftarKasbon(res.bon);
      } catch (err) {
        if (err instanceof UnauthorizedError) return onUnauthorized();
        setError(err instanceof Error ? err.message : "Gagal memuat detail.");
        setDaftarKasbon(null);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [pelanggan.id, token, onUnauthorized]
  );

  useEffect(() => {
    load();
  }, [load]);

  const daftar = daftarKasbon ?? [];
  const hariList = useMemo(() => groupByDay(daftar), [daftar]);

  const hitung = useMemo(
    () => ({
      belum: hariList.filter((h) => h.sisa > 0).length,
      lunas: hariList.filter((h) => h.sisa <= 0).length,
    }),
    [hariList]
  );

  const hariTersaring = useMemo(() => {
    const q = normalizeText(query);
    const hasil = hariList.filter((h) => {
      if (filterValues.status === "belum" && h.sisa <= 0) return false;
      if (filterValues.status === "lunas" && h.sisa > 0) return false;
      if (!q) return true;
      return (
        h.daftarKasbon.some((b) => normalizeText(b.kodeBon).includes(q)) ||
        normalizeText(`${hari(h.tanggal)} ${tgl(h.tanggal)}`).includes(q) ||
        h.daftarKasbon.some((b) =>
          b.items.some((it) => normalizeText(it.nama).includes(q))
        )
      );
    });

    const terlama = filterValues.urutan === "terlama";
    const waktu = (h: OwnerHari) => (h.tanggal ? new Date(h.tanggal).getTime() : 0);
    return [...hasil].sort((a, b) => (terlama ? waktu(a) - waktu(b) : waktu(b) - waktu(a)));
  }, [hariList, filterValues, query]);

  const totalSisa = useMemo(
    () => daftar.reduce((a, b) => a + Math.max(0, b.sisa), 0),
    [daftar]
  );
  const limitPiutang = pelanggan.limitPiutang ?? 0;

  /** Kembalikan isian tabel ke nilai kasbon tersimpan. */
  const resetDraft = () => {
    if (saving) return;
    setEditing(false);
    setDraft({});
    setGalat("");
  };

  /** Mulai edit inline: semua kasbon hari itu yang boleh diubah masuk draft. */
  const mulaiEdit = (hari: OwnerHari) => {
    const awal: Record<string, DraftItem> = {};
    hari.daftarKasbon.forEach((kasbon) => {
      if (!kasbon.bisaEdit) return;
      kasbon.items.forEach((it) => {
        awal[it.id] = {
          nama: it.nama,
          qty: String(it.qty),
          satuan: it.satuan ?? "pcs",
          harga: it.harga,
        };
      });
    });
    setDraft(awal);
    setGalat("");
    setEditing(true);
  };

  const simpan = async (hari: OwnerHari) => {
    if (saving) return;

    type ItemBersih = {
      id: string;
      namaItem: string;
      qty: number;
      satuan: string;
      harga: number;
    };
    // Satu Simpan menyimpan semua kasbon hari itu yang isinya berubah.
    const berubah: { kasbon: OwnerKasbon; items: ItemBersih[] }[] = [];

    for (const kasbon of hari.daftarKasbon) {
      if (!kasbon.bisaEdit) continue;
      const items: ItemBersih[] = kasbon.items.map((it) => {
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

      const adaPerubahan = kasbon.items.some((it, index) => {
        const baru = items[index];
        return (
          baru.namaItem !== it.nama ||
          baru.qty !== it.qty ||
          baru.satuan !== (it.satuan ?? "pcs") ||
          baru.harga !== it.harga
        );
      });
      // Tidak ada perubahan: jangan buat riwayat baru.
      if (adaPerubahan) berubah.push({ kasbon, items });
    }

    if (berubah.length === 0) {
      resetDraft();
      return;
    }

    setSaving(true);
    setGalat("");
    try {
      for (const { kasbon, items } of berubah) {
        await ownerFetch(`/piutang/bon/${kasbon.id}`, token, {
          method: "PATCH",
          body: JSON.stringify({
            tanggal: kasbon.tanggal ?? new Date().toISOString(),
            diambilOleh: kasbon.diambilOleh ?? "",
            catatan: kasbon.catatan ?? "",
            items,
          }),
        });
      }
      setSaving(false);
      setEditing(false);
      setDraft({});
      toast.success("Perubahan kasbon disimpan.");
      await load(true);
      onChanged();
    } catch (err) {
      if (err instanceof UnauthorizedError) return onUnauthorized();
      setGalat(err instanceof Error ? err.message : "Gagal menyimpan perubahan kasbon.");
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
      toast.success("Kasbon dibatalkan.");
      setBatalTarget(null);
      setEditing(false);
      setDraft({});
      setGalat("");
      await load(true);
      onChanged();
    } catch (err) {
      if (err instanceof UnauthorizedError) return onUnauthorized();
      toast.error(err instanceof Error ? err.message : "Gagal membatalkan kasbon.");
    } finally {
      setMenghapus(false);
    }
  };

  const toggleDetail = (h: OwnerHari) => {
    if (saving) return;
    // Satu hari terbuka pada satu waktu; draft hari sebelumnya dibuang.
    setOpenId((cur) => (cur === h.id ? null : h.id));
    setEditing(false);
    setDraft({});
    setGalat("");
  };

  const kasbonFilters: FilterConfig[] = [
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

  const columns: DataTableColumn<OwnerHari>[] = [
    {
      id: "kode",
      header: "No. Kasbon",
      headerClassName: "whitespace-nowrap",
      className: "text-sm font-medium [overflow-wrap:anywhere]",
      cell: (h) => h.daftarKasbon[0].kodeBon,
    },
    {
      id: "tanggal",
      header: "Hari/Tanggal",
      width: "13rem",
      hideBelow: "sm",
      headerClassName: "whitespace-nowrap",
      className: "text-sm",
      cell: (h) => (
        <>
          {hari(h.tanggal)}, {tgl(h.tanggal)}
          {h.daftarKasbon.length === 1 && (
            <p className="text-xs text-app-muted">{jam(h.tanggal)} WIB</p>
          )}
        </>
      ),
      mobileCell: (h) => `${hari(h.tanggal)}, ${tgl(h.tanggal)}`,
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
      cell: (h) => `${h.itemCount} barang`,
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
      cell: (h) => formatRupiah(h.total),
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
      cell: (h) => (
        <div className="flex flex-col items-end gap-1">
          <span>{formatRupiah(h.sisa)}</span>
          <span className="sm:hidden">
            <Badge tone={statusTone(h.status)}>{statusLabel(h.status)}</Badge>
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
      cell: (h) => <Badge tone={statusTone(h.status)}>{statusLabel(h.status)}</Badge>,
      mobileCell: () => null,
    },
    {
      id: "buka",
      header: <span className="sr-only">Detail</span>,
      width: "2.75rem",
      align: "center",
      cell: (h) => (
        <ChevronDown
          aria-hidden="true"
          className={`mx-auto h-4 w-4 text-app-muted transition-transform ${
            openId === h.id ? "rotate-180" : ""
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
          data={hariTersaring}
          getRowId={(h) => h.id}
          loading={loading}
          error={error}
          onRetry={() => load()}
          onRowClick={toggleDetail}
          expandedRowId={openId}
          renderExpanded={(h) => (
            <div className="pb-6 pt-1 sm:pb-1">
              <KasbonHariPanel
                hari={h}
                draft={draft}
                editing={editing}
                saving={saving}
                galat={galat}
                onMulaiEdit={() => mulaiEdit(h)}
                onBatalEdit={resetDraft}
                onDraft={(itemId, patch) =>
                  setDraft((d) => ({ ...d, [itemId]: { ...d[itemId], ...patch } }))
                }
                onSave={() => void simpan(h)}
                onHapus={(kasbon) => setBatalTarget(kasbon)}
              />
            </div>
          )}
          search={query}
          onSearchChange={setQuery}
          searchPlaceholder="Cari nomor kasbon, tanggal, atau nama barang..."
          filters={kasbonFilters}
          filterValues={filterValues}
          onFilterChange={setFilterValues}
          noun="kasbon"
          emptyTitle={hariList.length === 0 ? "Belum ada kasbon" : "Kasbon tidak ditemukan"}
          emptyDescription={
            hariList.length === 0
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
        title="Batalkan kasbon?"
        description={
          batalTarget
            ? `Kasbon ${batalTarget.kodeBon} akan berstatus dibatalkan dan tidak dihitung lagi sebagai piutang. Stok barang katalog dikembalikan.`
            : undefined
        }
        confirmLabel="Ya, batalkan"
        loading={menghapus}
      />
    </div>
  );
}

/* ------------------- Kartu kasbon bersama (owner) ------------------- */
type KasbonKartuData = Pick<
  OwnerKasbon,
  "kodeBon" | "status" | "tanggal" | "diambilOleh" | "kasir" | "terbayar"
> & {
  pelangganNama?: string;
};

function KasbonKartu({
  kasbon,
  pelangganNama,
  total,
  sisa,
  children,
  footer,
}: {
  kasbon: KasbonKartuData;
  pelangganNama?: string;
  total: number;
  sisa: number;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <article className="space-y-3 rounded-xl border border-app-border p-3 sm:p-4">
      <header className="space-y-1">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 break-words text-sm font-semibold">{kasbon.kodeBon}</p>
          <Badge tone={statusTone(kasbon.status)}>{statusLabel(kasbon.status)}</Badge>
        </div>
        <p className="text-xs text-app-muted">
          {hari(kasbon.tanggal)}, {tgl(kasbon.tanggal)} · {jam(kasbon.tanggal)} WIB
        </p>
      </header>

      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
        {pelangganNama !== undefined && (
          <div className="min-w-0">
            <dt className="text-xs text-app-muted">Pelanggan</dt>
            <dd className="break-words font-medium">{pelangganNama}</dd>
          </div>
        )}
        <div className="min-w-0">
          <dt className="text-xs text-app-muted">Diambil oleh</dt>
          <dd className="break-words font-medium">{kasbon.diambilOleh || "—"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-app-muted">Kasir</dt>
          <dd className="break-words font-medium">{kasbon.kasir || "—"}</dd>
        </div>
      </dl>

      {children}

      <dl className="ml-auto w-full max-w-xs space-y-1 border-t border-app-border pt-3 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-app-muted">Total</dt>
          <dd className="tabular-nums">{formatRupiah(total)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-app-muted">Dibayar</dt>
          <dd className="tabular-nums">{formatRupiah(kasbon.terbayar)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-sm font-medium">Sisa</dt>
          <dd
            className={`text-base font-bold tabular-nums ${
              sisa > 0 ? "text-danger" : "text-app-muted"
            }`}
          >
            {formatRupiah(sisa)}
          </dd>
        </div>
      </dl>

      {footer}
    </article>
  );
}

/** Daftar barang kasbon (baca saja): 2 baris per barang di HP, tabel di layar lebar. */
function KasbonItemTampil({
  items,
  kasbonLunas,
}: {
  items: OwnerItem[];
  kasbonLunas: boolean;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-app-muted">Tidak ada data barang.</p>;
  }

  return (
    <>
      <ul className="divide-y divide-app-border sm:hidden">
        {items.map((it) => {
          const lunas = kasbonLunas || Boolean(it.lunas);
          const coret = lunas ? "text-app-muted line-through" : "";
          return (
            <li key={it.id} className={`space-y-0.5 py-2 first:pt-0 last:pb-0 ${lunas ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-3 text-sm">
                <span className={`min-w-0 break-words font-medium ${coret}`}>{it.nama}</span>
                <span className={`shrink-0 tabular-nums ${coret}`}>
                  {formatRupiah(it.subtotal ?? it.qty * it.harga)}
                </span>
              </div>
              <p className={`text-xs text-app-muted tabular-nums ${lunas ? "line-through" : ""}`}>
                {it.qty} {it.satuan ?? "pcs"} × {formatRupiah(it.harga)}
              </p>
            </li>
          );
        })}
      </ul>

      <div className="hidden overflow-x-auto text-sm sm:block [&_td:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:first-child]:pl-0 [&_th:last-child]:pr-0">
        <Table density="compact" stickyHeader={false}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Nama Barang</TableHead>
              <TableHead align="right">Qty</TableHead>
              <TableHead align="right">Harga</TableHead>
              <TableHead align="right">Jumlah</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((it) => {
              const lunas = kasbonLunas || Boolean(it.lunas);
              const coret = lunas ? "text-app-muted line-through" : "";
              return (
                <TableRow key={it.id} className={`hover:bg-transparent ${lunas ? "opacity-60" : ""}`}>
                  <TableCell className={`align-top [overflow-wrap:anywhere] ${coret}`}>
                    {it.nama}
                  </TableCell>
                  <TableCell align="right" className={`align-top tabular-nums ${coret}`}>
                    {it.qty} {it.satuan ?? "pcs"}
                  </TableCell>
                  <TableCell align="right" className={`align-top tabular-nums ${coret}`}>
                    {formatRupiah(it.harga)}
                  </TableCell>
                  <TableCell align="right" className={`align-top tabular-nums ${coret}`}>
                    {formatRupiah(it.subtotal ?? it.qty * it.harga)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

/* ------------------- Panel hari (dropdown di bawah baris) ------------------- */
function KasbonHariPanel({
  hari,
  draft,
  editing,
  saving,
  galat,
  onMulaiEdit,
  onBatalEdit,
  onDraft,
  onSave,
  onHapus,
}: {
  hari: OwnerHari;
  draft: Record<string, DraftItem>;
  editing: boolean;
  saving: boolean;
  galat: string;
  onMulaiEdit: () => void;
  onBatalEdit: () => void;
  onDraft: (itemId: string, patch: Partial<DraftItem>) => void;
  onSave: () => void;
  onHapus: (kasbon: OwnerKasbon) => void;
}) {
  const angkaQty = (v: string) => Number(v.replace(",", "."));

  /** Jumlah satu pengambilan, ikut isian yang sedang diubah. */
  const totalKasbon = (kasbon: OwnerKasbon) =>
    kasbon.items.reduce((a, it) => {
      const d = draft[it.id];
      if (!d) return a + (it.subtotal ?? it.qty * it.harga);
      const qty = angkaQty(d.qty);
      return (
        a + Math.round((Number.isFinite(qty) ? qty : 0) * (Number.isFinite(d.harga) ? d.harga : 0))
      );
    }, 0);

  const bisaEdit = hari.daftarKasbon.filter((b) => b.bisaEdit);
  const aktif = hari.daftarKasbon.filter((b) => b.status !== "DIBATALKAN");
  const totalLive = aktif.reduce((a, b) => a + totalKasbon(b), 0);
  const terbayar = aktif.reduce((a, b) => a + b.terbayar, 0);
  // Sisa mengikuti isian yang sedang diubah, bukan nilai tersimpan.
  const sisaLive = Math.max(0, totalLive - terbayar);

  return (
    // [&_th]:!static: header kolom tabel di dalam dropdown tidak boleh sticky
    // (hanya header tabel utama yang menempel di atas area scroll).
    <div className="space-y-5 sm:space-y-6 [&_th]:!static">
      {/* Barang per pengambilan */}
      <section aria-label="Barang kasbon" className="space-y-4">
        <h3 className="text-center text-xs font-bold uppercase tracking-wide text-app-text">
          Kasbon
        </h3>

        {hari.daftarKasbon.length === 0 ? (
          <p className="text-sm text-app-muted">Tidak ada data barang.</p>
        ) : (
          hari.daftarKasbon.map((kasbon) => {
            // Kasbon manual yang belum dibayar boleh diedit langsung di tabel.
            const bisaUbah = Boolean(kasbon.bisaEdit);
            const kasbonLunas = kasbon.sisa <= 0;
            const total = totalKasbon(kasbon);
            const sisa = Math.max(0, total - kasbon.terbayar);
            const sedangEdit = editing && bisaUbah;
            return (
              <KasbonKartu
                key={kasbon.id}
                kasbon={kasbon}
                total={total}
                sisa={sisa}
                footer={
                  <>
                    <RiwayatKasbon riwayat={kasbon.riwayat ?? []} />
                    {bisaUbah && !editing && (
                      <div className="flex justify-end">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="!h-8 !rounded-lg !px-3 text-xs font-medium text-danger hover:text-danger"
                          onClick={() => onHapus(kasbon)}
                        >
                          Batalkan kasbon
                        </Button>
                      </div>
                    )}
                  </>
                }
              >
                {kasbon.items.length === 0 ? (
                  <p className="text-sm text-app-muted">Tidak ada data barang.</p>
                ) : !sedangEdit ? (
                  <KasbonItemTampil items={kasbon.items} kasbonLunas={kasbonLunas} />
                ) : (
                  // Kolom pertama & terakhir dirapatkan ke tepi supaya sejajar dengan teks di atasnya
                  <div
                    className={`overflow-x-auto text-xs sm:text-sm [&_td:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:first-child]:pl-0 [&_th:last-child]:pr-0 ${
                      editing && bisaUbah
                        ? "[&_td]:!px-1 [&_th]:!px-1 sm:[&_td]:!px-3 sm:[&_th]:!px-3 [&_td:first-child]:!pl-0 [&_td:last-child]:!pr-0 [&_th:first-child]:!pl-0 [&_th:last-child]:!pr-0"
                        : ""
                    }`}
                  >
                    <Table
                      density="compact"
                      stickyHeader={false}
                      className={
                        editing && bisaUbah
                          ? "min-w-[19rem] table-fixed sm:min-w-0 sm:table-auto"
                          : undefined
                      }
                    >
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>Nama Barang</TableHead>
                          <TableHead
                            align="right"
                            className={
                              editing && bisaUbah ? "w-12 sm:w-auto" : undefined
                            }
                          >
                            Qty
                          </TableHead>
                          <TableHead
                            align="right"
                            className={
                              editing && bisaUbah ? "w-[6.25rem] sm:w-auto" : undefined
                            }
                          >
                            Harga
                          </TableHead>
                          <TableHead
                            align="right"
                            className={
                              editing && bisaUbah ? "w-20 sm:w-auto" : undefined
                            }
                          >
                            Jumlah
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {kasbon.items.map((it) => {
                          const lunas = kasbonLunas || Boolean(it.lunas);
                          const coret = lunas ? "text-app-muted line-through" : "";
                          // Draft hanya ada untuk barang pada kasbon yang boleh diedit
                          const kd = editing && bisaUbah ? draft[it.id] : undefined;
                          const qtyLive = kd ? angkaQty(kd.qty) : it.qty;
                          const subtotalLive = kd
                            ? Math.round(
                                (Number.isFinite(qtyLive) ? qtyLive : 0) * kd.harga
                              )
                            : (it.subtotal ?? it.qty * it.harga);

                          return (
                            <TableRow
                              key={it.id}
                              className={`hover:bg-transparent ${lunas ? "opacity-60" : ""}`}
                            >
                              <TableCell
                                className={`${kd ? "align-middle" : "align-top"} [overflow-wrap:anywhere] ${coret}`}
                              >
                                {kd ? (
                                  <div className="min-w-0">
                                    <Input
                                      inputSize="sm"
                                      variant="underline"
                                      type="text"
                                      aria-label={`Nama barang ${it.nama}`}
                                      placeholder="Nama barang"
                                      className="text-xs sm:text-sm"
                                      value={kd.nama}
                                      disabled={saving}
                                      invalid={!kd.nama.trim()}
                                      onChange={(e) => onDraft(it.id, { nama: e.target.value })}
                                    />
                                  </div>
                                ) : (
                                  it.nama
                                )}
                              </TableCell>
                              <TableCell
                                align="right"
                                className={`${kd ? "align-middle" : "align-top"} tabular-nums ${coret}`}
                              >
                                {kd ? (
                                  <div className="flex items-center justify-end gap-0 sm:gap-1.5">
                                    <div className="w-full sm:w-20">
                                      <Input
                                        inputSize="sm"
                                        variant="underline"
                                        type="text"
                                        inputMode="decimal"
                                        aria-label={`Qty ${it.nama}`}
                                        className="text-right text-xs sm:text-sm"
                                        value={kd.qty}
                                        disabled={saving}
                                        invalid={
                                          !Number.isFinite(angkaQty(kd.qty)) ||
                                          angkaQty(kd.qty) <= 0
                                        }
                                        onChange={(e) => onDraft(it.id, { qty: e.target.value })}
                                      />
                                    </div>
                                    <span className="hidden text-app-muted sm:inline">
                                      {kd.satuan || "pcs"}
                                    </span>
                                  </div>
                                ) : (
                                  <>
                                    {it.qty} {it.satuan ?? "pcs"}
                                  </>
                                )}
                              </TableCell>
                              <TableCell
                                align="right"
                                className={`${kd ? "align-middle" : "align-top"} tabular-nums ${coret}`}
                              >
                                {kd ? (
                                  <div className="ml-auto w-full sm:w-36">
                                    <RupiahInput
                                      inputSize="sm"
                                      variant="underline"
                                      aria-label={`Harga ${it.nama}`}
                                      className="!pl-7 text-right text-xs sm:!pl-9 sm:text-sm"
                                      value={kd.harga}
                                      disabled={saving}
                                      invalid={kd.harga < 0}
                                      onValueChange={(v) => onDraft(it.id, { harga: v })}
                                    />
                                  </div>
                                ) : (
                                  formatRupiah(it.harga)
                                )}
                              </TableCell>
                              <TableCell
                                align="right"
                                className={`${kd ? "align-middle" : "align-top"} tabular-nums ${coret}`}
                              >
                                {formatRupiah(subtotalLive)}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </KasbonKartu>
            );
          })
        )}

        {hari.daftarKasbon.length > 0 && (
          <dl className="ml-auto w-full max-w-xs space-y-1 border-t border-app-border pt-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-app-muted">Total</dt>
              <dd className="font-semibold tabular-nums">{formatRupiah(totalLive)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-app-muted">Dibayar</dt>
              <dd className="tabular-nums">{formatRupiah(terbayar)}</dd>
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
        )}

        {editing && (
          <p className="text-xs text-app-muted">
            Ubah nama, qty, atau harga langsung di tabel, lalu tekan Simpan.
          </p>
        )}
        {galat && <Alert tone="danger">{galat}</Alert>}

        <div className="flex items-center gap-1 [&>*]:flex-1 sm:flex-wrap sm:justify-end sm:[&>*]:flex-none">
          {editing ? (
            <>
              <Button
                size="sm"
                variant="ghost"
                className="!h-8 !rounded-lg !px-3 text-xs font-medium"
                disabled={saving}
                onClick={onBatalEdit}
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
            bisaEdit.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                className="!h-8 !rounded-lg !px-3 text-xs font-medium text-app-muted hover:text-app-text"
                onClick={onMulaiEdit}
              >
                Edit Kasbon
              </Button>
            )
          )}
        </div>
      </section>
    </div>
  );
}

/* ------------------- Detail kasbon pada tab Riwayat Kasbon (baca saja) ------------------- */
function RiwayatKasbonHari({ kasbon }: { kasbon: OwnerRiwayatKasbon }) {
  const kasbonLunas = kasbon.sisa <= 0;

  return (
    <KasbonKartu
      kasbon={kasbon}
      pelangganNama={kasbon.pelangganNama}
      total={kasbon.total}
      sisa={kasbon.sisa}
      footer={<RiwayatKasbon riwayat={kasbon.riwayat ?? []} />}
    >
      <KasbonItemTampil items={kasbon.items} kasbonLunas={kasbonLunas} />
    </KasbonKartu>
  );
}

/* ---------------------------- Riwayat perubahan kasbon ---------------------------- */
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
  if (aksi === "BON_DIBUAT") return "Kasbon dibuat";
  if (aksi === "BON_DIBATALKAN") {
    return detail.alasan ? `Kasbon dibatalkan · ${detail.alasan}` : "Kasbon dibatalkan";
  }
  if (aksi === "BON_DIEDIT") {
    return `Kasbon diedit · ${formatRupiah(detail.totalSebelum ?? 0)} → ${formatRupiah(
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

function RiwayatKasbon({ riwayat }: { riwayat: OwnerRiwayat[] }) {
  const [open, setOpen] = useState(false);
  if (riwayat.length === 0) return null;

  return (
    <section aria-label="Riwayat perubahan kasbon" className="space-y-2 border-t border-app-border pt-3">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        aria-expanded={open}
        className="!h-auto w-full !justify-between !rounded-lg !px-0 !py-1 text-xs font-medium text-app-muted hover:text-app-text"
        onClick={() => setOpen((v) => !v)}
      >
        <span>Riwayat Perubahan ({riwayat.length})</span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </Button>
      {open && (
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
      )}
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
  const [tab, setTab] = useState("daftar");
  const [riwayat, setRiwayat] = useState<OwnerRiwayatKasbon[] | null>(null);
  const [loadingRiwayat, setLoadingRiwayat] = useState(false);
  const [errorRiwayat, setErrorRiwayat] = useState<string | null>(null);
  const [riwayatQuery, setRiwayatQuery] = useState("");
  const [riwayatFilter, setRiwayatFilter] = useState<FilterValues>({});
  const [riwayatOpenId, setRiwayatOpenId] = useState<string | null>(null);
  const deferredRiwayatQuery = useDeferredValue(riwayatQuery);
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

  const loadRiwayat = useCallback(async () => {
    setLoadingRiwayat(true);
    setErrorRiwayat(null);
    try {
      const res = await ownerFetch<{ bon: OwnerRiwayatKasbon[] }>(
        "/piutang/riwayat",
        token
      );
      setRiwayat(res.bon);
    } catch (err) {
      if (err instanceof UnauthorizedError) return onLogout();
      setErrorRiwayat(err instanceof Error ? err.message : "Gagal memuat riwayat kasbon.");
      setRiwayat([]);
    } finally {
      setLoadingRiwayat(false);
    }
  }, [token, onLogout]);

  useEffect(() => {
    if (tab === "riwayat") void loadRiwayat();
  }, [tab, loadRiwayat]);

  const riwayatHari = useMemo(() => groupByDay(riwayat ?? []), [riwayat]);

  const riwayatTersaring = useMemo(() => {
    const q = normalizeText(deferredRiwayatQuery);
    const hasil = riwayatHari.filter((h) => {
      if (riwayatFilter.status === "belum" && h.status !== "BELUM_LUNAS" && h.status !== "SEBAGIAN") {
        return false;
      }
      if (riwayatFilter.status === "lunas" && h.status !== "LUNAS") return false;
      if (riwayatFilter.status === "batal" && h.status !== "DIBATALKAN") return false;
      if (!q) return true;
      return (
        h.daftarKasbon.some(
          (b) =>
            normalizeText(b.kodeBon).includes(q) ||
            normalizeText(b.pelangganNama).includes(q)
        ) || normalizeText(`${hari(h.tanggal)} ${tgl(h.tanggal)}`).includes(q)
      );
    });

    const terlama = riwayatFilter.urutan === "terlama";
    const waktu = (h: OwnerRiwayatHari) => (h.tanggal ? new Date(h.tanggal).getTime() : 0);
    return [...hasil].sort((a, b) => (terlama ? waktu(a) - waktu(b) : waktu(b) - waktu(a)));
  }, [riwayatHari, riwayatFilter, deferredRiwayatQuery]);

  const totalKasbon = useMemo(
    () =>
      (riwayat ?? [])
        .filter((b) => b.status !== "DIBATALKAN")
        .reduce((a, b) => a + b.total, 0),
    [riwayat]
  );
  const jumlahKasbon = useMemo(
    () => (riwayat ?? []).filter((b) => b.status !== "DIBATALKAN").length,
    [riwayat]
  );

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

  const riwayatFilters: FilterConfig[] = [
    {
      key: "status",
      label: "Status pembayaran",
      icon: <Wallet />,
      options: [
        { value: "belum", label: "Belum lunas" },
        { value: "lunas", label: "Lunas" },
        { value: "batal", label: "Dibatalkan" },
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

    const riwayatColumns: DataTableColumn<OwnerRiwayatHari>[] = [
    {
      id: "tanggal",
      header: "Pelanggan",
      className: "min-w-0 text-sm [overflow-wrap:anywhere]",
      cell: (h) => {
        const pelanggan = [...new Set(h.daftarKasbon.map((b) => b.pelangganNama))];
        const kasir = [
          ...new Set(
            h.daftarKasbon
              .map((b) => b.kasir?.trim().split(/\s+/)[0])
              .filter(Boolean)
          ),
        ];
        const lainnya = pelanggan.length - 2;

        return (
          <div className="min-w-0">
            <p className="font-semibold">
              {pelanggan.slice(0, 2).join(", ")}
              {lainnya > 0 && ` +${lainnya} lainnya`}
            </p>
            <p className="text-xs font-normal text-app-muted">
              {hari(h.tanggal)}, {tgl(h.tanggal)}
              {kasir.length > 0 && ` · oleh ${kasir.join(", ")}`}
              {h.daftarKasbon.length === 1 &&
                ` · BON-…${h.daftarKasbon[0].kodeBon.slice(-4)}`}
            </p>
          </div>
        );
      },
    },
    {
      id: "kasbon",
      header: "Jumlah Kasbon",
      hideBelow: "sm",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "text-sm tabular-nums",
      cell: (h) => `${h.daftarKasbon.length} kasbon`,
      mobileCell: (h) => (
        <span className="tabular-nums">{h.daftarKasbon.length} kasbon</span>
      ),
    },
    {
      id: "barang",
      header: "Jumlah Barang",
      hideBelow: "md",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "text-sm tabular-nums",
      cell: (h) => `${h.itemCount} barang`,
      mobileCell: () => null,
    },
    {
      id: "total",
      header: "Total",
      hideBelow: "md",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "text-sm tabular-nums",
      cell: (h) => formatRupiah(h.total),
      mobileCell: () => null,
    },
    {
      id: "sisa",
      header: "Sisa Tagihan",
      align: "right",
      nowrap: true,
      headerClassName: "whitespace-nowrap",
      className: "whitespace-nowrap text-xs font-semibold tabular-nums sm:text-sm",
      cell: (h) => (
        <div className="flex flex-col items-end gap-1">
          <span>{formatRupiah(h.sisa)}</span>
          <span className="sm:hidden">
            <Badge tone={statusTone(h.status)}>{statusLabel(h.status)}</Badge>
          </span>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      hideBelow: "sm",
      headerClassName: "whitespace-nowrap",
      cell: (h) => <Badge tone={statusTone(h.status)}>{statusLabel(h.status)}</Badge>,
      mobileCell: () => null,
    },
    {
      id: "buka",
      header: <span className="sr-only">Detail</span>,
      width: "2.75rem",
      align: "center",
      cell: (h) => (
        <ChevronDown
          aria-hidden="true"
          className={`mx-auto h-4 w-4 text-app-muted transition-transform ${
            riwayatOpenId === h.id ? "rotate-180" : ""
          }`}
        />
      ),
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

      <Tabs
        className="flex min-h-0 min-w-0 flex-1 flex-col"
        panelClassName="flex min-h-0 min-w-0 flex-1 flex-col gap-3 pt-4 sm:gap-4"
        value={tab}
        onValueChange={setTab}
        items={[
          {
            id: "daftar",
            label: "Daftar Kasbon",
            content: (
              <>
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
              </>
            ),
          },
          {
            id: "riwayat",
            label: "Riwayat Kasbon",
            content: (
              <>
                <section
                  aria-label="Ringkasan riwayat kasbon"
                  className="shrink-0 [@media(max-height:520px)]:hidden"
                >
                  <StatGroup cols={2} variant="cards" className="grid-cols-2 gap-2 sm:gap-3">
                    <Stat label="Total kasbon" value={formatRupiah(totalKasbon)} />
                    <Stat
                      label="Jumlah kasbon"
                      value={jumlahKasbon.toLocaleString("id-ID")}
                      suffix="kasbon"
                    />
                  </StatGroup>
                </section>

                <div className="min-h-0 min-w-0 flex-1">
                  <DataTable
                    columns={riwayatColumns}
                    scrollInside
                    data={riwayatTersaring}
                    getRowId={(h) => h.id}
                    loading={loadingRiwayat}
                    error={errorRiwayat}
                    onRetry={() => void loadRiwayat()}
                    onRowClick={(h) =>
                      setRiwayatOpenId((cur) => (cur === h.id ? null : h.id))
                    }
                    expandedRowId={riwayatOpenId}
                    renderExpanded={(h) => (
                      <div className="pb-6 pt-1 sm:pb-1 [&_th]:!static">
                        <section aria-label="Riwayat kasbon" className="space-y-3 sm:space-y-4">
                          <h3 className="text-center text-xs font-bold uppercase tracking-wide text-app-text">
                            Kasbon
                          </h3>
                          {h.daftarKasbon.map((kasbon) => (
                            <RiwayatKasbonHari key={kasbon.id} kasbon={kasbon} />
                          ))}
                        </section>
                      </div>
                    )}
                    search={riwayatQuery}
                    onSearchChange={setRiwayatQuery}
                    searchPlaceholder="Cari nama pelanggan, nomor kasbon, atau tanggal..."
                    filters={riwayatFilters}
                    filterValues={riwayatFilter}
                    onFilterChange={setRiwayatFilter}
                    noun="hari"
                    emptyTitle={riwayat && riwayat.length > 0 ? "Riwayat tidak ditemukan" : "Belum ada riwayat kasbon"}
                    emptyDescription={
                      riwayat && riwayat.length > 0
                        ? riwayatQuery.trim()
                          ? `Tidak ada hasil untuk "${riwayatQuery.trim()}" dengan filter yang dipilih.`
                          : "Tidak ada kasbon dengan status ini."
                        : "Kasbon yang dibuat atau diubah akan tampil di sini."
                    }
                  />
                </div>
              </>
            ),
          },
        ]}
      />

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
