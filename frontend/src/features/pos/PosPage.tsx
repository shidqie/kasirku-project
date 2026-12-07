import { useEffect, useMemo, useState } from "react";
import { Trash2, Minus, Plus } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatRupiah } from "@/lib/format";
import { playBeep } from "@/lib/sound";
import { useCartStore } from "@/stores/cart.store";
import { useSoundStore } from "@/stores/sound.store";
import { useToast } from "@/hooks/useToast";
import { useOnlineStatus } from "@/offline/useOnlineStatus";
import { enqueueOfflineOperation } from "@/offline/queue";
import { BarcodeScanner } from "@/components/shared/BarcodeScanner";
import { Select } from "@/components/ui/Select";
import { Pelanggan, Produk } from "@/types";

export function PosPage() {
  const [produkList, setProdukList] = useState<Produk[]>([]);
  const [pelangganList, setPelangganList] = useState<Pelanggan[]>([]);
  const [search, setSearch] = useState("");
  const [metode, setMetode] = useState<"TUNAI" | "QRIS" | "KASBON">("TUNAI");
  const [bayar, setBayar] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const { items, diskon, pelangganId, addItem, updateQty, removeItem, setPelangganId, clearCart } =
    useCartStore();
  const soundEnabled = useSoundStore((s) => s.enabled);
  const online = useOnlineStatus();
  const toast = useToast();

  useEffect(() => {
    apiFetch<Produk[]>("/produk").then(setProdukList).catch(() => {});
    apiFetch<Pelanggan[]>("/pelanggan").then(setPelangganList).catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return produkList;
    return produkList.filter(
      (p) =>
        p.nama.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode?.toLowerCase().includes(q)
    );
  }, [produkList, search]);

  const subtotal = items.reduce((acc, i) => acc + i.produk.hargaJual * i.qty, 0);
  const total = Math.max(0, subtotal - diskon);
  const nominalBayar = Number(bayar) || 0;
  const kembalian = metode === "TUNAI" ? Math.max(0, nominalBayar - total) : 0;

  const handleScan = (code: string) => {
    const found = produkList.find(
      (p) => p.barcode === code || p.sku.toLowerCase() === code.toLowerCase()
    );
    if (!found) {
      toast.error(`Produk dengan kode "${code}" tidak ditemukan`);
      return;
    }
    addItem(found);
    playBeep(soundEnabled);
  };

  const handleCheckout = async () => {
    if (items.length === 0) return toast.error("Keranjang masih kosong");
    if (metode === "KASBON" && !pelangganId) {
      return toast.error("Pilih pelanggan terlebih dahulu untuk kasbon");
    }
    if (metode === "TUNAI" && nominalBayar < total) {
      return toast.error("Nominal bayar tunai kurang dari total");
    }

    const payload = {
      pelangganId: pelangganId || undefined,
      metodeBayar: metode,
      diskon,
      bayar: metode === "TUNAI" ? nominalBayar : total,
      items: items.map((i) => ({ produkId: i.produk.id, qty: i.qty })),
    };

    setSubmitting(true);
    try {
      if (!online) {
        await enqueueOfflineOperation("TRANSAKSI", payload);
        toast.info("Offline: Transaksi disimpan ke antrean sinkronisasi");
      } else {
        await apiFetch("/transaksi", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("Transaksi berhasil disimpan");
      }
      clearCart();
      setBayar("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memproses transaksi");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <BarcodeScanner onScan={handleScan} />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama produk atau SKU..."
          className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-neutral-500"
        />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {filtered.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                addItem(p);
                playBeep(soundEnabled);
              }}
              className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-3.5 text-left transition-colors hover:border-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-500"
            >
              <div>
                <p className="text-sm font-medium text-neutral-900 line-clamp-2 dark:text-neutral-100">
                  {p.nama}
                </p>
                <p className="mt-0.5 font-mono-label text-[11px] text-neutral-400 dark:text-neutral-500">
                  {p.sku} · Stok {p.stok}
                </p>
              </div>
              <p className="mt-2.5 text-sm font-semibold text-neutral-900 dark:text-white">
                {formatRupiah(p.hargaJual)}
              </p>
            </button>
          ))}
        </div>
      </div>

      <div className="h-fit space-y-4 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="text-base font-medium text-neutral-900 dark:text-white">Keranjang</h2>

        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-neutral-400 dark:text-neutral-500">
            Belum ada item dipilih
          </p>
        ) : (
          <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
            {items.map((item) => (
              <div
                key={item.produk.id}
                className="flex items-center justify-between gap-2 border-b border-neutral-100 pb-2 dark:border-neutral-800"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    {item.produk.nama}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {formatRupiah(item.produk.hargaJual)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateQty(item.produk.id, item.qty - 1)}
                    className="rounded border border-neutral-200 p-1 text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-6 text-center text-sm text-neutral-900 dark:text-white">
                    {item.qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQty(item.produk.id, item.qty + 1)}
                    className="rounded border border-neutral-200 p-1 text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.produk.id)}
                    className="rounded p-1 text-neutral-400 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2.5 border-t border-neutral-200 pt-3 text-sm dark:border-neutral-800">
          <div className="flex justify-between">
            <span className="text-neutral-500 dark:text-neutral-400">Total</span>
            <span className="text-lg font-semibold text-neutral-900 dark:text-white">
              {formatRupiah(total)}
            </span>
          </div>

          <Select
            value={metode}
            onChange={(e) => setMetode(e.target.value as "TUNAI" | "QRIS" | "KASBON")}
            options={[
              { value: "TUNAI", label: "Tunai" },
              { value: "QRIS", label: "QRIS" },
              { value: "KASBON", label: "Kasbon / Piutang" },
            ]}
          />

          {metode === "KASBON" && (
            <Select
              value={pelangganId}
              onChange={(e) => setPelangganId(e.target.value)}
              options={[
                { value: "", label: "-- Pilih Pelanggan --" },
                ...pelangganList.map((p) => ({ value: p.id, label: p.nama })),
              ]}
            />
          )}

          {metode === "TUNAI" && (
            <div>
              <input
                type="number"
                value={bayar}
                onChange={(e) => setBayar(e.target.value)}
                placeholder="Nominal uang diterima"
                className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-100 dark:focus:border-neutral-500"
              />
              {nominalBayar >= total && total > 0 && (
                <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                  Kembalian: {formatRupiah(kembalian)}
                </p>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={submitting || items.length === 0}
            onClick={handleCheckout}
            className="w-full rounded-lg bg-neutral-900 py-2.5 text-sm font-medium text-white transition-colors hover:bg-neutral-800 disabled:opacity-40 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            {submitting ? "Memproses..." : "Bayar & Simpan"}
          </button>
        </div>
      </div>
    </div>
  );
}
