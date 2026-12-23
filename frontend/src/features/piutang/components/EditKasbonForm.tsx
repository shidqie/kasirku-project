import { useId, useMemo, useRef, useState } from "react";
import { Plus, Save, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { RupiahInput } from "@/components/ui/RupiahInput";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { useToast } from "@/hooks/useToast";
import { formatRupiah } from "@/lib/format";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";
import { piutangApi } from "../api";
import type { PiutangKasbon } from "../types";

type Row = {
  key: string;
  id?: string;
  katalog?: boolean;
  namaItem: string;
  qty: string;
  satuan: string;
  harga: number;
};

const COL = {
  nama: "col-span-12",
  qty: "col-span-3",
  satuan: "col-span-4",
  harga: "col-span-4",
  aksi: "col-span-1 flex items-end justify-end",
};

const LOCKED_INPUT = "cursor-not-allowed select-none caret-transparent";

const MobileLabel = ({ children }: { children: string }) => (
  <span className="mb-1 block text-xs text-app-muted">{children}</span>
);

/* WIB = UTC+7 tanpa DST */
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const MAX_FUTURE_MS = 5 * 60 * 1000;

/** ISO UTC -> { tanggal: "2026-12-19", jam: "09:39" } (WIB) */
const isoToWibParts = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { tanggal: "", jam: "" };
  const [tanggal, jam] = new Date(date.getTime() + WIB_OFFSET_MS)
    .toISOString()
    .slice(0, 16)
    .split("T");
  return { tanggal, jam };
};

