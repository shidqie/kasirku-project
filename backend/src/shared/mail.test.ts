import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../config/env.js";
import {
  sendAccountApprovedEmail,
  sendAccountRejectedEmail,
  sendPasswordChangedEmail,
  sendPasswordResetEmail,
  sendVerificationCodeEmail,
} from "./mail.js";

const originalKey = env.RESEND_API_KEY;
const originalFetch = globalThis.fetch;

function mockResend(ok = true, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok,
    status,
  } as Response);
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

function sentBody(fetchMock: ReturnType<typeof mockResend>) {
  const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
  return JSON.parse(String(init.body)) as {
    from: string;
    to: string[];
    subject: string;
    html: string;
    text: string;
  };
}

beforeEach(() => {
  env.RESEND_API_KEY = "re_test_kunci_rahasia";
});

afterEach(() => {
  env.RESEND_API_KEY = originalKey;
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("Layanan email Resend", () => {
  it("mengirim email verifikasi berisi kode 6 digit dalam HTML dan teks", async () => {
    const fetchMock = mockResend();
    await sendVerificationCodeEmail("pendaftar@example.com", "042917");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer re_test_kunci_rahasia"
    );

    const body = sentBody(fetchMock);
    expect(body.to).toEqual(["pendaftar@example.com"]);
    expect(body.subject).toContain("042917");
    expect(body.html).toContain("042917");
    expect(body.text).toContain("042917");
    expect(body.html).toContain("10 menit");
  });

  it("mengirim tautan reset password dengan masa berlaku 15 menit", async () => {
    const fetchMock = mockResend();
    const url = "https://kasirku.example/reset-password?token=abc";
    await sendPasswordResetEmail("user@example.com", url);

    const body = sentBody(fetchMock);
    expect(body.subject.toLowerCase()).toContain("kata sandi");
    expect(body.html).toContain("15 menit");
    expect(body.text).toContain(url);
    expect(body.text).toContain("15 menit");
  });

  it("mengirim email persetujuan, penolakan dengan alasan, dan perubahan password", async () => {
    const approved = mockResend();
    await sendAccountApprovedEmail("a@example.com", "Budi");
    expect(sentBody(approved).html).toContain("Budi");
    expect(sentBody(approved).text).toContain("/login");

    vi.restoreAllMocks();
    const rejected = mockResend();
    await sendAccountRejectedEmail("b@example.com", "Sari", "Data toko belum lengkap");
    expect(sentBody(rejected).html).toContain("Data toko belum lengkap");
    expect(sentBody(rejected).text).toContain("Data toko belum lengkap");

    vi.restoreAllMocks();
    const changed = mockResend();
    await sendPasswordChangedEmail("c@example.com", "Andi");
    expect(sentBody(changed).subject.toLowerCase()).toContain("telah diubah");
    expect(sentBody(changed).text).toContain("Andi");
  });

  it("melempar error saat Resend menolak tanpa mencetak kunci API", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = mockResend(false, 500);

    await expect(
      sendVerificationCodeEmail("x@example.com", "123456")
    ).rejects.toThrow("500");

    const logged = JSON.stringify([
      ...errorSpy.mock.calls,
      ...warnSpy.mock.calls,
    ]);
    expect(logged).not.toContain("re_test_kunci_rahasia");
    expect(logged).not.toContain("123456");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("melewati pengiriman tanpa kunci API di non-produksi dan gagal di produksi", async () => {
    env.RESEND_API_KEY = undefined;
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = mockResend();

    await expect(
      sendVerificationCodeEmail("x@example.com", "123456")
    ).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalled();

    const originalNodeEnv = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      await expect(
        sendVerificationCodeEmail("x@example.com", "123456")
      ).rejects.toThrow("RESEND_API_KEY");
    } finally {
      env.NODE_ENV = originalNodeEnv;
    }
  });
});
