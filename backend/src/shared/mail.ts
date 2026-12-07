import { env } from "../config/env.js";

export async function sendPasswordResetEmail(
  to: string,
  resetUrl: string
): Promise<void> {
  if (!env.RESEND_API_KEY) {
    // Jangan pernah log token atau resetUrl; hanya beri info di mode non-produksi
    if (env.NODE_ENV !== "production") {
      console.warn("RESEND_API_KEY belum diisi; pengiriman email reset password dilewati.");
    }
    return;
  }

  const html = `
    <div style="font-family:system-ui,sans-serif;color:#111827;line-height:1.5">
      <p>Halo,</p>
      <p>Kami menerima permintaan untuk mengatur ulang kata sandi akun Kasirku Anda.</p>
      <p><a href="${resetUrl}" style="display:inline-block;padding:10px 16px;background:#3B82F6;color:#fff;text-decoration:none;border-radius:8px;font-weight:500">Atur Ulang Kata Sandi</a></p>
      <p>Tautan ini berlaku selama 30 menit.</p>
      <p style="color:#6B7280;font-size:13px">Abaikan email ini jika bukan kamu yang meminta.</p>
    </div>
  `.trim();

  const text = [
    "Halo,",
    "",
    "Kami menerima permintaan untuk mengatur ulang kata sandi akun Kasirku Anda.",
    `Buka tautan berikut (berlaku 30 menit): ${resetUrl}`,
    "",
    "Abaikan email ini jika bukan kamu yang meminta.",
  ].join("\n");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: [to],
      subject: "Atur ulang kata sandi Kasirku",
      html,
      text,
    }),
  });

  if (!res.ok) {
    throw new Error(`Gagal mengirim email melalui Resend (${res.status})`);
  }
}
