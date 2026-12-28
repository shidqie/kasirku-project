import ExcelJS from "exceljs";
import type { ProdukGroup } from "@/features/produk/types/produk-row.types";

/* -------------------------------------------------------------------------- */
/* Konstanta & Tipe                                                           */
/* -------------------------------------------------------------------------- */

export const XLSX_HEADERS = [
  "SKU",
  "Nama Produk",
  "group_name",
  "variant_name",
  "Kategori",
  "Barcode",
  "Satuan",
  "Isi",
  "Harga Beli",
  "Harga Jual",
  "Stok",
  "Stok Minimum",
] as const;

export interface ParsedProdukRow {
  sourceFile: string;
  rowNumber: number;
  sku: string;
  namaProduk: string;
  groupName: string;
  variantName: string;
  kategori: string;
  barcode: string;
  satuan: string;
  isi: number;
  hargaBeli: number;
  hargaJual: number;
  stok: number;
  stokMin: number;
}

export interface SystemSatuanMeta {
  id: string;
  nama: string;
  faktorKonversi: number;
  hargaJual: number;
  barcode: string | null;
  isDasar: boolean;
  aktif: boolean;
}

export interface SystemProdukMeta {
  id: string;
  sku: string;
  nama: string;
  atribut: string | null;
  indukId: string | null;
  indukNama: string | null;
  kategori: string;
  barcode: string | null;
  satuan: string;
  hargaBeli: number;
  hargaJual: number;
  stok: number;
  stokMin: number;
  aktif: boolean;
  dihapus: boolean;
  isInduk: boolean;
  satuanJual: SystemSatuanMeta[];
}

export interface ImportErrorItem {
  sourceFile: string;
  rowNumber: number;
  pesan: string;
}

export interface CategorySuggestion {
  raw: string;
  normalized: string;
  count: number;
  similarTo: string | null;
}

export type PreviewItemKind =
  | "create"
  | "skip_identical"
  | "conflict_existing"
  | "add_satuan"
  | "reactivate"
  | "possible_duplicate"
  | "conflict_file";

export interface PreviewItem {
  key: string;
  kind: PreviewItemKind;
  row: ParsedProdukRow;
  altRows?: ParsedProdukRow[];
  existing?: SystemProdukMeta;
  existingSatuan?: SystemSatuanMeta;
  diffFields?: Array<{ field: string; oldVal: string; newVal: string }>;
  note?: string;
}

export interface ImportAnalysis {
  items: PreviewItem[];
  errors: ImportErrorItem[];
  warnings: string[];
  newCategories: CategorySuggestion[];
  duplicateRowsSkipped: number;
}

/* -------------------------------------------------------------------------- */
/* Helper Normalisasi & Validasi                                              */
/* -------------------------------------------------------------------------- */

export function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
}

