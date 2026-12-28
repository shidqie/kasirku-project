import { useMemo, useState } from "react";
import { ArrowLeft, Link2, Plus, RotateCcw, Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { Empty } from "@/components/ui/Empty";
import { Field } from "@/components/ui/Field";
import { IconButton } from "@/components/ui/IconButton";
import { Input, type InputVariant } from "@/components/ui/Input";
import { ListRow } from "@/components/ui/ListRow";
import { RupiahInput } from "@/components/ui/RupiahInput";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { BarcodeScanner } from "@/components/shared/BarcodeScanner";
import { produkApi } from "@/features/produk/api";
import { readProdukCols } from "@/features/preferensi/storage";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/cn";
import { normalisasiBarcode } from "@/lib/barcode";
import { cariKandidatBarcode } from "@/features/produk/service";
import { INITIAL_KATEGORI, INITIAL_SATUAN } from "@/features/produk/types/produk-menu.types";
import { useToast } from "@/hooks/useToast";
import { playPosSound } from "@/stores/sound.store";
import type { Produk, SatuanJual } from "@/types";

type ScannerMode = "scan" | "not_found" | "link" | "quick_add";

interface ScannerDrawerProps {
  open: boolean;
  produkList: Produk[];
  onClose: () => void;
  onAddToCart: (produk: Produk, satuan?: SatuanJual) => void;
  onPilihSatuan?: (opsi: { produk: Produk; satuan: SatuanJual }[]) => void;
  onProdukUpdated: () => Promise<void>;
  /** Izinkan produk dengan stok 0 masuk (pemanggil yang menampilkan peringatan). */
  allowOutOfStock?: boolean;
  /** Kode tidak dikenali master produk; jika diisi, mode not_found bawaan dilewati. */
  onNotFound?: (code: string) => void;
  initialCode?: string;
}

// Gaya input sama dengan drawer produk. Ganti ke "default" untuk kotak penuh.
const INPUT_VARIANT: InputVariant = "underline";

const TITLES: Record<ScannerMode, string> = {
  scan: "Scan Barcode / QR",
  not_found: "Produk Tidak Ditemukan",
  link: "Hubungkan ke Produk",
  quick_add: "Tambah Produk Baru",
};

const buatSku = () =>
  `PRD-${Date.now().toString().slice(-4)}-${Math.floor(100 + Math.random() * 900)}`;

const keAngka = (s: string) => Math.max(0, Math.round(Number(s) || 0));

export function ScannerDrawer({
  open,
  produkList,
  onClose,
  onAddToCart,
  onPilihSatuan,
  onProdukUpdated,
  allowOutOfStock = false,
  onNotFound,
  initialCode,
}: ScannerDrawerProps) {
  const toast = useToast();
  const [mode, setMode] = useState<ScannerMode>(initialCode ? "not_found" : "scan");
  const [scannedCode, setScannedCode] = useState(initialCode ?? "");
  const [linkSearch, setLinkSearch] = useState("");
  const [selectedLinkId, setSelectedLinkId] = useState("");
  const [saving, setSaving] = useState(false);

  // Tambah produk cepat
  const [nama, setNama] = useState("");
  const [sku, setSku] = useState("");
  const [kategori, setKategori] = useState(INITIAL_KATEGORI[0]?.nama ?? "Umum");
  const [satuan, setSatuan] = useState(INITIAL_SATUAN[0]?.singkatan ?? "Pcs");
  const [hargaBeli, setHargaBeli] = useState(0);
  const [hargaJual, setHargaJual] = useState(0);
  const [stokAwal, setStokAwal] = useState("0");
  const [stokMin, setStokMin] = useState("5");

  // Kolom harga yang disembunyikan di Preferensi Sistem juga disembunyikan dari form.
  const cols = useMemo(() => readProdukCols(), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const tampilLaba = cols.hargaBeli && cols.margin;

  const filteredLinkProduk = useMemo(() => {
    const q = linkSearch.trim().toLowerCase();
    const tanpaBarcode = produkList.filter((p) => !p.barcode && !(p.satuanJual ?? []).some((s) => s.isDasar && s.barcode));
    if (!q) return tanpaBarcode.slice(0, 12);
    return tanpaBarcode
      .filter(
        (p) =>
          p.nama.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode?.toLowerCase().includes(q) ?? false)
      )
      .slice(0, 12);
  }, [produkList, linkSearch]);

  const handleClose = () => {
    setMode("scan");
    setScannedCode("");
    setLinkSearch("");
    setSelectedLinkId("");
    onClose();
  };

  const handleDetected = (rawCode: string) => {
    const normalized = normalisasiBarcode(rawCode);
    const extracted = normalized;
    const kandidat = cariKandidatBarcode(produkList, rawCode);

    if (kandidat.length > 0) {
      if (kandidat.length > 1 && onPilihSatuan) {
        onPilihSatuan(kandidat);
        handleClose();
        return;
      }
      const { produk: found, satuan } = kandidat[0];
      if (!allowOutOfStock && found.stok <= 0) {
        playPosSound("warning");
        toast.error(`Stok "${found.nama}" habis.`);
        return;
      }
      onAddToCart(found, satuan);
      toast.success(`${found.nama} (${satuan.nama}) ditambahkan ke keranjang.`);
      handleClose();
      return;
    }

    playPosSound("warning");
    if (onNotFound) {
      onNotFound(extracted);
      handleClose();
      return;
    }

    setScannedCode(extracted);
    setMode("not_found");
  };

  const handleLinkSubmit = async (addToCartAfter: boolean) => {
    const target = produkList.find((p) => p.id === selectedLinkId);
    if (!target || target.barcode || (target.satuanJual ?? []).some((s) => s.isDasar && s.barcode)) {
      toast.error("Pilih produk terlebih dahulu.");
      return;
    }
    setSaving(true);
    try {
      const updated = await produkApi.update(target.id, { barcode: scannedCode });
      await onProdukUpdated();
      toast.success(`Kode ${scannedCode} dihubungkan ke ${target.nama}.`);
      if (addToCartAfter && (updated.stok ?? target.stok) > 0) {
        onAddToCart({ ...target, ...updated, barcode: scannedCode });
      }
      handleClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghubungkan kode.");
    } finally {
      setSaving(false);
    }
  };

  const labaKotor = hargaJual - hargaBeli;
  const marginPct = hargaJual > 0 ? ((labaKotor / hargaJual) * 100).toFixed(1) : "0";

  const handleQuickAdd = async (addToCartAfter: boolean) => {
    if (!nama.trim()) {
      toast.error("Nama produk wajib diisi.");
      return;
    }
    if (hargaJual <= 0) {
      toast.error("Harga jual harus lebih dari Rp 0.");
      return;
    }
    const stokNum = keAngka(stokAwal);

    setSaving(true);
    try {
      const created = await produkApi.create({
        nama: nama.trim(),
        sku: sku.trim() || buatSku(),
        barcode: scannedCode || undefined,
        kategori,
        satuan,
        hargaBeli,
        hargaJual,
        stok: stokNum,
        stokMin: keAngka(stokMin),
      });
      await onProdukUpdated();
      toast.success("Produk baru berhasil disimpan.");
      if (addToCartAfter) {
        if (stokNum > 0) {
          onAddToCart(created);
        } else {
          toast.info("Produk disimpan, tetapi stok awal 0 sehingga belum masuk keranjang.");
        }
      }
      handleClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan produk.");
    } finally {
      setSaving(false);
    }
  };

  const bukaTambahProduk = () => {
    setNama("");
    setSku("");
    setHargaBeli(0);
    setHargaJual(0);
    setMode("quick_add");
  };

  const title = (
    <span className="flex items-center gap-2">
      {mode !== "scan" && (
        <IconButton
          size="sm"
          label="Kembali"
          icon={<ArrowLeft className="h-4 w-4" />}
          onClick={() => setMode(mode === "not_found" ? "scan" : "not_found")}
        />
      )}
      {TITLES[mode]}
    </span>
  );

  const footer =
    mode === "link" || mode === "quick_add" ? (
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={handleClose} disabled={saving}>
          Batal
        </Button>
        {mode === "link" ? (
          <>
            <Button
              variant="outline"
              loading={saving}
              disabled={!selectedLinkId}
              onClick={() => handleLinkSubmit(false)}
            >
              Hubungkan Kode
            </Button>
            <Button loading={saving} disabled={!selectedLinkId} onClick={() => handleLinkSubmit(true)}>
              Hubungkan &amp; Tambah
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" loading={saving} onClick={() => handleQuickAdd(false)}>
              Simpan Saja
            </Button>
            <Button loading={saving} onClick={() => handleQuickAdd(true)}>
              Simpan &amp; Tambah
            </Button>
          </>
        )}
      </div>
    ) : undefined;

  return (
    <SliderDrawer open={open} onClose={handleClose} title={title} footer={footer}>
      {mode === "scan" && <BarcodeScanner onScan={handleDetected} />}

      {mode === "not_found" && (
        <div className="space-y-4">
          <div className="space-y-3">
            <Empty
              title="Produk tidak ditemukan"
              description="Kode ini belum terhubung dengan produk mana pun."
            />
            <p className="text-center font-mono-label text-sm font-semibold text-app-text">
              {scannedCode}
            </p>
          </div>
          <div className="space-y-2">
            <Button
              fullWidth
              variant="outline"
              leftIcon={<Link2 className="h-4 w-4" />}
              onClick={() => setMode("link")}
            >
              Hubungkan ke Produk
            </Button>
            <Button fullWidth leftIcon={<Plus className="h-4 w-4" />} onClick={bukaTambahProduk}>
              Tambah Produk Baru
            </Button>
            <Button
              fullWidth
              variant="ghost"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={() => setMode("scan")}
            >
              Scan Ulang
            </Button>
          </div>
        </div>
      )}

      {mode === "link" && (
        <div className="space-y-3">
          <p className="text-xs text-app-muted">
            Hubungkan kode{" "}
            <span className="font-mono-label font-semibold text-app-text">{scannedCode}</span> ke
            produk yang sudah ada:
          </p>
          <Input
            variant={INPUT_VARIANT}
            value={linkSearch}
            onChange={(e) => setLinkSearch(e.target.value)}
            placeholder="Cari nama produk atau SKU..."
            aria-label="Cari produk"
            leadingIcon={<Search className="h-4 w-4" />}
          />
          {filteredLinkProduk.length === 0 ? (
            <Empty title="Produk tidak ditemukan" description="Coba kata kunci lain." />
          ) : (
            <div className="max-h-80 overflow-y-auto">
              {filteredLinkProduk.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedLinkId(p.id)}
                  aria-pressed={selectedLinkId === p.id}
                  className={cn(
                    "block w-full rounded-lg px-2 text-left transition-colors",
                    selectedLinkId === p.id ? "bg-app-primary/10" : "hover:bg-app-subtle/50"
                  )}
                >
                  <ListRow
                    title={p.nama}
                    description={`${p.sku} · ${p.kategori}`}
                    trailing={
                      <span className="text-xs tabular-nums text-app-muted">
                        {formatRupiah(p.hargaJual)}
                      </span>
                    }
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === "quick_add" && (
        <div className="space-y-4">
          <Field label="Barcode / QR Code" htmlFor="scan-barcode">
            <Input id="scan-barcode" variant={INPUT_VARIANT} value={scannedCode} readOnly />
          </Field>

          <Field label="Nama Produk" htmlFor="scan-nama" required>
            <Input
              id="scan-nama"
              variant={INPUT_VARIANT}
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Teh Pucuk Harum 350ml"
            />
          </Field>

          <Field label="SKU" htmlFor="scan-sku" hint="Kosongkan untuk dibuat otomatis.">
            <div className="flex items-center gap-2">
              <Input
                id="scan-sku"
                variant={INPUT_VARIANT}
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Otomatis"
              />
              <IconButton
                variant="outline"
                label="Buat SKU otomatis"
                icon={<Sparkles className="h-4 w-4" />}
                onClick={() => setSku(buatSku())}
              />
            </div>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Kategori" htmlFor="scan-kategori">
              <Dropdown
                id="scan-kategori"
                variant={INPUT_VARIANT}
                value={kategori}
                onChange={setKategori}
                options={INITIAL_KATEGORI.map((k) => ({ value: k.nama, label: k.nama }))}
              />
            </Field>
            <Field label="Satuan" htmlFor="scan-satuan">
              <Dropdown
                id="scan-satuan"
                variant={INPUT_VARIANT}
                value={satuan}
                onChange={setSatuan}
                options={(() => {
                  try {
                    const raw = localStorage.getItem("kasirku_satuan_list");
                    const list = raw ? (JSON.parse(raw) as typeof INITIAL_SATUAN) : INITIAL_SATUAN;
                    return (Array.isArray(list) && list.length > 0 ? list : INITIAL_SATUAN).map(
                      (s) => ({ value: s.singkatan, label: s.singkatan })
                    );
                  } catch {
                    return INITIAL_SATUAN.map((s) => ({ value: s.singkatan, label: s.singkatan }));
                  }
                })()}
              />
            </Field>
          </div>

          <div className={cn("grid gap-3", cols.hargaBeli ? "grid-cols-2" : "grid-cols-1")}>
            {cols.hargaBeli && (
              <Field label="Harga Beli" htmlFor="scan-beli">
                <RupiahInput
                  id="scan-beli"
                  variant={INPUT_VARIANT}
                  value={hargaBeli}
                  onValueChange={setHargaBeli}
                />
              </Field>
            )}
            <Field label="Harga Jual" htmlFor="scan-jual" required>
              <RupiahInput
                id="scan-jual"
                variant={INPUT_VARIANT}
                value={hargaJual}
                onValueChange={setHargaJual}
              />
            </Field>
          </div>

          {tampilLaba && (
            <p className="text-xs text-app-muted">
              Laba kotor{" "}
              <span className="font-semibold text-app-text">{formatRupiah(labaKotor)}</span>
              {" · "}Margin <span className="font-semibold text-app-text">{marginPct}%</span>
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Stok Awal" htmlFor="scan-stok">
              <Input
                id="scan-stok"
                variant={INPUT_VARIANT}
                type="number"
                min={0}
                value={stokAwal}
                onChange={(e) => setStokAwal(e.target.value)}
              />
            </Field>
            <Field label="Stok Minimum" htmlFor="scan-stokmin">
              <Input
                id="scan-stokmin"
                variant={INPUT_VARIANT}
                type="number"
                min={0}
                value={stokMin}
                onChange={(e) => setStokMin(e.target.value)}
              />
            </Field>
          </div>
        </div>
      )}
    </SliderDrawer>
  );
}