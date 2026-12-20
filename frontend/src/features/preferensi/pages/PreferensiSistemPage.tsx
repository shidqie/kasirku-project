import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Dropdown } from "@/components/ui/Dropdown";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { Switch } from "@/components/ui/Switch";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/hooks/useToast";
import { playSound, type SoundKind } from "@/lib/sound";
import { DEFAULT_SOUND_PREFS, type SoundPreferences } from "@/lib/soundPreferences";
import { useSoundStore } from "@/stores/sound.store";
import { BackupRestorePage } from "@/features/backup/pages/BackupRestorePage";
import {
  DEFAULT_POS_PREFS,
  readPosPreferences,
  savePosPreferences,
  type DisplayDensity,
  type PosPreferences,
} from "@/features/preferensi/preferences.types";
import {
  DEFAULT_PRODUK_COLS,
  PRODUK_COLS_KEY,
  SOUND_BEEP_KEY,
  readProdukCols,
  type ProdukColsPrefs,
} from "@/features/preferensi/storage";

// Tetap diekspor dari sini agar impor lama tidak rusak.
export { PRODUK_COLS_KEY, SOUND_BEEP_KEY };
export type { ProdukColsPrefs };

interface Draft {
  cols: ProdukColsPrefs;
  pos: PosPreferences;
  sound: SoundPreferences;
}

type SwitchItem<K extends string> = { key: K; label: string; desc: string };
type PosSwitchKey = Exclude<keyof PosPreferences, "displayDensity">;

const POS_ITEMS: SwitchItem<PosSwitchKey>[] = [
  { key: "showProductImage", label: "Foto produk", desc: "Tampilkan foto pada halaman kasir." },
  { key: "showProductBrand", label: "Merek produk", desc: "Tampilkan merek di bawah nama produk." },
  { key: "showProductStock", label: "Stok produk", desc: "Tampilkan jumlah persediaan." },
  { key: "showOutOfStockProducts", label: "Produk habis", desc: "Tampilkan produk yang stoknya kosong." },
];

const COL_ITEMS: SwitchItem<keyof ProdukColsPrefs>[] = [
  { key: "foto", label: "Foto", desc: "Thumbnail pada daftar produk." },
  { key: "barcode", label: "Barcode", desc: "Kolom SKU dan nomor barcode." },
  { key: "stok", label: "Stok", desc: "Jumlah stok dan satuannya." },
  { key: "hargaBeli", label: "Harga beli", desc: "Kolom harga modal. Input harga beli di form ikut disembunyikan." },
  { key: "margin", label: "Margin", desc: "Persentase untung. Laba dan margin di form ikut disembunyikan." },
];

const DENSITY_OPTIONS = [
  { value: "compact", label: "Ringkas (lebih banyak produk)" },
  { value: "comfortable", label: "Lega (ruang lebih luas)" },
];

const readSaved = (): Draft => ({
  cols: readProdukCols(),
  pos: readPosPreferences(),
  sound: useSoundStore.getState().preferences,
});

function SwitchGroup<K extends string>({
  prefix,
  items,
  values,
  onChange,
}: {
  prefix: string;
  items: SwitchItem<K>[];
  values: Record<K, boolean>;
  onChange: (key: K, value: boolean) => void;
}) {
  return (
    <div className="divide-y divide-app-border">
      {items.map((it) => (
        <Switch
          key={it.key}
          id={`${prefix}-${it.key}`}
          className="py-3"
          label={it.label}
          description={it.desc}
          checked={values[it.key]}
          onCheckedChange={(v) => onChange(it.key, v)}
        />
      ))}
    </div>
  );
}