export function formatTanggalFile(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseHargaAtauAngka(raw: unknown): number {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Math.round(raw) : 0;
  }
  const s = String(raw ?? "").trim();
  if (!s) return 0;
  // Hapus "Rp", spasi, dan pemisah ribuan titik/koma gaya Indonesia.
  const cleaned = s
    .replace(/^rp\.?\s*/i, "")
    .replace(/\s+/g, "")
    .replace(/\.(?=\d{3}(?:\D|$))/g, "")
    .replace(/,(?=\d{3}(?:\D|$))/g, "")
    .replace(/,/g, ".");
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

export function isScientificNotation(raw: string): boolean {
  const s = raw.trim();
  return /^\d+(?:[.,]\d+)?e[+-]?\d+$/i.test(s);
}

/** Jarak Levenshtein sederhana untuk deteksi salah ketik nama kategori. */
function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function findSimilarCategory(name: string, existing: string[]): string | null {
  const target = normalizeText(name);
  if (!target || target.length < 3) return null;
  let best: { name: string; dist: number } | null = null;
  for (const cat of existing) {
    const norm = normalizeText(cat);
    if (!norm || norm === target) continue;
    const dist = levenshtein(target, norm);
    const maxAllowed = target.length <= 5 ? 1 : 2;
    if (dist > 0 && dist <= maxAllowed && (!best || dist < best.dist)) {
      best = { name: cat, dist };
    }
  }
  return best?.name ?? null;
}

/* -------------------------------------------------------------------------- */
/* Export Excel (.xlsx) & CSV                                                 */
/* -------------------------------------------------------------------------- */

function flattenGroupsToRows(groups: ProdukGroup[]) {
  const rows: Array<(string | number)[]> = [];
  for (const g of groups) {
    const isVarian = g.varian.length > 0;
    const targets = isVarian ? g.varian : [g.induk];
    for (const p of targets) {
      const groupName = isVarian ? g.induk.nama : "";
      const variantName = isVarian
        ? p.atribut?.trim() ||
          (p.nama.toLowerCase().startsWith(g.induk.nama.toLowerCase())
            ? p.nama.slice(g.induk.nama.length).trim()
            : p.nama)
        : "";
      const units =
        p.satuanJual && p.satuanJual.length > 0
          ? p.satuanJual.filter((u) => u.aktif !== false)
          : [
              {
                nama: p.satuan || "Pcs",
                faktorKonversi: 1,
                hargaJual: p.hargaJual,
                barcode: p.barcode || null,
                isDasar: true,
              },
            ];
      for (const u of units) {
        rows.push([
          p.sku || "",
          p.nama || "",
          groupName,
          variantName,
          p.kategori || "Umum",
          u.barcode ?? (u.isDasar ? p.barcode || "" : ""),
          u.nama || p.satuan || "Pcs",
          Math.max(1, Math.round(u.faktorKonversi || 1)),
          Math.round(p.hargaBeli || 0),
          Math.round(u.hargaJual || p.hargaJual || 0),
          Math.round(p.stok || 0),
          Math.round(p.stokMin || 0),
        ]);
      }
    }
  }
  return rows;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function buildProdukXlsxBuffer(
  groups: ProdukGroup[],
  kategoriList: string[],
  customRows?: Array<(string | number)[]>
): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Kasirku";
  wb.created = new Date();

  const kategoriUnik = Array.from(
    new Set(kategoriList.map((k) => k.trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "id"));
  if (kategoriUnik.length === 0) kategoriUnik.push("Umum");

  /* ----- Sheet 1: Produk ----- */
  const wsProduk = wb.addWorksheet("Produk", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  wsProduk.addRow([...XLSX_HEADERS]);
  const headerRow = wsProduk.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFDC2626" },
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FF991B1B" } },
    };
  });

  const dataRows = customRows ?? flattenGroupsToRows(groups);
  for (const r of dataRows) {
    const row = wsProduk.addRow(r);
    row.getCell(1).numFmt = "@"; // SKU teks
    row.getCell(6).numFmt = "@"; // Barcode teks
    row.getCell(8).numFmt = "#,##0"; // Isi
    row.getCell(9).numFmt = "#,##0"; // Harga Beli
    row.getCell(10).numFmt = "#,##0"; // Harga Jual
    row.getCell(11).numFmt = "#,##0"; // Stok
    row.getCell(12).numFmt = "#,##0"; // Stok Minimum
  }

  // Format default kolom SKU & Barcode sebagai teks sampai baris kosong agar input baru aman.
  wsProduk.getColumn(1).numFmt = "@";
  wsProduk.getColumn(6).numFmt = "@";
  wsProduk.getColumn(8).numFmt = "#,##0";
  wsProduk.getColumn(9).numFmt = "#,##0";
  wsProduk.getColumn(10).numFmt = "#,##0";
  wsProduk.getColumn(11).numFmt = "#,##0";
  wsProduk.getColumn(12).numFmt = "#,##0";

  // Lebar kolom otomatis (pas & rapi).
  XLSX_HEADERS.forEach((h, idx) => {
    const col = wsProduk.getColumn(idx + 1);
    let maxLen = h.length;
    for (const r of dataRows) {
      const len = String(r[idx] ?? "").length;
      if (len > maxLen) maxLen = len;
    }
    col.width = Math.min(Math.max(maxLen + 4, 12), 42);
  });

  // AutoFilter baris header.
  wsProduk.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, dataRows.length + 1), column: XLSX_HEADERS.length },
  };

  /* ----- Sheet 2: Petunjuk ----- */
  const wsPetunjuk = wb.addWorksheet("Petunjuk");
  wsPetunjuk.addRow(["Kolom", "Wajib?", "Keterangan", "Contoh"]);
  wsPetunjuk.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF111827" },
    };
  });
  const petunjukRows = [
    ["SKU", "Opsional", "Kode unik produk. Produk multi-satuan memakai SKU yang sama. Kosongkan untuk produk baru.", "PRD-0001"],
    ["Nama Produk", "Wajib", "Nama produk lengkap yang tampil di Kasir.", "ABC Gula Aren"],
    ["group_name", "Opsional", "Nama produk induk jika produk memiliki varian.", "Kopi ABC"],
    ["variant_name", "Opsional", "Nama pembeda varian jika group_name diisi.", "Gula Aren"],
    ["Kategori", "Wajib (baru)", "Pilih dari dropdown atau ketik kategori baru. Untuk produk lama, kosong berarti tetap memakai kategori lama.", "Minuman"],
    ["Barcode", "Opsional", "Format teks agar angka 0 di depan tidak hilang dan tidak berubah menjadi 8,99E+12.", "0089686010718"],
    ["Satuan", "Wajib", "Nama satuan jual pada baris ini (mis. Pcs, Renceng, Dus).", "Pcs"],
    ["Isi", "Wajib", "Jumlah satuan dasar dalam satuan ini (satuan dasar = 1).", "1"],
    ["Harga Beli", "Opsional", "Angka asli tanpa simbol Rp (dalam satuan dasar).", "15000"],
    ["Harga Jual", "Wajib", "Angka asli tanpa simbol Rp.", "18000"],
    ["Stok", "Opsional", "Stok dalam satuan dasar (Isi = 1). Tidak ditimpa default saat import ulang.", "24"],
    ["Stok Minimum", "Opsional", "Batas peringatan stok menipis (dalam satuan dasar).", "5"],
  ];
  petunjukRows.forEach((r) => wsPetunjuk.addRow(r));
  wsPetunjuk.getColumn(1).width = 16;
  wsPetunjuk.getColumn(2).width = 14;
  wsPetunjuk.getColumn(3).width = 64;
  wsPetunjuk.getColumn(4).width = 20;

  /* ----- Sheet 3: Kategori ----- */
  const wsKategori = wb.addWorksheet("Kategori");
  wsKategori.addRow(["Kategori"]);
  wsKategori.getRow(1).eachCell((cell) => {
    cell.font = { bold: true };
  });
  for (const k of kategoriUnik) wsKategori.addRow([k]);
  wsKategori.getColumn(1).width = 28;

  // Dropdown Kategori pada sheet Produk (allow typing kategori baru: showErrorMessage = false).
  const lastRow = Math.max(dataRows.length + 50, 200);
  const formula = `'Kategori'!$A$2:$A$${kategoriUnik.length + 1}`;
  for (let r = 2; r <= lastRow; r += 1) {
    wsProduk.getCell(r, 5).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [formula],
      showErrorMessage: false,
      errorStyle: "information",
    };
  }

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

