import { prisma } from "../shared/db.js";
import { cekStatusProvider } from "../shared/qris-provider.js";
import { settleQrisResult } from "../modules/payments/payments.service.js";

/**
 * Job periodik: cek status QRIS dinamis yang masih PENDING ke provider
 * (bila terpasang) dan tandai kedaluwarsa lokal. Idempoten dengan webhook.
 */
export function startQrisHeartbeatJob() {
  return setInterval(async () => {
    try {
      const pending = await prisma.payment.findMany({
        where: { jenis: "DINAMIS", status: "PENDING" },
        take: 50,
        orderBy: { createdAt: "asc" },
      });

      for (const payment of pending) {
        const referensi = payment.referensiProvider ?? payment.paymentReference;
        const result = await cekStatusProvider(referensi);

        if (result && result.status !== "PENDING") {
          await settleQrisResult({
            referensiProvider: referensi,
            nominal: result.nominal ?? payment.amount,
            status: result.status,
            nomorReferensi: result.nomorReferensi,
            issuer: result.issuer,
            namaPembayar: result.namaPembayar,
            dibayarPada: result.dibayarPada,
            payloadMentah: result.payloadMentah,
          });
        } else if (payment.kedaluwarsaPada && payment.kedaluwarsaPada.getTime() < Date.now()) {
          await prisma.payment.update({
            where: { id: payment.id },
            data: { status: "EXPIRED" },
          });
        }
      }
    } catch {
      // Jangan pernah menghentikan interval karena satu error tak terduga.
    }
  }, 60_000);
}
