import { FastifyInstance } from "fastify";
import { MetodeBayar, StatusPiutang } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { validatePiutangLimit } from "../piutang/piutang.service.js";

const createTransaksiSchema = z.object({
  pelangganId: z.string().optional(),
  metodeBayar: z.enum(["TUNAI", "QRIS", "KASBON"]),
  diskon: z.number().int().nonnegative().default(0),
  bayar: z.number().int().nonnegative().default(0),
  catatan: z.string().optional(),
  clientRef: z.string().optional(),
  items: z
    .array(
      z.object({
        produkId: z.string().min(1),
        qty: z.number().int().positive(),
      })
    )
    .min(1, "Keranjang tidak boleh kosong"),
});

export async function transaksiRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", async (_request, reply) => {
    const list = await prisma.transaksi.findMany({
      take: 50,
      orderBy: { createdAt: "desc" },
      include: {
        pelanggan: { select: { id: true, nama: true } },
        items: true,
      },
    });
    return reply.send({ ok: true, data: list });
  });

  app.post("/", async (request, reply) => {
    const body = createTransaksiSchema.parse(request.body);

    if (body.clientRef) {
      const existing = await prisma.transaksi.findUnique({
        where: { clientRef: body.clientRef },
        include: { items: true },
      });
      if (existing) {
        return reply.send({ ok: true, data: existing, deduplicated: true });
      }
    }

    if (body.metodeBayar === "KASBON" && !body.pelangganId) {
      throw new AppError("Transaksi kasbon wajib memilih pelanggan", 400, "PELANGGAN_REQUIRED");
    }

    const result = await prisma.$transaction(async (tx) => {
      const produkIds = body.items.map((i) => i.produkId);
      const produkList = await tx.produk.findMany({
        where: { id: { in: produkIds }, aktif: true },
      });
      const produkMap = new Map(produkList.map((p) => [p.id, p]));

      let subtotal = 0;
      const preparedItems = body.items.map((item) => {
        const produk = produkMap.get(item.produkId);
        if (!produk) {
          throw new NotFoundError(`Produk ${item.produkId} tidak ditemukan`);
        }
        if (produk.stok < item.qty) {
          throw new AppError(`Stok ${produk.nama} tidak mencukupi`, 422, "OUT_OF_STOCK");
        }
        const lineSubtotal = produk.hargaJual * item.qty;
        subtotal += lineSubtotal;
        return {
          produkId: produk.id,
          namaProduk: produk.nama,
          qty: item.qty,
          harga: produk.hargaJual,
          subtotal: lineSubtotal,
        };
      });

      const total = Math.max(0, subtotal - body.diskon);
      const kembalian =
        body.metodeBayar === "TUNAI" ? Math.max(0, body.bayar - total) : 0;

      if (body.metodeBayar === "TUNAI" && body.bayar < total) {
        throw new AppError("Nominal bayar tunai kurang dari total", 400, "INSUFFICIENT_PAYMENT");
      }

      for (const item of preparedItems) {
        await tx.produk.update({
          where: { id: item.produkId },
          data: { stok: { decrement: item.qty } },
        });
      }

      const kode = `TRX-${Date.now()}`;
      const transaksi = await tx.transaksi.create({
        data: {
          kode,
          userId: request.user.id,
          pelangganId: body.pelangganId,
          metodeBayar: body.metodeBayar as MetodeBayar,
          subtotal,
          diskon: body.diskon,
          total,
          bayar: body.metodeBayar === "KASBON" ? 0 : body.bayar || total,
          kembalian,
          catatan: body.catatan,
          clientRef: body.clientRef,
          items: { create: preparedItems },
        },
        include: { items: true },
      });

      if (body.metodeBayar === "KASBON" && body.pelangganId) {
        const pelanggan = await tx.pelanggan.findUnique({
          where: { id: body.pelangganId },
          include: { piutang: { where: { status: { not: "LUNAS" } } } },
        });
        if (!pelanggan) throw new NotFoundError("Pelanggan tidak ditemukan");
        const sisaAktif = pelanggan.piutang.reduce((acc, b) => acc + b.sisa, 0);
        validatePiutangLimit(sisaAktif, total, pelanggan.limitPiutang);

        await tx.piutang.create({
          data: {
            kodeBon: `BON-${Date.now()}`,
            pelangganId: pelanggan.id,
            transaksiId: transaksi.id,
            total,
            terbayar: 0,
            sisa: total,
            status: StatusPiutang.BELUM_LUNAS,
            items: {
              create: preparedItems.map((pi) => ({
                produkId: pi.produkId,
                namaItem: pi.namaProduk,
                qty: pi.qty,
                harga: pi.harga,
                subtotal: pi.subtotal,
              })),
            },
          },
        });
      }

      return transaksi;
    });

    return reply.status(201).send({ ok: true, data: result });
  });
}
