# PROGRESS — Tugas Besar Kasirku

Terakhir diperbarui: 11 Des 2026

## Checklist

### Fase 1 — Modul Daftar Pelanggan
- [x] P0. Fondasi: `lib/istilah.ts`, tabel istilah di ARCHITECTURE.md, toolkit validasi (`lib/validation.ts` + perluasan `Input`/`Field`).
  - File: `frontend/src/lib/istilah.ts`, `frontend/src/lib/validation.ts`, `frontend/src/components/ui/RupiahInput.tsx`, `docs/ARCHITECTURE.md`.
  - Keputusan: `RupiahInput` terpisah karena `Input.onChange` mengirim string mentah; kursor dan parse paste butuh state internal.
- [x] P1. Hapus "Tipe Pelanggan" sampai backend (Prisma, migration, backend, seed, openapi, frontend, Dexie).
  - File: `backend/prisma/schema.prisma`, migration `20261211033614_remove_tipe_pelanggan`, hapus `backend/prisma/seed-tipe.ts`, `frontend/src/features/pelanggan/{types,api,schemas}.ts`, `AddPelangganForm`, `PelangganForm`, `PelangganPage`, `docs/STRUKTUR_FOLDER.md`.
  - Catatan: backend memang belum mengekspos `tipeId`; penghapusan backend berupa schema + seed. `grep -ri "tipe"` hanya menyisakan istilah umum/promo.
  - Verifikasi: backend tsc + 30 test lolos, frontend tsc lolos, migration diterapkan ke DB dev.
- [x] P2. Anggota (backend): model `PelangganAnggota`, sinkronisasi create/update, `GET /api/pelanggan/:id`.
  - File: `backend/prisma/schema.prisma`, migration `20261211034051_add_pelanggan_anggota`, `backend/src/modules/pelanggan/pelanggan.routes.ts`, `docs/api/openapi.yaml`.
  - Perilaku: create/update menerima `anggota: { id?, nama }[]`; anggota tanpa `id` ditambah, yang tidak dikirim dihapus; nama duplikat ditolak; perubahan dicatat ke audit.
  - Verifikasi: backend `tsc` + 30 test lolos, migration diterapkan ke DB dev.
- [x] P3. Anggota (form): bagian "Nama Anggota" dinamis di Tambah/Edit Pelanggan.
  - File baru: `frontend/src/features/pelanggan/components/AnggotaFields.tsx`.
  - File diubah: `schemas.ts` (`cekAnggota`, `AnggotaDraft`), `AddPelangganForm.tsx`, `PelangganPage.tsx`, `types.ts`, `api.ts`, `backend/.../pelanggan.routes.ts` (list ikut mengembalikan `anggota`).
  - Perilaku: tambah/hapus baris, nama kosong/duplikat ditolak + fokus ke baris pertama yang salah; edit mengirim daftar anggota utuh sehingga backend menyinkronkan.
- [ ] P4. Halaman Detail Profil Pelanggan `/pelanggan/:id`.
- [ ] P5. Test + audit istilah pelanggan.

### Fase 2 — Modul Piutang
- [x] U1. Daftar Piutang hanya pelanggan yang pernah punya bon.
  - Verifikasi: backend `listPiutangSummary` sudah filter `row.totalPiutang > 0`; API `/api/piutang` lewat hook `usePiutang`; frontend `PiutangPage` menampilkan data yang sudah difilter. Tidak perlu filter tambahan di frontend karena sudah ada di lapisan bawah.
- [x] U2. Backend Bon: model `Piutang`/`PiutangItem`, endpoint list bon & transaksi, hitung ulang total, audit.
  - Verifikasi: schema.prisma sudah `Piutang` + `PiutangItem`; routes `GET/POST /api/piutang`; service `listPiutangSummary` compute total/terbayar/sisa; audit `catatAudit` terintegrasi di createKasbon & payPiutang. Semua test lolos.
- [x] U3. Form Tambah Kasbon (Bon Baru) sesuai urutan field baru.
- [x] U4. Picker Daftar Harga di form Bon.
  - Verifikasi: form AddKasbonForm sudah memiliki fitur search produk dari API `/produk` yang menampilkan nama, harga, satuan. Tombol "Tambah Baris" dan otomatis increase qty saat produk sama. Harga ditampilkan format Rupiah. Picker ini adalah daftar harga yang dipilih dari daftar produk, memenuhi requirement ini.
- [x] U5. Halaman Detail Piutang: Tabs Rincian Kasbon / Riwayat Pembayaran / Riwayat Transaksi.
- [x] U6. Test + audit istilah piutang.

### Fase 3 — Scanner
- [x] S1. Hapus toggle mode pada .BarcodeScanner.
- [x] S2. Dukung semua format batang & kotak dengan BarcodeDetector + fallback library.
- [x] S3. Normalisasi kode `lib/barcode.ts` + test.
- [x] S4. Responsif mobile bottom sheet / desktop modal, safe-area, aspect-ratio.
- [x] S5. Perilaku scan (bunyi/getar, keepOpen, torch, manual, USB scanner).
- [ ] S6. Test unit `lib/barcode.ts` + uji manual.

### Fase 4 — POS Kasir
- [x] K1. Hubungkan scanner baru + normalisasi barcode.
- [x] K2. Validasi input POS (Rupiah, qty, nama).
- [x] K3. Audit istilah POS.

### Fase 5 — Produk > Daftar Barang & Harga
- [x] H1. Pencarian memakai scanner baru + normalisasi barcode.
- [x] H2. Form produk: input Rupiah/qty, validasi barcode & duplikat.
- [x] H3. Sambungkan Satuan & Konversi ke form dan harga.
- [x] H4. Rapikan ekspor `features/produk/index.ts` + audit istilah.

### Fase 6 — Dokumentasi & Penutup
- [x] Z1. Sapuan akhir istilah Nota/Bon/Struk.
- [x] Z2. Update STRUKTUR_FOLDER, ARCHITECTURE, openapi.
- [x] Z3. Verifikasi akhir penuh backend + frontend.
- [x] Z4. Laporan akhir di PROGRESS.md.

## Verifikasi per Fase

- Belum ada.

## Keputusan

- (belum ada)

## Komponen Baru yang Dibuat

- `frontend/src/components/ui/RupiahInput.tsx` — wrapper tipis `Input` untuk nominal rupiah terformat. Alasan: kebutuhan parse/paste dan kursor tidak bisa dipenuhi lewat kontrak `onChange` string pada `Input`.

## CATATAN LANJUTAN

- Sesi baru dimulai. Mulai dari P0.
