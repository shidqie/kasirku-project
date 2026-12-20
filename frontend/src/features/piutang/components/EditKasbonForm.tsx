import { useState } from "react";
import { Trash2 } from "lucide-react";
import { AddButton, CancelButton, SaveButton } from "@/components/ui/AppButtons";
import { Badge } from "@/components/ui/Badge";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Empty } from "@/components/ui/Empty";
import { Field } from "@/components/ui/Field";
import { Grid } from "@/components/ui/Grid";
import { IconButton } from "@/components/ui/IconButton";
import { Input } from "@/components/ui/Input";
import { RupiahInput } from "@/components/ui/RupiahInput";
import { Section } from "@/components/ui/Section";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { Stack } from "@/components/ui/Stack";
import { Stat, StatGroup } from "@/components/ui/Stat";
import { Textarea } from "@/components/ui/Textarea";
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
    <SliderDrawer open onClose={onClose} size="lg" title={`Edit Bon ${bon.kodeBon}`}
      description="Tanggal dan waktu menggunakan WIB."
      footer={
        <Stack direction="row" gap="sm" justify="end">
          <CancelButton onClick={onClose} disabled={saving} />
          <SaveButton onClick={() => void save()} loading={saving} />
        </Stack>
      }>
      <Stack gap="lg" className="pb-4">
        <Section title="Informasi bon" contentClassName="space-y-4">
          <Field label="Tanggal dan jam (WIB)" htmlFor="edit-bon-tanggal" required>
            <Input id="edit-bon-tanggal" type="datetime-local" value={tanggal}
              onChange={(e) => setTanggal(e.target.value)} />
          </Field>
          <Field label="Nama yang mengambil barang" htmlFor="edit-bon-pengambil">
            <Input id="edit-bon-pengambil" value={pengambil} maxLength={100}
              onChange={(e) => setPengambil(e.target.value)} />
          </Field>
          <Field label="Catatan" htmlFor="edit-bon-catatan">
            <Textarea id="edit-bon-catatan" rows={2} value={catatan} maxLength={500}
              onChange={(e) => setCatatan(e.target.value)} />
          </Field>
        </Section>

        <Section
          title="Daftar barang"
          description={`${rows.length} barang`}
          action={
            <AddButton size="sm" responsive onClick={() => setRows((prev) => [...prev, {
              key: crypto.randomUUID(), namaItem: "", qty: "1", satuan: "pcs", harga: 0,
            }])}>
              Tambah barang manual
            </AddButton>
          }
          contentClassName="space-y-3"
        >
          {rows.length === 0 && (
            <Empty title="Belum ada barang" description="Tambahkan minimal satu barang untuk menyimpan bon." />
          )}

          {rows.map((r, index) => (
            <Card key={r.key}>
              <CardHeader className="items-center">
                <Stack direction="row" gap="sm" align="center" className="min-w-0">
                  <CardTitle>Barang {index + 1}</CardTitle>
                  <Badge tone={r.katalog ? "info" : "neutral"}>{r.katalog ? "Katalog" : "Manual"}</Badge>
                </Stack>
                <CardAction>
                  <IconButton
                    size="sm"
                    label={`Hapus barang ${index + 1}`}
                    icon={<Trash2 size={16} />}
                    className="text-danger hover:bg-danger/10"
                    onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
                  />
                </CardAction>
              </CardHeader>
              <CardContent>
                <Stack gap="md">
                  <Field label="Nama barang" htmlFor={`nama-${r.key}`}>
                    <Input id={`nama-${r.key}`} value={r.namaItem}
                      onChange={(e) => update(r.key, { namaItem: e.target.value })} />
                  </Field>
                  <Grid cols={2} gap="sm">
                    <Field label="Qty" htmlFor={`qty-${r.key}`}>
                      <Input id={`qty-${r.key}`} inputMode="numeric" value={r.qty}
                        onChange={(e) => update(r.key, { qty: e.target.value.replace(/\D/g, "") })} />
                    </Field>
                    <Field label="Satuan" htmlFor={`satuan-${r.key}`}
                      hint={r.katalog ? "Satuan barang katalog tidak bisa diubah." : undefined}>
                      <Input id={`satuan-${r.key}`} value={r.satuan} readOnly={r.katalog}
                        onChange={(e) => update(r.key, { satuan: e.target.value })} />
                    </Field>
                  </Grid>
                  <Field label="Harga" htmlFor={`harga-${r.key}`}>
                    <RupiahInput id={`harga-${r.key}`} value={r.harga}
                      onValueChange={(harga) => update(r.key, { harga })} />
                  </Field>
                  <Stack direction="row" justify="between" align="center" className="text-sm">
                    <span className="text-app-muted">Subtotal</span>
                    <span className="font-medium tabular-nums text-app-text">
                      {formatRupiah((Number(r.qty) || 0) * r.harga)}
                    </span>
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Section>

        <StatGroup cols={2}>
          <Stat compact label="Jumlah barang" value={rows.length} />
          <Stat compact label="Total" value={formatRupiah(total)} />
        </StatGroup>
      </Stack>
    </SliderDrawer>
  );
}