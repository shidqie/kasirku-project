import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Plus, ScanLine, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatRupiah } from "@/lib/format";
import { useToast } from "@/hooks/useToast";
import { useAuthStore } from "@/stores/auth.store";
import { formatTeleponLokal } from "@/features/pelanggan";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { Pelanggan } from "@/types";
import { piutangApi } from "../api";
import { addKasbonSchema } from "../schemas";

interface AddKasbonFormProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  /** Diisi dari halaman detail piutang: pelanggan langsung terpilih. */
  defaultPelangganId?: string;
}

/** Pelanggan dari /pelanggan, dengan daftar anggota keluarga/karyawan (jika ada). */
type PelangganDenganAnggota = Pelanggan & {
  anggota?: { id: string; nama: string }[] | null;
};

interface ProdukOption {
  id: string;
  nama: string;
  harga?: number;
  hargaJual?: number;
  satuan?: string | null;
  barcode?: string | null;
}

interface Row {
  key: string;
  namaItem: string;
  qty: string;
  satuan: string;
  harga: string; // angka mentah, mis. "24000"
}

// Lebar kolom (total 12). HP: nama 1 baris penuh, sisanya sebaris di bawahnya.
const COL = {
  nama: "col-span-12 sm:col-span-3",
  qty: "col-span-3 sm:col-span-2",
  satuan: "col-span-3 sm:col-span-2",
  harga: "col-span-5 sm:col-span-4",
  aksi: "col-span-1 flex items-end justify-end sm:items-center",
};

let rowSeq = 0;
const newRow = (init?: Partial<Row>): Row => ({
  key: `row-${++rowSeq}`,
  namaItem: "",
  qty: "1",
  satuan: "pcs",
  harga: "",
  ...init,
});

/** "24000" -> "24.000" (tampilan). Hanya digit yang diambil. */
const formatRibuan = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  return digits ? Number(digits).toLocaleString("id-ID") : "";
};

/** "24.000" -> "24000" (disimpan di state) */
const parseDigits = (v: string) => v.replace(/\D/g, "").slice(0, 12);

/** Field yang hanya ditampilkan: tidak bisa diklik, difokus, atau diketik. */
const LOCKED_INPUT = "cursor-not-allowed select-none caret-transparent";

const isRowEmpty = (r: Row) => !r.namaItem.trim() && !r.harga.trim();

/** Label kecil di atas input, hanya tampil di HP (di layar lebar sudah ada header kolom). */
const MobileLabel = ({ children }: { children: string }) => (
  <span className="mb-1 block text-xs text-app-muted sm:hidden">{children}</span>
);

