import { Prisma } from "@prisma/client";
import { prisma } from "../../shared/db.js";
import { AppError } from "../../shared/errors.js";
import type { LaporanQuery } from "./laporan.schema.js";

/* -------------------------------------------------------------------------- */
/* Periode & zona waktu toko (WIB / UTC+7)                                     */
/* -------------------------------------------------------------------------- */

const WIB_OFFSET = 7 * 60 * 60 * 1000;

function tanggalWib(date: Date): string {
  return new Date(date.getTime() + WIB_OFFSET).toISOString().slice(0, 10);
}

function geserTanggal(tanggal: string, hari: number): string {
  const [y, m, d] = tanggal.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + hari));
  return next.toISOString().slice(0, 10);
}

function awalHariWib(tanggal: string): Date {
  return new Date(`${tanggal}T00:00:00+07:00`);
}

function akhirHariWib(tanggal: string): Date {
  return new Date(`${tanggal}T23:59:59.999+07:00`);
}

export interface PeriodeLaporan {
  preset: string;
  dari: string;
  sampai: string;
  start: Date;
  end: Date;
}

export function resolvePeriode(query: LaporanQuery): PeriodeLaporan {
  const hariIni = tanggalWib(new Date());
  let preset = query.preset;

  if (!preset) {
    preset = query.dari || query.sampai ? "manual" : "bulan_ini";
  }

  let dari = query.dari;
  let sampai = query.sampai;

  switch (preset) {
    case "hari_ini":
      dari = hariIni;
      sampai = hariIni;
      break;
    case "kemarin": {
      const kemarin = geserTanggal(hariIni, -1);
      dari = kemarin;
      sampai = kemarin;
      break;
    }
    case "7_hari":
      dari = geserTanggal(hariIni, -6);
      sampai = hariIni;
      break;
    case "bulan_ini": {
      const [y, m] = hariIni.split("-").map(Number);
      dari = `${y}-${String(m).padStart(2, "0")}-01`;
      const akhirBulan = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
      sampai = akhirBulan;
      break;
    }
    case "tahun_ini":
      dari = `${hariIni.slice(0, 4)}-01-01`;
      sampai = `${hariIni.slice(0, 4)}-12-31`;
      break;
    case "semua":
      dari = dari ?? "2000-01-01";
      sampai = sampai ?? hariIni;
      break;
    case "manual":
    default:
      dari = dari ?? hariIni;
      sampai = sampai ?? dari;
      break;
  }

  if (!dari || !sampai) {
    throw new AppError("Rentang tanggal laporan tidak valid.", 400, "TANGGAL_TIDAK_VALID");
  }
  if (dari > sampai) {
    throw new AppError("Tanggal awal tidak boleh melebihi tanggal akhir.", 400, "TANGGAL_TIDAK_VALID");
  }

  return {
    preset,
    dari,
    sampai,
    start: awalHariWib(dari),
    end: akhirHariWib(sampai),
  };
}

/* -------------------------------------------------------------------------- */
/* Query transaksi & agregasi                                                 */
/* -------------------------------------------------------------------------- */

const STATUS_TRANSAKSI = {
  BERHASIL: "PAID",
  PENDING: "PENDING",
  DIBATALKAN: "CANCELLED",
  REFUND: "REFUND",
} as const;

const transaksiInclude = {
  user: { select: { id: true, nama: true } },
  pelanggan: { select: { id: true, nama: true } },
  items: {
    include: {
      produk: { select: { id: true, nama: true, kategori: true } },
    },
  },
} satisfies Prisma.TransaksiInclude;

type TransaksiLengkap = Prisma.TransaksiGetPayload<{ include: typeof transaksiInclude }>;
type ItemLengkap = TransaksiLengkap["items"][number];

function whereTransaksi(query: LaporanQuery, periode: PeriodeLaporan): Prisma.TransaksiWhereInput {
  const where: Prisma.TransaksiWhereInput = {
    createdAt: { gte: periode.start, lte: periode.end },
  };
  if (query.kasirId) where.userId = query.kasirId;
  if (query.metode !== "ALL") where.metodeBayar = query.metode;
  if (query.status !== "ALL") where.paymentStatus = STATUS_TRANSAKSI[query.status];

  const and: Prisma.TransaksiWhereInput[] = [];
  if (query.produkId) and.push({ items: { some: { produkId: query.produkId } } });
  if (query.kategori) {
    and.push({ items: { some: { produk: { kategori: query.kategori } } } });
  }
  if (and.length > 0) where.AND = and;
  return where;
}

