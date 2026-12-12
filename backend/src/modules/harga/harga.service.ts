import type { Produk } from "@prisma/client";
import { catatAudit } from "../../shared/audit.js";
import type { Tx } from "../../shared/tx.js";

type ProdukHarga = Pick<Produk, "id" | "nama" | "hargaJual" | "hargaBeli">;

/**
 * Catat riwayat perubahan harga + audit log.
 *
 * Riwayat hanya ditulis bila harga jual atau harga beli benar-benar berubah.
 * Bila tidak ada perubahan, fungsi ini tidak menulis apa pun dan
 * mengembalikan `null`.
 */
export async function catatRiwayatHarga(
  tx: Tx,
  params: {
    produk: ProdukHarga;
    hargaJualBaru: number;
    hargaBeliBaru?: number;
    userId?: string;
  }
) {
  const hargaBeliBaru = params.hargaBeliBaru ?? params.produk.hargaBeli;

  if (
    params.produk.hargaJual === params.hargaJualBaru &&
    params.produk.hargaBeli === hargaBeliBaru
  ) {
    return null;
  }

  const riwayat = await tx.riwayatHarga.create({
    data: {
      produkId: params.produk.id,
      namaProduk: params.produk.nama,
      hargaJualLama: params.produk.hargaJual,
      hargaJualBaru: params.hargaJualBaru,
      hargaBeliLama: params.produk.hargaBeli,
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
      hargaJualLama: params.produk.hargaJual,
      hargaJualBaru: params.hargaJualBaru,
      hargaBeliLama: params.produk.hargaBeli,
      hargaBeliBaru,
    },
  });

  return riwayat;
}
