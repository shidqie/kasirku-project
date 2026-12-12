import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, MouseEvent, RefObject } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarDays, ShoppingBag, Wallet } from "lucide-react";
import { pelangganApi } from "@/features/pelanggan/api";
import type { PelangganRow } from "@/features/pelanggan/types";
import {
  AddButton,
  CancelButton,
  DeleteButton,
  SaveButton,
} from "@/components/ui/AppButtons";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { Textarea } from "@/components/ui/Textarea";
import { Tooltip } from "@/components/ui/Tooltip";
import {
  DataTable,
  currencyColumn,
  type DataTableColumn,
} from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import { formatTanggalSingkat } from "@/lib/format";
import { AddPelangganForm } from "@/features/pelanggan/components/AddPelangganForm";
import { AnggotaFields } from "@/features/pelanggan/components/AnggotaFields";
import { PelangganActions } from "@/features/pelanggan/components/PelangganActions";
import {
  cekAnggota,
  type AnggotaDraft,
} from "@/features/pelanggan/schemas";

type FormState = {
  nama: string;
  telepon: string;
  alamat: string;
  limitPiutang: string;
  anggota: AnggotaDraft[];
};

const emptyForm: FormState = {
  nama: "",
  telepon: "",
  alamat: "",
  limitPiutang: "0",
  anggota: [],
};

/* ---------------------------------------------------------------------------
 * Kunci scroll halaman di mobile
 *
 * Di mobile halaman ini tidak boleh ikut scroll: hanya baris tabel yang scroll
 * (DataTable scrollInside). Selisih kecil antara tinggi halaman dan layar
 * (mis. padding <main>, bar browser) bisa membuat halaman tetap bisa digeser,
 * jadi semua ancestor yang bisa scroll dikunci selama halaman ini tampil, lalu
 * dikembalikan saat pindah halaman atau layar melebar ke tablet/desktop.
 * ------------------------------------------------------------------------- */

const MOBILE_QUERY = "(max-width: 639.98px)";

function usePageScrollLockOnMobile(pageRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY);
    let unlock: (() => void) | null = null;

    const lock = () => {
      const start = pageRef.current;
      if (!start) return;

      const targets = new Set<HTMLElement>([document.documentElement, document.body]);
      for (let el = start.parentElement; el; el = el.parentElement) {
        const { overflowY } = getComputedStyle(el);
        if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
          targets.add(el);
        }
      }

      const saved = Array.from(targets).map((el) => ({
        el,
        overflow: el.style.overflow,
        overscroll: el.style.overscrollBehavior,
      }));
      for (const el of targets) {
        el.style.overflow = "hidden";
        el.style.overscrollBehavior = "none";
        el.scrollTop = 0;
      }

      unlock = () => {
        for (const { el, overflow, overscroll } of saved) {
          el.style.overflow = overflow;
          el.style.overscrollBehavior = overscroll;
        }
        unlock = null;
      };
    };

    const sync = () => {
      unlock?.();
      if (mql.matches) lock();
    };

    sync();
    mql.addEventListener("change", sync);
    return () => {
      mql.removeEventListener("change", sync);
      unlock?.();
    };
  }, [pageRef]);
}

/* ---------------------------------------------------------------------------
 * Definisi filter
 * Opsi "Semua" sudah disediakan otomatis oleh DataTableToolbar, jadi tidak ada di sini.
 * ------------------------------------------------------------------------- */

type PeriodeKey = "7d" | "30d" | "90d" | "thisYear" | "over1y";
type AktivitasKey = "never" | "1-4" | "5+";
type BelanjaKey = "zero" | "lt100k" | "100k-500k" | "500k-1m" | "gt1m";

const DAY = 24 * 60 * 60 * 1000;

