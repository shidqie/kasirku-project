import { describe, it, expect } from "vitest";
import {
  isBarcodeDetectorSupported,
  normalisasiBarcode,
  isValidBarcode,
  ekstrakBarcodeDariTeks,
  deteksiBarcodeBarcodeDetector,
  deteksiKotakBarcodeDetector,
} from "@/lib/barcode";

describe("Barcode Detection Library", () => {
  describe("isBarcodeDetectorSupported", () => {
    it("returns false when window is undefined (SSR)", () => {
      // @ts-expect-error - testing SSR scenario
      expect(isBarcodeDetectorSupported()).toBe(false);
    });

    it("returns true when BarcodeDetector is available", () => {
      // Mock the global window object
      const originalWindow = globalThis.window;
      ;(globalThis.window = { BarcodeDetector: class {} } as any);
      expect(isBarcodeDetectorSupported()).toBe(true);
      globalThis.window = originalWindow;
    });
  });

  describe("normalisasiBarcode", () => {
    it("trim dan uppercase barcode", () => {
      expect(normalisasiBarcode("  123456  ")).toBe("123456");
      expect(normalisasiBarcode("ABC-123")).toBe("ABC-123");
      expect(normalisasiBarcode("")).toBe("");
    });

    it("menghapus spasi dalam barcode", () => {
      expect(normalisasiBarcode("1 2 3 4 5 6")).toBe("123456");
    });
  });

  describe("isValidBarcode", () => {
    it("mengembalikan true untuk barcode valid", () => {
      expect(isValidBarcode("123456")).toBe(true);
      expect(isValidBarcode("ABC123")).toBe(true);
      expect(isValidBarcode("123 ABC")).toBe(true);
    });

    it("mengembalikan false untuk barcode kosong", () => {
      expect(isValidBarcode("")).toBe(false);
      expect(isValidBarcode("   ")).toBe(false);
    });

    it("mengembalikan false untuk karakter khusus", () => {
      expect(isValidBarcode("!@#$")).toBe(false);
      expect(isValidBarcode("abc-def")).toBe(false); // dash not allowed after normalize
    });
  });

  describe("ekstrakBarcodeDariTeks", () => {
    it("mengekstrak barcode dari teks dengan pola angka di akhir", () => {
      expect(ekstrakBarcodeDariTeks("Barcode 123456")).toBe("123456");
      expect(ekstrakBarcodeDariTeks("ID:123456")).toBe("123456");
    });

    it("mengekstrak barcode dari teks dengan pola alfanumerik", () => {
      expect(ekstrakBarcodeDariTeks("Produk ABC123")).toBe("ABC123");
    });

    it("mengembalikan null jika tidak ditemukan", () => {
      expect(ekstrakBarcodeDariTeks("Tidak ada barcode di sini")).toBeNull();
      expect(ekstrakBarcodeDariTeks("")).toBeNull();
    });
  });

  describe("deteksiBarcodeBarcodeDetector", () => {
    it("mengembalikan null ketika BarcodeDetector tidak didukung", async () => {
      // Mock window without BarcodeDetector
      const originalWindow = globalThis.window;
      ;(globalThis.window = {} as any);
      const result = await deteksiBarcodeBarcodeDetector("123456");
      expect(result).toBeNull();
      globalThis.window = originalWindow;
    });

    it("mengembalikan null ketika ekstrak dari teks gagal", async () => {
      const result = await deteksiBarcodeBarcodeDetector("Random text without barcode");
      expect(result).toBeNull();
    });
  });

  describe("deteksiKotakBarcodeDetector", () => {
    it("mengembalikan null ketika BarcodeDetector tidak didukung", async () => {
      const originalWindow = globalThis.window;
      ;(globalThis.window = {} as any);
      const result = await deteksiKotakBarcodeDetector("123456");
      expect(result).toBeNull();
      globalThis.window = originalWindow;
    });
  });
});
