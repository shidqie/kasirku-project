import { FastifyInstance } from "fastify";
import { MetodeBayar, StatusPiutang } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { validatePiutangLimit } from "../piutang/piutang.service.js";
import { getOrCreatePengaturanToko } from "../pengaturan/pengaturan.service.js";
import {
  aksiTransaksiSchema,
  exportQuerySchema,
  idParamSchema,
  listTransaksiQuerySchema,
} from "./transaksi.schema.js";
import {
  batalTransaksi,
  buatQrisUlang,
  cekStatusQris,
  exportTransaksi,
  getTransaksiDetail,
  listTransaksi,
  refundTransaksi,
} from "./transaksi.service.js";
import { generateKodeBon } from "../../modules/piutang/piutang.service.js";

const createTransaksiSchema = z.object({
  pelangganId: z.string().optional(),
  metodeBayar: z.enum(["TUNAI", "QRIS", "KASBON"]),
  diskon: z.number().int().nonnegative().default(0),
  bayar: z.number().int().nonnegative().default(0),
  catatan: z.string().optional(),
  clientRef: z.string().optional(),
  /** QRIS cepat tanpa keranjang: nominal langsung + transaksi dengan items kosong. */
  qrisCepat: z.boolean().optional(),
  nominal: z.number().int().positive().optional(),
  items: z
    .array(
      z.object({
        produkId: z.string().min(1),
        qty: z.number().int().positive(),
      })
    )
    .default([]),
});

export async function transaksiRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  // ---- List dengan filter & pagination server-side ----
  app.get("/", async (request, reply) => {
    const query = listTransaksiQuerySchema.parse(request.query);
    const result = await listTransaksi(query);
    return reply.send({ ok: true, ...result });
  });

  // ---- Export (harus mendahului /:id) ----
  app.get("/export", async (request, reply) => {
    const { format } = exportQuerySchema.parse(request.query);
    const query = listTransaksiQuerySchema.parse(request.query);
    const result = await exportTransaksi(query, format);

    if (result.kind === "csv") {
      reply
        .header("Content-Type", "text/csv; charset=utf-8")
        .header("Content-Disposition", 'attachment; filename="transaksi.csv"');
      return reply.send(result.content);
    }

    reply
      .header("Content-Type", "text/html; charset=utf-8")
      .header("Content-Disposition", 'attachment; filename="transaksi.html"');
    return reply.send(result.content);
  });

  // ---- Detail + items + percobaan pembayaran ----
  app.get("/:id", async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const data = await getTransaksiDetail(id);
    return reply.send({ ok: true, data });
  });

  // ---- QRIS dinamis: buat ulang, cek status ----
  app.post("/:id/qris/ulang", async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const data = await buatQrisUlang(id, request.user.id);
    return reply.status(201).send({ ok: true, data });
  });

  app.post("/:id/qris/cek", async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const data = await cekStatusQris(id);
    return reply.send({ ok: true, data });
  });

  // ---- Batal & refund (izin khusus) ----
  app.post(
    "/:id/batal",
    { preHandler: [authorize(["transaksi:refund"])] },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      const body = aksiTransaksiSchema.parse(request.body);
      const data = await batalTransaksi(id, request.user.id, body);
      return reply.send({ ok: true, data });
    }
  );

  app.post(
    "/:id/refund",
    { preHandler: [authorize(["transaksi:refund"])] },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      const body = aksiTransaksiSchema.parse(request.body);
      const data = await refundTransaksi(id, request.user.id, body);
      return reply.send({ ok: true, data });
    }
  );

  // ---- Create transaksi ----
  app.post("/", async (request, reply) => {
    const body = createTransaksiSchema.parse(request.body);
    const qrisCepat = Boolean(body.qrisCepat);

    if (!qrisCepat && body.items.length === 0) {
      throw new AppError("Keranjang tidak boleh kosong", 400, "EMPTY_CART");
    }
    if (qrisCepat && (!body.nominal || body.nominal <= 0)) {
      throw new AppError("Nominal QRIS cepat wajib diisi", 400, "NOMINAL_REQUIRED");
    }
    if (qrisCepat && body.metodeBayar !== "QRIS") {
      throw new AppError("QRIS cepat hanya untuk metode QRIS", 400, "INVALID_METHOD");
    }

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
      const produkList = produkIds.length
        ? await tx.produk.findMany({ where: { id: { in: produkIds }, aktif: true } })
        : [];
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

      const total = qrisCepat
        ? (body.nominal as number)
        : Math.max(0, subtotal - body.diskon);
      const isQris = body.metodeBayar === "QRIS";
      const kembalian =
        body.metodeBayar === "TUNAI" ? Math.max(0, body.bayar - total) : 0;

      if (body.metodeBayar === "TUNAI" && body.bayar < total) {
        throw new AppError("Nominal bayar tunai kurang dari total", 400, "INSUFFICIENT_PAYMENT");
      }

      // QRIS: stok baru dikurangi setelah pembayaran terkonfirmasi.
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
          diskon: qrisCepat ? 0 : body.diskon,
          total,
          bayar: body.metodeBayar === "KASBON" || isQris ? 0 : body.bayar || total,
          kembalian,
          catatan: qrisCepat ? body.catatan ?? "Pembayaran QRIS cepat" : body.catatan,
          clientRef: body.clientRef,
          items: { create: preparedItems },
        },
        include: { items: true },
      });

      let payment = null;
      if (isQris) {
        const reference = qrisCepat
          ? `QRISD-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
          : `QRIS-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

        // Semua QRIS checkout memakai alur dinamis: referensi unik sebagai
        // kunci idempotensi hasil provider. Verifikasi manual (unggah bukti)
        // tetap berjalan berdampingan saat provider belum terpasang.
        payment = await tx.payment.create({
          data: {
            paymentReference: reference,
            referensiProvider: reference,
            transactionId: transaksi.id,
            amount: transaksi.total,
            method: "QRIS",
            qrisType: "STATIC",
            jenis: "DINAMIS",
            status: "PENDING",
            kedaluwarsaPada: new Date(Date.now() + 15 * 60_000),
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

      return { ...transaksi, payment };
    });

    return reply.status(201).send({ ok: true, data: result });
  });
}