export function PreferensiSistemPage() {
  const toast = useToast();
  const [tab, setTab] = useState("preferensi");
  const [saved, setSaved] = useState<Draft>(readSaved);
  const [draft, setDraft] = useState<Draft>(saved);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const hasChanges = JSON.stringify(draft) !== JSON.stringify(saved);

  const save = () => {
    try {
      localStorage.setItem(PRODUK_COLS_KEY, JSON.stringify(draft.cols));
      useSoundStore.getState().savePreferences(draft.sound);
      savePosPreferences(draft.pos);
    } catch {
      setConfirmOpen(false);
      toast.error("Preferensi gagal disimpan di perangkat ini.");
      return;
    }
    setSaved(draft);
    setConfirmOpen(false);
    toast.success("Preferensi sistem berhasil disimpan.");
  };

  const resetDefault = () =>
    setDraft({ cols: DEFAULT_PRODUK_COLS, pos: DEFAULT_POS_PREFS, sound: { ...DEFAULT_SOUND_PREFS } });

  const preferensi = (
    <div className="space-y-8">
      <Section title="Tampilan kasir">
        <SwitchGroup
          prefix="pos"
          items={POS_ITEMS}
          values={draft.pos}
          onChange={(key, v) => setDraft((d) => ({ ...d, pos: { ...d.pos, [key]: v } }))}
        />
        <div className="flex flex-col gap-2 border-t border-app-border py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <label htmlFor="pref-density" className="block text-sm font-medium text-app-text">
              Kepadatan tampilan
            </label>
            <span className="mt-0.5 block text-xs text-app-muted">
              Jarak dan ukuran produk di halaman kasir.
            </span>
          </div>
          <div className="sm:w-60">
            <Dropdown
              id="pref-density"
              value={draft.pos.displayDensity}
              onChange={(v) =>
                setDraft((d) => ({ ...d, pos: { ...d.pos, displayDensity: v as DisplayDensity } }))
              }
              options={DENSITY_OPTIONS}
            />
          </div>
        </div>
      </Section>

      <Section title="Kolom produk & harga" description="Kolom yang disembunyikan juga hilang dari form produk.">
        <SwitchGroup
          prefix="col"
          items={COL_ITEMS}
          values={draft.cols}
          onChange={(key, v) => setDraft((d) => ({ ...d, cols: { ...d.cols, [key]: v } }))}
        />
      </Section>

      <Section title="Pengaturan suara" description="Atur bunyi kasir pada perangkat ini.">
        <Switch
          id="pref-sound-enabled"
          className="py-3"
          label="Aktifkan suara"
          description="Matikan untuk membisukan seluruh bunyi kasir."
          checked={draft.sound.enabled}
          onCheckedChange={(enabled) => setDraft((d) => ({ ...d, sound: { ...d.sound, enabled } }))}
        />
        <div className="space-y-2 border-t border-app-border py-3">
          <label htmlFor="pref-sound-volume" className="text-sm font-medium text-app-text">
            Volume {draft.sound.volume}%
          </label>
          <input id="pref-sound-volume" type="range" min={0} max={100} step={5}
            className="w-full accent-app-primary" disabled={!draft.sound.enabled}
            value={draft.sound.volume}
            onChange={(e) => setDraft((d) => ({ ...d, sound: { ...d.sound, volume: Number(e.target.value) } }))} />
        </div>
        <div className="divide-y divide-app-border">
          {([
            ["scan", "Pemindaian barcode", "Bunyi saat barcode berhasil ditambahkan."],
            ["product", "Tambah produk", "Bunyi saat produk dipilih dari kasir."],
            ["warning", "Peringatan", "Bunyi saat barcode tidak dikenal atau stok tidak cukup."],
            ["payment", "Pembayaran", "Bunyi saat transaksi berhasil disimpan atau QRIS diterima."],
            ["keypad", "Tombol keypad", "Bunyi ketukan saat menekan angka pada keypad."],
          ] as [SoundKind, string, string][]).map(([key, label, description]) => (
            <Switch key={key} id={`pref-sound-${key}`} className="py-3"
              label={label} description={description} checked={draft.sound[key]}
              disabled={!draft.sound.enabled}
              onCheckedChange={(v) => setDraft((d) => ({ ...d, sound: { ...d.sound, [key]: v } }))} />
          ))}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-app-border pt-3">
          {([
            ["scan", "Uji barcode"], ["product", "Uji produk"],
            ["warning", "Uji peringatan"], ["payment", "Uji pembayaran"],
            ["keypad", "Uji keypad"],
          ] as [SoundKind, string][]).map(([key, label]) => (
            <Button key={key} variant="outline" size="sm"
              disabled={!draft.sound.enabled || !draft.sound[key] || draft.sound.volume === 0}
              onClick={() => playSound(key, draft.sound.volume)}>{label}</Button>
          ))}
        </div>
      </Section>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Preferensi Sistem"
        description="Atur tampilan kasir, kolom produk, dan perilaku dasar aplikasi."
        actions={
          tab === "preferensi" ? (
            <>
              <Button variant="ghost" onClick={resetDefault}>
                Kembalikan ke default
              </Button>
              <Button disabled={!hasChanges} onClick={() => setConfirmOpen(true)}>
                Simpan perubahan
              </Button>
            </>
          ) : undefined
        }
      />

      <Tabs
        value={tab}
        onValueChange={setTab}
        items={[
          { id: "preferensi", label: "Preferensi", content: preferensi },
          { id: "backup", label: "Backup & Restore", content: <BackupRestorePage /> },
        ]}
      />

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={save}
        tone="primary"
        title="Simpan preferensi?"
        description="Perubahan langsung diterapkan pada tampilan aplikasi."
        confirmLabel="Simpan"
      />
    </div>
  );
}