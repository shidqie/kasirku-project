import { FastifyInstance } from "fastify";
import { MetodeBayar, StatusPiutang } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { validatePiutangLimit } from "../piutang/piutang.service.js";
import { getOrCreatePengaturanToko } from "../pengaturan/pengaturan.routes.js";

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
        payments: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            paymentReference: true,
            status: true,
            qrisType: true,
            proofUploadedAt: true,
            verifiedAt: true,
          },
        },
      },
    });
    return reply.send({ ok: true, data: list });
  });

  app.post("/", async (request, reply) => {
    const body = createTransaksiSchema.parse(request.body);

    if (body.clientRef) {
      const existing = await prisma.transaksi.findUnique({
        where: { clientRef: body.clientRef },
        include: { items: true, payments: true },
      });
      if (existing) {
        return reply.send({ ok: true, data: existing, deduplicated: true });
      }
    }

    if (body.metodeBayar === "KASBON" && !body.pelangganId) {
      throw new AppError("Transaksi kasbon wajib memilih pelanggan", 400, "PELANGGAN_REQUIRED");
    }

    const cfg = await getOrCreatePengaturanToko();
    if (body.metodeBayar === "QRIS" && (!cfg.qrisEnabled || !cfg.qrisImageKey)) {
      throw new AppError(
        "QRIS belum diaktifkan atau belum diatur di Pengaturan Pembayaran.",
        400,
        "QRIS_NOT_CONFIGURED"
      );
    }
    if (body.metodeBayar === "TUNAI" && !cfg.cashEnabled) {
      throw new AppError("Pembayaran tunai sedang dinonaktifkan.", 400, "CASH_DISABLED");
    }
    if (body.metodeBayar === "KASBON" && !cfg.kasbonEnabled) {
      throw new AppError("Pembayaran piutang/kasbon sedang dinonaktifkan.", 400, "KASBON_DISABLED");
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
      const isQris = body.metodeBayar === "QRIS";
      const kembalian =
        body.metodeBayar === "TUNAI" ? Math.max(0, body.bayar - total) : 0;

      if (body.metodeBayar === "TUNAI" && body.bayar < total) {
        throw new AppError("Nominal bayar tunai kurang dari total", 400, "INSUFFICIENT_PAYMENT");
      }

      // Untuk QRIS manual, stok baru dikurangi setelah kasir memverifikasi pembayaran (SUCCESS)
      if (!isQris) {
        for (const item of preparedItems) {
          await tx.produk.update({
            where: { id: item.produkId },
            data: { stok: { decrement: item.qty } },
          });
        }
      }

      const kode = `TRX-${Date.now()}`;
      const now = new Date();
      const transaksi = await tx.transaksi.create({
        data: {
          kode,
          userId: request.user.id,
          pelangganId: body.pelangganId,
          metodeBayar: body.metodeBayar as MetodeBayar,
          paymentStatus: isQris ? "PENDING" : "PAID",
          paidAt: isQris ? null : now,
          subtotal,
          diskon: body.diskon,
          total,
          bayar: body.metodeBayar === "KASBON" || isQris ? 0 : body.bayar || total,
          kembalian,
          catatan: body.catatan,
          clientRef: body.clientRef,
          items: { create: preparedItems },
        },
        include: { items: true },
      });

      let payment = null;
      if (isQris) {
        const paymentReference = `QRIS-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 6)
          .toUpperCase()}`;

        payment = await tx.payment.create({
          data: {
            paymentReference,
            transactionId: transaksi.id,
            amount: transaksi.total,
            method: "QRIS",
            qrisType: "STATIC",
            status: "PENDING",
          },
        });

        await tx.auditLog.create({
          data: {
            userId: request.user.id,
            aksi: "QRIS_PAYMENT_CREATED",
            entitas: "Payment",
            entitasId: payment.id,
            detail: {
              paymentId: payment.id,
              transactionId: transaksi.id,
              amount: payment.amount,
            },
          },
        });
      }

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

      return { ...transaksi, payment };
    });

    return reply.status(201).send({ ok: true, data: result });
  });
}
