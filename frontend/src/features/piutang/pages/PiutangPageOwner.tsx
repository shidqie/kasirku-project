import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useSearchParams } from "react-router-dom";
import { Lock, LogOut } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import {
  Alert,
  Button,
  Empty,
  Field,
  Input,
  PageHeader,
  RupiahInput,
  Skeleton,
  Tooltip,
} from "@/components/ui";
import { Stat, StatGroup } from "@/components/ui/Stat";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/table/Table";
import { hari, jam, tgl } from "../components/KasbonDetailDrawer";

/* ================================================================== */
/* API owner                                                          */
/* ================================================================== */
const API = "/api/owner";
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
};

type OwnerBon = {
  id: string;
  kodeBon: string;
  tanggal: string | null;
  total: number;
  sisa: number;
  items: OwnerItem[];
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

async function loginOwner(pin: string, slug: string | null): Promise<string> {
  const res = await fetch(`${API}/login`, {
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
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const slug = searchParams.get("k");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading || pin.length < 4) return;
    setLoading(true);
    setError("");
    try {
      const token = await loginOwner(pin, slug);
      sessionStorage.setItem(TOKEN_KEY, token);
      onSuccess(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "PIN salah.");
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
            Masukkan PIN untuk melihat data piutang.
          </p>
        </div>

        <Field label="PIN Owner" htmlFor="owner-pin">
          <Input
            id="owner-pin"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            autoFocus
            maxLength={8}
            inputSize="lg"
            invalid={Boolean(error)}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            aria-label="PIN owner"
            className="text-center text-2xl tracking-[0.5em] tabular-nums"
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
          disabled={loading || pin.length < 4}
        >
          Masuk
        </Button>
      </form>
    </div>
  );
}

/* ------------------- Detail pelanggan (dropdown di bawah baris) ------------------- */
function PelangganDetail({
  pelangganId,
  token,
  onChanged,
  onUnauthorized,
}: {
  pelangganId: string;
  token: string;
  /** Dipanggil setelah harga diubah, supaya total di daftar ikut diperbarui. */
  onChanged: () => void;
  onUnauthorized: () => void;
}) {
  const toast = useToast();
  const [bons, setBons] = useState<OwnerBon[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, number>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ownerFetch<{ bon: OwnerBon[] }>(
        `/piutang/${pelangganId}`,
        token
      );
      setBons(res.bon);
      setDrafts({});
    } catch (err) {
      if (err instanceof UnauthorizedError) return onUnauthorized();
      setError(err instanceof Error ? err.message : "Gagal memuat detail.");
      setBons(null);
    } finally {
      setLoading(false);
    }
  }, [pelangganId, token, onUnauthorized]);

  useEffect(() => {
    load();
  }, [load]);

  const simpanHarga = async (item: OwnerItem) => {
    const harga = drafts[item.id] ?? item.harga;
    if (!Number.isFinite(harga) || harga < 0) {
      toast.error("Harga tidak valid.");
      return;
    }
    setSavingId(item.id);
    try {
      await ownerFetch(`/piutang/items/${item.id}`, token, {
        method: "PATCH",
        body: JSON.stringify({ harga }),
      });
      toast.success("Harga diperbarui.");
      await load();
      onChanged();
    } catch (err) {
      if (err instanceof UnauthorizedError) return onUnauthorized();
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan harga.");
    } finally {
      setSavingId(null);
    }
  };

  if (loading && bons === null) {
    return (
      <div className="space-y-3 py-3">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3 py-3">
        <Alert tone="danger" title="Gagal memuat detail kasbon">
          {error}
        </Alert>
        <Button size="sm" variant="outline" onClick={load}>
          Coba lagi
        </Button>
      </div>
    );
  }

  if (!bons || bons.length === 0) {
    return (
      <div className="py-3">
        <Empty
          title="Tidak ada kasbon"
          description="Pelanggan ini belum memiliki kasbon."
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-6 pt-1 sm:pb-2 [&_th]:!static">
      {bons.map((b) => (
        <section key={b.id} aria-label={`Kasbon ${b.kodeBon}`} className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="text-sm font-semibold">{b.kodeBon}</h3>
            <p className="text-xs text-app-muted">
              {hari(b.tanggal)}, {tgl(b.tanggal)} · {jam(b.tanggal)} WIB
            </p>
          </div>

          {/* HP: satu kartu per barang, input harga selebar kartu */}
          <ul className="space-y-2 sm:hidden">
            {b.items.map((it) => {
              const draft = drafts[it.id] ?? it.harga;
              const berubah = drafts[it.id] !== undefined && draft !== it.harga;
              return (
                <li key={it.id} className="space-y-2 rounded-lg border border-app-border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">
                      {it.nama}
                    </p>
                    <span className="shrink-0 text-xs tabular-nums text-app-muted">
                      {it.qty} {it.satuan ?? "pcs"}
                    </span>
                  </div>
                  <Field label="Harga satuan" htmlFor={`harga-hp-${it.id}`}>
                    <RupiahInput
                      id={`harga-hp-${it.id}`}
                      inputSize="lg"
                      value={draft}
                      onValueChange={(harga) =>
                        setDrafts((d) => ({ ...d, [it.id]: harga }))
                      }
                      aria-label={`Harga ${it.nama}`}
                    />
                  </Field>
                  {berubah && (
                    <Button
                      variant="primary"
                      size="lg"
                      fullWidth
                      loading={savingId === it.id}
                      loadingLabel="Menyimpan..."
                      onClick={() => simpanHarga(it)}
                    >
                      Simpan harga
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>

          {/* Tablet & desktop: tabel */}
          <div className="hidden text-sm sm:block [&_td:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:first-child]:pl-0 [&_th:last-child]:pr-0">
            <Table density="compact" stickyHeader={false}>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Nama Barang</TableHead>
                  <TableHead align="right">Qty</TableHead>
                  <TableHead align="right">Harga</TableHead>
                  <TableHead align="right">
                    <span className="sr-only">Simpan</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {b.items.map((it) => {
                  const draft = drafts[it.id] ?? it.harga;
                  const berubah = drafts[it.id] !== undefined && draft !== it.harga;
                  return (
                    <TableRow key={it.id} className="hover:bg-transparent">
                      <TableCell className="align-middle [overflow-wrap:anywhere]">
                        {it.nama}
                      </TableCell>
                      <TableCell align="right" className="whitespace-nowrap align-middle tabular-nums">
                        {it.qty} {it.satuan ?? "pcs"}
                      </TableCell>
                      <TableCell align="right" className="align-middle">
                        <div className="ml-auto w-32">
                          <RupiahInput
                            inputSize="sm"
                            value={draft}
                            onValueChange={(harga) =>
                              setDrafts((d) => ({ ...d, [it.id]: harga }))
                            }
                            aria-label={`Harga ${it.nama}`}
                            className="text-right"
                          />
                        </div>
                      </TableCell>
                      <TableCell align="right" className="align-middle">
                        {berubah && (
                          <Button
                            size="sm"
                            variant="primary"
                            loading={savingId === it.id}
                            loadingLabel="Menyimpan..."
                            onClick={() => simpanHarga(it)}
                          >
                            Simpan
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <dl className="ml-auto w-full space-y-1 border-t border-app-border pt-2 text-sm sm:max-w-xs">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-app-muted">Total</dt>
              <dd className="font-semibold tabular-nums">{formatRupiah(b.total)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-app-muted">Sisa</dt>
              <dd className="font-semibold tabular-nums text-danger">
                {formatRupiah(b.sisa)}
              </dd>
            </div>
          </dl>
        </section>
      ))}
    </div>
  );
}

/* ------------------------------ Daftar semua piutang ------------------------------ */
function OwnerContent({ token, onLogout }: { token: string; onLogout: () => void }) {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [list, setList] = useState<OwnerPelanggan[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const query = searchParams.get("q") ?? "";
  const deferredQuery = useDeferredValue(query);
  const [openId, setOpenId] = useState<string | null>(null);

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

  const tersaring = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return (list ?? [])
      .filter((p) => p.totalSisa > 0)
      .filter(
        (p) =>
          !q ||
          p.nama.toLowerCase().includes(q) ||
          (p.telepon ?? "").toLowerCase().includes(q)
      )
      .sort((a, b) => b.totalSisa - a.totalSisa);
  }, [list, deferredQuery]);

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
      header: "Pelanggan",
      className: "text-sm font-medium [overflow-wrap:anywhere]",
      cell: (p) => (
        <>
          {p.nama}
          {p.telepon && (
            <p className="text-xs font-normal text-app-muted">{p.telepon}</p>
          )}
        </>
      ),
    },
    {
      id: "bon",
      header: "Jumlah Kasbon",
      width: "9rem",
      hideBelow: "sm",
      align: "right",
      nowrap: true,
      mobileLabel: "Kasbon",
      className: "text-sm tabular-nums",
      cell: (p) => `${p.jumlahBon} kasbon`,
    },
    {
      id: "limit",
      header: "Limit",
      width: "9rem",
      hideBelow: "md",
      align: "right",
      nowrap: true,
      mobileLabel: "Limit",
      className: "text-sm tabular-nums",
      cell: (p) => formatRupiah(p.limitPiutang ?? 0),
    },
    {
      id: "sisa",
      header: "Total Piutang",
      width: "8rem",
      align: "right",
      nowrap: true,
      className: "whitespace-nowrap text-sm font-semibold tabular-nums",
      cell: (p) => formatRupiah(p.totalSisa),
    },
  ];

  const kosong = !list || list.length === 0;

  return (
    <div className="w-full min-w-0 space-y-3 sm:space-y-4">
      <PageHeader
        title="Piutang Pelanggan"
        description="Ringkasan seluruh kasbon pelanggan toko."
        actions={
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
        }
      />

      <section
        aria-label="Ringkasan piutang"
        className="shrink-0 [@media(max-height:520px)]:hidden"
      >
        <StatGroup cols={2}>
          <Stat
            compact
            label="Total Piutang"
            value={formatRupiah(totalSemua)}
            className="!p-3 sm:!gap-0.5 sm:!px-4 sm:!py-2.5"
            valueClassName="sm:!text-xl"
          />
          <Stat
            compact
            label="Pelanggan Berutang"
            value={String(jumlahBerutang)}
            className="!p-3 sm:!gap-0.5 sm:!px-4 sm:!py-2.5"
            valueClassName="sm:!text-xl"
          />
        </StatGroup>
      </section>

      <DataTable
        columns={columns}
        data={tersaring}
        getRowId={(p: OwnerPelanggan) => p.id}
        loading={loading}
        error={error}
        onRetry={load}
        onRowClick={(p: OwnerPelanggan) =>
          setOpenId((cur) => (cur === p.id ? null : p.id))
        }
        expandedRowId={openId}
        renderExpanded={(p: OwnerPelanggan) => (
          <PelangganDetail
            pelangganId={p.id}
            token={token}
            onChanged={load}
            onUnauthorized={onLogout}
          />
        )}
        search={query}
        onSearchChange={setQuery}
        searchPlaceholder="Cari nama atau telepon pelanggan..."
        noun="pelanggan"
        emptyTitle={
          kosong ? "Belum ada piutang" : "Pelanggan tidak ditemukan"
        }
        emptyDescription={
          kosong
            ? "Pelanggan yang punya kasbon akan tampil di sini."
            : `Tidak ada hasil untuk "${query.trim()}".`
        }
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
      <div className="mx-auto w-full max-w-5xl px-4 py-5">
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
