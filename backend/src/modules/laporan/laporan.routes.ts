import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import { assertPermission, requireAnyPermission, requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { exportLaporanQuerySchema, laporanQuerySchema } from "./laporan.schema.js";
import {
  getLaporanOpsi,
  hitungLaporanPenjualan,
  hitungLaporanPersediaan,
  hitungLaporanPiutang,
} from "./laporan.service.js";
import {
  buatCsvKeuangan,
  buatCsvPenjualan,
  buatCsvPersediaan,
  buatCsvPiutang,
  buatHtmlKeuangan,
  buatHtmlPenjualan,
  buatHtmlPersediaan,
  buatHtmlPiutang,
} from "./laporan.export.js";

export async function laporanRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/opsi", { preHandler: [requireAnyPermission(
    PERMISSIONS.laporanPenjualanRead,
    PERMISSIONS.laporanKeuanganRead,
    PERMISSIONS.laporanPersediaanRead,
    PERMISSIONS.laporanPiutangRead
  )] }, async (_request, reply) => {
    const data = await getLaporanOpsi();
    return reply.send({ ok: true, data });
  });

  app.get("/penjualan", { preHandler: [requirePermissions(PERMISSIONS.laporanPenjualanRead)] }, async (request, reply) => {
    const query = laporanQuerySchema.parse(request.query);
    const data = await hitungLaporanPenjualan(query);
    return reply.send({ ok: true, data });
  });

  app.get("/keuangan", { preHandler: [requirePermissions(PERMISSIONS.laporanKeuanganRead)] }, async (request, reply) => {
    const query = laporanQuerySchema.parse(request.query);
    const data = await hitungLaporanPenjualan(query);
    return reply.send({
      ok: true,
      data: {
        periode: data.periode,
        ringkasan: data.ringkasan,
        transaksi: data.transaksi,
      },
    });
  });

  app.get("/persediaan", { preHandler: [requirePermissions(PERMISSIONS.laporanPersediaanRead)] }, async (request, reply) => {
    const query = laporanQuerySchema.parse(request.query);
    const data = await hitungLaporanPersediaan(query);
    return reply.send({ ok: true, data });
  });

  app.get("/piutang", { preHandler: [requirePermissions(PERMISSIONS.laporanPiutangRead)] }, async (request, reply) => {
    const query = laporanQuerySchema.parse(request.query);
    const data = await hitungLaporanPiutang(query);
    return reply.send({ ok: true, data });
  });

  app.get("/export", async (request, reply) => {
    const query = exportLaporanQuerySchema.parse(request.query);
    const { jenis, format, ...filter } = query;
    const izinJenis: Record<string, string> = {
      penjualan: PERMISSIONS.laporanPenjualanRead,
      keuangan: PERMISSIONS.laporanKeuanganRead,
      persediaan: PERMISSIONS.laporanPersediaanRead,
      piutang: PERMISSIONS.laporanPiutangRead,
    };
    assertPermission(request, izinJenis[jenis]);
    const filename = `laporan-${jenis}.${format === "csv" ? "csv" : "html"}`;
    let content = "";

    if (jenis === "penjualan") {
      const data = await hitungLaporanPenjualan(filter);
      content = format === "csv" ? buatCsvPenjualan(data) : buatHtmlPenjualan(data);
    } else if (jenis === "keuangan") {
      const data = await hitungLaporanPenjualan(filter);
      content = format === "csv" ? buatCsvKeuangan(data) : buatHtmlKeuangan(data);
    } else if (jenis === "persediaan") {
      const data = await hitungLaporanPersediaan(filter);
      content = format === "csv" ? buatCsvPersediaan(data) : buatHtmlPersediaan(data);
    } else {
      const data = await hitungLaporanPiutang(filter);
      content = format === "csv" ? buatCsvPiutang(data) : buatHtmlPiutang(data);
    }

    reply
      .header("Content-Disposition", `attachment; filename="${filename}"`)
      .type(format === "csv" ? "text/csv; charset=utf-8" : "text/html; charset=utf-8");
    return reply.send(format === "csv" ? `\uFEFF${content}` : content);
  });

  // Kompatibilitas endpoint lama: ringkasan penjualan hari ini.
  app.get("/harian", { preHandler: [requirePermissions(PERMISSIONS.laporanPenjualanRead)] }, async (request, reply) => {
    const query = laporanQuerySchema.parse(request.query);
    const data = await hitungLaporanPenjualan({
      ...query,
      preset: query.preset ?? "hari_ini",
    });
    return reply.send({
      ok: true,
      data: {
        totalOmzet: data.ringkasan.penjualanBersih,
        count: data.ringkasan.jumlahTransaksi,
        items: data.transaksi,
      },
    });
  });
}
