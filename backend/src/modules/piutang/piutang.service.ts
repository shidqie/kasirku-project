import { StatusPiutang } from "@prisma/client";
import { prisma } from "../../shared/db.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { CreateKasbonInput, PayPiutangInput } from "./piutang.schema.js";
import { piutangRepository } from "./piutang.repository.js";
import { randomUUID } from "node:crypto";
import { catatAudit } from "../../shared/audit.js";
import { catatKas } from "../../shared/kas.js";
import { nomorHarian } from "../../shared/urutan.js";
import {
  getPresignedObjectUrl,
  isObjectStorageConfigured,
  uploadObject,
  validateImageUpload,
} from "../../shared/storage.js";
import type { BuktiPembayaranInput } from "./piutang.schema.js";
import { kurangiStok, kembalikanStok } from "../transaksi/stok.js";

export function computePiutangStatus(total: number, terbayar: number): StatusPiutang {
  if (terbayar >= total) return StatusPiutang.LUNAS;
  if (terbayar > 0) return StatusPiutang.SEBAGIAN;
  return StatusPiutang.BELUM_LUNAS;
}

export function validatePiutangLimit(
  sisaAktif: number,
  tambahan: number,
  limitPiutang: number
): void {
  if (sisaAktif + tambahan > limitPiutang) {
    throw new AppError(
      `Total piutang (${sisaAktif + tambahan}) melebihi limit pelanggan (${limitPiutang})`,
      422,
      "PIUTANG_LIMIT_EXCEEDED"
    );
  }
}

export async function listPiutangSummary(search?: string, status?: StatusPiutang) {
  const rows = await piutangRepository.findAllSummary(search, status);

  const items = rows
    .map((p) => {
      const totalPiutang = p.piutang.reduce((acc, b) => acc + b.total, 0);
      const totalTerbayar = p.piutang.reduce((acc, b) => acc + b.terbayar, 0);
      const totalSisa = p.piutang.reduce((acc, b) => acc + b.sisa, 0);
      const jumlahBonAktif = p.piutang.filter((b) => b.status !== "LUNAS").length;
      return {
        pelangganId: p.id,
        nama: p.nama,
        telepon: p.telepon,
        limitPiutang: p.limitPiutang,
        totalPiutang,
        totalTerbayar,
        totalSisa,
        jumlahBonAktif,
      };
    })
    .filter((row) => row.totalPiutang > 0);

  const ringkasan = items.reduce(
    (acc, cur) => {
      acc.totalSisa += cur.totalSisa;
      acc.totalTerbayar += cur.totalTerbayar;
      acc.jumlahPelanggan += cur.totalSisa > 0 ? 1 : 0;
      return acc;
    },
    { totalSisa: 0, totalTerbayar: 0, jumlahPelanggan: 0 }
  );

  return { ringkasan, items };
}