const wibPartsToUtcIso = (tanggal: string, jam: string): string | null => {
  if (!tanggal || !jam) return null;
  const date = new Date(`${tanggal}T${jam}:00+07:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const namaHari = (tanggal: string): string => {
  if (!tanggal) return "";
  const date = new Date(`${tanggal}T12:00:00+07:00`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("id-ID", { weekday: "long", timeZone: "Asia/Jakarta" });
};

const validateTanggalJam = (
  tanggal: string,
  jam: string
): { tanggal?: string; jam?: string } => {
  if (!tanggal) return { tanggal: "Tanggal wajib diisi." };
  if (!jam) return { jam: "Jam wajib diisi." };
  const iso = wibPartsToUtcIso(tanggal, jam);
  if (!iso) return { tanggal: "Format tanggal atau jam tidak valid." };
  if (new Date(iso).getTime() > Date.now() + MAX_FUTURE_MS) {
    return { jam: "Tanggal & jam tidak boleh lebih dari 5 menit di masa depan." };
  }
  return {};
};

export function EditKasbonForm({
  kasbon,
  onClose,
  onSuccess,
}: {
  kasbon: PiutangKasbon;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const uid = useId();
  const formId = `${uid}-edit-kasbon-form`;
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canUpdateHarga = hasPermission(user, PERMISSIONS.hargaUpdate);

  const awal = useMemo(() => isoToWibParts(kasbon.createdAt), [kasbon.createdAt]);
  const [tanggalDate, setTanggalDate] = useState(awal.tanggal);
  const [tanggalJam, setTanggalJam] = useState(awal.jam);
  const [pengambil, setPengambil] = useState(kasbon.diambilOleh ?? "");
  const [catatan, setCatatan] = useState(kasbon.catatan ?? "");
  const [rows, setRows] = useState<Row[]>(() =>
    kasbon.items.map((i) => ({
      key: i.id,
      id: i.id,
      katalog: Boolean(i.produkId),
      namaItem: i.namaItem,
      qty: String(i.qty),
      satuan: i.satuan || "pcs",
      harga: i.harga,
    }))
  );
  const [saving, setSaving] = useState(false);
  const namaRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const tanggalErrors = useMemo(
    () => validateTanggalJam(tanggalDate, tanggalJam),
    [tanggalDate, tanggalJam]
  );
  const tanggalError = tanggalErrors.tanggal ?? tanggalErrors.jam ?? null;
  const hariLabel = useMemo(() => namaHari(tanggalDate), [tanggalDate]);

  const update = (key: string, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const removeRow = (key: string) =>
    setRows((prev) => prev.filter((r) => r.key !== key));

  const addRow = () => {
    const key = crypto.randomUUID();
    setRows((prev) => [
      ...prev,
      { key, namaItem: "", qty: "1", satuan: "pcs", harga: 0 },
    ]);
    setTimeout(() => namaRefs.current[key]?.focus(), 0);
  };

  const total = rows.reduce(
    (sum, r) => sum + (Number(r.qty) || 0) * r.harga,
    0
  );
  const totalBarang = rows.reduce((sum, r) => sum + (Number(r.qty) || 0), 0);

  const semuaBarisValid =
    rows.length > 0 &&
    rows.every(
      (r) =>
        r.namaItem.trim() &&
        r.satuan.trim() &&
        Number.isSafeInteger(Number(r.qty)) &&
        Number(r.qty) > 0
    );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tanggalError) {
      toast.error(tanggalError);
      return;
    }
    const tanggalIso = wibPartsToUtcIso(tanggalDate, tanggalJam);
    if (!tanggalIso) {
      toast.error("Tanggal & jam tidak valid");
      return;
    }
    if (!semuaBarisValid) {
      toast.error("Lengkapi nama barang, satuan, dan qty setiap baris");
      return;
    }

    setSaving(true);
    try {
      const tidakBerubah =
        tanggalDate === awal.tanggal && tanggalJam === awal.jam;
      await piutangApi.editKasbon(kasbon.id, {
        tanggal: tidakBerubah ? kasbon.createdAt : tanggalIso,
        diambilOleh: pengambil,
        catatan,
        items: rows.map(({ id, namaItem, qty, satuan, harga }) => ({
          id,
          namaItem,
          qty: Number(qty),
          satuan,
          harga,
        })),
      });
      toast.success("Kasbon berhasil diperbarui.");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui kasbon.");
    } finally {
      setSaving(false);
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
        <Button
          type="button"
          variant="outline"
          fullWidth
          leftIcon={<X size={18} />}
          onClick={onClose}
          disabled={saving}
        >
          Batal
        </Button>
        <Button
          type="submit"
          form={formId}
          fullWidth
          leftIcon={<Save size={18} />}
          loading={saving}
          loadingLabel="Menyimpan"
          disabled={!semuaBarisValid || Boolean(tanggalError)}
        >
          Simpan
        </Button>
      </div>
    </div>
  );

  return (
    <SliderDrawer
      open
      onClose={onClose}
      title={`Edit Kasbon ${kasbon.kodeBon}`}
      description="Tanggal dan jam menggunakan WIB."
      footer={footer}
    >
      <form
        id={formId}
        onSubmit={submit}
        noValidate
        className="space-y-4 sm:space-y-5"
      >
        {/* Hari & Tanggal | Jam */}
        <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-4 sm:gap-6 [&>*]:min-w-0">
          <Field
            label="Hari & Tanggal"
            htmlFor={`${uid}-tanggal`}
            error={tanggalErrors.tanggal}
            required
          >
            <div className="flex items-end gap-2">
              <span
                aria-label="Hari"
                className="flex h-10 w-14 shrink-0 items-center border-b border-app-border text-sm text-app-text"
              >
                {hariLabel || "-"}
              </span>
              <div className="min-w-0 flex-1">
                <Input
                  id={`${uid}-tanggal`}
                  variant="underline"
                  type="date"
                  value={tanggalDate}
                  onChange={(e) => setTanggalDate(e.target.value)}
                  invalid={Boolean(tanggalErrors.tanggal)}
                  aria-label="Tanggal kasbon"
                />
              </div>
            </div>
          </Field>

          <Field
            label="Jam"
            htmlFor={`${uid}-jam`}
            error={tanggalErrors.jam}
            required
          >
            <Input
              id={`${uid}-jam`}
              variant="underline"
              type="time"
              value={tanggalJam}
              onChange={(e) => setTanggalJam(e.target.value)}
              invalid={Boolean(tanggalErrors.jam)}
              aria-label="Jam kasbon"
            />
          </Field>
        </div>

        <Field label="Nama yang mengambil" htmlFor={`${uid}-pengambil`}>
          <Input
            id={`${uid}-pengambil`}
            variant="underline"
            value={pengambil}
            onChange={(e) => setPengambil(e.target.value)}
            maxLength={100}
            placeholder="Nama pengambil barang"
          />
        </Field>

        <Field label="Catatan (Opsional)" htmlFor={`${uid}-catatan`}>
          <Input
            id={`${uid}-catatan`}
            variant="underline"
            type="text"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            maxLength={500}
            placeholder="Contoh: Titip ke anaknya, diambil sore hari"
          />
        </Field>

        {/* Daftar barang */}
        <section>
          <div className="flex items-center justify-between gap-3 border-b border-app-border pb-3">
            <div className="min-w-0">
              <h3 className="whitespace-nowrap text-base font-bold">
                Daftar Barang ({rows.length})
              </h3>
              <p className="mt-0.5 hidden text-xs text-app-muted sm:block">
                Enter di harga = baris baru
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Plus size={16} />}
              className="max-sm:hidden"
              onClick={addRow}
            >
              Tambah
            </Button>
          </div>

          {rows.length === 0 && (
            <p className="py-4 text-sm text-app-muted">
              Belum ada barang. Tambahkan minimal satu barang untuk menyimpan kasbon.
            </p>
          )}

          <div className="divide-y divide-app-border">
            {rows.map((r) => {
              const qtyNum = Number(r.qty) || 0;
              const subtotal = qtyNum * r.harga;
              const hargaTerkunci = Boolean(r.katalog) && !canUpdateHarga;
              return (
                <div
                  key={r.key}
                  className="grid grid-cols-12 gap-x-2 gap-y-2 py-3"
                >
                  <div className={`${COL.nama} min-w-0`}>
                    <div className="mb-1 flex items-center gap-2">
                      <span className="text-xs text-app-muted">Nama barang</span>
                      <Badge tone={r.katalog ? "info" : "neutral"}>
                        {r.katalog ? "Katalog" : "Manual"}
                      </Badge>
                    </div>
                    <Input
                      ref={(el) => {
                        namaRefs.current[r.key] = el;
                      }}
                      variant="underline"
                      type="text"
                      value={r.namaItem}
                      onChange={(e) => update(r.key, { namaItem: e.target.value })}
                      placeholder="Nama barang..."
                      aria-label="Nama barang"
                    />
                  </div>

                  <div className={`${COL.qty} min-w-0`}>
                    <MobileLabel>Qty</MobileLabel>
                    <Input
                      variant="underline"
                      type="text"
                      inputMode="numeric"
                      value={r.qty}
                      onChange={(e) =>
                        update(r.key, { qty: e.target.value.replace(/\D/g, "") })
                      }
                      aria-label="Qty"
                    />
                  </div>

                  <div className={`${COL.satuan} min-w-0`}>
                    <MobileLabel>Satuan</MobileLabel>
                    <Input
                      variant="underline"
                      type="text"
                      value={r.satuan}
                      readOnly={r.katalog}
                      tabIndex={r.katalog ? -1 : undefined}
                      className={r.katalog ? LOCKED_INPUT : undefined}
                      onChange={(e) => update(r.key, { satuan: e.target.value })}
                      aria-label="Satuan"
                    />
                  </div>

                  <div className={`${COL.harga} min-w-0`}>
                    <MobileLabel>Harga</MobileLabel>
                    <RupiahInput
                      variant="underline"
                      value={r.harga}
                      onValueChange={(harga) => {
                        if (!hargaTerkunci) update(r.key, { harga });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addRow();
                        }
                      }}
                      disabled={hargaTerkunci}
                      placeholder="0"
                      aria-label="Harga dalam rupiah"
                    />
                    {subtotal > 0 && qtyNum > 1 && (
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

          {/* HP: tombol lebar penuh di bawah daftar */}
          <Button
            type="button"
            variant="outline"
            size="lg"
            fullWidth
            leftIcon={<Plus size={18} />}
            className="mt-3 sm:hidden"
            onClick={addRow}
          >
            Tambah Barang
          </Button>
        </section>
      </form>
    </SliderDrawer>
  );
}