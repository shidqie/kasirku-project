import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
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
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { IconButton } from "@/components/ui/IconButton";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { qrisApi } from "@/features/qris/api";
import type { PaymentSettingsConfig } from "@/features/qris/types";
import { Pelanggan, Produk } from "@/types";

export function PosPage() {
  const [produkList, setProdukList] = useState<Produk[]>([]);
  const [pelangganList, setPelangganList] = useState<Pelanggan[]>([]);
  const [search, setSearch] = useState("");
  const [metode, setMetode] = useState<"TUNAI" | "QRIS" | "KASBON">("TUNAI");
  const [bayar, setBayar] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [paySettings, setPaySettings] = useState<PaymentSettingsConfig | null>(null);
  const navigate = useNavigate();

  const { items, diskon, pelangganId, addItem, updateQty, removeItem, setPelangganId, clearCart } =
    useCartStore();
  const soundEnabled = useSoundStore((s) => s.enabled);
  const online = useOnlineStatus();
  const toast = useToast();

  useEffect(() => {
    apiFetch<Produk[]>("/produk").then(setProdukList).catch(() => {});
    apiFetch<Pelanggan[]>("/pelanggan").then(setPelangganList).catch(() => {});
    qrisApi.getQrisConfig().then(setPaySettings).catch(() => {});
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
    if (metode === "QRIS" && paySettings && !paySettings.qrisConfigured) {
      return toast.error("QRIS belum diatur atau sedang dinonaktifkan di Pengaturan Pembayaran.");
    }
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
        if (metode === "QRIS") {
          toast.error("Pembayaran QRIS membutuhkan koneksi internet untuk mengirim bukti.");
          return;
        }
        await enqueueOfflineOperation("TRANSAKSI", payload);
        toast.info("Offline: Transaksi disimpan ke antrean sinkronisasi");
        clearCart();
        setBayar("");
      } else {
        const res = await apiFetch<{ id: string; payment?: { id: string } | null }>("/transaksi", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        clearCart();
        setBayar("");
        if (metode === "QRIS" && res.payment?.id) {
          toast.info("Silakan tampilkan QRIS statis toko dan unggah bukti pembayaran.");
          navigate(`/qris/${res.payment.id}`);
        } else {
          toast.success("Transaksi berhasil disimpan");
        }
      }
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
        <Input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama produk atau SKU..."
          aria-label="Cari produk"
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
              className="flex flex-col justify-between rounded-xl border border-app-border bg-app-surface p-3.5 text-left transition-colors hover:border-app-text focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:outline-none"
            >
              <div>
                <p className="text-sm font-medium text-app-text line-clamp-2">
                  {p.nama}
                </p>
                <p className="font-mono-label mt-0.5 text-[11px] text-app-muted">
                  {p.sku} · Stok {p.stok}
                </p>
              </div>
              <p className="mt-2.5 text-sm font-semibold text-app-text">
                {formatRupiah(p.hargaJual)}
              </p>
            </button>
          ))}
        </div>
      </div>

      <Card className="h-fit">
        <div className="space-y-4 p-4">
          <h2 className="text-base font-medium text-app-text">Keranjang</h2>

          {items.length === 0 ? (
            <p className="py-6 text-center text-sm text-app-muted">
              Belum ada item dipilih
            </p>
          ) : (
            <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
              {items.map((item) => (
                <div
                  key={item.produk.id}
                  className="flex items-center justify-between gap-2 border-b border-app-border pb-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-app-text">
                      {item.produk.nama}
                    </p>
                    <p className="text-xs text-app-muted">
                      {formatRupiah(item.produk.hargaJual)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <IconButton
                      label={`Kurangi ${item.produk.nama}`}
                      icon={<Minus className="h-3.5 w-3.5" />}
                      variant="outline"
                      size="sm"
                      className="h-7 w-7"
                      onClick={() => updateQty(item.produk.id, item.qty - 1)}
                    />
                    <span className="w-6 text-center text-sm text-app-text">
                      {item.qty}
                    </span>
                    <IconButton
                      label={`Tambah ${item.produk.nama}`}
                      icon={<Plus className="h-3.5 w-3.5" />}
                      variant="outline"
                      size="sm"
                      className="h-7 w-7"
                      onClick={() => updateQty(item.produk.id, item.qty + 1)}
                    />
                    <IconButton
                      label={`Hapus ${item.produk.nama}`}
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 text-app-muted hover:text-danger"
                      onClick={() => removeItem(item.produk.id)}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2.5 border-t border-app-border pt-3 text-sm">
            <div className="flex justify-between">
              <span className="text-app-muted">Total</span>
              <span className="text-lg font-semibold text-app-text">
                {formatRupiah(total)}
              </span>
            </div>

            <Select
              aria-label="Metode pembayaran"
              value={metode}
              onChange={(e) => setMetode(e.target.value as "TUNAI" | "QRIS" | "KASBON")}
              options={[
                { value: "TUNAI", label: "Tunai" },
                {
                  value: "QRIS",
                  label:
                    paySettings && !paySettings.qrisConfigured
                      ? "QRIS (Belum Diatur)"
                      : "QRIS Statis",
                },
                { value: "KASBON", label: "Kasbon / Piutang" },
              ]}
            />

            {metode === "QRIS" && paySettings && !paySettings.qrisConfigured && (
              <Alert tone="warning">
                QRIS belum diatur. Unggah QRIS statis toko melalui Pengaturan Pembayaran.
              </Alert>
            )}

            {metode === "KASBON" && (
              <Select
                aria-label="Pilih pelanggan"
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
                <Input
                  type="number"
                  value={bayar}
                  onChange={(e) => setBayar(e.target.value)}
                  placeholder="Nominal uang diterima"
                  aria-label="Nominal uang diterima"
                />
                {nominalBayar >= total && total > 0 && (
                  <p className="mt-1 text-xs text-success">
                    Kembalian: {formatRupiah(kembalian)}
                  </p>
                )}
              </div>
            )}

            <Button
              type="button"
              fullWidth
              loading={submitting}
              disabled={items.length === 0}
              onClick={handleCheckout}
              className="py-2.5"
            >
              Bayar &amp; Simpan
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
