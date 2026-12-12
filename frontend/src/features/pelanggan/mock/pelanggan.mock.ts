import { fakerID_ID as faker } from "@faker-js/faker";
import type { PelangganRow } from "../types";

/**
 * Data dummy untuk `PelangganPage`.
 *
 * Field mengikuti tipe `PelangganRow` yang dipakai halaman:
 * `nama`, `telepon`, `alamat`, `limitPiutang`,
 * `totalTransaksi`, `totalBelanja`, `createdAt`.
 *
 * Selain data awal, modul ini menyediakan "store" in-memory
 * (list/create/update/delete) supaya halaman bisa dipakai tanpa backend.
 */

const KOTA = [
  "Bandung",
  "Cianjur",
  "Cimahi",
  "Padalarang",
  "Lembang",
  "Batujajar",
  "Soreang",
  "Ngamprah",
];

const LIMIT_PIUTANG = [0, 100_000, 250_000, 500_000, 1_000_000];

// Seed tetap supaya data dummy konsisten tiap kali di-generate.
faker.seed(20241208);

export function generatePelanggan(count = 30): PelangganRow[] {
  return Array.from({ length: count }, (_, index) => {
    const totalTransaksi = faker.number.int({ min: 0, max: 12 });

    const totalBelanja =
      totalTransaksi === 0
        ? 0
        : faker.number.int({ min: 15_000, max: 3_000_000 });

    const createdAt = faker.date
      .between({
        from: "2023-01-01T00:00:00.000Z",
        to: new Date().toISOString(),
      })
      .toISOString();

    return {
      id: `PLG-${String(index + 1).padStart(4, "0")}`,
      nama: faker.person.fullName(),
      telepon: `08${faker.string.numeric(10)}`,
      alamat: `${faker.location.streetAddress()}, ${faker.helpers.arrayElement(KOTA)}`,
      limitPiutang: faker.helpers.arrayElement(LIMIT_PIUTANG),
      totalTransaksi,
      totalBelanja,
      createdAt,
    };
  });
}

/** Data awal siap pakai (30 pelanggan). */
export const mockPelanggan: PelangganRow[] = generatePelanggan(30);

/* ---------------------------------------------------------------------------
 * Store in-memory untuk demo tanpa backend.
 * ------------------------------------------------------------------------- */

let store: PelangganRow[] = mockPelanggan.map((p) => ({ ...p }));
let sequence = store.length;

/** Salinan data saat ini (supaya komponen tidak memutasi store langsung). */
export function listMockPelanggan(): PelangganRow[] {
  return store.map((p) => ({ ...p }));
}

export interface PelangganInput {
  nama: string;
  telepon?: string | null;
  alamat?: string | null;
  limitPiutang: number;
}

/** Tambah pelanggan baru ke awal daftar. */
export function createMockPelanggan(input: PelangganInput): PelangganRow {
  sequence += 1;
  const row: PelangganRow = {
    id: `PLG-${String(sequence).padStart(4, "0")}`,
    nama: input.nama,
    telepon: input.telepon ?? null,
    alamat: input.alamat ?? null,
    limitPiutang: input.limitPiutang,
    totalTransaksi: 0,
    totalBelanja: 0,
    createdAt: new Date().toISOString(),
  };
  store = [row, ...store];
  return { ...row };
}

/** Ubah data pelanggan berdasarkan id. */
export function updateMockPelanggan(
  id: string,
  patch: Partial<PelangganInput>
): void {
  store = store.map((p) => (p.id === id ? { ...p, ...patch } : p));
}

/** Hapus pelanggan berdasarkan id. */
export function deleteMockPelanggan(id: string): void {
  store = store.filter((p) => p.id !== id);
}
