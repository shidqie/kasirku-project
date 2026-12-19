import type { Produk } from "@prisma/client";
import { catatAudit } from "../../shared/audit.js";
import type { Tx } from "../../shared/tx.js";

type ProdukHarga = Pick<Produk, "id" | "nama" | "hargaJual" | "hargaBeli">;

/**
 * Catat riwayat perubahan harga + audit log.
 *
 * `hargaJualLama`/`hargaBeliLama` boleh diisi untuk perubahan harga per
 * satuan jual; default memakai harga produk saat ini. Riwayat hanya ditulis
 * bila harga jual atau harga beli benar-benar berubah.
 */
export async function catatRiwayatHarga(
  tx: Tx,
  params: {
    produk: ProdukHarga;
    hargaJualLama?: number;
    hargaJualBaru: number;
    hargaBeliLama?: number;
    hargaBeliBaru?: number;
    namaSatuan?: string | null;
    userId?: string;
  }
) {
  const hargaJualLama = params.hargaJualLama ?? params.produk.hargaJual;
  const hargaBeliLama = params.hargaBeliLama ?? params.produk.hargaBeli;
  const hargaBeliBaru = params.hargaBeliBaru ?? hargaBeliLama;

  if (hargaJualLama === params.hargaJualBaru && hargaBeliLama === hargaBeliBaru) {
    return null;
  }

  const riwayat = await tx.riwayatHarga.create({
    data: {
      produkId: params.produk.id,
      namaProduk: params.produk.nama,
      namaSatuan: params.namaSatuan ?? null,
      hargaJualLama,
      hargaJualBaru: params.hargaJualBaru,
      hargaBeliLama,
      hargaBeliBaru,
      userId: params.userId,
    },
  });

  await catatAudit(tx, {
    userId: params.userId,
    aksi: "HARGA_DIUBAH",
    entitas: "Produk",
    entitasId: params.produk.id,
    detail: {
      nama: params.produk.nama,
      ...(params.namaSatuan ? { satuan: params.namaSatuan } : {}),
      hargaJualLama,
      hargaJualBaru: params.hargaJualBaru,
      hargaBeliLama,
      hargaBeliBaru,
    },
  });

  return riwayat;
}
