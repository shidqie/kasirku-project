import { toCsv } from "../../shared/csv.js";
import { buildSimplePrintableHtml } from "../../shared/pdf.js";
import type {
  hitungLaporanPenjualan,
  hitungLaporanPersediaan,
  hitungLaporanPiutang,
} from "./laporan.service.js";

type DataPenjualan = Awaited<ReturnType<typeof hitungLaporanPenjualan>>;
type DataPersediaan = Awaited<ReturnType<typeof hitungLaporanPersediaan>>;
type DataPiutang = Awaited<ReturnType<typeof hitungLaporanPiutang>>;

const esc = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function htmlTable(headers: string[], rows: (string | number | null | undefined)[][]) {
  return `<table><thead><tr>${headers
    .map((h) => `<th>${esc(h)}</th>`)
    .join("")}</tr></thead><tbody>${rows
    .map(
      (row) =>
        `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`
    )
    .join("")}</tbody></table>`;
}

const STATUS_LABEL: Record<string, string> = {
  PAID: "Berhasil",
  PENDING: "Menunggu",
  CANCELLED: "Dibatalkan",
  REFUND: "Retur",
};

const PIUTANG_LABEL: Record<string, string> = {
  BELUM_LUNAS: "Belum Lunas",
  SEBAGIAN: "Dibayar Sebagian",
  LUNAS: "Lunas",
};

/* -------------------------------------------------------------------------- */
/* Penjualan / Pendapatan                                                     */
/* -------------------------------------------------------------------------- */

const penjualanHeaders = [
  "Tanggal",
  "Kode",
  "Kasir",
  "Pelanggan",
  "Metode",
  "Status",
  "Subtotal",
  "Diskon",
  "Total",
];

function barisTransaksi(data: DataPenjualan) {
  return data.transaksi.map((t) => [
    new Date(t.tanggal).toISOString(),
    t.kode,
    t.kasir,
    t.pelanggan,
    t.metodeBayar,
    STATUS_LABEL[t.paymentStatus] ?? t.paymentStatus,
    t.subtotal,
    t.diskon,
    t.total,
  ]);
}

export function buatCsvPenjualan(data: DataPenjualan): string {
  const r = data.ringkasan;
  const ringkasan = toCsv(
    ["Komponen", "Nilai"],
    [
      ["Periode", `${data.periode.dari} s/d ${data.periode.sampai}`],
      ["Total Penjualan", r.totalPenjualan],
      ["Diskon", r.diskon],
      ["Retur", r.retur],
      ["Penjualan Bersih", r.penjualanBersih],
      ["HPP", r.hpp ?? ""],
      ["Laba Kotor", r.labaKotor ?? ""],
      ["Pengeluaran Tercatat", r.pengeluaranTercatat],
      ["Laba Bersih", r.labaBersih ?? ""],
      ["Jumlah Transaksi", r.jumlahTransaksi],
      ["Rata-rata Transaksi", r.rataRataTransaksi],
      ["Penjualan Kredit (Kasbon)", r.penjualanKredit],
      ["Penerimaan Penjualan", r.penerimaanPenjualan],
      ["Penerimaan Piutang", r.penerimaanPiutang],
      ["Total Penerimaan Uang", r.totalPenerimaanUang],
    ]
  );
  const metode = toCsv(
    ["Metode", "Jumlah Transaksi", "Penjualan", "Retur", "Uang Diterima", "Penerimaan Piutang", "Total Penerimaan"],
    data.pendapatan.berdasarkanMetode.map((m) => [
      m.metode,
      m.jumlahTransaksi,
      m.penjualan,
      m.retur,
      m.uangDiterima,
      m.penerimaanPiutang,
      m.totalPenerimaanUang,
    ])
  );
  const harian = toCsv(
    ["Tanggal", "Penjualan", "Jumlah Transaksi", "Penerimaan Uang"],
    data.pendapatan.harian.map((b) => [
      b.kunci,
      b.penjualan,
      b.jumlahTransaksi,
      b.penerimaanUang,
    ])
  );
  const produk = toCsv(
    ["Produk", "Satuan", "Kategori", "Jumlah Terjual", "Stok Keluar", "Total Penjualan", "HPP", "Laba Kotor"],
    data.produkTerlaris.map((p) => [
      p.namaProduk,
      p.namaSatuan,
      p.kategori,
      p.jumlahTerjual,
      p.stokKeluar,
      p.totalPenjualan,
      p.hppTersedia ? p.hpp : "",
      p.labaKotor ?? "",
    ])
  );
  return [
    ringkasan,
    metode,
    harian,
    produk,
    toCsv(penjualanHeaders, barisTransaksi(data)),
  ].join("\n\n");
}