function itemCocokFilter(item: ItemLengkap, query: LaporanQuery): boolean {
  if (query.produkId && item.produkId !== query.produkId) return false;
  if (query.kategori && item.produk?.kategori !== query.kategori) return false;
  return true;
}

function scopeTransaksi(trx: TransaksiLengkap, query: LaporanQuery) {
  const scopeAktif = Boolean(query.produkId || query.kategori);
  const items = scopeAktif ? trx.items.filter((item) => itemCocokFilter(item, query)) : trx.items;
  if (!scopeAktif) {
    return { items, subtotal: trx.subtotal, diskon: trx.diskon, total: trx.total };
  }
  const subtotal = items.reduce((acc, item) => acc + item.subtotal, 0);
  const rasio = trx.subtotal > 0 ? subtotal / trx.subtotal : 0;
  const diskon = Math.round(trx.diskon * rasio);
  return { items, subtotal, diskon, total: Math.max(0, subtotal - diskon) };
}

function stokDasarItem(item: Pick<ItemLengkap, "qty" | "qtyDasar">) {
  return item.qtyDasar ?? item.qty;
}

function hitungHpp(items: readonly ItemLengkap[]) {
  let total = 0;
  let tersedia = true;
  for (const item of items) {
    if (item.hargaBeli === null || item.hargaBeli === undefined) {
      tersedia = false;
      continue;
    }
    total += item.hargaBeli * stokDasarItem(item);
  }
  return { total, tersedia };
}

function kunciMinggu(tanggal: string): string {
  const [y, m, d] = tanggal.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const day = date.getUTCDay();
  const selisih = day === 0 ? -6 : 1 - day;
  return new Date(date.getTime() + selisih * 86_400_000).toISOString().slice(0, 10);
}

const SEMUA_METODE = ["TUNAI", "QRIS", "KASBON", "TRANSFER"] as const;

function barisMetode() {
  return SEMUA_METODE.map((metode) => ({
    metode,
    jumlahTransaksi: 0,
    penjualan: 0,
    retur: 0,
    uangDiterima: 0,
    penerimaanPiutang: 0,
    totalPenerimaanUang: 0,
  }));
}

interface BarisMetode {
  metode: string;
  jumlahTransaksi: number;
  penjualan: number;
  retur: number;
  uangDiterima: number;
  penerimaanPiutang: number;
  totalPenerimaanUang: number;
}

function tambahSeries(
  map: Map<string, { kunci: string; penjualan: number; jumlahTransaksi: number; penerimaanUang: number }>,
  kunci: string,
  penjualan: number,
  transaksi = 0,
  penerimaanUang = 0
) {
  const row = map.get(kunci) ?? { kunci, penjualan: 0, jumlahTransaksi: 0, penerimaanUang: 0 };
  row.penjualan += penjualan;
  row.jumlahTransaksi += transaksi;
  row.penerimaanUang += penerimaanUang;
  map.set(kunci, row);
}

function seriesKeArray(
  map: Map<string, { kunci: string; penjualan: number; jumlahTransaksi: number; penerimaanUang: number }>
) {
  return Array.from(map.values()).sort((a, b) => a.kunci.localeCompare(b.kunci));
}