const FILTERS: FilterConfig[] = [
  {
    key: "periode",
    label: "Periode bergabung",
    icon: <CalendarDays />,
    options: [
      { value: "7d", label: "7 hari terakhir" },
      { value: "30d", label: "30 hari terakhir" },
      { value: "90d", label: "90 hari terakhir" },
      { value: "thisYear", label: "Tahun ini" },
      { value: "over1y", label: "Lebih dari 1 tahun" },
    ],
  },
  {
    key: "aktivitas",
    label: "Aktivitas pembelian",
    icon: <ShoppingBag />,
    options: [
      { value: "never", label: "Belum pernah belanja" },
      { value: "1-4", label: "1–4 transaksi" },
      { value: "5+", label: "5+ transaksi (langganan)" },
    ],
  },
  {
    key: "belanja",
    label: "Total belanja",
    icon: <Wallet />,
    options: [
      { value: "zero", label: "Belum ada belanja" },
      { value: "lt100k", label: "< Rp 100.000" },
      { value: "100k-500k", label: "Rp 100.000 – 500.000" },
      { value: "500k-1m", label: "Rp 500.000 – 1.000.000" },
      { value: "gt1m", label: "> Rp 1.000.000" },
    ],
  },
];

function matchPeriode(createdAt: string | Date | undefined, key?: string) {
  if (!key) return true;
  if (!createdAt) return false;
  const t = new Date(createdAt).getTime();
  if (Number.isNaN(t)) return false;
  const now = Date.now();
  switch (key as PeriodeKey) {
    case "7d":
      return now - t <= 7 * DAY;
    case "30d":
      return now - t <= 30 * DAY;
    case "90d":
      return now - t <= 90 * DAY;
    case "thisYear":
      return new Date(t).getFullYear() === new Date().getFullYear();
    case "over1y":
      return now - t > 365 * DAY;
    default:
      return true;
  }
}

function matchAktivitas(total: number, key?: string) {
  if (!key) return true;
  switch (key as AktivitasKey) {
    case "never":
      return total === 0;
    case "1-4":
      return total >= 1 && total <= 4;
    case "5+":
      return total >= 5;
    default:
      return true;
  }
}

function matchBelanja(total: number, key?: string) {
  if (!key) return true;
  switch (key as BelanjaKey) {
    case "zero":
      return total === 0;
    case "lt100k":
      return total > 0 && total < 100_000;
    case "100k-500k":
      return total >= 100_000 && total <= 500_000;
    case "500k-1m":
      return total > 500_000 && total <= 1_000_000;
    case "gt1m":
      return total > 1_000_000;
    default:
      return true;
  }
}

const Dash = () => <span className="text-app-muted/50">–</span>;

// Tombol AppButtons menyusut jadi ikon di mobile, jadi cukup sejajar di kanan.
const formActions = "flex items-center justify-end gap-2 pt-2";

// Form edit ada di dalam drawer, tombol simpan di footer drawer (di luar <form>),
// jadi tombol dihubungkan ke form lewat atribut `form`.
const EDIT_FORM_ID = "edit-pelanggan-form";

const getPelangganId = (p: PelangganRow) => p.id;

