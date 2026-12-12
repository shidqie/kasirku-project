import { qrisApi } from "./api";

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error("Gagal membaca berkas."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Unggah bukti dari Quick QRIS. `url` adalah object URL lokal (blob) yang
 * dibuat saat kasir memilih berkas; isinya dibaca ulang lalu dikirim sebagai
 * base64 ke endpoint bukti QRIS.
 */
export async function uploadQuickQrisProof(
  paymentId: string,
  proof: { name: string; url: string }
): Promise<void> {
  const res = await fetch(proof.url);
  if (!res.ok) throw new Error("Gagal membaca berkas bukti.");
  const blob = await res.blob();
  const base64 = await blobToBase64(blob);
  await qrisApi.uploadProof(paymentId, {
    filename: proof.name,
    contentType: blob.type || "image/png",
    base64,
  });
}