/** Key storage disimpan di DB; URL presigned dibuat saat dibaca. */
async function signBuktiUrl(key: string | null | undefined): Promise<string | null> {
  if (!key) return null;
  if (/^https?:\/\//i.test(key)) return key;
  if (!isObjectStorageConfigured()) return null;
  try {
    return await getPresignedObjectUrl(key, 3600);
  } catch {
    return null;
  }
}

export async function getPiutangDetail(pelangganId: string) {
  const pelanggan = await piutangRepository.findDetailByPelanggan(pelangganId);
  if (!pelanggan) {
    throw new NotFoundError("Pelanggan tidak ditemukan");
  }
  const totalSisa = pelanggan.piutang.reduce((acc, b) => acc + b.sisa, 0);

  const allPayments = await Promise.all(
    pelanggan.piutang.flatMap((bon) =>
      bon.pembayaran.map(async (p) => ({
        id: p.id,
        bonId: bon.id,
        kodeBon: bon.kodeBon,
        nomorPembayaran: p.nomorPembayaran,
        jumlah: p.jumlah,
        metode: p.metode,
        tanggal: p.dibayarPada ? p.dibayarPada.toISOString() : null,
        diterimaOleh: p.diterimaOleh.nama,
        uangDiterima: p.uangDiterima,
        kembalian: p.kembalian,
        buktiUrl: await signBuktiUrl(p.buktiUrl),
        catatan: p.catatan,
      }))
    )
  );

  // Bon dari checkout Kasir tidak punya dibuatOleh, jadi pakai kasir transaksinya.
  // diambilOleh (string) ikut terbawa lewat ...b.
  const bon = pelanggan.piutang.map(({ transaksi, pembayaran, dibuatOleh, ...b }) => ({
    ...b,
    dibuatOleh: dibuatOleh ?? transaksi?.user ?? null,
  }));

  return {
    pelanggan: {
      id: pelanggan.id,
      nama: pelanggan.nama,
      telepon: pelanggan.telepon,
      alamat: pelanggan.alamat,
      limitPiutang: pelanggan.limitPiutang,
    },
    totalSisa,
    bon,
    pembayaranPiutang: allPayments,
  };
}

export async function generateKodeBon(): Promise<string> {
  const now = new Date();
  const yy = now.getFullYear() % 100; // e.g. 2026 -> 26
  const mm = String(now.getMonth() + 1).padStart(2, "0"); // 1-12
  const dd = String(now.getDate()).padStart(2, "0"); // 1-31

  const datePrefix = `${yy}${mm}${dd}`; // e.g. "261211"

  // Cari bon terbaru untuk tanggal ini
  const bonTerbaru = await prisma.piutang.findFirst({
    where: {
      kodeBon: {
        startsWith: `BON-${datePrefix}`,
      },
    },
    orderBy: { createdAt: "desc" },
  });

  let nomorUrut = 1;
  if (bonTerbaru) {
    // Ekstrak nomor urut dari kodeBon terbaru (format BON-YYMMDD-NNNN)
    const kodeBonLama = bonTerbaru.kodeBon;
    const urutLama = parseInt(kodeBonLama.split("-")[2], 10);
    if (!isNaN(urutLama)) {
      nomorUrut = urutLama + 1;
    }
  }

  // Pastikan 4 digit dengan padding
  const urutString = String(nomorUrut).padStart(4, "0");

  return `BON-${datePrefix}-${urutString}`;
}

export async function createKasbon(input: CreateKasbonInput, userId?: string) {
  const pelanggan = await prisma.pelanggan.findUnique({
    where: { id: input.pelangganId },
    include: { piutang: { where: { status: { not: "LUNAS" } } } },
  });
  if (!pelanggan) {
    throw new NotFoundError("Pelanggan tidak ditemukan");
  }

  const produkIds = Array.from(
    new Set(input.items.map((i) => i.produkId).filter((id): id is string => Boolean(id)))
  );

  const kodeBon = await generateKodeBon();

  return prisma.$transaction(async (tx) => {
    const produkList = produkIds.length
      ? await tx.produk.findMany({
          where: { id: { in: produkIds }, aktif: true },
          include: {
            satuanJual: {
              where: { aktif: true },
              orderBy: [{ urutan: "asc" }, { createdAt: "asc" }],
            },
          },
        })
      : [];
    const produkMap = new Map(produkList.map((p) => [p.id, p]));

    const itemsPrepared = input.items.map((item) => {
      if (!item.produkId) {
        // Baris manual: satuan bebas, harga manual, stok tidak terpengaruh.
        return {
          produkId: null,
          namaItem: item.namaItem,
          qty: item.qty,
          harga: item.harga,
          subtotal: item.qty * item.harga,
          satuanJualId: null,
          satuan: item.satuan?.trim() || "pcs",
          faktorKonversi: 1,
          qtyDasar: item.qty,
        };
      }

      const produk = produkMap.get(item.produkId);
      if (!produk) {
        throw new AppError(
          `Produk ${item.namaItem} sudah dihapus atau tidak aktif`,
          422,
          "PRODUK_TIDAK_TERSEDIA"
        );
      }

      let satuan: (typeof produk.satuanJual)[number] | undefined;
      if (item.satuanJualId) {
        satuan = produk.satuanJual.find((s) => s.id === item.satuanJualId);
        if (!satuan) {
          throw new AppError(
            `Satuan tidak tersedia untuk produk ${produk.nama}`,
            422,
            "SATUAN_TIDAK_TERSEDIA"
          );
        }
      } else if (item.satuan?.trim()) {
        const dicari = item.satuan.trim().toLowerCase();
        satuan = produk.satuanJual.find((s) => s.nama.toLowerCase() === dicari);
        if (!satuan) {
          throw new AppError(
            `Satuan tidak tersedia untuk produk ${produk.nama}`,
            422,
            "SATUAN_TIDAK_TERSEDIA"
          );
        }
      } else {
        satuan = produk.satuanJual.find((s) => s.isDasar) ?? produk.satuanJual[0];
      }

      if (!satuan) {
        throw new AppError(
          `Satuan tidak tersedia untuk produk ${produk.nama}`,
          422,
          "SATUAN_TIDAK_TERSEDIA"
        );
      }

      const faktorKonversi = satuan.faktorKonversi;
      const qtyDasar = item.qty * faktorKonversi;
      // Harga katalog selalu dari server, bukan dari klien.
      const harga = satuan.hargaJual;
      return {
        produkId: produk.id,
        namaItem: item.namaItem || produk.nama,
        qty: item.qty,
        harga,
        subtotal: item.qty * harga,
        satuanJualId: satuan.id,
        satuan: satuan.nama,
        faktorKonversi,
        qtyDasar,
      };
    });

    const total = itemsPrepared.reduce((acc, i) => acc + i.subtotal, 0);
    const sisaAktif = pelanggan.piutang.reduce((acc, b) => acc + b.sisa, 0);
    validatePiutangLimit(sisaAktif, total, pelanggan.limitPiutang);

    const now = input.tanggal ? new Date(input.tanggal) : new Date();
    const created = await tx.piutang.create({
      data: {
        kodeBon,
        pelangganId: pelanggan.id,
        total,
        terbayar: 0,
        sisa: total,
        status: StatusPiutang.BELUM_LUNAS,
        jatuhTempo: input.jatuhTempo ? new Date(input.jatuhTempo) : undefined,
        catatan: input.catatan,
        diambilOleh: input.diambilOleh || null,
        dibuatOlehId: userId,
        ...(input.tanggal ? { createdAt: new Date(input.tanggal) } : {}),
        items: { create: itemsPrepared },
      },
      include: { items: true },
    });

    const itemKatalog = itemsPrepared
      .filter(
        (i): i is (typeof itemsPrepared)[number] & { produkId: string } =>
          Boolean(i.produkId)
      )
      .map((i) => ({
        produkId: i.produkId,
        namaProduk: i.namaItem,
        qty: i.qty,
        qtyDasar: i.qtyDasar,
      }));
    if (itemKatalog.length > 0) {
      await kurangiStok(tx, itemKatalog, {
        referensiId: created.id,
        keterangan: `Kasbon ${kodeBon}`,
        createdAt: now,
      });
    }

    return created;
  });
}

/** Uang diterima & kembalian hanya dicatat untuk pembayaran tunai. */
function hitungKembalian(input: PayPiutangInput, total: number): number | null {
  if (input.metode !== "TUNAI" || input.uangDiterima === undefined) return null;
  if (input.uangDiterima < total) {
    throw new AppError(
      `Uang diterima kurang dari total tagihan (${total})`,
      422,
      "CASH_NOT_ENOUGH"
    );
  }
  return input.uangDiterima - total;
}

export async function payPiutang(pelangganId: string, input: PayPiutangInput, userId: string) {
  const baseKey = input.idempotencyKey ?? randomUUID();

  // Bukti diunggah sekali per transaksi pembayaran, bukan sekali per bon.
  let buktiKey = input.buktiUrl;
  if (input.bukti) {
    const { buffer, ext, mime } = validateImageUpload(
      input.bukti.filename,
      input.bukti.contentType,
      input.bukti.base64
    );
    const key = `piutang/${pelangganId}/${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;
    await uploadObject(key, buffer, mime);
    buktiKey = key;
  }

  return prisma.$transaction(async (tx) => {
    // Kunci semua piutang pelanggan ini: pembayaran paralel akan antre
    await tx.$queryRaw`SELECT "id" FROM "Piutang" WHERE "pelangganId" = ${pelangganId} FOR UPDATE`;

    // Idempotency: request yang sama dikirim ulang tidak tercatat dua kali
    const sudah = await tx.pembayaranPiutang.findMany({
      where: { idempotencyKey: { startsWith: `${baseKey}:` } },
    });
    if (sudah.length > 0) {
      return {
        mode: input.mode,
        totalDibayar: sudah.reduce((a, b) => a + b.jumlah, 0),
        duplikat: true,
      };
    }

    const bonList = await tx.piutang.findMany({
      where: { pelangganId, status: { not: StatusPiutang.LUNAS } },
      include: { items: true },
      orderBy: { createdAt: "asc" },
    });

    if (bonList.length === 0) {
      throw new AppError("Tidak ada piutang aktif untuk pelanggan ini", 400, "NO_ACTIVE_PIUTANG");
    }

    let urut = 0;
    const catatBayar = async (
      bon: { id: string; kodeBon: string; sisa: number },
      jumlah: number,
      catatan: string,
      kembalian: number | null
    ) => {
      urut += 1;
      const p = await tx.pembayaranPiutang.create({
        data: {
          piutangId: bon.id,
          nomorPembayaran: await nomorHarian(tx, "BYR"),
          idempotencyKey: `${baseKey}:${urut}`,
          jumlah,
          uangDiterima: kembalian === null ? null : jumlah + kembalian,
          kembalian,
          metode: input.metode,
          nomorReferensi: input.nomorReferensi,
          buktiUrl: buktiKey,
          catatan,
          diterimaOlehId: userId,
        },
      });
      await catatKas(tx, {
        metode: input.metode,
        jumlah,
        sumber: "PEMBAYARAN_PIUTANG",
        referensiId: p.id,
        keterangan: `Bayar ${bon.kodeBon}`,
        userId,
      });
      await catatAudit(tx, {
        userId,
        aksi: "BAYAR_PIUTANG",
        entitas: "Piutang",
        entitasId: bon.id,
        detail: {
          nomorPembayaran: p.nomorPembayaran,
          jumlah,
          metode: input.metode,
          sisaSebelum: bon.sisa,
          sisaSesudah: bon.sisa - jumlah,
        },
      });
      return p;
    };

    if (input.mode === "SEMUA") {
      const aktif = bonList.filter((b) => b.sisa > 0);
      const totalDibayar = aktif.reduce((a, b) => a + b.sisa, 0);
      const kembalian = hitungKembalian(input, totalDibayar);

      for (const [i, bon] of aktif.entries()) {
        // Kembalian dicatat di bon terakhir supaya jumlah totalnya tidak dobel
        const kembalianBon =
          kembalian === null ? null : i === aktif.length - 1 ? kembalian : 0;
        await catatBayar(bon, bon.sisa, input.catatan ?? "Pelunasan semua bon", kembalianBon);
        await tx.piutangItem.updateMany({ where: { piutangId: bon.id }, data: { lunas: true } });
        await tx.piutang.update({
          where: { id: bon.id },
          data: { terbayar: bon.total, sisa: 0, status: StatusPiutang.LUNAS },
        });
      }
      return { mode: "SEMUA", totalDibayar, duplikat: false };
    }

    const targetBon = input.piutangId
      ? bonList.find((b) => b.id === input.piutangId)
      : bonList[0];

    if (!targetBon) {
      throw new NotFoundError("Nota bon tidak ditemukan atau sudah lunas");
    }

    if (input.mode === "PER_ITEM") {
      if (!input.itemIds || input.itemIds.length === 0) {
        throw new AppError("Pilih minimal 1 item untuk dibayar", 400, "ITEMS_REQUIRED");
      }
      const targetItems = targetBon.items.filter(
        (i) => input.itemIds!.includes(i.id) && !i.lunas
      );
      if (targetItems.length === 0) {
        throw new AppError("Item belum lunas tidak ditemukan", 400, "NO_UNPAID_ITEMS");
      }

      const jumlahBayar = targetItems.reduce((acc, i) => acc + (i.subtotal - i.terbayar), 0);
      for (const item of targetItems) {
        await tx.piutangItem.update({
          where: { id: item.id },
          data: { terbayar: item.subtotal, lunas: true },
        });
      }

      const newTerbayar = Math.min(targetBon.total, targetBon.terbayar + jumlahBayar);
      const newSisa = Math.max(0, targetBon.total - newTerbayar);
      const newStatus = computePiutangStatus(targetBon.total, newTerbayar);

      await catatBayar(
        targetBon,
        jumlahBayar,
        input.catatan ?? `Bayar ${targetItems.length} item`,
        hitungKembalian(input, jumlahBayar)
      );

      const updated = await tx.piutang.update({
        where: { id: targetBon.id },
        data: { terbayar: newTerbayar, sisa: newSisa, status: newStatus },
      });
      return { mode: "PER_ITEM", totalDibayar: jumlahBayar, bon: updated, duplikat: false };
    }

    // Mode PER_NOTA
    const nominal = input.jumlah ?? targetBon.sisa;
    if (nominal > targetBon.sisa) {
      throw new AppError(
        `Pembayaran melebihi sisa piutang (sisa ${targetBon.sisa})`,
        422,
        "PAYMENT_EXCEEDS_REMAINING",
        { sisa: targetBon.sisa }
      );
    }
    const newTerbayar = targetBon.terbayar + nominal;
    const newSisa = Math.max(0, targetBon.total - newTerbayar);
    const newStatus = computePiutangStatus(targetBon.total, newTerbayar);

    await catatBayar(
      targetBon,
      nominal,
      input.catatan ?? "Pembayaran nota",
      hitungKembalian(input, nominal)
    );

    if (newStatus === StatusPiutang.LUNAS) {
      await tx.piutangItem.updateMany({
        where: { piutangId: targetBon.id },
        data: { lunas: true },
      });
    }

    const updated = await tx.piutang.update({
      where: { id: targetBon.id },
      data: { terbayar: newTerbayar, sisa: newSisa, status: newStatus },
    });

    return { mode: "PER_NOTA", totalDibayar: nominal, bon: updated, duplikat: false };
  });
}
/** Unggah atau ganti bukti pada satu pembayaran piutang yang sudah tercatat. */
export async function uploadBuktiPembayaranPiutang(
  pembayaranId: string,
  input: BuktiPembayaranInput,
  userId: string
) {
  const pembayaran = await prisma.pembayaranPiutang.findUnique({
    where: { id: pembayaranId },
    select: { id: true, piutangId: true, buktiUrl: true, nomorPembayaran: true },
  });
  if (!pembayaran) {
    throw new NotFoundError("Pembayaran piutang tidak ditemukan");
  }

  const { buffer, ext, mime } = validateImageUpload(
    input.filename,
    input.contentType,
    input.base64
  );
  const key = `piutang/${pembayaran.piutangId}/${pembayaran.id}-bukti.${ext}`;
  await uploadObject(key, buffer, mime);

  const updated = await prisma.pembayaranPiutang.update({
    where: { id: pembayaran.id },
    data: { buktiUrl: key },
    select: { id: true, buktiUrl: true },
  });

  await prisma.auditLog.create({
    data: {
      userId,
      aksi: pembayaran.buktiUrl ? "BUKTI_PEMBAYARAN_PIUTANG_DIGANTI" : "BUKTI_PEMBAYARAN_PIUTANG_DIUPLOAD",
      entitas: "PembayaranPiutang",
      entitasId: pembayaran.id,
      detail: {
        nomorPembayaran: pembayaran.nomorPembayaran,
        piutangId: pembayaran.piutangId,
        key,
      },
    },
  });

  return {
    id: updated.id,
    buktiUrl: await signBuktiUrl(updated.buktiUrl),
  };
}


/** Batalkan bon manual (bukan dari checkout) dan kembalikan stok item katalog. */
export async function batalKasbon(piutangId: string, userId: string, alasan?: string) {
  const existing = await prisma.piutang.findUnique({ where: { id: piutangId }, include: { items: true } });
  if (!existing) throw new NotFoundError("Bon tidak ditemukan");
  if (existing.status === StatusPiutang.DIBATALKAN) return existing;
  if (existing.transaksiId) {
    throw new AppError("Bon dari transaksi kasir dibatalkan lewat menu Riwayat transaksi.", 400, "BON_TERKAIT_TRANSAKSI");
  }
  if (existing.terbayar > 0) {
    throw new AppError("Bon yang sudah ada pembayaran tidak dapat dibatalkan.", 409, "BON_SUDAH_DIBAYAR");
  }
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.piutang.updateMany({
      where: { id: piutangId, status: { not: StatusPiutang.DIBATALKAN } },
      data: { status: StatusPiutang.DIBATALKAN, sisa: 0 },
    });
    if (claimed.count === 0) return existing;
    const itemsKatalog = existing.items
      .filter((i) => Boolean(i.produkId))
      .map((i) => ({
        produkId: i.produkId as string,
        namaProduk: i.namaItem,
        qty: i.qty,
        qtyDasar: i.qtyDasar || i.qty,
      }));
    if (itemsKatalog.length) {
      await kembalikanStok(tx, itemsKatalog, {
        referensiTipe: "Piutang",
        referensiId: existing.id,
        keterangan: `Pembatalan bon ${existing.kodeBon}${alasan ? `: ${alasan}` : ""}`,
      });
    }
    await catatAudit(tx, {
      userId,
      aksi: "BON_DIBATALKAN",
      entitas: "Piutang",
      entitasId: existing.id,
      detail: { kodeBon: existing.kodeBon, alasan: alasan ?? null },
    });
    return tx.piutang.findUniqueOrThrow({ where: { id: piutangId } });
  });
}
