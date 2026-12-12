import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { Button, IconButton } from "@/components/ui";
import type { PiutangBon } from "../types";
import type { Proof } from "@/components/quick-qris/QuickQRIS";
// Container mengambil config QRIS (gambar + nama merchant) dari /qris/config sendiri
import { QuickQRISContainer } from "@/components/quick-qris/QuickQRISContainer";

export type Metode = "TUNAI" | "QRIS";

const METODE: { key: Metode; label: string }[] = [
  { key: "TUNAI", label: "Tunai" },
  { key: "QRIS", label: "QRIS" },
];

type Loose = Record<string, unknown>;

/** Mode lunasi semua: tidak memilih item, langsung sebesar total sisa. */
type Semua = { nama: string; total: number };

type Props = {
  open: boolean;
  onClose: () => void;
  bon: PiutangBon | null;
  semua?: Semua | null;
  loading?: boolean;
  /** Pada mode lunasi semua, itemIds kosong. */
  onConfirm: (itemIds: string[], metode: Metode, bukti?: Proof) => void | Promise<void>;
};

const DURASI = 300;

const asList = (v: unknown): Loose[] => (Array.isArray(v) ? (v as Loose[]) : []);

/** Cari nama barang di item, termasuk di objek relasinya (produk, menu, dll). */
function namaBarang(it: Loose): string {
  const relasi = [it.produk, it.barang, it.menu, it.product].filter(
    (v): v is Loose => Boolean(v) && typeof v === "object",
  );
  for (const o of [it, ...relasi]) {
    // Prioritaskan field "nama..." / "name", abaikan nama orang (pengambil, kasir, dll)
    const key = Object.keys(o).find(
      (k) =>
        /^(nama|name|nama_?(produk|barang|item|menu)|product_?name)$/i.test(k) &&
        typeof o[k] === "string" &&
        o[k] !== "",
    );
    if (key) return String(o[key]);
  }
  const teks = [it.produk, it.barang, it.menu, it.deskripsi, it.keterangan].find(
    (v) => typeof v === "string" && v !== "",
  );
  return teks ? String(teks) : "Tanpa nama";
}

/** Item bisa langsung di bon.items atau dikelompokkan di bon.pengambilan[].items. */
function itemsOf(bon: PiutangBon | null) {
  if (!bon) return [];
  const x = bon as unknown as Loose;
  const grup = asList(x.pengambilan ?? x.pengambilanBon);
  const raw = grup.length
    ? grup.flatMap((g) => asList(g.items ?? g.details))
    : asList(x.items ?? x.details ?? x.detail);

  return raw
    // Item yang sudah lunas tidak ditampilkan
    .filter((it) => !(it.lunas || it.isPaid || it.sudahDibayar || it.status === "LUNAS"))
    .map((it) => {
      const produk = (it.produk ?? it.barang ?? {}) as Loose;
      const qty = Number(it.qty ?? it.jumlah ?? 1);
      const harga = Number(it.harga ?? it.hargaSatuan ?? produk.harga ?? 0);
      return {
        id: String(it.id),
        nama: namaBarang(it),
        qty,
        harga,
        satuan: String(it.satuan ?? produk.satuan ?? "pcs"),
        subtotal: Number(it.subtotal ?? it.subTotal ?? qty * harga),
      };
    });
}