export function buatHtmlPenjualan(data: DataPenjualan): string {
  const r = data.ringkasan;
  const body = `
    <p>Periode: <strong>${esc(data.periode.dari)} s/d ${esc(data.periode.sampai)}</strong></p>
    ${htmlTable(
      ["Komponen", "Nilai"],
      [
        ["Total Penjualan", r.totalPenjualan],
        ["Diskon", r.diskon],
        ["Retur", r.retur],
        ["Penjualan Bersih", r.penjualanBersih],
        ["HPP", r.hpp ?? "Belum tersedia"],
        ["Laba Kotor", r.labaKotor ?? "Belum tersedia"],
        ["Pengeluaran Tercatat", r.pengeluaranTercatat],
        ["Laba Bersih", r.labaBersih ?? "Belum tersedia"],
        ["Jumlah Transaksi", r.jumlahTransaksi],
        ["Rata-rata Transaksi", r.rataRataTransaksi],
        ["Penjualan Kredit (Kasbon)", r.penjualanKredit],
        ["Penerimaan Penjualan", r.penerimaanPenjualan],
        ["Penerimaan Piutang", r.penerimaanPiutang],
        ["Total Penerimaan Uang", r.totalPenerimaanUang],
      ]
    )}
    <h2>Produk Terlaris</h2>
    ${htmlTable(
      ["Produk", "Satuan", "Jumlah Terjual", "Stok Keluar", "Total Penjualan", "Laba Kotor"],
      data.produkTerlaris.map((p) => [
        p.namaProduk,
        p.namaSatuan,
        p.jumlahTerjual,
        p.stokKeluar,
        p.totalPenjualan,
        p.labaKotor ?? "-",
      ])
    )}
    <h2>Rincian Transaksi</h2>
    ${htmlTable(penjualanHeaders, barisTransaksi(data))}
  `;
  return buildSimplePrintableHtml("Laporan Penjualan", body);
}

/* -------------------------------------------------------------------------- */
/* Keuangan                                                                   */
/* -------------------------------------------------------------------------- */

function barisKeuangan(data: DataPenjualan) {
  const r = data.ringkasan;
  return [
    ["Total Penjualan", r.totalPenjualan],
    ["Diskon", r.diskon],
    ["Retur", r.retur],
    ["Penjualan Bersih", r.penjualanBersih],
    ["Harga Pokok Penjualan (HPP)", r.hpp ?? "Belum tersedia"],
    ["Laba Kotor", r.labaKotor ?? "Belum tersedia"],
    ["Pengeluaran Tercatat", r.pengeluaranTercatat],
    ["Laba Bersih", r.labaBersih ?? "Belum tersedia"],
    ["Penjualan Kredit (Kasbon)", r.penjualanKredit],
    ["Penerimaan Penjualan", r.penerimaanPenjualan],
    ["Penerimaan Piutang", r.penerimaanPiutang],
    ["Total Penerimaan Uang", r.totalPenerimaanUang],
    ["Transaksi Berhasil", r.status.berhasil],
    ["Transaksi Menunggu", r.status.pending],
    ["Transaksi Dibatalkan", r.status.dibatalkan],
    ["Transaksi Retur", r.status.retur],
  ];
}

export function buatCsvKeuangan(data: DataPenjualan): string {
  return [
    toCsv(["Komponen", "Nilai"], [
      ["Periode", `${data.periode.dari} s/d ${data.periode.sampai}`],
      ...barisKeuangan(data),
    ]),
    toCsv(penjualanHeaders, barisTransaksi(data)),
  ].join("\n\n");
}

export function buatHtmlKeuangan(data: DataPenjualan): string {
  return buildSimplePrintableHtml(
    "Laporan Keuangan",
    `<p>Periode: <strong>${esc(data.periode.dari)} s/d ${esc(data.periode.sampai)}</strong></p>
     ${htmlTable(["Komponen", "Nilai"], barisKeuangan(data))}
     <h2>Rincian Transaksi</h2>
     ${htmlTable(penjualanHeaders, barisTransaksi(data))}`
  );
}

/* -------------------------------------------------------------------------- */
/* Persediaan                                                                 */
/* -------------------------------------------------------------------------- */

const persediaanHeaders = [
  "Kode",
  "Produk",
  "Kategori",
  "Satuan",
  "Stok Awal",
  "Barang Masuk",
  "Barang Keluar",
  "Retur",
  "Penyesuaian",
  "Stok Akhir",
  "Harga Beli",
  "Nilai Persediaan",
  "Stok Menipis",
];

function barisPersediaan(data: DataPersediaan) {
  return data.produk.map((p) => [
    p.kode,
    p.nama,
    p.kategori,
    p.satuan,
    p.stokAwal,
    p.barangMasuk,
    p.barangKeluar,
    p.retur,
    p.penyesuaian,
    p.stokAkhir,
    p.hargaBeli,
    p.nilaiPersediaan,
    p.stokHabis ? "Habis" : p.stokMenipis ? "Menipis" : "Tersedia",
  ]);
}

