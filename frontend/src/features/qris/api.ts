import { apiFetch } from "@/lib/api-client";
import type { PaymentSettingsConfig, QrisPaymentRecord } from "./types";

export const qrisApi = {
  getPaymentSettings() {
    return apiFetch<PaymentSettingsConfig>("/pengaturan/pembayaran");
  },
  updatePaymentSettings(payload: Partial<PaymentSettingsConfig>) {
    return apiFetch<PaymentSettingsConfig>("/pengaturan/pembayaran", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  uploadStoreQrisImage(payload: {
    filename: string;
    contentType: string;
    base64: string;
  }) {
    return apiFetch<PaymentSettingsConfig>("/pengaturan/pembayaran/qris-image", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getQrisConfig() {
    return apiFetch<PaymentSettingsConfig>("/qris/config");
  },
  createPayment(transactionId: string) {
    return apiFetch<QrisPaymentRecord>("/payments/qris", {
      method: "POST",
      body: JSON.stringify({ transactionId }),
    });
  },
  getPaymentDetail(paymentId: string) {
    return apiFetch<QrisPaymentRecord>(`/payments/qris/${paymentId}`);
  },
  uploadProof(
    paymentId: string,
    payload: { filename: string; contentType: string; base64: string }
  ) {
    return apiFetch<QrisPaymentRecord>(`/payments/qris/${paymentId}/proof`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getWaitingPayments() {
    return apiFetch<QrisPaymentRecord[]>("/payments/qris/waiting");
  },
  getOrphanPayments() {
    return apiFetch<QrisPaymentRecord[]>("/payments/qris/orphan");
  },
  linkPayment(paymentId: string, transaksiId: string) {
    return apiFetch<unknown>(`/payments/${paymentId}/tautkan`, {
      method: "POST",
      body: JSON.stringify({ transaksiId }),
    });
  },
  getPaymentHistory(status = "ALL") {
    return apiFetch<QrisPaymentRecord[]>(
      `/payments/qris/history?status=${encodeURIComponent(status)}`
    );
  },
  verifyPayment(paymentId: string) {
    return apiFetch(`/payments/qris/${paymentId}/verify`, {
      method: "POST",
      body: "{}",
    });
  },
  rejectPayment(paymentId: string, reason: string) {
    return apiFetch(`/payments/qris/${paymentId}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
  },
};