export async function hitungLaporanPenjualan(query: LaporanQuery) {
  const periode = resolvePeriode(query);
  const where = whereTransaksi(query, periode);

  const bayarWhere: Prisma.PembayaranPiutangWhereInput = {
    dibayarPada: { gte: periode.start, lte: periode.end },
  };
  if (query.metode !== "ALL") bayarWhere.metode = query.metode;
  if (query.kasirId) bayarWhere.diterimaOlehId = query.kasirId;
  if (query.produkId || query.kategori) {
    bayarWhere.piutang = {
      items: {
        some: {
          ...(query.produkId ? { produkId: query.produkId } : {}),
          ...(query.kategori ? { produk: { kategori: query.kategori } } : {}),
        },
      },
    };
  }

  const mutasiWhere: Prisma.MutasiKasWhereInput = {
    createdAt: { gte: periode.start, lte: periode.end },
    jumlah: { lt: 0 },
  };
  if (query.kasirId) mutasiWhere.userId = query.kasirId;
  if (query.metode !== "ALL") mutasiWhere.metode = query.metode;
  const mutasiTidakRelevan = Boolean(query.produkId || query.kategori);

  const [transaksi, pembayaranPiutang, mutasiKas] = await Promise.all([
    prisma.transaksi.findMany({
      where,
      include: transaksiInclude,
      orderBy: { createdAt: "desc" },
    }),
    prisma.pembayaranPiutang.findMany({ where: bayarWhere }),
    mutasiTidakRelevan
      ? Promise.resolve([])
      : prisma.mutasiKas.findMany({ where: mutasiWhere }),
  ]);

  // Refund dicatat lewat audit log agar tanggal retur mengikuti saat refund,
  // bukan tanggal transaksi asal. Transaksi REFUND tetap dihitung sebagai
  // penjualan yang pernah selesai supaya retur tidak mengurangi dua kali.
  const refundIdsDiPeriode = transaksi
    .filter((t) => t.paymentStatus === "REFUND")
    .map((t) => t.id);
  const refundLogs = await prisma.auditLog.findMany({
    where: {
      aksi: "TRANSAKSI_REFUND",
      entitas: "Transaksi",
      entitasId: { not: null },
      OR: [
        { createdAt: { gte: periode.start, lte: periode.end } },
        ...(refundIdsDiPeriode.length > 0
          ? [{ entitasId: { in: refundIdsDiPeriode } }]
          : []),
      ],
    },
    orderBy: { createdAt: "asc" },
  });

  const logsPerTrx = new Map<string, typeof refundLogs>();
  for (const log of refundLogs) {
    if (!log.entitasId) continue;
    const list = logsPerTrx.get(log.entitasId) ?? [];
    list.push(log);
    logsPerTrx.set(log.entitasId, list);
  }

  const transaksiMap = new Map(transaksi.map((t) => [t.id, t]));
  const idRefundDiLuar = new Set<string>();
  for (const log of refundLogs) {
    if (
      log.entitasId &&
      !transaksiMap.has(log.entitasId) &&
      log.createdAt >= periode.start &&
      log.createdAt <= periode.end
    ) {
      idRefundDiLuar.add(log.entitasId);
    }
  }
  if (idRefundDiLuar.size > 0) {
    const extra = await prisma.transaksi.findMany({
      where: { id: { in: Array.from(idRefundDiLuar) } },
      include: transaksiInclude,
    });
    for (const trx of extra) transaksiMap.set(trx.id, trx);
  }

  const cocokFilterRetur = (trx: TransaksiLengkap) => {
    if (query.status !== "ALL" && query.status !== "REFUND") return false;
    if (query.metode !== "ALL" && trx.metodeBayar !== query.metode) return false;
    if (query.kasirId && trx.userId !== query.kasirId) return false;
    if (query.produkId || query.kategori) {
      const scope = scopeTransaksi(trx, query);
      if (scope.items.length === 0) return false;
    }
    return true;
  };

  const returEvents: Array<{ trx: TransaksiLengkap; tanggal: Date }> = [];
  for (const [trxId, logs] of logsPerTrx.entries()) {
    const log = logs[0];
    const trx = transaksiMap.get(trxId);
    if (!trx) continue;
    const dalamPeriode =
      log.createdAt >= periode.start && log.createdAt <= periode.end;
    if (!dalamPeriode || !cocokFilterRetur(trx)) continue;
    returEvents.push({ trx, tanggal: log.createdAt });
  }
  // Kompatibilitas data lama: transaksi REFUND tanpa audit log sama sekali.
  for (const trx of transaksi) {
    if (trx.paymentStatus !== "REFUND") continue;
    if (logsPerTrx.has(trx.id)) continue;
    const tanggalRetur = trx.occurredAt ?? trx.createdAt;
    if (tanggalRetur < periode.start || tanggalRetur > periode.end) continue;
    if (!cocokFilterRetur(trx)) continue;
    returEvents.push({ trx, tanggal: tanggalRetur });
  }

  const penjualanTrx = transaksi.filter(
    (t) => t.paymentStatus === "PAID" || t.paymentStatus === "REFUND"
  );
  const statusBerhasil = transaksi.filter((t) => t.paymentStatus === "PAID").length;

  let totalPenjualan = 0;
  let diskon = 0;
  let hppPenjualan = 0;
  let hppTersedia = true;
  let penjualanKredit = 0;
  let penjualanLunas = 0;

  const metodeMap = new Map<string, BarisMetode>(
    barisMetode().map((row) => [row.metode, row])
  );
  const harian = new Map<string, { kunci: string; penjualan: number; jumlahTransaksi: number; penerimaanUang: number }>();
  const mingguan = new Map<string, { kunci: string; penjualan: number; jumlahTransaksi: number; penerimaanUang: number }>();
  const bulanan = new Map<string, { kunci: string; penjualan: number; jumlahTransaksi: number; penerimaanUang: number }>();
  const tahunan = new Map<string, { kunci: string; penjualan: number; jumlahTransaksi: number; penerimaanUang: number }>();

  const produkMap = new Map<
    string,
    {
      produkId: string;
      namaProduk: string;
      namaSatuan: string;
      kategori: string;
      jumlahTerjual: number;
      stokKeluar: number;
      totalPenjualan: number;
      hpp: number;
      hppTersedia: boolean;
    }
  >();

  const ambilBarisMetode = (metode: string) => {
    const baris = metodeMap.get(metode) ?? {
      metode,
      jumlahTransaksi: 0,
      penjualan: 0,
      retur: 0,
      uangDiterima: 0,
      penerimaanPiutang: 0,
      totalPenerimaanUang: 0,
    };
    metodeMap.set(metode, baris);
    return baris;
  };

  for (const trx of penjualanTrx) {
    const scope = scopeTransaksi(trx, query);
    totalPenjualan += scope.subtotal;
    diskon += scope.diskon;
    const hppTrx = hitungHpp(scope.items);
    if (!hppTrx.tersedia) hppTersedia = false;
    hppPenjualan += hppTrx.total;

    if (trx.metodeBayar === "KASBON") penjualanKredit += scope.total;
    else penjualanLunas += scope.total;

    const baris = ambilBarisMetode(trx.metodeBayar);
    baris.jumlahTransaksi += 1;
    baris.penjualan += scope.total;
    const uangMasukPenjualan = trx.metodeBayar === "KASBON" ? 0 : scope.total;
    baris.uangDiterima += uangMasukPenjualan;

    const tanggal = tanggalWib(trx.createdAt);
    tambahSeries(harian, tanggal, scope.total, 1, uangMasukPenjualan);
    tambahSeries(mingguan, kunciMinggu(tanggal), scope.total, 1, uangMasukPenjualan);
    tambahSeries(bulanan, tanggal.slice(0, 7), scope.total, 1, uangMasukPenjualan);
    tambahSeries(tahunan, tanggal.slice(0, 4), scope.total, 1, uangMasukPenjualan);

    if (trx.paymentStatus !== "PAID") continue;
    for (const item of scope.items) {
      if (!item.produkId || !item.produk) continue;
      const key = `${item.produkId}::${item.satuan ?? ""}`;
      const row = produkMap.get(key) ?? {
        produkId: item.produkId,
        namaProduk: item.namaProduk,
        namaSatuan: item.satuan ?? "-",
        kategori: item.produk.kategori,
        jumlahTerjual: 0,
        stokKeluar: 0,
        totalPenjualan: 0,
        hpp: 0,
        hppTersedia: true,
      };
      row.jumlahTerjual += item.qty;
      row.stokKeluar += stokDasarItem(item);
      row.totalPenjualan += item.subtotal;
      if (item.hargaBeli === null || item.hargaBeli === undefined) {
        row.hppTersedia = false;
      } else {
        row.hpp += item.hargaBeli * stokDasarItem(item);
      }
      produkMap.set(key, row);
    }
  }

  let retur = 0;
  let returKas = 0;
  let hppRetur = 0;
  for (const { trx, tanggal: tanggalRetur } of returEvents) {
    const scope = scopeTransaksi(trx, query);
    retur += scope.total;
    const hppTrx = hitungHpp(scope.items);
    if (!hppTrx.tersedia) hppTersedia = false;
    hppRetur += hppTrx.total;

    const uangRetur = trx.metodeBayar === "KASBON" ? 0 : scope.total;
    returKas += uangRetur;

    const baris = ambilBarisMetode(trx.metodeBayar);
    baris.retur += scope.total;
    baris.uangDiterima -= uangRetur;

    const tanggal = tanggalWib(tanggalRetur);
    tambahSeries(harian, tanggal, 0, 0, -uangRetur);
    tambahSeries(mingguan, kunciMinggu(tanggal), 0, 0, -uangRetur);
    tambahSeries(bulanan, tanggal.slice(0, 7), 0, 0, -uangRetur);
    tambahSeries(tahunan, tanggal.slice(0, 4), 0, 0, -uangRetur);
  }

  let penerimaanPiutang = 0;
  for (const bayar of pembayaranPiutang) {
    penerimaanPiutang += bayar.jumlah;
    const baris = ambilBarisMetode(bayar.metode);
    baris.penerimaanPiutang += bayar.jumlah;

    const tanggal = tanggalWib(bayar.dibayarPada);
    tambahSeries(harian, tanggal, 0, 0, bayar.jumlah);
    tambahSeries(mingguan, kunciMinggu(tanggal), 0, 0, bayar.jumlah);
    tambahSeries(bulanan, tanggal.slice(0, 7), 0, 0, bayar.jumlah);
    tambahSeries(tahunan, tanggal.slice(0, 4), 0, 0, bayar.jumlah);
  }

  const berdasarkanMetode = Array.from(metodeMap.values()).map((row) => ({
    ...row,
    totalPenerimaanUang: row.uangDiterima + row.penerimaanPiutang,
  }));

  const penjualanBersih = totalPenjualan - diskon - retur;
  const hpp = hppTersedia ? hppPenjualan - hppRetur : null;
  const labaKotor = hppTersedia && hpp !== null ? penjualanBersih - hpp : null;
  const pengeluaranTercatat = mutasiKas.reduce((acc, row) => acc + Math.abs(row.jumlah), 0);
  const labaBersih = labaKotor !== null ? labaKotor - pengeluaranTercatat : null;

  const penerimaanPenjualan = penjualanLunas - returKas;
  const totalPenerimaanUang = penerimaanPenjualan + penerimaanPiutang;
  const jumlahTransaksi = penjualanTrx.length;

  const produkTerlaris = Array.from(produkMap.values())
    .map((row) => ({
      ...row,
      hargaRataRata: row.jumlahTerjual > 0 ? Math.round(row.totalPenjualan / row.jumlahTerjual) : 0,
      labaKotor: row.hppTersedia ? row.totalPenjualan - row.hpp : null,
    }))
    .sort((a, b) =>
      query.sortProduk === "omzet"
        ? b.totalPenjualan - a.totalPenjualan
        : b.jumlahTerjual - a.jumlahTerjual
    );

  const rincianTransaksi = transaksi.map((trx) => {
    const scope = scopeTransaksi(trx, query);
    return {
      id: trx.id,
      kode: trx.kode,
      tanggal: trx.createdAt,
      kasir: trx.user.nama,
      kasirId: trx.user.id,
      pelanggan: trx.pelanggan?.nama ?? "Umum",
      pelangganId: trx.pelanggan?.id ?? null,
      metodeBayar: trx.metodeBayar,
      paymentStatus: trx.paymentStatus,
      subtotal: scope.subtotal,
      diskon: scope.diskon,
      total: scope.total,
      jumlahItem: scope.items.length,
      item: scope.items.map((i) => ({
        namaProduk: i.namaProduk,
        qty: i.qty,
        namaSatuan: i.satuan ?? "-",
        harga: i.harga,
        subtotal: i.subtotal,
      })),
    };
  });

  const statusRingkasan = {
    berhasil: statusBerhasil,
    pending: transaksi.filter((t) => t.paymentStatus === "PENDING").length,
    dibatalkan: transaksi.filter((t) => t.paymentStatus === "CANCELLED").length,
    retur: returEvents.length,
  };

  return {
    periode: { preset: periode.preset, dari: periode.dari, sampai: periode.sampai },
    ringkasan: {
      totalPenjualan,
      diskon,
      retur,
      penjualanBersih,
      hpp,
      hppTersedia,
      labaKotor,
      labaKotorTersedia: hppTersedia,
      pengeluaranTercatat,
      labaBersih,
      labaBersihTersedia: labaBersih !== null,
      jumlahTransaksi,
      rataRataTransaksi: jumlahTransaksi > 0 ? Math.round(penjualanBersih / jumlahTransaksi) : 0,
      penjualanKredit,
      penjualanLunas,
      penerimaanPenjualan,
      penerimaanPiutang,
      totalPenerimaanUang,
      status: statusRingkasan,
    },
    pendapatan: {
      harian: seriesKeArray(harian),
      mingguan: seriesKeArray(mingguan),
      bulanan: seriesKeArray(bulanan),
      tahunan: seriesKeArray(tahunan),
      berdasarkanMetode,
    },
    produkTerlaris,
    transaksi: rincianTransaksi,
  };
}

