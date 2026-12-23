import type {
  KasbonView,
  ItemView,
  PengambilanView,
} from "../components/KasbonDetailDrawer";
import type { PiutangKasbon } from "../types";

/* ------------------------------------------------------------------ */
/* Adapter data: sesuaikan nama field di sini jika berbeda di types.ts */
/* Dipakai bersama oleh PiutangDetailPage dan PDF daftar piutang.      */
/* ------------------------------------------------------------------ */
export type Loose = Record<string, unknown>;

const str = (v: unknown, fallback = "-") =>
  v === undefined || v === null || v === "" ? fallback : String(v);

/** Ambil nilai bertingkat, mis. get(o, "produk.nama"). */
const get = (o: unknown, path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (acc, k) => (acc && typeof acc === "object" ? (acc as Loose)[k] : undefined),
      o,
    );

/** Ambil nilai pertama yang terisi dari beberapa kemungkinan nama field. */
export const pick = (o: unknown, paths: string[]): unknown => {
  for (const p of paths) {
    const v = get(o, p);
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
};

/** Nama bisa berupa string atau objek ({ nama } / { name }). */
export const nameOf = (v: unknown, fallback = "-"): string => {
  if (v === undefined || v === null || v === "") return fallback;
  if (typeof v === "object") {
    const n = (v as Loose).nama ?? (v as Loose).name ?? (v as Loose).username;
    return n ? String(n) : fallback;
  }
  return String(v);
};

const KASIR_PATHS = [
  "kasir",
  "namaKasir",
  "nama_kasir",
  "kasir.nama",
  "dibuatOleh",
  "createdBy",
  "user",
  "namaUser",
];
const PENGAMBIL_PATHS = [
  "diambilOleh",
  "pengambil",
  "namaPengambil",
  "nama_pengambil",
  "diambil_oleh",
  "penerima",
  "namaPenerima",
];
const kasirOf = (o: unknown, fallback = "-") => nameOf(pick(o, KASIR_PATHS), fallback);
const pengambilOf = (o: unknown, fallback = "-") => {
  for (const path of PENGAMBIL_PATHS) {
    const nama = nameOf(get(o, path), "").trim();
    if (nama && nama !== "-") return nama;
  }
  return fallback;
};

const ITEM_LIST_PATHS = ["items", "details", "detail", "barang", "produk", "itemBon"];
const itemsOf = (o: unknown): Loose[] => {
  const v = pick(o, ITEM_LIST_PATHS);
  return Array.isArray(v) ? (v as Loose[]) : [];
};

function mapItem(it: Loose, i: number): ItemView {
  const qty = Number(pick(it, ["qty", "jumlah", "kuantitas", "quantity"]) ?? 1);
  const harga = Number(
    pick(it, ["harga", "hargaSatuan", "harga_satuan", "hargaJual", "price", "produk.harga"]) ?? 0,
  );
  return {
    key: String(it.id ?? i),
    nama: nameOf(
      pick(it, [
        "nama",
        "namaProduk",
        "namaBarang",
        "namaItem",
        "nama_produk",
        "nama_barang",
        "produk.nama",
        "barang.nama",
        "product.name",
        "produk",
        "barang",
        "name",
        "deskripsi",
        "keterangan",
      ]),
    ),
    qty,
    satuan: nameOf(pick(it, ["satuan", "unit", "produk.satuan"]), "pcs"),
    harga,
    subtotal: Number(pick(it, ["subtotal", "subTotal", "sub_total", "total"]) ?? qty * harga),
  };
}

export function toKasbonView(b: PiutangKasbon, namaPelanggan: string): KasbonView {
  const x = b as unknown as Loose;
  const tanggalKasbon = (x.tanggal ?? x.createdAt ?? null) as string | null;
  const pengambilKasbon = pengambilOf(x);
  const kasirKasbon = kasirOf(x);

  let pengambilan: PengambilanView[] = [];

  const grupList = pick(x, ["pengambilan", "pengambilanBon"]);

  if (Array.isArray(grupList) && grupList.length > 0) {
    // Bentuk 1: kasbon.pengambilan = [{ tanggal, diambilOleh, kasir, items }]
    pengambilan = (grupList as Loose[]).map((g, gi) => ({
      key: String(g.id ?? gi),
      ke: Number(g.ke ?? g.urutan ?? gi + 1),
      tanggal: (g.tanggal ?? g.createdAt ?? tanggalKasbon) as string | null,
      diambilOleh: pengambilOf(g, pengambilKasbon),
      kasir: kasirOf(g, kasirKasbon),
      items: itemsOf(g).map(mapItem),
    }));
  } else {
    // Bentuk 2: kasbon.items[] dengan penanda pengambilanKe
    const groups = new Map<number, Loose[]>();
    itemsOf(x).forEach((it) => {
      const ke = Number(it.pengambilanKe ?? it.ke ?? 1);
      groups.set(ke, [...(groups.get(ke) ?? []), it]);
    });
    pengambilan = [...groups.entries()]
      .sort((a, c) => a[0] - c[0])
      .map(([ke, list]) => {
        const f = list[0] ?? {};
        return {
          key: String(ke),
          ke,
          tanggal: (f.tanggal ?? f.createdAt ?? tanggalKasbon) as string | null,
          diambilOleh: pengambilOf(f, pengambilKasbon),
          kasir: kasirOf(f, kasirKasbon),
          items: list.map(mapItem),
        };
      });
  }

  const total = Number(x.total ?? 0);
  const sisa = Number(x.sisa ?? 0);
  return {
    raw: b,
    id: String(b.id),
    kode: str(x.kodeBon, String(b.id)),
    tanggal: tanggalKasbon,
    pelanggan: namaPelanggan,
    total,
    sisa,
    dibayar: total - sisa,
    pengambilan,
    itemCount: pengambilan.reduce((a, g) => a + g.items.length, 0),
  };
}