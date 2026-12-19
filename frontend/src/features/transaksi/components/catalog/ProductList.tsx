import { Plus } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { Produk } from "@/types";
import { daftarSatuanJual } from "@/features/produk/utils";
import type { PosPreferences } from "@/features/preferensi/preferences.types";

interface ProductListProps {
  products: Produk[];
  prefs: PosPreferences;
  cartQtyMap: Record<string, number>;
  onSelect: (produk: Produk) => void;
}

// Thumbnail hanya tampil bila ada foto. Tanpa foto tidak ada ikon pengganti: hanya teks.
function ProductThumb({ src, alt }: { src?: string | null; alt: string }) {
  if (!src) return null;
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-app-surface">
      <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" />
    </div>
  );
}

export function ProductList({
  products,
  prefs,
  cartQtyMap,
  onSelect,
}: ProductListProps) {
  const compact = prefs.displayDensity === "compact";

  return (
    <div
      className={cn(
        "grid grid-cols-2 lg:grid-cols-4",
        compact ? "gap-1.5" : "gap-2"
      )}
    >
      {products.map((p) => {
        const habis = p.stok <= 0 || p.aktif === false;
        const inCart = cartQtyMap[p.id] ?? 0;
        const jumlahSatuan = daftarSatuanJual(p).length;

        return (
          <div
            key={p.id}
            role="button"
            tabIndex={habis ? -1 : 0}
            aria-disabled={habis}
            onClick={() => !habis && onSelect(p)}
            onKeyDown={(e) => {
              if (!habis && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                onSelect(p);
              }
            }}
            className={cn(
              "group flex flex-col justify-between rounded-lg bg-app-subtle/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-primary motion-reduce:transition-none",
              compact ? "gap-3 p-3" : "gap-5 p-4",
              inCart > 0 && "ring-1 ring-app-primary",
              habis
                ? "cursor-not-allowed opacity-50"
                : "cursor-pointer active:bg-app-subtle [@media(hover:hover)]:hover:bg-app-subtle/80"
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                {/* Foto hanya untuk produk aktif; produk nonaktif tampil sebagai teks saja. */}
                <ProductThumb src={p.aktif === false ? null : (p.foto ?? p.gambar)} alt={p.nama} />
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-medium leading-snug text-app-text">
                    {p.nama}
                  </p>
                  {prefs.showProductBrand && p.kategori && (
                    <p className="mt-0.5 truncate text-xs text-app-muted">{p.kategori}</p>
                  )}
                  {jumlahSatuan > 1 && (
                    <span className="mt-1 inline-block rounded-full bg-app-surface px-1.5 py-0.5 text-[10px] font-medium text-app-muted">
                      {jumlahSatuan} satuan
                    </span>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {inCart > 0 && (
                  <span className="text-sm font-semibold tabular-nums text-app-primary">
                    ×{inCart}
                  </span>
                )}
                {/* Tombol + hanya muncul saat kartu disorot mouse atau difokus keyboard; tidak tampil di layar sentuh. */}
                {!habis && (
                  <span
                    aria-hidden="true"
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-app-primary text-app-primary-fg opacity-0 transition-opacity group-focus-visible:opacity-100 motion-reduce:transition-none [@media(hover:hover)]:group-hover:opacity-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <span className="truncate text-base font-semibold tabular-nums text-app-text">
                {p.hargaJual > 0 ? formatRupiah(p.hargaJual) : "Belum diatur"}
              </span>
              {prefs.showProductStock && (
                <span
                  className={cn(
                    "shrink-0 text-xs tabular-nums",
                    habis ? "text-danger" : "text-app-muted"
                  )}
                >
                  {habis ? "Habis" : `${p.stok} ${p.satuan || "pcs"}`}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}