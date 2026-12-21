import type { ProdukGroup } from "@/features/produk/types/produk-row.types";

/* ---------------------------------------------------------------------------
 * Format file (ekspor dan impor memakai kolom yang sama, jadi hasil ekspor
 * bisa diedit lalu diimpor lagi):
 *
 *   nama; kategori; merek; satuan; barcode; stok; stok_min; harga_beli;
 *   harga_jual; induk; atribut_varian; sku; satuan_jual
 *
 * - Baris tanpa "induk"  -> produk tunggal.
 * - Baris dengan "induk" -> varian dari produk induk bernama itu. Varian satu
 *   induk dikelompokkan berdasarkan nama induk + kategori. "atribut_varian"
 *   wajib diisi (mis. "Strawberry"), "nama" boleh kosong.
 * - Kolom "sku" hanya informasi, diabaikan saat impor (SKU dibuat backend).
 * - Kolom "satuan_jual" opsional untuk multi-satuan selain satuan dasar:
 *   format: Nama=Isi:HargaJual[:Barcode] dipisah "|", contoh:
 *   Dus=40:130000:899123456001|Pack=10:35000
 * - Produk induk tidak diekspor, hanya yang bisa dijual (tunggal + varian).
 * ------------------------------------------------------------------------- */

export const CSV_KOLOM = [
  "nama",
  "kategori",
  "merek",
  "satuan",
  "barcode",
  "stok",
  "stok_min",
  "harga_beli",
  "harga_jual",
  "induk",
  "atribut_varian",
  "sku",
  "satuan_jual",
] as const;

/** Excel berbahasa Indonesia memakai titik koma sebagai pemisah. Impor mendeteksi keduanya. */
const PEMISAH_EKSPOR = ";";

/**
 * Baris petunjuk untuk Excel: memaksa pemisah ";" apa pun bahasa/regional komputernya,
 * jadi kolom langsung terpisah rapi. Dibuang lagi saat impor.
 */
const BARIS_SEP = `sep=${PEMISAH_EKSPOR}`;

/* ----- tulis ----- */

