import { FastifyInstance } from "fastify";
import { MetodeBayar, StatusPiutang } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { emitProdukUpdated } from "../../shared/events.js";
import { validatePiutangLimit } from "../piutang/piutang.service.js";
import { getOrCreatePengaturanToko } from "../pengaturan/pengaturan.service.js";
import {
  aksiTransaksiSchema,
  exportQuerySchema,
  idParamSchema,
  listTransaksiQuerySchema,
} from "./transaksi.schema.js";
import { exportTransaksi } from "./transaksi.service.js";
import {
  ambilSesiKasirAktif,
  ambilSesiKasirRingkasan,
  tutupSesiKasir,
  listTransaksi,
  getTransaksiDetail,
  buatQrisUlang,
  cekStatusQris,
  batalTransaksi,
  refundTransaksi,
} from "./transaksi.service.js";
import { generateKodeBon } from "../../modules/piutang/piutang.service.js";
import { kurangiStok } from "./stok.js";

const createTransaksiSchema = z.object({
  pelangganId: z.string().optional(),
  metodeBayar: z.enum(["TUNAI", "QRIS", "KASBON"]),
  diskon: z.number().int().nonnegative().default(0),
  bayar: z.number().int().nonnegative().default(0),
  catatan: z.string().optional(),
  clientRef: z.string().optional(),
  qrisCepat: z.boolean().optional(),
  nominal: z.number().int().positive().optional(),
  items: z
    .array(
      z.object({
        produkId: z.string().min(1),
        qty: z.number().int().positive(),
        satuanJualId: z.string().min(1).optional(),
        satuan: z.string().trim().min(1).optional(),
        faktorKonversi: z.number().int().positive().optional(),
        qtyDasar: z.number().int().positive().optional(),
      })
    )
    .default([]),
});