export async function downloadProdukXlsx(
  groups: ProdukGroup[],
  kategoriList: string[],
  filename = `daftar-harga-${formatTanggalFile()}.xlsx`
) {
  const buf = await buildProdukXlsxBuffer(groups, kategoriList);
  const blob = new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerDownload(blob, filename);
}

/** Unduh template Excel lengkap dengan contoh produk tunggal, multi-satuan, varian, dan tanpa barcode. */
export async function downloadTemplateProdukXlsx(
  kategoriList: string[],
  filename = "template-daftar-harga.xlsx"
) {
  const sampleRows: Array<(string | number)[]> = [
    ["PRD-0001", "Aqua Botol 600ml", "", "", "Minuman", "8886008101053", "Pcs", 1, 3000, 4000, 24, 6],
    ["PRD-0002", "Indomie Goreng", "", "", "Sembako", "089686010947", "Pcs", 1, 2800, 3500, 80, 10],
    ["PRD-0002", "Indomie Goreng", "", "", "Sembako", "089686010954", "Dus", 40, 2800, 128000, 80, 10],
    ["PRD-0003", "Kopi ABC Gula Aren", "Kopi ABC", "Gula Aren", "Minuman", "8991002101012", "Renceng", 1, 15000, 18000, 12, 3],
    ["PRD-0004", "Kopi ABC Kopi Susu", "Kopi ABC", "Kopi Susu", "Minuman", "8991002101029", "Renceng", 1, 15000, 18000, 10, 3],
    ["", "Beras Curah", "", "", "Sembako", "", "Kg", 1, 12000, 14000, 50, 10],
  ];
  const mergedKat = Array.from(new Set([...kategoriList, "Minuman", "Sembako"]));
  const buf = await buildProdukXlsxBuffer([], mergedKat, sampleRows);
  const blob = new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerDownload(blob, filename);
}

