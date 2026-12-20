import { env } from "../config/env.js";

/**
 * Layanan email terpusat Kasirku.
 * Semua pengiriman lewat Resend dan semua template memakai layout yang sama,
 * dengan versi HTML dan teks polos. Kunci API, kode OTP, dan tautan mentah
 * tidak pernah dicatat ke log.
 */

const BRAND = {
  background: "#faf9f5",
  surface: "#ffffff",
  text: "#141413",
  muted: "#73726c",
  border: "#e6e4dd",
  action: "#141413",
  actionText: "#faf9f5",
} as const;

const FROM = env.EMAIL_FROM ?? env.MAIL_FROM;

const baseUrl = () => env.APP_URL.replace(/\/$/, "");

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function layout(preheader: string, content: string): string {
  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Kasirku</title>
  </head>
  <body style="margin:0;padding:0;background:${BRAND.background};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.background};padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:${BRAND.surface};border:1px solid ${BRAND.border};border-radius:12px;">
            <tr>
              <td style="padding:24px 24px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:${BRAND.text};">
                <p style="margin:0;font-size:14px;font-weight:600;letter-spacing:0.01em;">Kasirku</p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 24px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:${BRAND.text};font-size:15px;line-height:1.6;">
                ${content}
              </td>
            </tr>
            <tr>
              <td style="padding:0 24px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:${BRAND.muted};font-size:12px;line-height:1.6;border-top:1px solid ${BRAND.border};">
                <p style="margin:16px 0 0;">Email ini dikirim otomatis oleh Kasirku. Jangan balas email ini.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function actionButton(label: string, url: string): string {
  return `<a href="${escapeHtml(url)}" style="display:inline-block;margin:8px 0;padding:11px 18px;background:${BRAND.action};color:${BRAND.actionText};text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">${escapeHtml(label)}</a>`;
}

interface EmailMessage {
  subject: string;
  html: string;
  text: string;
}

async function sendEmail(to: string, message: EmailMessage): Promise<void> {
  if (!env.RESEND_API_KEY) {
    if (env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY belum diisi.");
    }
    console.warn("RESEND_API_KEY belum diisi; pengiriman email dilewati.");
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM,
      to: [to],
      subject: message.subject,
      html: message.html,
      text: message.text,
    }),
  });

  if (!res.ok) {
    throw new Error(`Gagal mengirim email melalui Resend (${res.status})`);
  }
}

export async function sendVerificationCodeEmail(
  to: string,
  code: string
): Promise<void> {
  const html = layout(
    `Kode verifikasi Kasirku: ${code}`,
    `<p style="margin:0 0 12px;">Halo,</p>
     <p style="margin:0 0 16px;">Gunakan kode berikut untuk memverifikasi email akun Kasirku kamu.</p>
     <p style="margin:0 0 16px;padding:14px 18px;background:${BRAND.background};border:1px solid ${BRAND.border};border-radius:8px;font-size:28px;font-weight:700;letter-spacing:8px;text-align:center;color:${BRAND.text};">${escapeHtml(code)}</p>
     <p style="margin:0 0 8px;">Kode berlaku 10 menit dan hanya bisa dipakai sekali.</p>
     <p style="margin:0;color:${BRAND.muted};font-size:13px;">Abaikan email ini jika kamu tidak mendaftar di Kasirku.</p>`
  );

  const text = [
    "Halo,",
    "",
    "Gunakan kode berikut untuk memverifikasi email akun Kasirku kamu:",
    code,
    "",
    "Kode berlaku 10 menit dan hanya bisa dipakai sekali.",
    "Abaikan email ini jika kamu tidak mendaftar di Kasirku.",
  ].join("\n");

  await sendEmail(to, {
    subject: `Kode verifikasi Kasirku: ${code}`,
    html,
    text,
  });
}

