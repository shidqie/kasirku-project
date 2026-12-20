import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatTeleponInput, normalisasiTelepon, parseRupiah, phoneSchema, toTeleponDigits,
} from "../src/lib/validation";

describe("format input", () => {
  it("membaca nominal hasil tempel sebagai rupiah integer", () => {
    assert.equal(parseRupiah("Rp 12.500,00"), 12500);
    assert.equal(parseRupiah("10.000"), 10000);
    assert.equal(parseRupiah(""), 0);
  });
  it("menormalkan awalan telepon tanpa menggandakan kode negara", () => {
    for (const value of ["0812 3456 7890", "6281234567890", "+6281234567890", "+62081234567890"]) {
      assert.equal(normalisasiTelepon(value), "+6281234567890");
      assert.equal(toTeleponDigits(value), "81234567890");
    }
    assert.equal(formatTeleponInput("81234567890"), "0812 3456 7890");
    assert.equal(phoneSchema.safeParse("abc").success, false);
  });
});
