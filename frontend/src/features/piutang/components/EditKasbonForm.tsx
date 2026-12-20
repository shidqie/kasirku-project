import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { RupiahInput } from "@/components/ui/RupiahInput";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { useToast } from "@/hooks/useToast";
import { formatRupiah } from "@/lib/format";
import { piutangApi } from "../api";
import type { PiutangBon } from "../types";

type Row = { key: string; id?: string; katalog?: boolean; namaItem: string; qty: string; satuan: string; harga: number };

function waktuWib(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() + 7 * 3600_000).toISOString().slice(0, 16);
}

export function EditKasbonForm({ bon, onClose, onSuccess }: {
  bon: PiutangBon; onClose: () => void; onSuccess: () => void;
}) {
  const toast = useToast();
  const [tanggal, setTanggal] = useState(() => waktuWib(bon.createdAt));
  const [pengambil, setPengambil] = useState(bon.diambilOleh ?? "");
  const [catatan, setCatatan] = useState(bon.catatan ?? "");
  const [rows, setRows] = useState<Row[]>(() => bon.items.map((i) => ({
    key: i.id, id: i.id, katalog: Boolean(i.produkId), namaItem: i.namaItem, qty: String(i.qty),
    satuan: i.satuan || "pcs", harga: i.harga,
  })));
  const [saving, setSaving] = useState(false);
  const update = (key: string, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => r.key === key ? { ...r, ...patch } : r));
  const total = rows.reduce((sum, row) => sum + (Number(row.qty) || 0) * row.harga, 0);

  const save = async () => {
    if (!tanggal || !rows.length || rows.some((r) => !r.namaItem.trim() || !r.satuan.trim() ||
      !Number.isSafeInteger(Number(r.qty)) || Number(r.qty) <= 0)) {
      toast.error("Lengkapi tanggal, barang, satuan, dan jumlah.");
      return;
    }
    setSaving(true);
    try {
      await piutangApi.editKasbon(bon.id, {
        tanggal: tanggal === waktuWib(bon.createdAt) ? bon.createdAt : new Date(tanggal + ":00+07:00").toISOString(),
        diambilOleh: pengambil, catatan,
        items: rows.map(({ id, namaItem, qty, satuan, harga }) => ({
          id, namaItem, qty: Number(qty), satuan, harga,
        })),
      });
      toast.success("Bon berhasil diperbarui.");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui bon.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SliderDrawer open onClose={onClose} title={`Edit Bon ${bon.kodeBon}`}
      description="Tanggal dan waktu menggunakan WIB."
      footer={<div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button>
        <Button onClick={() => void save()} loading={saving}>Simpan</Button>
      </div>}>
      <div className="space-y-4">
        <Field label="Tanggal dan jam (WIB)" htmlFor="edit-bon-tanggal">
          <Input id="edit-bon-tanggal" type="datetime-local" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        </Field>
        <Field label="Nama yang mengambil barang" htmlFor="edit-bon-pengambil">
          <Input id="edit-bon-pengambil" value={pengambil} maxLength={100} onChange={(e) => setPengambil(e.target.value)} />
        </Field>
        <Field label="Catatan" htmlFor="edit-bon-catatan">
          <Input id="edit-bon-catatan" value={catatan} maxLength={500} onChange={(e) => setCatatan(e.target.value)} />
        </Field>
        {rows.map((r, index) => (
          <div key={r.key} className="space-y-2 rounded-lg border border-app-border p-3">
            <Field label={`Barang ${index + 1}`} htmlFor={`nama-${r.key}`}>
              <Input id={`nama-${r.key}`} value={r.namaItem} onChange={(e) => update(r.key, { namaItem: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Qty" htmlFor={`qty-${r.key}`}><Input id={`qty-${r.key}`} inputMode="numeric" value={r.qty}
                onChange={(e) => update(r.key, { qty: e.target.value.replace(/\D/g, "") })} /></Field>
              <Field label="Satuan" htmlFor={`satuan-${r.key}`}><Input id={`satuan-${r.key}`} value={r.satuan} readOnly={r.katalog}
                onChange={(e) => update(r.key, { satuan: e.target.value })} /></Field>
            </div>
            <Field label="Harga" htmlFor={`harga-${r.key}`}><RupiahInput id={`harga-${r.key}`} value={r.harga}
              onValueChange={(harga) => update(r.key, { harga })} /></Field>
            <Button variant="outline" size="sm" onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}>
              Hapus baris
            </Button>
          </div>
        ))}
        <Button variant="outline" onClick={() => setRows((prev) => [...prev, {
          key: crypto.randomUUID(), namaItem: "", qty: "1", satuan: "pcs", harga: 0,
        }])}>Tambah barang manual</Button>
        <p className="font-semibold">Total {formatRupiah(total)}</p>
      </div>
    </SliderDrawer>
  );
}
