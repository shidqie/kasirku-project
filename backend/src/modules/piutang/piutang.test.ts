import { describe, expect, it } from "vitest";
import { StatusPiutang } from "@prisma/client";
import {
  computePiutangStatus,
  validatePiutangLimit,
} from "./piutang.service.js";

describe("Piutang service helpers", () => {
  it("menghitung status piutang dengan benar", () => {
    expect(computePiutangStatus(100000, 0)).toBe(StatusPiutang.BELUM_LUNAS);
    expect(computePiutangStatus(100000, 40000)).toBe(StatusPiutang.SEBAGIAN);
    expect(computePiutangStatus(100000, 100000)).toBe(StatusPiutang.LUNAS);
    expect(computePiutangStatus(100000, 120000)).toBe(StatusPiutang.LUNAS);
  });

  it("melempar error jika kasbon melebihi limit pelanggan", () => {
    expect(() => validatePiutangLimit(400000, 150000, 500000)).toThrow(
      /melebihi limit/i
    );
    expect(() => validatePiutangLimit(300000, 200000, 500000)).not.toThrow();
  });
});
