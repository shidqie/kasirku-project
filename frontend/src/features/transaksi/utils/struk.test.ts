import { describe, expect, it } from "vitest";
import type { ProfilToko } from "@/lib/profileToko";
import type { TransaksiDTO } from "../types";
import {
  barisRingkasan,
  buildStrukText,
  formatWaktuWib,
  namaFileStruk,
  normalisasiNomorWhatsApp,
  tautanWhatsApp,
} from "./struk";

const profil: ProfilToko = {
  namaToko: "Toko Uji",
  pemilik: "Pemilik",
  jenisUsaha: "Toko Kelontong",
  deskripsi: "",
  telepon: "08123456789",
  email: "",
  alamat: "Jl. Merdeka No. 1",
  kelurahan: "",
  kecamatan: "",
  kota: "",
  provinsi: "",
  kodePos: "",
  jamBuka: "08:00",
  jamTutup: "21:00",
  hariLibur: "",
  hariOperasional: ["Senin"],
  logo: null,
};

function transaksi(overrides: Partial<TransaksiDTO> = {}): TransaksiDTO {
  return {
    id: "trx-1",
    kode: "TRX-00125",
    createdAt: "2026-12-20T07:05:00.000Z",
    paymentStatus: "PAID",
    metodeBayar: "TUNAI",
    subtotal: 50_000,
    diskon: 5_000,
    total: 45_000,
    bayar: 50_000,
    kembalian: 5_000,
    pelanggan: { id: "pel-1", nama: "Budi", telepon: "081234567890" },
    user: { id: "usr-1", nama: "Akhfa" },
    items: [
      {
        id: "it-1",
        transaksiId: "trx-1",
        produkId: "p-1",
        namaProduk: "Kopi Susu",
        qty: 2,
        harga: 25_000,
        subtotal: 50_000,
        jumlahJual: 2,
        satuan: "Botol",
        hargaSatuan: 25_000,
      },
    ],
    payments: [],
    ...overrides,
  };
}

describe("Struk digital", () => {
  it("menormalkan nomor WhatsApp 08, 62, dan +62", () => {
    expect(normalisasiNomorWhatsApp("0812-3456-7890")).toBe("6281234567890");
    expect(normalisasiNomorWhatsApp("6281234567890")).toBe("6281234567890");
    expect(normalisasiNomorWhatsApp("+62 812 3456 7890")).toBe("6281234567890");
    expect(normalisasiNomorWhatsApp("81234567890")).toBe("6281234567890");
    expect(normalisasiNomorWhatsApp("0812")).toBeNull();
    expect(normalisasiNomorWhatsApp("1234567890")).toBeNull();
    expect(normalisasiNomorWhatsApp("")).toBeNull();
  });

  it("memakai nama file dari nomor transaksi", () => {
    expect(namaFileStruk("TRX-00125")).toBe("Struk-TRX-00125.png");
    expect(namaFileStruk("TRX/001 25")).toBe("Struk-TRX-001-25.png");
  });

  it("membentuk tautan WhatsApp dengan pesan terenkode", () => {
    const url = tautanWhatsApp("6281234567890", "Struk TRX-00125\nTotal: Rp 45.000");
    expect(url.startsWith("https://wa.me/6281234567890?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1])).toContain("Total: Rp 45.000");
  });

  it("menyusun tulisan struk tunai dengan diskon dan kembalian", () => {
    const teks = buildStrukText(transaksi(), profil).replace(/\u00a0/g, " ");
    expect(teks).toContain("Toko Uji");
    expect(teks).toContain("Jl. Merdeka No. 1");
    expect(teks).toContain("Telp: 08123456789");
    expect(teks).toContain("No. Transaksi: TRX-00125");
    expect(teks).toContain("Kasir: Akhfa");
    expect(teks).toContain("Pelanggan: Budi");
    expect(teks).toContain("Kopi Susu");
    expect(teks).toContain("2 Botol x Rp 25.000 = Rp 50.000");
    expect(teks).toContain("Diskon: -Rp 5.000");
    expect(teks).toContain("*Total: Rp 45.000*");
    expect(teks).toContain("Metode: Tunai");
    expect(teks).toContain("Uang diterima: Rp 50.000");
    expect(teks).toContain("Kembalian: Rp 5.000");
    expect(teks).not.toMatch(/token|secret/i);
  });

  it("tidak menampilkan pelanggan kosong dan kembalian untuk non-tunai", () => {
    const teks = buildStrukText(
      transaksi({
        metodeBayar: "QRIS",
        pelanggan: null,
        bayar: 0,
        kembalian: 0,
        diskon: 0,
      }),
      profil
    );
    expect(teks).not.toContain("Pelanggan:");
    expect(teks).not.toContain("Kembalian:");
    expect(teks).not.toContain("Uang diterima:");
    expect(teks).toContain("Metode: QRIS");
  });

  it("menghitung ringkasan dari nominal transaksi tersimpan", () => {
    const t = transaksi({
      metodeBayar: "KASBON",
      bayar: 0,
      kembalian: 0,
      diskon: 0,
      items: Array.from({ length: 12 }, (_, i) => ({
        id: `it-${i}`,
        transaksiId: "trx-1",
        produkId: `p-${i}`,
        namaProduk: `Barang ${i + 1}`,
        qty: 1,
        harga: 4_166,
        subtotal: 4_166,
      })),
    });
    const ringkasan = barisRingkasan(t).map((r) => ({
      ...r,
      nilai: r.nilai.replace(/\u00a0/g, " "),
    }));
    expect(ringkasan.find((r) => r.label === "Subtotal")?.nilai).toBe("Rp 50.000");
    expect(ringkasan.some((r) => r.label === "Diskon")).toBe(false);
    expect(ringkasan.find((r) => r.label === "Total")?.nilai).toBe("Rp 45.000");
    expect(ringkasan.some((r) => r.label === "Kembalian")).toBe(false);
  });

  it("menampilkan waktu WIB", () => {
    expect(formatWaktuWib("2026-12-20T07:05:00.000Z")).toContain("14.05 WIB");
  });
});
