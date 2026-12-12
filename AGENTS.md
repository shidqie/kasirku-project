# AGENTS.md — Kasirku

Pedoman wajib untuk AI coding agent yang bekerja di repo ini. Baca seluruh file ini sebelum mengubah kode. Jika instruksi prompt bertentangan dengan file ini, ikuti file ini kecuali prompt secara eksplisit menyatakan pengecualian.

## 1. Gambaran Proyek

Kasirku adalah aplikasi kasir (POS) untuk toko ritel: transaksi, produk & harga, stok, pelanggan, piutang/kasbon, QRIS, dan laporan. Bahasa UI dan istilah domain: **Bahasa Indonesia**.

| Bagian | Stack |
|---|---|
| `frontend/` | Vite + React + TypeScript + Tailwind v4, Zustand, Dexie (offline), PWA |
| `backend/` | Fastify + TypeScript + Prisma + Zod |
| `docs/` | OpenAPI, prompt, prototype, dokumentasi arsitektur |

Dokumen rujukan: `docs/ARCHITECTURE.md`, `docs/REUSABLE_COMPONENTS.md`, `docs/STRUKTUR_FOLDER.md`, `docs/TECH_STACK.md`, `docs/api/openapi.yaml`.

## 2. Perintah

```bash
# Backend (jalankan dari folder backend/)
cd backend
npm install
npm run prisma:generate     # wajib setelah schema.prisma berubah
npm run prisma:migrate      # buat & jalankan migrasi lokal (prisma migrate dev)
npm run prisma:seed         # data contoh (tsx prisma/seed.ts)
npm run dev                 # tsx watch src/server.ts
npm run build               # tsc -p tsconfig.json — wajib lolos
npm test                    # vitest run — wajib lulus

# Frontend
cd frontend
npm install
npm run dev
npx tsc --noEmit            # wajib lolos
npm run build               # wajib sukses
```

Sebelum menyatakan tugas selesai, jalankan `tsc` dan test di bagian yang diubah dan laporkan hasilnya.

## 3. Aturan Umum

- Ubah hanya yang diminta. Jangan refaktor, rename, atau pindahkan file di luar cakupan tugas.
- Jangan menambah dependency baru tanpa menyebutkan alasannya di laporan akhir.
- Dependency dipasang di package.json milik bagian yang memakainya (`backend/` atau `frontend/`). `package.json` di root hanya untuk `neon.ts` dan tooling lintas proyek; jangan menambah library aplikasi di sana.
- Backend memakai ESM (`"type": "module"`): gunakan `import`/`export`, bukan `require`.
- Jangan menyentuh `.env`, `.env.local`, `.neon`, atau rahasia apa pun. Variabel baru ditambahkan ke `.env.example`.
- Jangan menghapus data transaksi/keuangan. Pembatalan dan refund hanya mengubah status.
- TypeScript strict: tidak ada `any`, `@ts-ignore`, atau non-null assertion (`!`) tanpa alasan tertulis.
- Penamaan domain memakai Bahasa Indonesia (`pelanggan`, `piutang`, `transaksi`, `totalBayar`). Istilah teknis tetap Inggris (`hook`, `service`, `repository`).
- Nominal uang selalu integer Rupiah (tanpa desimal), baik di DB, API, maupun state.

## 4. Backend

### Struktur modul
Setiap domain di `backend/src/modules/<domain>/`:

| File | Tanggung jawab |
|---|---|
| `<domain>.routes.ts` | Daftar route + middleware (`authenticate`, `authorize`, `rate-limit`) |
| `<domain>.controller.ts` | Ambil input, panggil service, bentuk response |
| `<domain>.service.ts` | Logika bisnis, transaksi DB |
| `<domain>.repository.ts` | Query Prisma |
| `<domain>.schema.ts` | Skema Zod untuk params, query, body, response |
| `<domain>.test.ts` | Test modul |

Modul kecil boleh hanya punya `routes.ts`, tapi begitu ada logika bisnis, pisahkan ke service.

### Aturan
- Semua input divalidasi Zod. Tidak ada akses `request.body` tanpa parse.
- Error dilempar lewat kelas di `shared/errors.ts`; format response ditangani `middleware/error-handler.ts`.
- Operasi yang mengubah uang atau stok memakai `prisma.$transaction` dan mendukung `idempotencyKey`.
- Aksi sensitif (refund, batal, hapus, ubah harga, bayar piutang) dicatat ke audit log.
- List endpoint: pagination server-side dengan response `{ data, meta: { total, page, limit } }`.
- Gunakan utilitas bersama: `shared/rupiah.ts`, `shared/phone.ts`, `shared/csv.ts`, `shared/pdf.ts`, `shared/storage.ts`.
- Perubahan schema: jalankan `npm run prisma:migrate` untuk membuat migrasi baru lalu `npm run prisma:generate`; jangan edit migrasi lama. Perbarui `prisma/seed.ts` bila perlu.
- Test memakai Vitest. Letakkan test unit di samping modulnya (`<domain>.test.ts`) dan test integrasi di `backend/test/`.
- Perbarui `docs/api/openapi.yaml` setiap kali menambah/mengubah endpoint.
- Setiap endpoint baru minimal punya test: sukses, validasi gagal, dan tanpa izin.