export function AddKasbonForm({
  open,
  onClose,
  onSuccess,
  defaultPelangganId,
}: AddKasbonFormProps) {
  const uid = useId();
  const formId = `${uid}-kasbon-form`;
  const toast = useToast();
  const kasir = useAuthStore((s) => s.user?.nama ?? "");
  const [pelanggan, setPelanggan] = useState<PelangganDenganAnggota[]>([]);
  const [produk, setProduk] = useState<ProdukOption[]>([]);

  const [pelangganId, setPelangganId] = useState("");
  const [namaPengambil, setNamaPengambil] = useState("");
  const [dambilOleh, setDambilOleh] = useState("");
  const [catatan, setCatatan] = useState("");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Row[]>([newRow()]);
  const [loading, setLoading] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const namaRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Reset form + muat data tiap kali dibuka.
  // Dari halaman detail piutang, pelanggan langsung terisi (defaultPelangganId).
  useEffect(() => {
    if (!open) return;
    setPelangganId(defaultPelangganId ?? "");
    setCatatan("");
    setSearch("");
    setRows([newRow()]);

    apiFetch<PelangganDenganAnggota[]>("/pelanggan").then(setPelanggan).catch(() => {});
    apiFetch<ProdukOption[] | { items: ProdukOption[] }>("/produk")
      .then((res) => setProduk(Array.isArray(res) ? res : res.items ?? []))
      .catch(() => {
        setProduk([]);
      });
  }, [open, defaultPelangganId]);

  const pelangganOptions = useMemo(
    () =>
      pelanggan.map((p) => ({
        value: p.id,
        label: p.nama,
        description: p.telepon ? formatTeleponLokal(p.telepon) : undefined,
      })),
    [pelanggan]
  );

  /* Pelanggan terkunci saat dibuka dari halaman detail piutang */
  const terkunci = Boolean(defaultPelangganId);

  const pelangganTerpilih = useMemo(
    () => pelanggan.find((p) => p.id === defaultPelangganId),
    [pelanggan, defaultPelangganId]
  );

  /* Pelanggan yang sedang dipakai form: terkunci (detail piutang) atau dipilih di dropdown */
  const pelangganAktif = useMemo(
    () => pelanggan.find((p) => p.id === (terkunci ? defaultPelangganId : pelangganId)),
    [pelanggan, terkunci, defaultPelangganId, pelangganId]
  );

  const anggota = useMemo(
    () => (pelangganAktif?.anggota ?? []).filter((a) => a.nama?.trim()),
    [pelangganAktif]
  );
  const punyaAnggota = anggota.length > 0;

  /* Pilihan pengambil: pelanggan sendiri + anggotanya */
  const pengambilOptions = useMemo(
    () =>
      pelangganAktif
        ? [
            { value: pelangganAktif.nama, label: pelangganAktif.nama, description: "Pelanggan" },
            ...anggota.map((a) => ({ value: a.nama, label: a.nama, description: "Anggota" })),
          ]
        : [],
    [pelangganAktif, anggota]
  );

  // Ganti pelanggan -> pengambil kembali ke nama pelanggan itu sendiri.
  // Tanpa anggota, pengambil selalu pelanggan itu sendiri.
  // Juga dijalankan ulang tiap form dibuka, supaya isian lama tidak tertinggal.
  useEffect(() => {
    if (open) {
      setNamaPengambil(pelangganAktif?.nama ?? "");
      setDambilOleh(pelangganAktif?.nama ?? "");
    }
  }, [open, pelangganAktif]);

  // Syakronisasikan namapengambil denganambilOleh saat perubahan.
  useEffect(() => {
    setDambilOleh(namaPengambil);
  }, [namaPengambil]);

  const filledRows = useMemo(() => rows.filter((r) => !isRowEmpty(r)), [rows]);

  const total = useMemo(
    () =>
      filledRows.reduce(
        (sum, r) => sum + (Number(r.qty) || 0) * (Number(r.harga) || 0),
        0
      ),
    [filledRows]
  );
  const totalBarang = useMemo(
    () => filledRows.reduce((sum, r) => sum + (Number(r.qty) || 0), 0),
    [filledRows]
  );

  const hasil = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return produk
      .filter(
        (p) =>
          p.nama.toLowerCase().includes(q) ||
          (p.barcode ?? "").toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [produk, search]);

  const updateRow = (key: string, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const removeRow = (key: string) =>
    setRows((prev) => {
      const next = prev.filter((r) => r.key !== key);
      return next.length ? next : [newRow()];
    });

  const addRow = () => {
    const row = newRow();
    setRows((prev) => [...prev, row]);
    setTimeout(() => namaRefs.current[row.key]?.focus(), 0);
  };

  const addProduk = (p: ProdukOption) => {
    const harga = String(p.hargaJual ?? p.harga ?? "");
    const satuan = p.satuan || "pcs";
    setRows((prev) => {
      // Produk yang sama -> tambah qty
      const exist = prev.find((r) => r.namaItem === p.nama && r.harga === harga);
      if (exist) {
        return prev.map((r) =>
          r.key === exist.key ? { ...r, qty: String((Number(r.qty) || 0) + 1) } : r
        );
      }
      const row = newRow({ namaItem: p.nama, harga, satuan });
      // Ganti baris kosong pertama kalau ada
      const emptyIdx = prev.findIndex(isRowEmpty);
      if (emptyIdx >= 0) {
        const copy = [...prev];
        copy[emptyIdx] = row;
        return copy;
      }
      return [...prev, row];
    });
    setSearch("");
    searchRef.current?.focus();
  };

  const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;
    // Scanner barcode (keyboard) mengirim Enter: cocokkan barcode persis dulu
    const exact = produk.find((p) => (p.barcode ?? "").toLowerCase() === q);
    const pick = exact ?? hasil[0];
    if (pick) addProduk(pick);
    else toast.error("Produk tidak ditemukan");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();

    const parsed = addKasbonSchema.safeParse({
      // Saat terkunci, selalu pakai pelanggan dari halaman detail
      pelangganId: terkunci ? defaultPelangganId : pelangganId,
      namaPengambil,
      diambilOleh: dambilOleh || undefined,
      catatan: catatan || undefined,
      items: filledRows.map((r) => ({
        namaItem: r.namaItem,
        qty: r.qty,
        satuan: r.satuan,
        harga: r.harga,
      })),
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Input tidak valid");
      return;
    }

    const d = parsed.data;
    setLoading(true);
    try {
      await piutangApi.createKasbon({
        pelangganId: d.pelangganId,
        namaPengambil: d.namaPengambil,
        catatan: d.catatan,
        items: d.items.map((i) => ({
          namaItem: i.namaItem,
          qty: i.qty,
          satuan: i.satuan,
          harga: i.harga,
        })),
      });
      toast.success("Kasbon berhasil ditambahkan");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menambah kasbon");
    } finally {
      setLoading(false);
    }
  };

  const footer = (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 sm:mb-4">
        <span className="text-sm text-app-muted sm:text-base">
          Total Belanja Kasbon{" "}
          <span className="text-xs sm:text-sm">({totalBarang} barang)</span>
        </span>
        <span className="text-xl font-bold sm:text-2xl">{formatRupiah(total)}</span>
      </div>
      <div className="grid grid-cols-[1fr_2fr] gap-3">
        <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
          Batal
        </Button>
        <Button
          type="submit"
          form={formId}
          loading={loading}
          disabled={filledRows.length === 0}
        >
          Simpan Kasbon Manual
        </Button>
      </div>
    </div>
  );

  return (
    <SliderDrawer
      open={open}
      onClose={onClose}
      title="Tambah Kasbon Manual"
      description={
        pelangganTerpilih
          ? `Catat kasbon baru untuk ${pelangganTerpilih.nama}`
          : "Pilih pelanggan untuk mencatat kasbon baru"
      }
      footer={footer}
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-4 sm:space-y-5">
        <Field label="Pelanggan" htmlFor={`${uid}-pelanggan`} required>
          {terkunci ? (
            // Dari halaman detail piutang: pelanggan terkunci, tidak bisa diganti
            // (gaya sama dengan field Kasir yang read-only).
            <Input
              id={`${uid}-pelanggan`}
              variant="underline"
              type="text"
              value={
                pelangganTerpilih
                  ? pelangganTerpilih.telepon
                    ? `${pelangganTerpilih.nama} · ${formatTeleponLokal(pelangganTerpilih.telepon)}`
                    : pelangganTerpilih.nama
                  : "Memuat pelanggan..."
              }
              readOnly
              disabled
              tabIndex={-1}
              className={LOCKED_INPUT}
            />
          ) : (
            <Dropdown
              id={`${uid}-pelanggan`}
              variant="underline"
              searchable
              searchPlaceholder="Cari pelanggan..."
              emptyText="Pelanggan tidak ditemukan"
              placeholder="-- Pilih Pelanggan --"
              value={pelangganId}
              onChange={setPelangganId}
              options={pelangganOptions}
            />
          )}
        </Field>

        {/* Pengambil & kasir: bertumpuk di HP, berdampingan mulai sm */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 [&>*]:min-w-0">
          <Field label="Nama yang mengambil" htmlFor={`${uid}-pengambil`} required>
            {punyaAnggota ? (
              // Punya anggota: pilih pelanggan sendiri atau salah satu anggotanya
              <Dropdown
                id={`${uid}-pengambil`}
                variant="underline"
                placeholder="-- Pilih Pengambil --"
                value={namaPengambil}
                onChange={setNamaPengambil}
                options={pengambilOptions}
              />
            ) : (
              // Tanpa anggota: yang mengambil pasti pelanggan itu sendiri
              <Input
                id={`${uid}-pengambil`}
                variant="underline"
                type="text"
                value={namaPengambil}
                placeholder={pelangganAktif ? undefined : "Pilih pelanggan dulu"}
                readOnly
                disabled
                tabIndex={-1}
                className={LOCKED_INPUT}
              />
            )}
          </Field>
          <Field label="Kasir" htmlFor={`${uid}-kasir`}>
            <Input
              id={`${uid}-kasir`}
              variant="underline"
              type="text"
              value={kasir}
              readOnly
              disabled
              tabIndex={-1}
              className={LOCKED_INPUT}
            />
          </Field>
        </div>

        <Field label="Catatan (Opsional)" htmlFor={`${uid}-catatan`}>
          <Input
            id={`${uid}-catatan`}
            variant="underline"
            type="text"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Contoh: Titip ke anaknya, diambil sore hari"
          />
        </Field>

        {/* Cari produk */}
        <div className="relative">
          <Input
            ref={searchRef}
            inputSize="lg"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder="Cari nama produk atau scan barcode"
            aria-label="Cari produk"
            leadingIcon={<Search className="h-4 w-4" />}
            trailingIcon={
              <button
                type="button"
                aria-label="Scan barcode"
                onClick={() => searchRef.current?.focus()}
                className="text-app-muted hover:text-app-text"
              >
                <ScanLine className="h-5 w-5" />
              </button>
            }
          />

          {hasil.length > 0 && (
            <ul className="absolute left-0 right-0 z-20 mt-1 max-h-60 overflow-y-auto rounded-xl border border-app-border bg-app-surface shadow-lg">
              {hasil.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => addProduk(p)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-app-border/40"
                  >
                    <span className="truncate">{p.nama}</span>
                    <span className="shrink-0 text-app-muted">
                      {formatRupiah(p.hargaJual ?? p.harga ?? 0)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Daftar barang */}
        <section>
          <div className="flex items-baseline justify-between gap-3 border-b border-app-border pb-3">
            <h3 className="text-base font-bold sm:text-lg">
              Daftar Barang ({filledRows.length})
            </h3>
            <span className="hidden text-right text-sm text-app-muted sm:inline">
              Enter di kolom harga untuk tambah baris
            </span>
          </div>

          {/* Header kolom: hanya di sm ke atas */}
          <div className="hidden grid-cols-12 gap-3 border-b border-app-border py-3 text-sm text-app-muted sm:grid">
            <span className="col-span-3">Nama Barang</span>
            <span className="col-span-2">Qty</span>
            <span className="col-span-2">Satuan</span>
            <span className="col-span-4">Harga</span>
            <span className="col-span-1" />
          </div>

          <div className="divide-y divide-app-border">
            {rows.map((r) => {
              const subtotal = (Number(r.qty) || 0) * (Number(r.harga) || 0);
              return (
                <div
                  key={r.key}
                  className="grid grid-cols-12 gap-x-2 gap-y-2 py-3 sm:items-start sm:gap-x-3 sm:py-2"
                >
                  <div className={`${COL.nama} min-w-0`}>
                    <MobileLabel>Nama barang</MobileLabel>
                    <Input
                      ref={(el) => {
                        namaRefs.current[r.key] = el;
                      }}
                      variant="underline"
                      type="text"
                      value={r.namaItem}
                      onChange={(e) => updateRow(r.key, { namaItem: e.target.value })}
                      placeholder="Nama barang..."
                      aria-label="Nama barang"
                    />
                  </div>

                  <div className={`${COL.qty} min-w-0`}>
                    <MobileLabel>Qty</MobileLabel>
                    <Input
                      variant="underline"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={r.qty}
                      onChange={(e) => updateRow(r.key, { qty: e.target.value })}
                      aria-label="Qty"
                    />
                  </div>

                  <div className={`${COL.satuan} min-w-0`}>
                    <MobileLabel>Satuan</MobileLabel>
                    <Input
                      variant="underline"
                      type="text"
                      value={r.satuan}
                      onChange={(e) => updateRow(r.key, { satuan: e.target.value })}
                      aria-label="Satuan"
                    />
                  </div>

                  <div className={`${COL.harga} min-w-0`}>
                    <MobileLabel>Harga</MobileLabel>
                    <Input
                      variant="underline"
                      type="text"
                      inputMode="numeric"
                      leadingIcon={<span className="text-sm">Rp</span>}
                      className="pl-7"
                      value={formatRibuan(r.harga)}
                      onChange={(e) =>
                        updateRow(r.key, { harga: parseDigits(e.target.value) })
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addRow();
                        }
                      }}
                      placeholder="0"
                      aria-label="Harga dalam rupiah"
                    />
                    {subtotal > 0 && Number(r.qty) > 1 && (
                      <p className="mt-1 text-xs text-app-muted">
                        = {formatRupiah(subtotal)}
                      </p>
                    )}
                  </div>

                  <div className={COL.aksi}>
                    <button
                      type="button"
                      aria-label="Hapus baris"
                      onClick={() => removeRow(r.key)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-app-muted hover:bg-app-border/40 hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={addRow}
            className="mt-3 w-full sm:w-auto"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Baris
          </Button>
        </section>
      </form>
    </SliderDrawer>
  );
}