export async function transaksiRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  // ---- List dengan filter & pagination server-side ----
  app.get("/", { preHandler: [requirePermissions(PERMISSIONS.transaksiRead)] }, async (request, reply) => {
    const query = listTransaksiQuerySchema.parse(request.query);
    const result = await listTransaksi(query);
    return reply.send({ ok: true, ...result });
  });

  // ---- Export (harus mendahului /:id) ----
  app.get("/export", { preHandler: [requirePermissions(PERMISSIONS.transaksiRead)] }, async (request, reply) => {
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
  app.get("/:id", { preHandler: [requirePermissions(PERMISSIONS.transaksiRead)] }, async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const data = await getTransaksiDetail(id);
    return reply.send({ ok: true, data });
  });

  // ---- QRIS dinamis: buat ulang, cek status ----
  app.post("/:id/qris/ulang", { preHandler: [requirePermissions(PERMISSIONS.qrisCreate)] }, async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const data = await buatQrisUlang(id, request.user.id);
    return reply.status(201).send({ ok: true, data });
  });

  app.post("/:id/qris/cek", { preHandler: [requirePermissions(PERMISSIONS.qrisCreate)] }, async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const data = await cekStatusQris(id);
    return reply.send({ ok: true, data });
  });

  // ---- Batal & refund (izin khusus) ----
  app.post(
    "/:id/batal",
    { preHandler: [requirePermissions(PERMISSIONS.transaksiCancel)] },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      const body = aksiTransaksiSchema.parse(request.body);
      const data = await batalTransaksi(id, request.user.id, body);
      return reply.send({ ok: true, data });
    }
  );

  app.post(
    "/:id/refund",
    { preHandler: [requirePermissions(PERMISSIONS.transaksiCancel)] },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      const body = aksiTransaksiSchema.parse(request.body);
      const data = await refundTransaksi(id, request.user.id, body);
      return reply.send({ ok: true, data });
    }
  );

  // ---- Sesi Kasir ----
  app.get("/sesi-kasir/aktif", { preHandler: [requirePermissions(PERMISSIONS.transaksiRead)] }, async (request, reply) => {
    const data = await ambilSesiKasirAktif();
    return reply.send({ ok: true, data });
  });

  app.get("/sesi-kasir/:id/ringkasan", { preHandler: [requirePermissions(PERMISSIONS.transaksiRead)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const data = await ambilSesiKasirRingkasan(id);
    return reply.send({ ok: true, data });
  });

  app.post("/sesi-kasir/:id/tutup", { preHandler: [requirePermissions(PERMISSIONS.kasirClose)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as { kasFisik: number; catatan?: string };
    const data = await tutupSesiKasir(id, body);
    return reply.send({ ok: true, data });
  });

  // ---- Create transaksi ----
  app.post("/", { preHandler: [requirePermissions(PERMISSIONS.transaksiCreate)] }, async (request, reply) => {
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

    const occurredAtHeader = request.headers["x-occurred-at"];
    const occurredAt =
      typeof occurredAtHeader === "string" &&
      !Number.isNaN(Date.parse(occurredAtHeader))
        ? new Date(occurredAtHeader)
        : undefined;

    const result = await prisma.$transaction(async (tx) => {
      const kodeBonKasbon = body.metodeBayar === "KASBON"
        ? await generateKodeBon(tx)
        : undefined;
      const produkIds = Array.from(new Set(body.items.map((i) => i.produkId)));
      const produkList = produkIds.length
        ? await tx.produk.findMany({
            where: { id: { in: produkIds }, aktif: true },
            include: {
              satuanJual: {
                where: { aktif: true },
                orderBy: [{ urutan: "asc" }, { createdAt: "asc" }],
              },
              induk: { select: { id: true, nama: true } },
            },
          })
        : [];
      const produkMap = new Map(produkList.map((p) => [p.id, p]));

      let subtotal = 0;
      const preparedItems = body.items.map((item) => {
        const produk = produkMap.get(item.produkId);
        if (!produk) {
          throw new AppError(
            `Produk ${item.produkId} sudah dihapus atau tidak aktif`,
            422,
            "PRODUK_TIDAK_TERSEDIA"
          );
        }

        let satuan = null;
        if (item.satuanJualId) {
          satuan = produk.satuanJual.find((s) => s.id === item.satuanJualId) ?? null;
          if (!satuan) {
            throw new AppError(
              `Satuan tidak tersedia untuk produk ${produk.nama}`,
              422,
              "SATUAN_TIDAK_TERSEDIA"
            );
          }
        } else if (item.satuan) {
          const dicari = item.satuan.trim().toLowerCase();
          satuan = produk.satuanJual.find((s) => s.nama.toLowerCase() === dicari) ?? null;
          if (!satuan) {
            throw new AppError(
              `Satuan tidak tersedia untuk produk ${produk.nama}`,
              422,
              "SATUAN_TIDAK_TERSEDIA"
            );
          }
        } else {
          satuan =
            produk.satuanJual.find((s) => s.isDasar) ??
            produk.satuanJual[0] ??
            null;
        }

        const faktorKonversi = item.faktorKonversi ?? satuan?.faktorKonversi ?? 1;
        const hargaSatuan = satuan?.hargaJual ?? produk.hargaJual;
        const namaSatuan = item.satuan?.trim() || satuan?.nama || produk.satuan;
        const qtyDasar = item.qty * faktorKonversi;

        const namaProduk = produk.induk
          ? produk.nama.toLowerCase().startsWith(produk.induk.nama.toLowerCase())
            ? produk.nama
            : `${produk.induk.nama} ${produk.nama}`
          : produk.nama;

        const lineSubtotal = hargaSatuan * item.qty;
        subtotal += lineSubtotal;
        return {
          produkId: produk.id,
          produkIndukId: produk.induk?.id ?? null,
          namaProduk,
          qty: item.qty,
          harga: hargaSatuan,
          subtotal: lineSubtotal,
          hargaBeli: produk.hargaBeli,
          satuanJualId: satuan?.id ?? null,
          satuan: namaSatuan,
          jumlahJual: item.qty,
          faktorKonversi,
          hargaSatuan,
          qtyDasar,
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
          occurredAt,
          items: { create: preparedItems },
        },
        include: { items: true },
      });

      let peringatanStok: { produkId: string; nama: string; stokSesudah: number }[] = [];
      if (!isQris) {
        peringatanStok = await kurangiStok(tx, preparedItems, {
          referensiId: transaksi.id,
          keterangan: `Penjualan ${transaksi.kode}`,
          createdAt: now,
        });
      }

      if (body.metodeBayar === "KASBON") {
        const pelanggan = await tx.pelanggan.findUnique({
          where: { id: body.pelangganId },
          include: { piutang: { where: { status: { not: "LUNAS" } } } },
        });
        if (!pelanggan) {
          throw new AppError("Pelanggan untuk kasbon tidak ditemukan", 404, "PELANGGAN_TIDAK_DITEMUKAN");
        }
        const sisaAktif = pelanggan.piutang.reduce((acc, p) => acc + p.sisa, 0);
        validatePiutangLimit(sisaAktif, total, pelanggan.limitPiutang);
        const kodeBon = kodeBonKasbon!;
        await tx.piutang.create({
          data: {
            kodeBon,
            pelangganId: pelanggan.id,
            transaksiId: transaksi.id,
            total,
            terbayar: 0,
            sisa: total,
            status: StatusPiutang.BELUM_LUNAS,
            dibuatOlehId: request.user.id,
            items: {
              create: preparedItems.map((item) => ({
                produkId: item.produkId,
                namaItem: item.namaProduk,
                qty: item.qty,
                harga: item.harga,
                subtotal: item.subtotal,
                satuanJualId: item.satuanJualId,
                satuan: item.satuan ?? "pcs",
                faktorKonversi: item.faktorKonversi,
                qtyDasar: item.qtyDasar,
              })),
            },
          },
        });
      }

      let payment = null;
      if (isQris) {
        const reference = qrisCepat
          ? `QRISD-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
          : `QRIS-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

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

      return { ...transaksi, payment, peringatanStok };
    }, { maxWait: 10_000, timeout: 25_000 });

    emitProdukUpdated();
    return reply.status(201).send({ ok: true, data: result });
  });
}