export function downloadProdukCsv(
  groups: ProdukGroup[],
  filename = `daftar-harga-${formatTanggalFile()}.csv`
) {
  const rows = flattenGroupsToRows(groups);
  const escapeCsv = (val: string | number) => {
    const s = String(val ?? "");
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    XLSX_HEADERS.map(escapeCsv).join(";"),
    ...rows.map((r) => r.map(escapeCsv).join(";")),
  ];
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
    type: "text/csv;charset=utf-8",
  });
  triggerDownload(blob, filename);
}

/* -------------------------------------------------------------------------- */
/* Import Excel (.xlsx) & CSV                                                 */
/* -------------------------------------------------------------------------- */

const HEADER_ALIASES: Record<string, keyof Omit<ParsedProdukRow, "sourceFile" | "rowNumber">> = {
  sku: "sku",
  kodeproduk: "sku",
  namaproduk: "namaProduk",
  nama: "namaProduk",
  groupname: "groupName",
  induk: "groupName",
  variantname: "variantName",
  atributvarian: "variantName",
  varian: "variantName",
  kategori: "kategori",
  barcode: "barcode",
  satuan: "satuan",
  isi: "isi",
  faktorkonversi: "isi",
  hargabeli: "hargaBeli",
  hargajual: "hargaJual",
  stok: "stok",
  stokminimum: "stokMin",
  stokmin: "stokMin",
};

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    const obj = val as { text?: unknown; result?: unknown; richText?: Array<{ text: string }> };
    if (Array.isArray(obj.richText)) return obj.richText.map((t) => t.text).join("").trim();
    if (obj.text !== undefined) return String(obj.text).trim();
    if (obj.result !== undefined) return String(obj.result).trim();
  }
  return String(val).trim();
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function mapRawTableToRows(
  sourceFile: string,
  headerCells: string[],
  dataRows: Array<{ rowNumber: number; cells: unknown[] }>
): { rows: ParsedProdukRow[]; errors: ImportErrorItem[] } {
  const colIndex = new Map<keyof Omit<ParsedProdukRow, "sourceFile" | "rowNumber">, number>();
  headerCells.forEach((raw, idx) => {
    const mapped = HEADER_ALIASES[normalizeHeader(raw)];
    if (mapped && !colIndex.has(mapped)) colIndex.set(mapped, idx);
  });

  if (!colIndex.has("namaProduk") || !colIndex.has("hargaJual")) {
    return {
      rows: [],
      errors: [
        {
          sourceFile,
          rowNumber: 1,
          pesan: 'Header wajib "Nama Produk" dan "Harga Jual" tidak ditemukan.',
        },
      ],
    };
  }

  const rows: ParsedProdukRow[] = [];
  const errors: ImportErrorItem[] = [];

  for (const { rowNumber, cells } of dataRows) {
    const getStr = (key: keyof Omit<ParsedProdukRow, "sourceFile" | "rowNumber">) => {
      const idx = colIndex.get(key);
      return idx === undefined ? "" : cellToString(cells[idx]);
    };
    const getRaw = (key: keyof Omit<ParsedProdukRow, "sourceFile" | "rowNumber">) => {
      const idx = colIndex.get(key);
      return idx === undefined ? "" : cells[idx];
    };

    const sku = getStr("sku");
    const namaProduk = getStr("namaProduk");
    const groupName = getStr("groupName");
    const variantName = getStr("variantName");
    const kategori = getStr("kategori").replace(/\s+/g, " ");
    const barcodeRaw = getStr("barcode");
    const satuan = getStr("satuan") || "Pcs";
    const isiRaw = parseHargaAtauAngka(getRaw("isi"));
    const isi = isiRaw > 0 ? isiRaw : 1;
    const hargaBeli = Math.max(0, parseHargaAtauAngka(getRaw("hargaBeli")));
    const hargaJual = Math.max(0, parseHargaAtauAngka(getRaw("hargaJual")));
    const stok = Math.max(0, parseHargaAtauAngka(getRaw("stok")));
    const stokMin = Math.max(0, parseHargaAtauAngka(getRaw("stokMin")));

    // Lewati baris yang benar-benar kosong.
    if (!sku && !namaProduk && !barcodeRaw && hargaJual === 0) continue;

    if (barcodeRaw && isScientificNotation(barcodeRaw)) {
      errors.push({
        sourceFile,
        rowNumber,
        pesan: `Barcode "${barcodeRaw}" berubah menjadi notasi ilmiah (8,99E+12). Format ulang kolom Barcode sebagai Teks di Excel.`,
      });
      continue;
    }

    if (!namaProduk) {
      errors.push({ sourceFile, rowNumber, pesan: "Nama Produk wajib diisi." });
      continue;
    }
    if (hargaJual <= 0) {
      errors.push({ sourceFile, rowNumber, pesan: "Harga Jual harus lebih dari 0." });
      continue;
    }

    rows.push({
      sourceFile,
      rowNumber,
      sku,
      namaProduk,
      groupName,
      variantName,
      kategori,
      barcode: barcodeRaw,
      satuan,
      isi,
      hargaBeli,
      hargaJual,
      stok,
      stokMin,
    });
  }

  return { rows, errors };
}