/* -------------------------------------------------------------------------- */
/* Laporan Persediaan                                                         */
/* -------------------------------------------------------------------------- */

export async function hitungLaporanPersediaan(query: LaporanQuery) {
  const periode = resolvePeriode(query);

  const roots = await prisma.produk.findMany({
    where: { dihapus: false, aktif: true, indukId: null },
    include: {
      satuanJual: { where: { isDasar: true }, orderBy: { urutan: "asc" }, take: 1 },
      varian: {
        where: { dihapus: false, aktif: true },
        include: {
          satuanJual: { where: { isDasar: true }, orderBy: { urutan: "asc" }, take: 1 },
        },
      },
    },
    orderBy: { nama: "asc" },
  });

  const flat = roots.flatMap((root) => (root.varian.length > 0 ? root.varian : [root]));
  const produk = flat.filter((p) => {
    if (query.produkId && p.id !== query.produkId) return false;
    if (query.kategori && p.kategori !== query.kategori) return false;
    return true;
  });
  const ids = produk.map((p) => p.id);

  if (ids.length === 0) {
    return {
      periode: { preset: periode.preset, dari: periode.dari, sampai: periode.sampai },
      ringkasan: {
        totalNilaiPersediaan: 0,
        totalProduk: 0,
        totalStokAkhir: 0,
        totalStokAwal: 0,
        totalBarangMasuk: 0,
        totalBarangKeluar: 0,
        totalRetur: 0,
        totalPenyesuaian: 0,
        jumlahStokMenipis: 0,
        jumlahStokHabis: 0,
      },
      produk: [],
      produkStokRendah: [],
      pergerakan: [],
    };
  }

  const trxFilter: Prisma.TransaksiWhereInput = {};
  if (query.kasirId) trxFilter.userId = query.kasirId;
  if (query.metode !== "ALL") trxFilter.metodeBayar = query.metode;
  if (query.status !== "ALL") trxFilter.paymentStatus = STATUS_TRANSAKSI[query.status];
  const filterTransaksiAktif = Object.keys(trxFilter).length > 0;
  const referensiTrx = filterTransaksiAktif
    ? (
        await prisma.transaksi.findMany({
          where: trxFilter,
          select: { id: true },
        })
      ).map((row) => row.id)
    : null;
  const wherePergerakanFilter: Prisma.PergerakanStokWhereInput | undefined =
    referensiTrx !== null
      ? {
          OR: [
            { referensiId: null },
            { referensiId: { in: referensiTrx } },
          ],
        }
      : undefined;

  const [setelahPeriode, dalamPeriodeSemua, dalamPeriode, detailPergerakan] =
    await Promise.all([
      prisma.pergerakanStok.groupBy({
        by: ["produkId"],
        where: { produkId: { in: ids }, createdAt: { gt: periode.end } },
        _sum: { jumlah: true },
      }),
      prisma.pergerakanStok.groupBy({
        by: ["produkId"],
        where: {
          produkId: { in: ids },
          createdAt: { gte: periode.start, lte: periode.end },
        },
        _sum: { jumlah: true },
      }),
      prisma.pergerakanStok.groupBy({
        by: ["produkId", "tipe"],
        where: {
          produkId: { in: ids },
          createdAt: { gte: periode.start, lte: periode.end },
          ...(wherePergerakanFilter ?? {}),
        },
        _sum: { jumlah: true },
      }),
      prisma.pergerakanStok.findMany({
        where: {
          produkId: { in: ids },
          createdAt: { gte: periode.start, lte: periode.end },
          ...(wherePergerakanFilter ?? {}),
        },
        orderBy: { createdAt: "desc" },
        take: 1000,
      }),
    ]);

  const afterMap = new Map(setelahPeriode.map((row) => [row.produkId, row._sum.jumlah ?? 0]));
  const allInMap = new Map(dalamPeriodeSemua.map((row) => [row.produkId, row._sum.jumlah ?? 0]));
  const inMap = new Map<string, Partial<Record<string, number>>>();
  for (const row of dalamPeriode) {
    const current = inMap.get(row.produkId) ?? {};
    current[row.tipe] = row._sum.jumlah ?? 0;
    inMap.set(row.produkId, current);
  }

  const namaProduk = new Map(produk.map((p) => [p.id, p.nama]));

  const baris = produk.map((p) => {
    // Stok awal fisik periode = stok saat ini dikurangi seluruh mutasi sesudah
    // dan selama periode. Mutasi dalam periode lalu disaring sesuai filter
    // transaksi (kasir/metode/status) tanpa mengubah saldo awal fisik.
    const setelah = afterMap.get(p.id) ?? 0;
    const allDalamPeriode = allInMap.get(p.id) ?? 0;
    const stokAwal = p.stok - setelah - allDalamPeriode;
    const tipe = inMap.get(p.id) ?? {};
    const saldoAwalDalamPeriode = tipe.SALDO_AWAL ?? 0;
    const barangMasuk = tipe.MASUK ?? 0;
    const barangKeluar = Math.abs(tipe.KELUAR ?? 0);
    const retur = tipe.RETUR ?? 0;
    const penyesuaian = tipe.PENYESUAIAN ?? 0;
    const netPeriode =
      saldoAwalDalamPeriode + barangMasuk - barangKeluar + retur + penyesuaian;
    const stokAkhir = stokAwal + netPeriode;
    const satuan = p.satuanJual[0]?.nama ?? p.satuan;
    const stokMenipis = stokAkhir <= p.stokMin;
    const stokHabis = stokAkhir <= 0;

    return {
      produkId: p.id,
      kode: p.sku,
      nama: p.nama,
      kategori: p.kategori,
      satuan,
      stokAwal,
      barangMasuk,
      barangKeluar,
      retur,
      penyesuaian,
      stokAkhir,
      stokMin: p.stokMin,
      stokMenipis,
      stokHabis,
      hargaBeli: p.hargaBeli,
      nilaiPersediaan: stokAkhir * p.hargaBeli,
    };
  });

  const produkStokRendah = baris.filter((row) => row.stokMenipis);
  const ringkasan = {
    totalNilaiPersediaan: baris.reduce((acc, row) => acc + row.nilaiPersediaan, 0),
    totalProduk: baris.length,
    totalStokAkhir: baris.reduce((acc, row) => acc + row.stokAkhir, 0),
    totalStokAwal: baris.reduce((acc, row) => acc + row.stokAwal, 0),
    totalBarangMasuk: baris.reduce((acc, row) => acc + row.barangMasuk, 0),
    totalBarangKeluar: baris.reduce((acc, row) => acc + row.barangKeluar, 0),
    totalRetur: baris.reduce((acc, row) => acc + row.retur, 0),
    totalPenyesuaian: baris.reduce((acc, row) => acc + row.penyesuaian, 0),
    jumlahStokMenipis: baris.filter((row) => row.stokMenipis && !row.stokHabis).length,
    jumlahStokHabis: baris.filter((row) => row.stokHabis).length,
  };

  return {
    periode: { preset: periode.preset, dari: periode.dari, sampai: periode.sampai },
    ringkasan,
    produk: baris,
    produkStokRendah,
    pergerakan: detailPergerakan.map((row) => ({
      id: row.id,
      produkId: row.produkId,
      namaProduk: namaProduk.get(row.produkId) ?? "-",
      tipe: row.tipe,
      jumlah: row.jumlah,
      keterangan: row.keterangan,
      referensiId: row.referensiId,
      createdAt: row.createdAt,
    })),
  };
}

