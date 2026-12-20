import { describe, expect, it } from "vitest";
import {
  BACKUP_FORMAT_VERSION,
  computeBackupChecksum,
  findForbiddenKey,
  validateBackupPayload,
} from "./backup.service.js";

describe("backup.service (unit terisolasi, tanpa tulis ke DB produksi)", () => {
  it("menghitung checksum SHA-256 secara deterministik", () => {
    const sample = { produk: [{ id: "p1", nama: "ABC Gula Aren", hargaJual: 18000 }] };
    const a = computeBackupChecksum(sample);
    const b = computeBackupChecksum(sample);
    expect(a).toHaveLength(64);
    expect(a).toBe(b);
  });

  it("mendeteksi kunci rahasia di dalam objek backup secara rekursif", () => {
    expect(findForbiddenKey({ data: { user: [{ passwordHash: "abc" }] } })).toBe("passwordHash");
    expect(findForbiddenKey({ data: { nested: { JWT_SECRET: "xyz" } } })).toBe("JWT_SECRET");
    expect(findForbiddenKey({ data: { produk: [{ id: "1", nama: "Teh" }] } })).toBeNull();
  });

  it("menolak file backup rusak atau bukan objek JSON", async () => {
    const res = await validateBackupPayload("bukan-json");
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);
  });

  it("menolak versi format backup yang tidak didukung", async () => {
    const data = { produk: [] };
    const res = await validateBackupPayload({
      formatVersion: "9.9.9",
      checksum: computeBackupChecksum(data),
      data,
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes("tidak didukung"))).toBe(true);
  });

  it("menolak checksum integritas yang tidak cocok", async () => {
    const res = await validateBackupPayload({
      formatVersion: BACKUP_FORMAT_VERSION,
      checksum: "0".repeat(64),
      data: { produk: [{ id: "p1" }] },
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.toLowerCase().includes("checksum"))).toBe(true);
  });

  it("menolak file backup yang mengandung field rahasia", async () => {
    const data = { produk: [{ id: "p1", passwordHash: "rahasia" }] };
    const res = await validateBackupPayload({
      formatVersion: BACKUP_FORMAT_VERSION,
      checksum: computeBackupChecksum(data),
      data,
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes("passwordHash"))).toBe(true);
  });

  it("menolak tabel yang tidak dikenali di dalam data backup", async () => {
    const data = { user: [{ id: "u1", passwordHash: "x" }] };
    const res = await validateBackupPayload({
      formatVersion: BACKUP_FORMAT_VERSION,
      checksum: computeBackupChecksum(data),
      data,
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes("tidak dikenali"))).toBe(true);
  });

  it("menolak ID duplikat di dalam satu tabel backup", async () => {
    const data = { produk: [{ id: "p1" }, { id: "p1" }] };
    const res = await validateBackupPayload({
      formatVersion: BACKUP_FORMAT_VERSION,
      checksum: computeBackupChecksum(data),
      data,
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.toLowerCase().includes("duplikat"))).toBe(true);
  });

  it("menolak baris tabel tanpa ID valid", async () => {
    const data = { produk: [{ nama: "Tanpa ID" }] };
    const res = await validateBackupPayload({
      formatVersion: BACKUP_FORMAT_VERSION,
      checksum: computeBackupChecksum(data),
      data,
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes("tanpa objek/ID"))).toBe(true);
  });
});
