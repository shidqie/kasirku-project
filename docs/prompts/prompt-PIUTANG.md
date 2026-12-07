# Prompt PIUTANG — Kasirku-v1

Aturan fitur Piutang/Kasbon:
1. Pembayaran mendukung 3 mode: `PER_ITEM`, `PER_NOTA`, dan `SEMUA`.
2. Validasi limit piutang per pelanggan (`limitPiutang`).
3. Status otomatis berubah ke `LUNAS` ketika sisa tagihan = 0, dan `SEBAGIAN` jika baru terbayar sebagian.
4. Mendukung ekspor daftar bon ke CSV dan PDF (print-ready).