## 5. Frontend

### Struktur
- Halaman dan logika per fitur: `frontend/src/features/<fitur>/` berisi `pages/`, `components/`, `hooks/`, `api.ts`, `types.ts`, `schemas.ts`.
- Modul lain mengimpor fitur hanya lewat `index.ts` fitur tersebut.
- Routing di `app/router.tsx`, menu di `app/menu.config.ts`.
- API: selalu lewat `apiFetch` dan tangani `ApiError` dari `lib/api-client.ts`. Jangan memanggil `fetch` langsung.
- Format Rupiah/tanggal: `lib/format.ts`. Izin akses: `lib/permissions.ts`.

### Komponen reusable — WAJIB dipakai
Sebelum membuat komponen baru, cek `components/ui`, `components/table`, `components/shared`, dan `docs/REUSABLE_COMPONENTS.md`.

- Tabel: `DataTable` (+ `DataTableToolbar`, `Pagination`). Jangan membuat `<table>` manual di halaman.
- UI: `PageHeader`, `Button`, `IconButton`, `Badge`, `Card`, `Stat`, `Tabs`, `Input`, `Select`, `Field`, `FormError`, `Modal`, `Drawer`, `SliderDrawer`, `FormSheet`, `ConfirmDialog`, `Dropdown`, `Menu`, `Popover`, `Tooltip`, `Skeleton`, `Empty`, `Alert`, `Toast`.
- Metode bayar: `components/shared/MetodeBayarBadge`.
- Jika benar-benar butuh komponen baru yang generik, letakkan di `components/ui`, ekspor dari `index.ts`, dan catat di `docs/REUSABLE_COMPONENTS.md`.

### Styling
- Gaya minimalis, tema terang sebagai default; dark mode lewat class `.dark`.
- **Hanya token semantik** dari `styles/index.css`: `bg-app-bg`, `bg-app-sidebar`, `bg-app-surface`, `bg-app-elevated`, `border-app-border`, `border-app-muted-border`, `text-app-text`, `text-app-muted`, `bg-app-subtle`, `bg-app-primary`, `text-app-primary-fg`, `text-app-accent`, `text-success`, `text-warning`, `text-danger`, `text-info`.
- Dilarang: warna hex di className/style, kelas warna default Tailwind (`bg-gray-100`, `text-blue-600`, dll.), gradien dan bayangan berlebihan.
- Font: Plus Jakarta Sans (default). ID, kode, dan angka nominal di tabel memakai `.font-mono-label`.
- Angka nominal rata kanan. Aksi berbahaya (Hapus, Batalkan, Refund) berwarna danger dan dipisah garis di menu.
- Tidak ada teks dekoratif, emoji, atau ikon tanpa fungsi.

### State & UX
- Setiap halaman data wajib menangani: loading (`Skeleton`), kosong (`Empty`), error (`Alert` + coba lagi).
- Filter, pencarian, tab, dan halaman disimpan di URL search params.
- Pencarian memakai debounce ±300 ms.
- Aksi destruktif selalu lewat `ConfirmDialog`; hasil aksi diberi `Toast`.
- State global hanya di `stores/` (Zustand). State halaman tetap lokal.

### Mobile
- Breakpoint utama `md` (768 px). Di bawahnya, tabel berubah menjadi daftar kartu (`ListRow`), filter pindah ke `FormSheet`/`Drawer` bawah.
- Hormati `BottomNav` dan `QuickActionFab`: pakai `useSafeBottom` agar konten tidak tertutup.
- Target sentuh minimal 44 px.

### Offline
- Transaksi dan operasi penting harus tetap jalan offline lewat `offline/queue.ts` dan disinkronkan oleh `offline/sync.ts`.
- Data yang belum tersinkron diberi penanda jelas di UI.
- Cek status jaringan dengan `offline/useOnlineStatus.ts`.

## 6. Keamanan

- Semua route backend selain auth publik memakai `authenticate`; aksi berdasarkan peran memakai `authorize`.
- UI menyembunyikan aksi yang tidak diizinkan, tapi backend tetap menjadi penentu.
- Jangan mencatat password, PIN, token, atau data QRIS mentah ke log.

## 7. Laporan Akhir

Setelah selesai, laporkan secara singkat:
1. File yang dibuat/diubah.
2. Endpoint atau schema yang berubah.
3. Hasil `tsc`, test, dan build.
4. Hal yang belum dikerjakan, asumsi, atau keputusan yang perlu dicek.
