import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api-client";
import {
  backoffFor,
  CONFLICT_RETRY_BLOCKED,
  endpointForOperation,
  isConflictError,
  isUnauthorizedError,
} from "./sync";

describe("Offline sync helpers", () => {
  it("menghitung backoff bertahap hingga batas maksimum 30 menit", () => {
    expect(backoffFor(1)).toBe(60_000);
    expect(backoffFor(2)).toBe(120_000);
    expect(backoffFor(3)).toBe(240_000);
    expect(backoffFor(20)).toBe(30 * 60_000);
  });

  it("membedakan konflik bisnis (400/403/404/409/422) dari kegagalan sementara (500/429/jaringan)", () => {
    expect(isConflictError(new ApiError("Stok tidak cukup", 409))).toBe(true);
    expect(isConflictError(new ApiError("Data tidak valid", 400))).toBe(true);
    expect(isConflictError(new ApiError("Tidak diizinkan", 403))).toBe(true);
    expect(isConflictError(new ApiError("Produk tidak ditemukan", 404))).toBe(true);
    expect(isConflictError(new ApiError("Validasi gagal", 422))).toBe(true);

    expect(isConflictError(new ApiError("Server sibuk", 500))).toBe(false);
    expect(isConflictError(new ApiError("Terlalu banyak permintaan", 429))).toBe(false);
    expect(isConflictError(new Error("Failed to fetch"))).toBe(false);
  });

  it("mendeteksi sesi berakhir (401)", () => {
    expect(isUnauthorizedError(new ApiError("Unauthorized", 401))).toBe(true);
    expect(isUnauthorizedError(new ApiError("Forbidden", 403))).toBe(false);
    expect(isUnauthorizedError(new Error("Network error"))).toBe(false);
  });

  it("memetakan endpoint untuk transaksi dan pembayaran piutang", () => {
    expect(
      endpointForOperation({ type: "TRANSAKSI_CREATE", payload: {} })
    ).toBe("/transaksi");
    expect(
      endpointForOperation({ type: "TRANSAKSI", payload: {} })
    ).toBe("/transaksi");
    expect(
      endpointForOperation({
        type: "BAYAR_PIUTANG_CREATE",
        payload: { pelangganId: "plg-123" },
      })
    ).toBe("/piutang/plg-123/bayar");
    expect(
      endpointForOperation({
        type: "BAYAR_PIUTANG",
        payload: { pelangganId: "plg-456" },
      })
    ).toBe("/piutang/plg-456/bayar");
  });

  it("menetapkan penanda blokir retry otomatis untuk konflik", () => {
    expect(CONFLICT_RETRY_BLOCKED).toBe(Number.MAX_SAFE_INTEGER);
    expect(CONFLICT_RETRY_BLOCKED).toBeGreaterThan(Date.now());
  });
});