export async function sendAccountApprovedEmail(
  to: string,
  nama: string
): Promise<void> {
  const loginUrl = `${baseUrl()}/login`;
  const sapaan = escapeHtml(nama);

  const html = layout(
    "Pendaftaran Kasirku kamu disetujui",
    `<p style="margin:0 0 12px;">Halo ${sapaan},</p>
     <p style="margin:0 0 16px;">Pendaftaran akun Kasirku kamu sudah disetujui admin. Kamu bisa masuk sekarang.</p>
     ${actionButton("Masuk ke Kasirku", loginUrl)}
     <p style="margin:12px 0 0;color:${BRAND.muted};font-size:13px;">Jika kamu tidak merasa mendaftar, hubungi admin toko.</p>`
  );

  const text = [
    `Halo ${nama},`,
    "",
    "Pendaftaran akun Kasirku kamu sudah disetujui admin. Kamu bisa masuk sekarang.",
    loginUrl,
    "",
    "Jika kamu tidak merasa mendaftar, hubungi admin toko.",
  ].join("\n");

  await sendEmail(to, {
    subject: "Pendaftaran Kasirku disetujui",
    html,
    text,
  });
}

export async function sendAccountRejectedEmail(
  to: string,
  nama: string,
  reason: string
): Promise<void> {
  const daftarUrl = `${baseUrl()}/daftar`;
  const alasan = escapeHtml(reason);

  const html = layout(
    "Pendaftaran Kasirku belum disetujui",
    `<p style="margin:0 0 12px;">Halo ${escapeHtml(nama)},</p>
     <p style="margin:0 0 12px;">Pendaftaran akun Kasirku kamu belum disetujui admin.</p>
     <p style="margin:0 0 16px;padding:12px 14px;background:${BRAND.background};border:1px solid ${BRAND.border};border-radius:8px;"><strong>Alasan:</strong> ${alasan}</p>
     <p style="margin:0 0 16px;">Kamu bisa mendaftar ulang dengan data yang sudah diperbaiki.</p>
     ${actionButton("Daftar ulang", daftarUrl)}`
  );

  const text = [
    `Halo ${nama},`,
    "",
    "Pendaftaran akun Kasirku kamu belum disetujui admin.",
    `Alasan: ${reason}`,
    "",
    "Kamu bisa mendaftar ulang dengan data yang sudah diperbaiki.",
    daftarUrl,
  ].join("\n");

  await sendEmail(to, {
    subject: "Pendaftaran Kasirku belum disetujui",
    html,
    text,
  });
}

export async function sendPasswordResetEmail(
  to: string,
  resetUrl: string
): Promise<void> {
  const html = layout(
    "Atur ulang kata sandi Kasirku",
    `<p style="margin:0 0 12px;">Halo,</p>
     <p style="margin:0 0 16px;">Kami menerima permintaan untuk mengatur ulang kata sandi akun Kasirku kamu.</p>
     ${actionButton("Atur ulang kata sandi", resetUrl)}
     <p style="margin:12px 0 8px;">Tautan ini berlaku 15 menit dan hanya bisa dipakai sekali.</p>
     <p style="margin:0;color:${BRAND.muted};font-size:13px;">Abaikan email ini jika kamu tidak meminta pengaturan ulang kata sandi.</p>`
  );

  const text = [
    "Halo,",
    "",
    "Kami menerima permintaan untuk mengatur ulang kata sandi akun Kasirku kamu.",
    `Buka tautan berikut (berlaku 15 menit): ${resetUrl}`,
    "",
    "Abaikan email ini jika kamu tidak meminta pengaturan ulang kata sandi.",
  ].join("\n");

  await sendEmail(to, {
    subject: "Atur ulang kata sandi Kasirku",
    html,
    text,
  });
}

export async function sendPasswordChangedEmail(
  to: string,
  nama: string
): Promise<void> {
  const loginUrl = `${baseUrl()}/login`;

  const html = layout(
    "Kata sandi Kasirku kamu telah diubah",
    `<p style="margin:0 0 12px;">Halo ${escapeHtml(nama)},</p>
     <p style="margin:0 0 16px;">Kata sandi akun Kasirku kamu baru saja diubah. Semua sesi lama sudah diakhiri.</p>
     <p style="margin:0 0 16px;">Jika kamu tidak melakukan perubahan ini, segera atur ulang kata sandi dan hubungi admin toko.</p>
     ${actionButton("Masuk ke Kasirku", loginUrl)}`
  );

  const text = [
    `Halo ${nama},`,
    "",
    "Kata sandi akun Kasirku kamu baru saja diubah. Semua sesi lama sudah diakhiri.",
    "Jika kamu tidak melakukan perubahan ini, segera atur ulang kata sandi dan hubungi admin toko.",
    loginUrl,
  ].join("\n");

  await sendEmail(to, {
    subject: "Kata sandi Kasirku telah diubah",
    html,
    text,
  });
}