export function buatCsvPersediaan(data: DataPersediaan): string {
  const r = data.ringkasan;
  return [
    toCsv(
      ["Komponen", "Nilai"],
      [
        ["Periode", `${data.periode.dari} s/d ${data.periode.sampai}`],
        ["Total Nilai Persediaan", r.totalNilaiPersediaan],
        ["Total Produk", r.totalProduk],
        ["Total Stok Awal", r.totalStokAwal],
        ["Total Barang Masuk", r.totalBarangMasuk],
        ["Total Barang Keluar", r.totalBarangKeluar],
        ["Total Retur", r.totalRetur],
        ["Total Penyesuaian", r.totalPenyesuaian],
        ["Total Stok Akhir", r.totalStokAkhir],
        ["Stok Menipis", r.jumlahStokMenipis],
        ["Stok Habis", r.jumlahStokHabis],
      ]
    ),
    toCsv(persediaanHeaders, barisPersediaan(data)),
  ].join("\n\n");
}

export function buatHtmlPersediaan(data: DataPersediaan): string {
  const r = data.ringkasan;
  return buildSimplePrintableHtml(
    "Laporan Persediaan",
    `<p>Periode: <strong>${esc(data.periode.dari)} s/d ${esc(data.periode.sampai)}</strong></p>
     ${htmlTable(
       ["Komponen", "Nilai"],
       [
         ["Total Nilai Persediaan", r.totalNilaiPersediaan],
         ["Total Produk", r.totalProduk],
         ["Total Stok Awal", r.totalStokAwal],
         ["Total Barang Masuk", r.totalBarangMasuk],
         ["Total Barang Keluar", r.totalBarangKeluar],
         ["Total Retur", r.totalRetur],
         ["Total Penyesuaian", r.totalPenyesuaian],
         ["Total Stok Akhir", r.totalStokAkhir],
         ["Stok Menipis", r.jumlahStokMenipis],
         ["Stok Habis", r.jumlahStokHabis],
       ]
     )}
     ${htmlTable(persediaanHeaders, barisPersediaan(data))}`
  );
}

/* -------------------------------------------------------------------------- */
/* Piutang                                                                    */
/* -------------------------------------------------------------------------- */

const piutangHeaders = [
  "Kode Bon",
  "Pelanggan",
  "Nomor Transaksi",
  "Tanggal Transaksi",
  "Total Tagihan",
  "Sudah Dibayar",
  "Sisa Piutang",
  "Status",
  "Riwayat Pembayaran",
];

function barisPiutang(data: DataPiutang) {
  return data.piutang.map((p) => [
    p.kodeBon,
    p.namaPelanggan,
    p.nomorTransaksi,
    new Date(p.tanggalTransaksi).toISOString(),
    p.totalTagihan,
    p.terbayar,
    p.sisa,
    PIUTANG_LABEL[p.status] ?? p.status,
    p.riwayatPembayaran
      .map(
        (b) =>
          `${new Date(b.tanggal).toISOString()} | ${b.jumlah} | ${b.metode} | ${b.diterimaOleh}`
      )
      .join(" ; "),
  ]);
}

export function buatCsvPiutang(data: DataPiutang): string {
  const r = data.ringkasan;
  return [
    toCsv(
      ["Komponen", "Nilai"],
      [
        ["Periode", `${data.periode.dari} s/d ${data.periode.sampai}`],
        ["Total Tagihan", r.totalTagihan],
        ["Total Terbayar", r.totalTerbayar],
        ["Total Sisa", r.totalSisa],
        ["Jumlah Bon", r.jumlahBon],
        ["Belum Lunas", r.belumLunas],
        ["Sebagian", r.sebagian],
        ["Lunas", r.lunas],
        ["Pelanggan Belum Lunas", r.jumlahPelangganBelumLunas],
      ]
    ),
    toCsv(piutangHeaders, barisPiutang(data)),
  ].join("\n\n");
}

export function buatHtmlPiutang(data: DataPiutang): string {
  const r = data.ringkasan;
  return buildSimplePrintableHtml(
    "Laporan Piutang",
    `<p>Periode: <strong>${esc(data.periode.dari)} s/d ${esc(data.periode.sampai)}</strong></p>
     ${htmlTable(
       ["Komponen", "Nilai"],
       [
         ["Total Tagihan", r.totalTagihan],
         ["Total Terbayar", r.totalTerbayar],
         ["Total Sisa", r.totalSisa],
         ["Jumlah Bon", r.jumlahBon],
         ["Belum Lunas", r.belumLunas],
         ["Sebagian", r.sebagian],
         ["Lunas", r.lunas],
         ["Pelanggan Belum Lunas", r.jumlahPelangganBelumLunas],
       ]
     )}
     ${htmlTable(piutangHeaders, barisPiutang(data))}`
  );
}