function escapeSel(nilai: string | number | null | undefined, teks = true): string {
  let s = String(nilai ?? "");
  // Cegah formula injection di Excel/Sheets untuk sel teks.
  if (teks && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[";\n\r]|,/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

const KOLOM_BARCODE = 4;

function buatBaris(sel: Array<string | number>, angkaDari: number[] = []): string {
  return sel
    .map((v, i) => {
      // Barcode angka dipaksa jadi teks di Excel: ="0182301380321"
      if (i === KOLOM_BARCODE && /^\d{6,}$/.test(String(v))) return `"=""${v}"""`;
      return escapeSel(v, !angkaDari.includes(i));
    })
    .join(PEMISAH_EKSPOR);
}

function ambilAtribut(nama: string, namaInduk: string): string {
  if (nama.toLowerCase().startsWith(namaInduk.toLowerCase())) {
    const sisa = nama.slice(namaInduk.length).trim();
    if (sisa) return sisa;
  }
  return nama;
}

const KOLOM_ANGKA = [5, 6, 7, 8];

type SatuanJualCsv = {
  nama: string;
  faktorKonversi: number;
  hargaJual: number;
  barcode?: string | null;
  isDasar?: boolean;
  aktif?: boolean;
};

/** Serialisasi satuan tambahan (selain satuan dasar) ke string CSV. */
function serializeSatuanJual(list?: readonly SatuanJualCsv[]): string {
  if (!list || list.length === 0) return "";
  return list
    .filter((u) => !u.isDasar && u.aktif !== false && u.faktorKonversi > 0 && u.hargaJual > 0)
    .map((u) => {
      const nama = u.nama.replace(/[=:|]/g, " ").trim();
      const barcode = (u.barcode ?? "").trim().replace(/[|]/g, "");
      return barcode
        ? `${nama}=${Math.round(u.faktorKonversi)}:${Math.round(u.hargaJual)}:${barcode}`
        : `${nama}=${Math.round(u.faktorKonversi)}:${Math.round(u.hargaJual)}`;
    })
    .join("|");
}

/** Parse string `satuan_jual` (Nama=Isi:Harga[:Barcode]|...). */
function parseSatuanJual(mentah: string): { list: SatuanJualCsv[]; error?: string } {
  const s = mentah.trim();
  if (!s) return { list: [] };
  const out: SatuanJualCsv[] = [];
  for (const bagian of s.split("|").map((x) => x.trim()).filter(Boolean)) {
    const eqIdx = bagian.indexOf("=");
    if (eqIdx <= 0) {
      return { list: [], error: `Format satuan_jual "${bagian}" tidak valid (gunakan Nama=Isi:Harga).` };
    }
    const nama = bagian.slice(0, eqIdx).trim();
    const rest = bagian.slice(eqIdx + 1).split(":");
    const isi = Math.round(parseAngka(rest[0] ?? ""));
    const harga = Math.round(parseAngka(rest[1] ?? ""));
    const barcode = (rest[2] ?? "").trim() || null;
    if (!nama || !Number.isFinite(isi) || isi <= 0 || !Number.isFinite(harga) || harga <= 0) {
      return { list: [], error: `Nilai satuan_jual "${bagian}" harus memiliki nama, isi > 0, dan harga > 0.` };
    }
    out.push({ nama, faktorKonversi: isi, hargaJual: harga, barcode, isDasar: false, aktif: true });
  }
  return { list: out };
}

function susunSatuanJualPayload(b: BarisImport): SatuanJualCsv[] | undefined {
  if (!b.satuanJual || b.satuanJual.length === 0) return undefined;
  return [
    {
      nama: b.satuan,
      faktorKonversi: 1,
      hargaJual: Math.round(b.hargaJual),
      barcode: b.barcode || null,
      isDasar: true,
      aktif: true,
    },
    ...b.satuanJual,
  ];
}

export function buatCsvProduk(groups: ProdukGroup[]): string {
  const baris: string[] = [BARIS_SEP, CSV_KOLOM.join(PEMISAH_EKSPOR)];
  for (const g of groups) {
    if (g.induk.varianCount) {
      for (const v of g.varian) {
        baris.push(
          buatBaris(
            [
              // Hanya untuk dibaca manusia; saat impor, nama varian dibentuk dari induk + atribut_varian.
              v.nama.toLowerCase().startsWith(g.induk.nama.toLowerCase())
                ? v.nama
                : `${g.induk.nama} ${ambilAtribut(v.nama, g.induk.nama)}`,
              v.kategori || g.induk.kategori,
              g.induk.merek ?? "",
              v.satuan,
              v.barcode ?? "",
              v.stok,
              v.stokMin,
              v.hargaBeli,
              v.hargaJual,
              g.induk.nama,
              ambilAtribut(v.nama, g.induk.nama),
              v.sku ?? "",
              serializeSatuanJual(v.satuanJual),
            ],
            KOLOM_ANGKA
          )
        );
      }
    } else {
      const p = g.induk;
      baris.push(
        buatBaris(
          [
            p.nama,
            p.kategori,
            p.merek ?? "",
            p.satuan,
            p.barcode ?? "",
            p.stok,
            p.stokMin,
            p.hargaBeli,
            p.hargaJual,
            "",
            "",
            p.sku ?? "",
            serializeSatuanJual(p.satuanJual),
          ],
          KOLOM_ANGKA
        )
      );
    }
  }
  return baris.join("\r\n");
}

export function buatTemplateCsv(kategoriContoh = "Minuman"): string {
  return [
    BARIS_SEP,
    CSV_KOLOM.join(PEMISAH_EKSPOR),
    buatBaris(["Air Mineral 600ml", kategoriContoh, "Aqua", "pcs", "8999999000011", 48, 10, 2500, 4000, "", "", "", "Dus=24:90000"], KOLOM_ANGKA),
    buatBaris(["", kategoriContoh, "Cimory", "pcs", "8999999000028", 12, 5, 6000, 9000, "Cimory Yogurt", "Strawberry", "", ""], KOLOM_ANGKA),
    buatBaris(["", kategoriContoh, "Cimory", "pcs", "8999999000035", 12, 5, 6000, 9000, "Cimory Yogurt", "Blueberry", "", ""], KOLOM_ANGKA),
  ].join("\r\n");
}

export function unduhCsv(namaFile: string, isi: string) {
  // BOM supaya Excel membaca UTF-8 dengan benar.
  const blob = new Blob(["\uFEFF", isi], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = namaFile;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function namaFileProduk(): string {
  return `produk-${new Date().toISOString().slice(0, 10)}.csv`;
}

export function namaFileProdukXlsx(): string {
  return `produk-${new Date().toISOString().slice(0, 10)}.xlsx`;
}

const XLSX_HEADER = [
  "Nama Produk",
  "Kategori",
  "Merek",
  "Satuan",
  "Barcode",
  "Stok",
  "Stok Minimum",
  "Harga Beli",
  "Harga Jual",
  "Produk Induk",
  "Atribut Varian",
  "SKU",
  "Satuan Jual",
] as const;

/** Konversi kelompok produk menjadi baris array (baris 0 = header) untuk ekspor XLSX. */
function buatTabelProduk(groups: ProdukGroup[]): Array<Array<string | number>> {
  const rows: Array<Array<string | number>> = [[...XLSX_HEADER]];
  for (const g of groups) {
    if (g.induk.varianCount) {
      for (const v of g.varian) {
        rows.push([
          v.nama.toLowerCase().startsWith(g.induk.nama.toLowerCase())
            ? v.nama
            : `${g.induk.nama} ${ambilAtribut(v.nama, g.induk.nama)}`,
          v.kategori || g.induk.kategori || "Umum",
          g.induk.merek ?? "",
          v.satuan,
          v.barcode ?? "",
          v.stok,
          v.stokMin,
          v.hargaBeli,
          v.hargaJual,
          g.induk.nama,
          ambilAtribut(v.nama, g.induk.nama),
          v.sku ?? "",
          serializeSatuanJual(v.satuanJual),
        ]);
      }
    } else {
      const p = g.induk;
      rows.push([
        p.nama,
        p.kategori || "Umum",
        p.merek ?? "",
        p.satuan,
        p.barcode ?? "",
        p.stok,
        p.stokMin,
        p.hargaBeli,
        p.hargaJual,
        "",
        "",
        p.sku ?? "",
        serializeSatuanJual(p.satuanJual),
      ]);
    }
  }
  return rows;
}

/** Tulis workbook XLSX rapi: header jelas, lebar kolom otomatis, format angka, dan filter. */
async function unduhTabelXlsx(namaFile: string, rows: Array<Array<string | number>>) {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const colCount = rows[0]?.length ?? 0;

  for (let r = 1; r < rows.length; r++) {
    // Barcode dipaksa teks agar tidak jadi notasi ilmiah di Excel.
    const barcodeAddr = XLSX.utils.encode_cell({ r, c: KOLOM_BARCODE });
    const barcodeCell = ws[barcodeAddr];
    if (barcodeCell) {
      barcodeCell.t = "s";
      barcodeCell.v = String(rows[r][KOLOM_BARCODE] ?? "");
      barcodeCell.z = "@";
    }
    // Stok dan harga diberi pemisah ribuan.
    for (const c of KOLOM_ANGKA) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      if (cell && typeof cell.v === "number") {
        cell.z = "#,##0";
      }
    }
  }

  // Lebar kolom otomatis mengikuti isi terpanjang + ruang napas.
  const minWidths = [24, 15, 14, 10, 18, 8, 14, 13, 13, 18, 16, 22, 24];
  ws["!cols"] = Array.from({ length: colCount }, (_, c) => {
    let maxLen = minWidths[c] ?? 12;
    for (let r = 0; r < rows.length; r++) {
      const raw = rows[r]?.[c];
      const len = String(raw ?? "").length;
      if (len + 4 > maxLen) maxLen = len + 4;
    }
    return { wch: Math.min(maxLen, 48) };
  });

  // Tinggi baris lebih lega (header sedikit lebih tinggi).
  ws["!rows"] = rows.map((_, r) => ({ hpt: r === 0 ? 24 : 20 }));

  // Auto-filter di baris header agar mudah disortir & difilter di Excel.
  if (colCount > 0 && rows.length > 0) {
    const lastCol = XLSX.utils.encode_col(colCount - 1);
    ws["!autofilter"] = { ref: `A1:${lastCol}${rows.length}` };
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Produk");
  XLSX.writeFile(wb, namaFile);
}

export async function unduhXlsxProduk(namaFile: string, groups: ProdukGroup[]) {
  await unduhTabelXlsx(namaFile, buatTabelProduk(groups));
}

export async function unduhTemplateXlsx(kategoriContoh = "Minuman") {
  await unduhTabelXlsx("template-produk.xlsx", [
    [...XLSX_HEADER],
    ["Air Mineral 600ml", kategoriContoh, "Aqua", "pcs", "8999999000011", 48, 10, 2500, 4000, "", "", "", "Dus=24:90000"],
    ["", kategoriContoh, "Cimory", "pcs", "8999999000028", 12, 5, 6000, 9000, "Cimory Yogurt", "Strawberry", "", ""],
    ["", kategoriContoh, "Cimory", "pcs", "8999999000035", 12, 5, 6000, 9000, "Cimory Yogurt", "Blueberry", "", ""],
  ]);
}

/** Baca file Excel (.xlsx/.xls) lalu validasi memakai aturan yang sama dengan CSV. */
export async function bacaProdukXlsx(
  buffer: ArrayBuffer,
  kategoriValid: string[] = [],
  barcodeTerpakai?: Set<string>
): Promise<HasilParse> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(buffer, { type: "array" });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    return { items: [], errors: [{ baris: 1, pesan: "Sheet Excel kosong." }] };
  }
  const ws = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: "",
    raw: false,
  });
  const tabel = rawRows
    .map((r) => (Array.isArray(r) ? r.map((cell) => String(cell ?? "")) : []))
    .filter((r) => r.some((cell) => cell.trim() !== ""));
  return validasiTabel(tabel, kategoriValid, barcodeTerpakai);
}

/* ----- baca ----- */

export function parseCsv(teks: string): string[][] {
  const isi = teks.replace(/^\uFEFF/, "").replace(/^sep=.[ \t]*\r?\n/i, "");
  const barisPertama = isi.split(/\r?\n/, 1)[0] ?? "";
  const delim = (barisPertama.match(/;/g)?.length ?? 0) >= (barisPertama.match(/,/g)?.length ?? 0) ? ";" : ",";

  const hasil: string[][] = [];
  let baris: string[] = [];
  let sel = "";
  let kutip = false;

  const akhiriSel = () => {
    baris.push(sel);
    sel = "";
  };
  const akhiriBaris = () => {
    akhiriSel();
    if (baris.some((c) => c.trim() !== "")) hasil.push(baris);
    baris = [];
  };

  for (let i = 0; i < isi.length; i++) {
    const c = isi[i];
    if (kutip) {
      if (c === '"') {
        if (isi[i + 1] === '"') {
          sel += '"';
          i++;
        } else kutip = false;
      } else sel += c;
    } else if (c === '"') kutip = true;
    else if (c === delim) akhiriSel();
    else if (c === "\n") akhiriBaris();
    else if (c === "\r") {
      if (isi[i + 1] === "\n") i++;
      akhiriBaris();
    } else sel += c;
  }
  if (sel !== "" || baris.length > 0) akhiriBaris();
  return hasil;
}

/** "1.500,50" -> 1500.5 ; "Rp 2.500" -> 2500 ; "2500" -> 2500 ; kosong -> 0 ; tak valid -> NaN */
export function parseAngka(mentah: string): number {
  let s = mentah.trim().replace(/rp/gi, "").replace(/\s/g, "");
  if (s === "") return 0;
  if (!/^-?[\d.,]+$/.test(s)) return NaN;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const ALIAS: Record<string, (typeof CSV_KOLOM)[number]> = {
  nama: "nama",
  namaproduk: "nama",
  namabarang: "nama",
  kategori: "kategori",
  merek: "merek",
  brand: "merek",
  satuan: "satuan",
  barcode: "barcode",
  stok: "stok",
  stokmin: "stok_min",
  stokminimum: "stok_min",
  hargabeli: "harga_beli",
  hargajual: "harga_jual",
  induk: "induk",
  produkinduk: "induk",
  atributvarian: "atribut_varian",
  atribut: "atribut_varian",
  varian: "atribut_varian",
  sku: "sku",
  kodeproduk: "sku",
  satuanjual: "satuan_jual",
  multisatuan: "satuan_jual",
  konversisatuan: "satuan_jual",
};

export type BarisImport = {
  baris: number;
  nama: string;
  kategori: string;
  merek: string;
  satuan: string;
  barcode: string;
  stok: number;
  stokMin: number;
  hargaBeli: number;
  hargaJual: number;
  induk: string;
  atribut: string;
  satuanJual?: SatuanJualCsv[];
};

export type ErrorImport = { baris: number; pesan: string };

export type HasilParse = { items: BarisImport[]; errors: ErrorImport[] };

/** Baca teks CSV, lalu validasi. `barcodeTerpakai`: barcode produk yang sudah ada di toko. */
export function bacaProdukCsv(
  teks: string,
  kategoriValid: string[] = [],
  barcodeTerpakai?: Set<string>
): HasilParse {
  return validasiTabel(parseCsv(teks), kategoriValid, barcodeTerpakai);
}

/**
 * Validasi tabel (baris pertama = nama kolom). Dipakai bersama oleh impor file CSV
 * dan form isi-langsung. Nomor `baris` = urutan baris di tabel, header dihitung baris 1.
 */
export function validasiTabel(
  tabel: string[][],
  kategoriValid: string[] = [],
  barcodeTerpakai?: Set<string>
): HasilParse {
  const items: BarisImport[] = [];
  const errors: ErrorImport[] = [];
  if (tabel.length === 0) return { items, errors: [{ baris: 1, pesan: "File kosong." }] };

  const idx = new Map<string, number>();
  tabel[0].forEach((h, i) => {
    const kunci = ALIAS[h.toLowerCase().replace(/[^a-z0-9]/g, "")];
    if (kunci && !idx.has(kunci)) idx.set(kunci, i);
  });
  const wajib = ["harga_jual"] as const;
  const hilang = wajib.filter((k) => !idx.has(k));
  if (!idx.has("nama") && !idx.has("induk")) hilang.unshift("nama" as never);
  if (hilang.length) {
    return { items, errors: [{ baris: 1, pesan: `Kolom wajib tidak ditemukan: ${hilang.join(", ")}.` }] };
  }

  const ambil = (r: string[], k: (typeof CSV_KOLOM)[number]) => (r[idx.get(k) ?? -1] ?? "").trim();
  const kategoriMap = new Map(kategoriValid.map((k) => [k.toLowerCase(), k]));
  const barcodeTerlihat = new Map<string, number>();

  for (let i = 1; i < tabel.length; i++) {
    const r = tabel[i];
    const noBaris = i + 1;
    const galat = (pesan: string) => errors.push({ baris: noBaris, pesan });

    const induk = ambil(r, "induk");
    const atribut = ambil(r, "atribut_varian");
    const nama = ambil(r, "nama");
    let kategori = ambil(r, "kategori");
    const barcode = ambil(r, "barcode").replace(/^="?(.*?)"?$/, "$1").trim();

    if (induk) {
      if (!atribut) {
        galat("Varian harus punya atribut_varian (mis. Strawberry).");
        continue;
      }
    } else if (!nama) {
      galat("Nama produk wajib diisi.");
      continue;
    }

    if (!kategori) {
      kategori = kategoriValid[0] || "Umum";
    } else if (kategoriMap.size > 0) {
      const cocok = kategoriMap.get(kategori.toLowerCase());
      if (cocok) kategori = cocok;
    }

    const angka = {
      stok: Math.round(parseAngka(ambil(r, "stok"))),
      stokMin: Math.round(parseAngka(ambil(r, "stok_min"))),
      hargaBeli: Math.round(parseAngka(ambil(r, "harga_beli"))),
      hargaJual: Math.round(parseAngka(ambil(r, "harga_jual"))),
    };
    if (Object.values(angka).some((n) => Number.isNaN(n) || n < 0)) {
      galat("Stok dan harga harus berupa angka nol atau lebih.");
      continue;
    }

    const satuanParsed = parseSatuanJual(ambil(r, "satuan_jual"));
    if (satuanParsed.error) {
      galat(satuanParsed.error);
      continue;
    }

    if (barcode) {
      if (/e\+/i.test(barcode)) {
        galat(`Barcode "${barcode}" rusak oleh Excel (notasi ilmiah). Format kolom barcode sebagai teks.`);
        continue;
      }
      if (barcodeTerpakai?.has(barcode)) {
        galat(`Barcode "${barcode}" sudah dipakai produk lain.`);
        continue;
      }
      const pernah = barcodeTerlihat.get(barcode);
      if (pernah) {
        galat(`Barcode "${barcode}" sama dengan baris ${pernah}.`);
        continue;
      }
      barcodeTerlihat.set(barcode, noBaris);
    }

    items.push({
      baris: noBaris,
      nama,
      kategori,
      merek: ambil(r, "merek"),
      satuan: ambil(r, "satuan") || "pcs",
      barcode,
      induk,
      atribut,
      satuanJual: satuanParsed.list.length > 0 ? satuanParsed.list : undefined,
      ...angka,
    });
  }

  if (items.length === 0 && errors.length === 0) {
    errors.push({ baris: 2, pesan: "Tidak ada baris data." });
  }
  return { items, errors };
}

/* ----- kelompokkan untuk dikirim ----- */

export type IndukImport = {
  nama: string;
  kategori: string;
  merek: string;
  varian: BarisImport[];
};

export type KelompokImport = {
  tunggal: BarisImport[];
  induk: IndukImport[];
};

export function kelompokkanImport(items: BarisImport[]): KelompokImport {
  const tunggal: BarisImport[] = [];
  const peta = new Map<string, IndukImport>();
  for (const it of items) {
    if (!it.induk) {
      tunggal.push(it);
      continue;
    }
    const kunci = `${it.induk.toLowerCase()}|${it.kategori.toLowerCase()}`;
    let g = peta.get(kunci);
    if (!g) {
      g = { nama: it.induk, kategori: it.kategori, merek: it.merek, varian: [] };
      peta.set(kunci, g);
    }
    if (!g.merek && it.merek) g.merek = it.merek;
    g.varian.push(it);
  }
  return { tunggal, induk: [...peta.values()] };
}

/**
 * Bentuk body sesuai kontrak API di ProdukPage (POST /produk).
 * SESUAIKAN nama field di sini bila ProdukSubmitPayload di ProdukDrawer berbeda.
 */
export function payloadTunggal(b: BarisImport): Record<string, unknown> {
  const satuanJual = susunSatuanJualPayload(b);
  return {
    nama: b.nama,
    kategori: b.kategori,
    merek: b.merek || undefined,
    satuan: b.satuan,
    barcode: b.barcode || undefined,
    stok: Math.round(b.stok),
    stokMin: Math.round(b.stokMin),
    hargaBeli: Math.round(b.hargaBeli),
    hargaJual: Math.round(b.hargaJual),
    ...(satuanJual ? { satuanJual } : {}),
  };
}

export function payloadInduk(g: IndukImport): Record<string, unknown> {
  return {
    nama: g.nama,
    kategori: g.kategori,
    merek: g.merek || undefined,
    satuan: g.varian[0]?.satuan ?? "pcs",
    varian: g.varian.map((v) => {
      const satuanJual = susunSatuanJualPayload(v);
      return {
        atribut: v.atribut,
        satuan: v.satuan,
        barcode: v.barcode || undefined,
        hargaBeli: Math.round(v.hargaBeli),
        hargaJual: Math.round(v.hargaJual),
        stok: Math.round(v.stok),
        stokMin: Math.round(v.stokMin),
        ...(satuanJual ? { satuanJual } : {}),
      };
    }),
  };
}