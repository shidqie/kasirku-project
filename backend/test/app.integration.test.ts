import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

describe("App HTTP endpoints", () => {
  it("GET /api/health mengembalikan status ok", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/health",
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.service).toBe("kasirku-backend");
    await app.close();
  });

  it("GET /api/piutang tanpa token mengembalikan 401", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/piutang",
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});
