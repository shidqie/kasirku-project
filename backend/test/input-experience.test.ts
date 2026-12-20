import { describe, expect, it } from "vitest";
import { createKasbonSchema } from "../src/modules/piutang/piutang.schema.js";

describe("input kasbon", () => {
  const kasbon = {
    pelangganId: "pelanggan-1",
    items: [{ namaItem: "Roti", qty: 1, harga: 10000 }],
  };

  it("menyimpan nama pengambil dan mendukung nama lama", () => {
    expect(createKasbonSchema.parse({ ...kasbon, diambilOleh: "Ibu" }).diambilOleh).toBe("Ibu");
    expect(createKasbonSchema.parse({ ...kasbon, namaPengambil: "Anak" }).diambilOleh).toBe("Anak");
    expect(createKasbonSchema.parse({ ...kasbon, diambilOleh: "Ibu", namaPengambil: "Anak" }).diambilOleh).toBe("Ibu");
  });

  it("membatasi panjang nama", () => {
    expect(createKasbonSchema.safeParse({ ...kasbon, diambilOleh: "a".repeat(101) }).success).toBe(false);
  });
});
