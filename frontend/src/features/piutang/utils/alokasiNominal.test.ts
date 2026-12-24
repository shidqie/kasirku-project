import { describe, expect, it } from "vitest";
import { alokasiNominal } from "./alokasiNominal";

describe("alokasiNominal", () => {
  const daftar = [
    { id: "baru", sisa: 150_000, tanggal: "2026-01-02T00:00:00.000Z" },
    { id: "lama", sisa: 100_000, tanggal: "2026-01-01T00:00:00.000Z" },
  ];

  it("membayar penuh kasbon paling lama lebih dulu lalu sisanya ke kasbon berikutnya", () => {
    expect(alokasiNominal(daftar, 120_000)).toEqual([
      { id: "lama", jumlah: 100_000 },
      { id: "baru", jumlah: 20_000 },
    ]);
  });

  it("membayar sebagian tanpa melebihi nominal", () => {
    expect(alokasiNominal(daftar, 40_000)).toEqual([{ id: "lama", jumlah: 40_000 }]);
  });

  it("membatasi total alokasi pada sisa seluruh kasbon", () => {
    expect(alokasiNominal(daftar, 999_999)).toEqual([
      { id: "lama", jumlah: 100_000 },
      { id: "baru", jumlah: 150_000 },
    ]);
  });

  it("mengabaikan nominal nol atau negatif", () => {
    expect(alokasiNominal(daftar, 0)).toEqual([]);
    expect(alokasiNominal(daftar, -5)).toEqual([]);
  });
});
