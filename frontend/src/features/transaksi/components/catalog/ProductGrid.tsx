import { useState } from "react";
import { Star } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { Produk } from "@/types";
import { daftarSatuanJual } from "@/features/produk/utils";
import type { PosPreferences } from "@/features/preferensi/preferences.types";

interface ProductGridProps {
  products: Produk[];
  prefs: PosPreferences;
  cartQtyMap: Record<string, number>;
  favoritIds: string[];
  onToggleFavorit: (id: string) => void;
  onSelect: (produk: Produk) => void;
}

// Foto hanya tampil bila produk punya foto yang berhasil dimuat.
// Tanpa foto tidak ada ikon pengganti: kartu murni berisi teks.
function ProductImage({ src, alt }: { src?: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;

  return (
    <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-md bg-app-subtle/60">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
}

export function ProductGrid({
  products,
  prefs,
  cartQtyMap,
  favoritIds,
  onToggleFavorit,
  onSelect,
}: ProductGridProps) {
  const compact = prefs.displayDensity === "compact";

  return (
    <div
      className={cn(
        "grid grid-cols-2 lg:grid-cols-4",
        compact ? "gap-2" : "gap-3"
      )}
    >
      {products.map((p) => {
        const habis = p.stok <= 0 || p.aktif === false;
        const inCart = cartQtyMap[p.id] ?? 0;
        const isFav = favoritIds.includes(p.id);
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
              "relative flex flex-col gap-1.5 rounded-lg border bg-app-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-primary",
              compact ? "p-2" : "p-2.5",
              inCart > 0 ? "border-app-primary" : "border-app-border",
              habis ? "cursor-not-allowed opacity-50" : "cursor-pointer active:border-app-primary/60 [@media(hover:hover)]:hover:border-app-primary/60"
            )}
          >
            {/* Foto hanya untuk produk aktif; produk nonaktif tampil sebagai teks saja. */}
            <ProductImage src={p.aktif === false ? null : (p.foto ?? p.gambar)} alt={p.nama} />

            <div className="flex items-start justify-between gap-1">
              <p className="line-clamp-2 text-sm font-medium leading-snug text-app-text">{p.nama}</p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorit(p.id);
                }}
                aria-label={isFav ? "Hapus dari favorit" : "Tambah ke favorit"}
                className="shrink-0 p-0.5"
              >
                <Star
                  className={cn("h-3.5 w-3.5", isFav ? "fill-warning text-warning" : "text-app-muted/50")}
                />
              </button>
            </div>

            {prefs.showProductBrand && p.kategori && (
              <p className="truncate text-xs text-app-muted">{p.kategori}</p>
            )}

            {jumlahSatuan > 1 && (
              <span className="w-fit rounded-full bg-app-subtle px-1.5 py-0.5 text-[10px] font-medium text-app-muted">
                {jumlahSatuan} satuan
              </span>
            )}

            <div className="mt-auto flex items-baseline justify-between gap-1">
              <span className="text-sm font-semibold tabular-nums text-app-text">
                {p.hargaJual > 0 ? formatRupiah(p.hargaJual) : "Belum diatur"}
              </span>
              {inCart > 0 && (
                <span className="rounded-full bg-app-primary px-1.5 text-[11px] font-semibold text-app-primary-fg">
                  {inCart}
                </span>
              )}
            </div>

            {prefs.showProductStock && (
              <p className={cn("text-xs tabular-nums", habis ? "text-danger" : "text-app-muted")}>
                {habis ? "Habis" : `Stok ${p.stok} ${p.satuan || "pcs"}`}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}