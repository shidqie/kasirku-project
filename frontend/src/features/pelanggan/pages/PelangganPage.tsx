import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, MouseEvent, RefObject } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowUpDown, Star, Wallet } from "lucide-react";
import { PELANGGAN_BERUBAH_EVENT, pelangganApi } from "@/features/pelanggan/api";
import {
  PELANGGAN_THRESHOLDS,
  type PelangganRow,
} from "@/features/pelanggan/types";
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
  type DataTableColumn,
} from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import { formatRupiah, formatTanggalSingkat } from "@/lib/format";
import { Stat, StatGroup } from "@/components/ui/Stat";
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

type PiutangKey = "aktif" | "tanpa";
type AktivitasKey = "setia" | "sesekali" | "tidak-aktif" | "never";
type UrutanKey = "kunjungan" | "belanja" | "terbaru";

const FILTERS: FilterConfig[] = [
  {
    key: "piutang",
    label: "Piutang",
    icon: <Wallet />,
    options: [
      { value: "aktif", label: "Punya piutang aktif" },
      { value: "tanpa", label: "Tanpa piutang" },
    ],
  },
  {
    key: "aktivitas",
    label: "Aktivitas",
    icon: <Star />,
    options: [
      {
        value: "setia",
        label: `Pelanggan setia (≥${PELANGGAN_THRESHOLDS.setiaMinKunjungan30} kunjungan/30 hari)`,
      },
      {
        value: "sesekali",
        label: `Sesekali (${PELANGGAN_THRESHOLDS.sesekaliMinKunjungan30}–${
          PELANGGAN_THRESHOLDS.setiaMinKunjungan30 - 1
        } kunjungan/30 hari)`,
      },
      {
        value: "tidak-aktif",
        label: `Tidak aktif (0 dalam ${PELANGGAN_THRESHOLDS.tidakAktifHari} hari)`,
      },
      { value: "never", label: "Belum pernah belanja" },
    ],
  },
  {
    key: "urutan",
    label: "Urutkan",
    icon: <ArrowUpDown />,
    options: [
      { value: "kunjungan", label: "Kunjungan terbanyak" },
      { value: "belanja", label: "Total belanja terbesar" },
      { value: "terbaru", label: "Terbaru bergabung" },
    ],
  },
];

function matchPiutang(p: PelangganRow, key?: string) {
  if (!key) return true;
  const aktif = (p.sisaPiutang ?? 0) > 0;
  switch (key as PiutangKey) {
    case "aktif":
      return aktif;
    case "tanpa":
      return !aktif;
    default:
      return true;
  }
}

function matchAktivitas(p: PelangganRow, key?: string) {
  if (!key) return true;
  const total = p.jumlahTotal ?? p.totalTransaksi ?? 0;
  const f30 = p.frekuensi30 ?? 0;
  switch (key as AktivitasKey) {
    case "setia":
      return f30 >= PELANGGAN_THRESHOLDS.setiaMinKunjungan30;
    case "sesekali":
      return (
        f30 >= PELANGGAN_THRESHOLDS.sesekaliMinKunjungan30 &&
        f30 < PELANGGAN_THRESHOLDS.setiaMinKunjungan30
      );
    case "tidak-aktif":
      // Pernah belanja, tetapi sepi dalam 90 hari terakhir
      return total > 0 && (p.frekuensi90 ?? 0) === 0;
    case "never":
      return total === 0;
    default:
      return true;
  }
}

const waktuBergabung = (p: PelangganRow) => {
  if (!p.createdAt) return 0;
  const t = new Date(p.createdAt).getTime();
  return Number.isNaN(t) ? 0 : t;
};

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

  // Segarkan data saat kasbon manual disimpan/dibayar di tab yang sama.
  useEffect(() => {
    const onChanged = () => void load(true);
    window.addEventListener(PELANGGAN_BERUBAH_EVENT, onChanged);
    return () => window.removeEventListener(PELANGGAN_BERUBAH_EVENT, onChanged);
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((p) => {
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
        matchPiutang(p, filterValues.piutang) &&
        matchAktivitas(p, filterValues.aktivitas)
      );
    });

    const urutan = filterValues.urutan as UrutanKey | undefined;
    if (!urutan) return list;

    const sorted = [...list];
    switch (urutan) {
      case "kunjungan":
        sorted.sort(
          (a, b) =>
            (b.jumlahTotal ?? b.totalTransaksi ?? 0) -
            (a.jumlahTotal ?? a.totalTransaksi ?? 0)
        );
        break;
      case "belanja":
        sorted.sort((a, b) => (b.totalBelanja ?? 0) - (a.totalBelanja ?? 0));
        break;
      case "terbaru":
        sorted.sort((a, b) => waktuBergabung(b) - waktuBergabung(a));
        break;
    }
    return sorted;
  }, [items, query, filterValues]);

  const pelangganSetia = useMemo(
    () =>
      items.filter(
        (p) =>
          (p.frekuensi30 ?? 0) >= PELANGGAN_THRESHOLDS.setiaMinKunjungan30
      ).length,
    [items]
  );
  const pelangganPiutangAktif = useMemo(
    () => items.filter((p) => (p.sisaPiutang ?? 0) > 0).length,
    [items]
  );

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
  //  sm    : + No. HP, Transaksi, Sisa piutang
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
      width: "7rem",
      hideBelow: "sm",
      align: "right",
      className: "text-sm tabular-nums",
      cell: (p) => p.jumlahTotal ?? p.totalTransaksi ?? 0,
      mobileCell: (p) => `${p.jumlahTotal ?? p.totalTransaksi ?? 0} transaksi`,
    },
    {
      id: "belanja",
      header: "Total belanja",
      align: "right",
      width: "9rem",
      className: "text-xs tabular-nums sm:text-sm",
      cell: (p) => (
        <span className="whitespace-nowrap font-medium">
          {formatRupiah(p.totalBelanja ?? 0)}
        </span>
      ),
    },
    {
      id: "sisa",
      header: "Sisa piutang",
      align: "right",
      width: "9rem",
      hideBelow: "sm",
      className: "text-sm tabular-nums",
      cell: (p) =>
        (p.sisaPiutang ?? 0) > 0 ? (
          <span className="whitespace-nowrap font-medium">
            {formatRupiah(p.sisaPiutang ?? 0)}
          </span>
        ) : (
          <Dash />
        ),
      // di HP hanya tampil kalau memang ada piutang
      mobileCell: (p) =>
        (p.sisaPiutang ?? 0) > 0 ? (
          <span className="whitespace-nowrap">{formatRupiah(p.sisaPiutang ?? 0)}</span>
        ) : null,
      mobileLabel: "Piutang",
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

        <div className="shrink-0 [@media(max-height:520px)]:hidden">
          <StatGroup cols={2} variant="cards" aria-label="Ringkasan pelanggan">
            <Stat
              label="Pelanggan setia bulan ini"
              value={pelangganSetia.toLocaleString("id-ID")}
              suffix="pelanggan"
            />
            <Stat
              label="Pelanggan dengan piutang aktif"
              value={pelangganPiutangAktif.toLocaleString("id-ID")}
              suffix="pelanggan"
            />
          </StatGroup>
        </div>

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