export function PelangganPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  usePageScrollLockOnMobile(pageRef);
  const navigate = useNavigate();

  const [items, setItems] = useState<PelangganRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Pencarian + filter (dikelola DataTableToolbar)
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<FilterValues>({});

  // Drawer tambah pelanggan (AddPelangganForm)
  const [adding, setAdding] = useState(false);

  // null = drawer edit tertutup, objek = sedang edit
  const [editing, setEditing] = useState<PelangganRow | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<PelangganRow | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      setItems(await pelangganApi.list());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data pelanggan");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((p) => {
      if (
        q &&
        !(
          p.nama.toLowerCase().includes(q) ||
          (p.telepon ?? "").toLowerCase().includes(q) ||
          (p.alamat ?? "").toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      return (
        matchPeriode(p.createdAt, filterValues.periode) &&
        matchAktivitas(p.totalTransaksi ?? 0, filterValues.aktivitas) &&
        matchBelanja(p.totalBelanja ?? 0, filterValues.belanja)
      );
    });
  }, [items, query, filterValues]);

  // Klik baris tabel membuka profil pelanggan
  function openProfile(e: MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    // Klik tombol Aksi, link, atau input tidak ikut memicu pindah halaman
    if (target.closest("a, button, input, [role='menu']")) return;
    const id = target
      .closest("tr")
      ?.querySelector("[data-pelanggan-id]")
      ?.getAttribute("data-pelanggan-id");
    if (id) navigate(`/pelanggan/${id}`);
  }

  function openCreate() {
    setAdding(true);
  }

  function openEdit(p: PelangganRow) {
    setForm({
      nama: p.nama,
      telepon: p.telepon ?? "",
      alamat: p.alamat ?? "",
      limitPiutang: String(p.limitPiutang ?? 0),
      anggota: (p.anggota ?? []).map((a) => ({ id: a.id, nama: a.nama })),
    });
    setFormError(null);
    setEditing(p);
  }

  function openDelete(p: PelangganRow) {
    setDeleteError(null);
    setDeleting(p);
  }

  function closeForm() {
    if (!saving) setEditing(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!editing || saving) return;

    if (!form.nama.trim()) {
      setFormError("Nama pelanggan wajib diisi");
      return;
    }
    const limit = Number(form.limitPiutang || 0);
    if (Number.isNaN(limit) || limit < 0) {
      setFormError("Limit piutang tidak valid");
      return;
    }

    const anggotaErrors = cekAnggota(form.anggota);
    if (Object.keys(anggotaErrors).length > 0) {
      const pertama = Number(Object.keys(anggotaErrors)[0]);
      document.getElementById(`edit-anggota-${pertama}`)?.focus();
      return;
    }

    const payload = {
      nama: form.nama.trim(),
      telepon: form.telepon.trim() || null,
      alamat: form.alamat.trim() || null,
      limitPiutang: limit,
      anggota: form.anggota.map((a) => ({
        ...(a.id ? { id: a.id } : {}),
        nama: a.nama.trim(),
      })),
    };

    setSaving(true);
    setFormError(null);
    try {
      await pelangganApi.update(editing.id, payload);
      setEditing(null);
      await load(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan pelanggan");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleting || deletingBusy) return;
    setDeletingBusy(true);
    setDeleteError(null);
    try {
      await pelangganApi.remove(deleting.id);
      setDeleting(null);
      await load(true);
    } catch (err) {
      // mis. backend menolak karena pelanggan masih punya piutang/transaksi
      setDeleteError(err instanceof Error ? err.message : "Gagal menghapus pelanggan");
    } finally {
      setDeletingBusy(false);
    }
  }

  // Breakpoint kolom (mobile-first):
  //  < sm  : Nama (+ info bertumpuk), Total belanja, Aksi
  //  sm    : + No. HP
  //  lg    : + Transaksi
  //  xl    : + Alamat
  //  2xl   : + Bergabung sejak
  // Breakpoint digeser satu tingkat supaya total lebar kolom tidak melebihi
  // layar (tidak ada scroll horizontal di tablet / laptop kecil).
  // Kolom Nama tanpa width mengambil sisa ruang (table-fixed).
  const columns: DataTableColumn<PelangganRow>[] = [
    {
      id: "nama",
      header: "Nama pelanggan",
      className: "min-w-[120px] text-sm font-medium",
      cell: (p) => (
        <Link
          to={`/pelanggan/${p.id}`}
          data-pelanggan-id={p.id}
          className="block min-w-0 break-words"
        >
          {p.nama}
        </Link>
      ),
    },
    {
      id: "telepon",
      header: "No. HP / WA",
      width: "9rem",
      hideBelow: "sm",
      nowrap: true,
      className: "text-sm text-app-muted",
      cell: (p) => p.telepon || <Dash />,
      // tampilan bertumpuk di HP: nomor tidak boleh patah ke baris kedua
      mobileCell: (p) =>
        p.telepon ? <span className="whitespace-nowrap">{p.telepon}</span> : null,
    },
    {
      id: "transaksi",
      header: "Transaksi",
      width: "5.5rem",
      hideBelow: "lg",
      align: "right",
      className: "text-sm tabular-nums text-app-muted",
      cell: (p) => p.totalTransaksi ?? 0,
      mobileCell: (p) => `${p.totalTransaksi ?? 0} transaksi`,
    },
    {
      ...currencyColumn<PelangganRow>(
        "belanja",
        "Total belanja",
        (p) => p.totalBelanja ?? 0,
        {
          className:
            "whitespace-nowrap text-xs font-medium tabular-nums sm:text-sm",
        }
      ),
      width: undefined, // matikan inline style supaya class di bawah yang dipakai
      nowrap: true,
      headerClassName: "w-24 lg:w-32",
    },
    {
      id: "alamat",
      header: "Alamat",
      width: "13rem",
      hideBelow: "xl",
      className: "text-sm text-app-muted",
      cell: (p) => (
        <span className="line-clamp-2" title={p.alamat ?? ""}>
          {p.alamat || <Dash />}
        </span>
      ),
      // alamat tidak ditumpuk di HP
      mobileCell: () => null,
    },
    {
      id: "bergabung",
      header: "Bergabung sejak",
      width: "8.5rem",
      hideBelow: "2xl",
      nowrap: true,
      className: "text-sm text-app-muted",
      cell: (p) => formatTanggalSingkat(p.createdAt),
      mobileLabel: "Sejak",
    },
    {
      id: "aksi",
      header: "Aksi",
      align: "center",
      // Tanpa `width` (inline style tidak bisa responsif): w-12 untuk satu tombol
      // titik tiga di mobile, w-32 mulai sm untuk tiga tombol ikon berdampingan.
      // Breakpoint-nya sama dengan PelangganActions (sm), supaya ikon tidak terjepit.
      headerClassName: "w-12 sm:w-32",
      cell: (p) => (
        <PelangganActions pelanggan={p} onEdit={openEdit} onDelete={openDelete} />
      ),
    },
  ];

  const isEmpty = !loading && !error && items.length === 0;

  const editFooter = (
    <div className="flex items-center justify-end gap-2">
      <CancelButton onClick={closeForm} disabled={saving} />
      {/* Di luar <form>: dihubungkan lewat atribut form, status lewat loading */}
      <SaveButton type="submit" form={EDIT_FORM_ID} loading={saving} />
    </div>
  );

  return (
    <>
      {/* Semua ukuran layar: halaman setinggi layar, body tidak scroll. Judul, toolbar, dan
          pagination tetap; hanya baris tabel yang scroll di dalam (DataTable scrollInside).
          Di mobile, scroll halaman juga dikunci lewat usePageScrollLockOnMobile.
          --page-offset = tinggi header aplikasi + bottom nav (set di layout, default 7rem). */}
      <div
        ref={pageRef}
        className="mx-auto flex w-full min-w-0 max-w-7xl flex-col space-y-3 sm:space-y-6 h-[calc(100dvh-var(--page-offset,7rem))] lg:space-y-4"
      >
        <header className="flex shrink-0 items-center justify-between gap-3">
          <h1 className="min-w-0 truncate text-lg font-semibold leading-tight tracking-tight sm:text-xl lg:text-2xl">
            Pelanggan
          </h1>
          <Tooltip content="Tambah Pelanggan" side="bottom" align="end" hideFrom="md">
            <AddButton variant="primary" onClick={openCreate} className="shrink-0">
              Tambah pelanggan
            </AddButton>
          </Tooltip>
        </header>

        <div className="min-h-0 min-w-0 flex-1 [&_tbody_tr]:cursor-pointer" onClick={openProfile}>
          <DataTable
            columns={columns}
            scrollInside
            data={filtered}
            getRowId={getPelangganId}
            loading={loading}
            error={error}
            onRetry={() => load()}
            search={query}
            onSearchChange={setQuery}
            searchPlaceholder="Cari nama, WhatsApp, atau alamat..."
            filters={FILTERS}
            filterValues={filterValues}
            onFilterChange={setFilterValues}
            noun="pelanggan"
            emptyTitle={isEmpty ? "Belum ada pelanggan" : "Pelanggan tidak ditemukan"}
            emptyDescription={
              isEmpty
                ? undefined
                : query.trim()
                  ? `Tidak ada hasil untuk "${query.trim()}" dengan filter yang dipilih.`
                  : "Tidak ada pelanggan yang cocok dengan filter yang dipilih."
            }
          />
        </div>
      </div>

      {/* Tambah pelanggan: toast dan penutupan drawer ditangani AddPelangganForm.
          onCreate mengembalikan promise supaya error dari backend bisa ditangkap form. */}
      <AddPelangganForm
        open={adding}
        onClose={() => setAdding(false)}
        onSuccess={() => load(true)}
        onCreate={async (data) => {
          await pelangganApi.create({
            nama: data.nama,
            telepon: data.telepon || null,
            alamat: data.alamat ?? null,
            limitPiutang: data.limitPiutang,
            catatan: data.catatan ?? null,
            anggota: data.anggota,
          });
        }}
      />

      {/* Edit pelanggan: drawer dari samping, sama seperti tambah pelanggan */}
      <SliderDrawer
        open={editing !== null}
        onClose={closeForm}
        title="Edit Pelanggan"
        description={editing ? `Ubah data ${editing.nama}` : undefined}
        footer={editFooter}
      >
        <form
          id={EDIT_FORM_ID}
          onSubmit={submit}
          noValidate
          className="flex flex-col gap-4 sm:gap-5"
        >
          <Field label="Nama Pelanggan" htmlFor="edit-nama" required>
            <Input
              id="edit-nama"
              variant="underline"
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
              placeholder="Nama pelanggan"
              autoComplete="off"
              disabled={saving}
            />
          </Field>

          {/* Anggota langsung setelah nama pelanggan */}
          <AnggotaFields
            idPrefix="edit"
            value={form.anggota}
            onChange={(anggota) => setForm({ ...form, anggota })}
            disabled={saving}
          />

          {/* 1 kolom di mobile, 2 kolom mulai sm */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 [&>*]:min-w-0">
            <Field label="No. HP / WhatsApp" htmlFor="edit-telepon">
              <Input
                id="edit-telepon"
                variant="underline"
                type="tel"
                inputMode="tel"
                value={form.telepon}
                onChange={(e) => setForm({ ...form, telepon: e.target.value })}
                placeholder="08xxxxxxxxxx"
                disabled={saving}
              />
            </Field>

            <Field label="Limit Piutang" htmlFor="edit-limit">
              <Input
                id="edit-limit"
                variant="underline"
                inputMode="numeric"
                value={form.limitPiutang}
                onChange={(e) =>
                  setForm({ ...form, limitPiutang: e.target.value.replace(/\D/g, "") })
                }
                placeholder="0"
                disabled={saving}
                leadingIcon={<span className="text-sm">Rp</span>}
                className="pl-7"
              />
            </Field>
          </div>

          <Field label="Alamat (opsional)" htmlFor="edit-alamat">
            <Textarea
              id="edit-alamat"
              rows={3}
              value={form.alamat}
              onChange={(e) => setForm({ ...form, alamat: e.target.value })}
              placeholder="Alamat pelanggan"
              disabled={saving}
            />
          </Field>

          {formError && <FormError>{formError}</FormError>}
        </form>
      </SliderDrawer>

      {/* Konfirmasi hapus tetap modal kecil di tengah */}
      <Modal
        open={deleting !== null}
        onClose={() => !deletingBusy && setDeleting(null)}
        title="Hapus Pelanggan"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-app-muted">
            Hapus pelanggan{" "}
            <strong className="font-semibold text-app-text">{deleting?.nama}</strong>?
            Tindakan ini tidak bisa dibatalkan.
          </p>
          {deleteError && <FormError>{deleteError}</FormError>}
          <div className={formActions}>
            <CancelButton onClick={() => setDeleting(null)} disabled={deletingBusy} />
            <DeleteButton loading={deletingBusy} onClick={confirmDelete} />
          </div>
        </div>
      </Modal>
    </>
  );
}