export async function parseProdukFile(
  file: File
): Promise<{ rows: ParsedProdukRow[]; errors: ImportErrorItem[] }> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".xls")) {
    return {
      rows: [],
      errors: [
        {
          sourceFile: file.name,
          rowNumber: 0,
          pesan: 'Format .xls lama tidak didukung. Simpan ulang file sebagai ".xlsx" di Excel.',
        },
      ],
    };
  }

  if (lowerName.endsWith(".csv")) {
    const text = (await file.text()).replace(/^\uFEFF/, "");
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) {
      return {
        rows: [],
        errors: [{ sourceFile: file.name, rowNumber: 0, pesan: "File CSV kosong." }],
      };
    }
    let startIdx = 0;
    let delimiter = lines[0].includes(";") ? ";" : ",";
    if (/^sep=(;|,)$/i.test(lines[0].trim())) {
      delimiter = lines[0].trim().slice(4);
      startIdx = 1;
    }
    const headers = parseCsvLine(lines[startIdx] ?? "", delimiter);
    const dataRows = lines.slice(startIdx + 1).map((line, i) => ({
      rowNumber: startIdx + i + 2,
      cells: parseCsvLine(line, delimiter),
    }));
    return mapRawTableToRows(file.name, headers, dataRows);
  }

  if (!lowerName.endsWith(".xlsx")) {
    return {
      rows: [],
      errors: [
        {
          sourceFile: file.name,
          rowNumber: 0,
          pesan: "Format file tidak didukung. Gunakan file .xlsx atau .csv.",
        },
      ],
    };
  }

  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const ws = wb.getWorksheet("Produk") ?? wb.worksheets[0];
    if (!ws) {
      return {
        rows: [],
        errors: [{ sourceFile: file.name, rowNumber: 0, pesan: "Workbook tidak memiliki sheet." }],
      };
    }
    const headerRow = ws.getRow(1);
    const colCount = Math.max(headerRow.cellCount, XLSX_HEADERS.length);
    const headers: string[] = [];
    for (let c = 1; c <= colCount; c += 1) {
      headers.push(cellToString(headerRow.getCell(c).value));
    }
    const dataRows: Array<{ rowNumber: number; cells: unknown[] }> = [];
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const cells: unknown[] = [];
      for (let c = 1; c <= colCount; c += 1) {
        cells.push(row.getCell(c).value);
      }
      dataRows.push({ rowNumber, cells });
    });
    return mapRawTableToRows(file.name, headers, dataRows);
  } catch {
    return {
      rows: [],
      errors: [
        {
          sourceFile: file.name,
          rowNumber: 0,
          pesan: "File .xlsx rusak atau tidak dapat dibaca.",
        },
      ],
    };
  }
}