/* -------------------------------------------------------------------------- */
/* Laporan Piutang                                                            */
/* -------------------------------------------------------------------------- */

export async function hitungLaporanPiutang(query: LaporanQuery) {
  const periode = resolvePeriode(query);
  const and: Prisma.PiutangWhereInput[] = [
    { createdAt: { gte: periode.start, lte: periode.end } },
  ];

  if (query.statusPiutang !== "ALL") and.push({ status: query.statusPiutang });
  if (query.kasirId) {
    and.push({
      OR: [{ dibuatOlehId: query.kasirId }, { transaksi: { userId: query.kasirId } }],
    });
  }
  if (query.produkId || query.kategori) {
    and.push({
      items: {
        some: {
          ...(query.produkId ? { produkId: query.produkId } : {}),
          ...(query.kategori ? { produk: { kategori: query.kategori } } : {}),
        },
      },
    });
  }
  if (query.metode !== "ALL") {
    and.push({
      OR: [
        { transaksi: { metodeBayar: query.metode } },
        { pembayaran: { some: { metode: query.metode } } },
      ],
    });
  }
  if (query.status !== "ALL") {
    and.push({ transaksi: { paymentStatus: STATUS_TRANSAKSI[query.status] } });
  }

  const rows = await prisma.piutang.findMany({
    where: { AND: and },
    include: {
      pelanggan: { select: { id: true, nama: true, telepon: true } },
      transaksi: {
        select: { id: true, kode: true, createdAt: true, metodeBayar: true, userId: true },
      },
      dibuatOleh: { select: { id: true, nama: true } },
      items: {
        include: { produk: { select: { id: true, nama: true, kategori: true } } },
      },
      pembayaran: {
        include: { diterimaOleh: { select: { id: true, nama: true } } },
        orderBy: { dibayarPada: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const data = rows.map((piutang) => ({
    id: piutang.id,
    kodeBon: piutang.kodeBon,
    pelangganId: piutang.pelangganId,
    namaPelanggan: piutang.pelanggan.nama,
    teleponPelanggan: piutang.pelanggan.telepon,
    transaksiId: piutang.transaksiId,
    nomorTransaksi: piutang.transaksi?.kode ?? piutang.kodeBon,
    tanggalTransaksi: piutang.transaksi?.createdAt ?? piutang.createdAt,
    tanggalBon: piutang.createdAt,
    metodeTransaksi: piutang.transaksi?.metodeBayar ?? null,
    kasir: piutang.dibuatOleh?.nama ?? null,
    jatuhTempo: piutang.jatuhTempo,
    totalTagihan: piutang.total,
    terbayar: piutang.terbayar,
    sisa: piutang.sisa,
    status: piutang.status,
    catatan: piutang.catatan,
    diambilOleh: piutang.diambilOleh,
    items: piutang.items.map((item) => ({
      id: item.id,
      produkId: item.produkId,
      namaItem: item.namaItem,
      qty: item.qty,
      harga: item.harga,
      subtotal: item.subtotal,
      terbayar: item.terbayar,
      lunas: item.lunas,
    })),
    riwayatPembayaran: piutang.pembayaran.map((p) => ({
      id: p.id,
      nomorPembayaran: p.nomorPembayaran,
      tanggal: p.dibayarPada,
      jumlah: p.jumlah,
      metode: p.metode,
      nomorReferensi: p.nomorReferensi,
      catatan: p.catatan,
      diterimaOleh: p.diterimaOleh.nama,
    })),
  }));

  const ringkasan = {
    totalTagihan: data.reduce((acc, row) => acc + row.totalTagihan, 0),
    totalTerbayar: data.reduce((acc, row) => acc + row.terbayar, 0),
    totalSisa: data.reduce((acc, row) => acc + row.sisa, 0),
    jumlahBon: data.length,
    belumLunas: data.filter((row) => row.status === "BELUM_LUNAS").length,
    sebagian: data.filter((row) => row.status === "SEBAGIAN").length,
    lunas: data.filter((row) => row.status === "LUNAS").length,
    jumlahPelangganBelumLunas: new Set(
      data.filter((row) => row.sisa > 0).map((row) => row.pelangganId)
    ).size,
  };

  return {
    periode: { preset: periode.preset, dari: periode.dari, sampai: periode.sampai },
    ringkasan,
    piutang: data,
  };
}


/* -------------------------------------------------------------------------- */
/* Opsi filter laporan                                                        */
/* -------------------------------------------------------------------------- */

export async function getLaporanOpsi() {
  const [users, roots] = await Promise.all([
    prisma.user.findMany({
      where: { aktif: true },
      select: { id: true, nama: true, role: true },
      orderBy: { nama: "asc" },
    }),
    prisma.produk.findMany({
      where: { dihapus: false, aktif: true, indukId: null },
      select: {
        id: true,
        nama: true,
        kategori: true,
        varian: {
          where: { dihapus: false, aktif: true },
          select: { id: true, nama: true, kategori: true },
          orderBy: { nama: "asc" },
        },
      },
      orderBy: { nama: "asc" },
    }),
  ]);

  const produk = roots
    .flatMap((root) =>
      root.varian.length > 0
        ? root.varian
        : [{ id: root.id, nama: root.nama, kategori: root.kategori }]
    )
    .sort((a, b) => a.nama.localeCompare(b.nama));
  const kategori = Array.from(new Set(produk.map((p) => p.kategori).filter(Boolean))).sort();

  return {
    kasir: users.map((u) => ({ id: u.id, nama: u.nama, role: u.role })),
    produk,
    kategori,
  };
}