export function PayItemModal({
  open,
  onClose,
  bon,
  semua = null,
  loading = false,
  onConfirm,
}: Props) {
  const [metode, setMetode] = useState<Metode>("TUNAI");
  const [showQris, setShowQris] = useState(false);
  const [pesan, setPesan] = useState("");
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  // Simpan data terakhir supaya isi drawer tidak hilang saat animasi tutup
  const [shown, setShown] = useState<PiutangBon | null>(bon);
  const [shownSemua, setShownSemua] = useState<Semua | null>(semua);
  const [selected, setSelected] = useState<string[]>([]);

  const namaSemua = semua?.nama;
  const totalSemua = semua?.total;

  useEffect(() => {
    const dataSemua =
      namaSemua !== undefined && totalSemua !== undefined
        ? { nama: namaSemua, total: totalSemua }
        : null;
    if (!bon && !dataSemua) return;
    setShown(bon);
    setShownSemua(dataSemua);
    setSelected([]);
    setMetode("TUNAI");
    setShowQris(false);
    setPesan("");
  }, [bon, namaSemua, totalSemua]);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const t = window.setTimeout(() => setVisible(true), 20);
      return () => window.clearTimeout(t);
    }
    setVisible(false);
    const t = window.setTimeout(() => setMounted(false), DURASI);
    return () => window.clearTimeout(t);
  }, [open]);

  // Kunci scroll halaman selama drawer terbuka
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open || showQris) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, showQris, loading, onClose]);

  if (!mounted || (!shown && !shownSemua)) return null;

  const items = itemsOf(shown);
  const total = shownSemua
    ? shownSemua.total
    : items.filter((it) => selected.includes(it.id)).reduce((a, it) => a + it.subtotal, 0);
  const judul = shownSemua ? "Bayar Semua" : "Bayar Item";
  const kode = shownSemua
    ? shownSemua.nama
    : String((shown as unknown as Loose).kodeBon ?? shown?.id);
  const bisaBayar = shownSemua ? total > 0 : selected.length > 0;

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const tutup = () => {
    if (!loading) onClose();
  };

  const bayar = () => {
    setPesan("");
    if (metode === "QRIS") setShowQris(true);
    else void onConfirm(selected, "TUNAI");
  };

  const selesaiQris = async (nominal: number, bukti: Proof) => {
    setShowQris(false);
    // Nominal di QuickQRIS bisa diubah, jadi harus dicocokkan lagi
    if (nominal !== total) {
      URL.revokeObjectURL(bukti.url);
      setPesan(`Nominal QRIS harus ${formatRupiah(total)}. Pembayaran belum disimpan.`);
      return;
    }
    await onConfirm(selected, "QRIS", bukti);
    URL.revokeObjectURL(bukti.url);
  };

  // Drawer item disembunyikan selagi QRIS tampil, supaya dua drawer tidak bertumpuk
  if (showQris) {
    return (
      <QuickQRISContainer
        open={open}
        onClose={() => setShowQris(false)}
        onDone={(nominal, bukti) => void selesaiQris(nominal, bukti)}
        initialNominal={total}
        langsungTampil
      />
    );
  }

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div
        aria-hidden="true"
        onClick={tutup}
        className={`absolute inset-0 bg-black/50 transition-opacity duration-300 ${
          visible ? "opacity-100" : "opacity-0"
        }`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${judul} ${kode}`}
        className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white text-app-text shadow-xl transition-transform duration-300 ease-out motion-reduce:transition-none ${
          visible ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <header className="flex items-center justify-between gap-3 border-b border-app-border px-5 py-4">
          <h2 className="min-w-0 truncate text-base font-semibold">{judul}</h2>
          <IconButton
            label="Tutup"
            icon={<X className="h-4 w-4" />}
            variant="ghost"
            size="sm"
            onClick={tutup}
          />
        </header>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-4">
          {shownSemua ? (
            <p className="text-sm text-app-muted [overflow-wrap:anywhere]">
              Melunasi seluruh sisa kasbon{" "}
              <span className="font-semibold text-app-text">{shownSemua.nama}</span>.
            </p>
          ) : (
            items.length === 0 && (
              <p className="py-8 text-center text-sm text-app-muted">
                Tidak ada item yang perlu dibayar.
              </p>
            )
          )}
          {!shownSemua &&
            items.map((it) => (
              <label
                key={it.id}
                className="flex cursor-pointer items-center gap-3 rounded-lg border border-app-border p-3 text-sm has-[:checked]:border-app-primary"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(it.id)}
                  onChange={() => toggle(it.id)}
                  className="h-4 w-4 shrink-0 accent-current"
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium capitalize [overflow-wrap:anywhere]">
                    {it.nama}
                  </span>
                  <span className="block text-xs text-app-muted tabular-nums">
                    {it.qty} {it.satuan} × {formatRupiah(it.harga)}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {formatRupiah(it.subtotal)}
                </span>
              </label>
            ))}
        </div>

        <footer className="space-y-3 border-t border-app-border px-5 py-4">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-sm text-app-muted">
              {shownSemua ? "Total Tagihan" : "Total Dipilih"}
            </span>
            <span className="text-2xl font-semibold tabular-nums">{formatRupiah(total)}</span>
          </div>
          <div role="radiogroup" aria-label="Metode pembayaran" className="grid grid-cols-2 gap-2">
            {METODE.map((m) => (
              <button
                key={m.key}
                type="button"
                role="radio"
                aria-checked={metode === m.key}
                disabled={loading}
                onClick={() => setMetode(m.key)}
                className={`h-10 rounded-lg border text-sm font-medium transition-colors ${
                  metode === m.key
                    ? "border-app-primary bg-app-primary/10 text-app-primary"
                    : "border-app-border text-app-muted"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          {pesan && (
            <p role="alert" className="text-sm text-danger">
              {pesan}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={tutup} disabled={loading}>
              Batal
            </Button>
            <Button variant="primary" disabled={loading || !bisaBayar} onClick={bayar}>
              {loading ? "Memproses..." : metode === "QRIS" ? "Lanjut ke QRIS" : judul}
            </Button>
          </div>
        </footer>
      </aside>
    </div>,
    document.body,
  );
}