/* -------------------------------------------------------------------------- */
/* Matching & Rekonsiliasi (10 Kondisi + Multi-File + Kategori Otomatis)      */
/* -------------------------------------------------------------------------- */

function rowFingerprint(r: ParsedProdukRow): string {
  return [
    normalizeText(r.sku),
    normalizeText(r.namaProduk),
    normalizeText(r.groupName),
    normalizeText(r.variantName),
    normalizeText(r.kategori),
    normalizeText(r.barcode),
    normalizeText(r.satuan),
    r.isi,
    r.hargaBeli,
    r.hargaJual,
    r.stok,
    r.stokMin,
  ].join("|");
}

function skuSatuanKey(sku: string, satuan: string): string {
  return `${normalizeText(sku)}::${normalizeText(satuan)}`;
}

export function analyzeImportRows(
  allRows: ParsedProdukRow[],
  parseErrors: ImportErrorItem[],
  systemProduk: SystemProdukMeta[],
  systemKategori: string[]
): ImportAnalysis {
  const errors: ImportErrorItem[] = [...parseErrors];
  const warnings: string[] = [];
  const items: PreviewItem[] = [];
  let duplicateRowsSkipped = 0;

  // Deduplikasi baris yang benar-benar identik (dalam 1 file maupun antar file).
  const seenExact = new Set<string>();
  const uniqueRows: ParsedProdukRow[] = [];
  for (const row of allRows) {
    const fp = rowFingerprint(row);
    if (seenExact.has(fp)) {
      duplicateRowsSkipped += 1;
      continue;
    }
    seenExact.add(fp);
    uniqueRows.push(row);
  }
  if (duplicateRowsSkipped > 0) {
    warnings.push(`${duplicateRowsSkipped} baris kembar persis otomatis digabung (diproses sekali).`);
  }

  // Indeks produk sistem (aktif + nonaktif/direset).
  const bySku = new Map<string, SystemProdukMeta>();
  const byBarcode = new Map<string, SystemProdukMeta>();
  const byNameVariantSatuan = new Map<string, SystemProdukMeta>();

  for (const p of systemProduk) {
    if (p.isInduk) continue;
    if (p.sku) bySku.set(normalizeText(p.sku), p);
    if (p.barcode) byBarcode.set(normalizeText(p.barcode), p);
    for (const u of p.satuanJual) {
      if (u.barcode) byBarcode.set(normalizeText(u.barcode), p);
    }
    const nvKey = `${normalizeText(p.nama)}::${normalizeText(p.atribut ?? "")}::${normalizeText(p.satuan)}`;
    if (!byNameVariantSatuan.has(nvKey)) byNameVariantSatuan.set(nvKey, p);
  }

  // Cek konflik SKU+Satuan harga beda & Barcode ganda antar produk berbeda.
  const rowsBySkuSatuan = new Map<string, ParsedProdukRow[]>();
  const barcodeOwner = new Map<string, { label: string; row: ParsedProdukRow }>();

  for (const r of uniqueRows) {
    if (r.sku) {
      const k = skuSatuanKey(r.sku, r.satuan);
      const arr = rowsBySkuSatuan.get(k) ?? [];
      arr.push(r);
      rowsBySkuSatuan.set(k, arr);
    }
    if (r.barcode) {
      const bKey = normalizeText(r.barcode);
      const label = r.sku || r.namaProduk;
      const prev = barcodeOwner.get(bKey);
      if (prev && normalizeText(prev.label) !== normalizeText(label)) {
        errors.push({
          sourceFile: r.sourceFile,
          rowNumber: r.rowNumber,
          pesan: `Barcode "${r.barcode}" dipakai dua produk berbeda: "${prev.row.namaProduk}" (${prev.row.sourceFile} baris ${prev.row.rowNumber}) dan "${r.namaProduk}" (${r.sourceFile} baris ${r.rowNumber}).`,
        });
      } else if (!prev) {
        barcodeOwner.set(bKey, { label, row: r });
      }
      const sysMatch = byBarcode.get(bKey);
      if (sysMatch && r.sku && normalizeText(sysMatch.sku) !== normalizeText(r.sku) && !sysMatch.dihapus) {
        errors.push({
          sourceFile: r.sourceFile,
          rowNumber: r.rowNumber,
          pesan: `Barcode "${r.barcode}" sudah dipakai produk lain di sistem: "${sysMatch.nama}" (SKU ${sysMatch.sku}).`,
        });
      }
    }
  }

  const fileConflictsHandled = new Set<string>();
  const kategoriCounts = new Map<string, CategorySuggestion>();
  const existingCatNorm = new Set(systemKategori.map(normalizeText));

  const trackCategory = (rawCat: string) => {
    const clean = rawCat.trim().replace(/\s+/g, " ");
    if (!clean) return;
    const norm = normalizeText(clean);
    if (existingCatNorm.has(norm)) return;
    const prev = kategoriCounts.get(norm);
    if (prev) {
      prev.count += 1;
    } else {
      kategoriCounts.set(norm, {
        raw: clean,
        normalized: norm,
        count: 1,
        similarTo: findSimilarCategory(clean, systemKategori),
      });
    }
  };

  for (const r of uniqueRows) {
    // Jika SKU+Satuan muncul > 1 kali: dalam 1 file = error bila harga beda; beda file = konflik pilih versi.
    if (r.sku) {
      const k = skuSatuanKey(r.sku, r.satuan);
      const group = rowsBySkuSatuan.get(k) ?? [];
      if (group.length > 1) {
        if (fileConflictsHandled.has(k)) continue;
        fileConflictsHandled.add(k);
        const sameFile = group.every((g) => g.sourceFile === group[0].sourceFile);
        const diffPrice = group.some(
          (g) => g.hargaJual !== group[0].hargaJual || g.hargaBeli !== group[0].hargaBeli
        );
        if (sameFile && diffPrice) {
          errors.push({
            sourceFile: r.sourceFile,
            rowNumber: r.rowNumber,
            pesan: `SKU "${r.sku}" + Satuan "${r.satuan}" muncul lebih dari sekali dengan harga berbeda dalam satu file.`,
          });
          continue;
        }
        items.push({
          key: `fileconflict:${k}`,
          kind: "conflict_file",
          row: group[0],
          altRows: group,
          note: "Data sama tetapi berbeda isi antar file. Pilih versi yang akan dipakai.",
        });
        group.forEach((g) => trackCategory(g.kategori));
        continue;
      }
    }

    // Urutan pencocokan: SKU+Satuan, lalu Barcode.
    const skuMatch = r.sku ? bySku.get(normalizeText(r.sku)) : undefined;
    const barcodeMatch = r.barcode ? byBarcode.get(normalizeText(r.barcode)) : undefined;
    const matched = skuMatch ?? barcodeMatch;

    if (matched) {
      // Kondisi 10: produk sudah direset / nonaktif
      if (matched.dihapus || !matched.aktif) {
        trackCategory(r.kategori);
        items.push({
          key: `reactivate:${matched.id}:${r.satuan}`,
          kind: "reactivate",
          row: r,
          existing: matched,
          note: matched.dihapus ? "Produk pernah direset/dihapus." : "Produk sedang nonaktif.",
        });
        continue;
      }

      const unitMatch = matched.satuanJual.find(
        (u) => normalizeText(u.nama) === normalizeText(r.satuan)
      );

      // Kondisi 4: SKU sama, Satuan beda -> tambahkan satuan baru
      if (!unitMatch) {
        trackCategory(r.kategori);
        items.push({
          key: `addsatuan:${matched.id}:${normalizeText(r.satuan)}`,
          kind: "add_satuan",
          row: r,
          existing: matched,
          note: `Satuan "${r.satuan}" (isi ${r.isi}) ditambahkan ke ${matched.nama}.`,
        });
        continue;
      }

      // Kategori kosong pada produk lama -> tetap memakai kategori lama
      const effectiveKategori = r.kategori || matched.kategori;
      trackCategory(effectiveKategori);

      const diffs: Array<{ field: string; oldVal: string; newVal: string }> = [];
      if (normalizeText(matched.nama) !== normalizeText(r.namaProduk)) {
        diffs.push({ field: "Nama", oldVal: matched.nama, newVal: r.namaProduk });
      }
      if (normalizeText(matched.kategori) !== normalizeText(effectiveKategori)) {
        diffs.push({ field: "Kategori", oldVal: matched.kategori, newVal: effectiveKategori });
      }
      if (r.isi <= 1 && matched.hargaBeli !== r.hargaBeli) {
        diffs.push({ field: "Harga Beli", oldVal: String(matched.hargaBeli), newVal: String(r.hargaBeli) });
      }
      if (unitMatch.hargaJual !== r.hargaJual) {
        diffs.push({ field: "Harga Jual", oldVal: String(unitMatch.hargaJual), newVal: String(r.hargaJual) });
      }
      const oldBarcode = (r.isi <= 1 ? matched.barcode : unitMatch.barcode) ?? "";
      if (normalizeText(oldBarcode) !== normalizeText(r.barcode)) {
        diffs.push({ field: "Barcode", oldVal: oldBarcode || "Tanpa Barcode", newVal: r.barcode || "Tanpa Barcode" });
      }
      if (matched.stokMin !== r.stokMin) {
        diffs.push({ field: "Stok Min", oldVal: String(matched.stokMin), newVal: String(r.stokMin) });
      }

      if (diffs.length === 0) {
        items.push({
          key: `skip:${matched.id}:${unitMatch.id}`,
          kind: "skip_identical",
          row: r,
          existing: matched,
          existingSatuan: unitMatch,
        });
      } else {
        items.push({
          key: `conflict:${matched.id}:${unitMatch.id}`,
          kind: "conflict_existing",
          row: { ...r, kategori: effectiveKategori },
          existing: matched,
          existingSatuan: unitMatch,
          diffFields: diffs,
        });
      }
      continue;
    }

    // Produk baru: kategori wajib diisi.
    if (!r.kategori) {
      errors.push({
        sourceFile: r.sourceFile,
        rowNumber: r.rowNumber,
        pesan: `Kategori wajib diisi untuk produk baru "${r.namaProduk}".`,
      });
      continue;
    }
    trackCategory(r.kategori);

    // Kondisi 8: nama + varian + satuan sama tanpa SKU/barcode cocok -> mungkin duplikat
    const nvKey = `${normalizeText(r.namaProduk)}::${normalizeText(r.variantName)}::${normalizeText(r.satuan)}`;
    const dupCandidate = byNameVariantSatuan.get(nvKey);
    if (dupCandidate && !dupCandidate.dihapus) {
      items.push({
        key: `posdup:${r.sourceFile}:${r.rowNumber}`,
        kind: "possible_duplicate",
        row: r,
        existing: dupCandidate,
        note: `Mirip dengan "${dupCandidate.nama}" (SKU ${dupCandidate.sku}).`,
      });
      continue;
    }

    items.push({
      key: `create:${r.sourceFile}:${r.rowNumber}`,
      kind: "create",
      row: r,
    });
  }

  return {
    items,
    errors,
    warnings,
    newCategories: Array.from(kategoriCounts.values()),
    duplicateRowsSkipped,
  };
}
