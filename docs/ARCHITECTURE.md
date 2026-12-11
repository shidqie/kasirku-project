# Arsitektur Kasirku

Dokumen ini menjelaskan struktur, batas modul, aturan import, dan standar penamaan project **Kasirku**. Tujuannya agar penambahan fitur tetap konsisten dan tidak menimbulkan duplikasi atau ketergantungan antar-layer yang tidak perlu.

Stack yang dipakai (tidak diubah oleh refactor ini):

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 + Zustand + Dexie.
- **Backend**: Fastify + Prisma + PostgreSQL + Zod.
- **Monorepo sederhana**: `frontend/` dan `backend/` berada dalam satu repository.

---

## 1. Prinsip Dasar

1. **Feature-first, bukan type-first.** Kode yang hanya dipakai satu fitur tinggal di dalam fitur tersebut. Kode baru dipindah ke global jika dipakai minimal dua fitur.
2. **Satu arah dependensi.** Lapisan bawah tidak boleh mengimpor lapisan atas. Lihat bagian 5.
3. **Tidak ada abstraksi sebelum perlu.** Folder opsional hanya dibuat jika memang ada isinya. Jangan membuat folder kosong atau barrel yang tidak dipakai.
4. **UI, perilaku, kontrak API, dan skema database tidak berubah** hanya karena refactor struktur.
5. **Satu sumber kebenaran.** Format angka/tanggal, warna metode bayar, tipe domain, dan helper API tidak diduplikasi di banyak file.

---

## 2. Struktur Tingkat Atas

```text
Kasirku-v1/
├── frontend/          # aplikasi web (Vite)
│   ├── src/
│   ├── public/
│   └── vite.config.ts
├── backend/           # API (Fastify)
│   ├── src/
│   ├── prisma/
│   └── test/
├── docs/              # dokumentasi arsitektur, API, dan komponen
└── package.json
```

---

## 3. Frontend

### 3.1 Struktur `frontend/src`

```text
frontend/src/
├── app/               # composition root: router, shell, provider, menu
├── components/        # komponen lintas fitur
│   ├── layout/        # Header, Sidebar, BottomNav, Quick Action
│   ├── shared/        # komponen lintas fitur yang bukan primitif UI
│   ├── quick-qris/    # sheet QRIS cepat (dipakai navigasi & fitur lain)
│   ├── table/         # Table primitif + DataTable + toolbar + pagination
│   └── ui/            # primitif desain: Button, Input, Modal, dll.
├── features/          # kode per domain/fitur
├── hooks/             # hook global yang dipakai lintas fitur
├── lib/               # util murni & infrastruktur klien
├── offline/           # Dexie, queue, sinkronisasi, status online
├── stores/            # state global Zustand
├── styles/            # CSS global + token tema Tailwind
└── types/             # tipe lintas fitur
```

### 3.2 Tanggung Jawab Folder Frontend

| Folder | Isi | Boleh mengimpor |
|---|---|---|
| `app/` | `router.tsx`, `AppShell.tsx`, `providers.tsx`, `menu.config.ts` | `features/*/pages`, `components`, `stores`, `lib` |
| `components/ui/` | Primitif desain tanpa logic bisnis (`Button`, `Input`, `Modal`, `Badge`, `Tabs`, dst.) | `lib`, hook UI |
| `components/table/` | Sistem tabel: `Table` (primitif), `DataTable`, `DataTableToolbar`, `Pagination` | `components/ui`, `lib` |
| `components/layout/` | Kerangka aplikasi: Header, Sidebar, Logo, BottomNav, Quick Action | `components/ui`, `components/quick-qris`, `app/menu.config`, `lib`, hook |
| `components/shared/` | Komponen lintas fitur yang mengandung domain ringan, mis. `MetodeBayarBadge`, `BarcodeScanner`, `ImageUploadField` | `components/ui`, `lib`, tipe global |
| `components/quick-qris/` | `QuickQRIS` + `QuickQRISContainer` (memuat konfigurasi QRIS sendiri) | `components/ui`, `lib` |
| `features/<nama>/` | Semua yang spesifik satu fitur | global + fitur lain lewat `index.ts` |
| `hooks/` | Hook global lintas fitur (`useApi`, `useEscapeKey`, `useTheme`, `useToast`) | `lib`, `stores` |
| `lib/` | Fungsi murni dan infrastruktur: `api-client`, `format`, `cn`, `permissions`, `qris`, `realtime`, `sound` | `types`, library npm |
| `offline/` | Dexie, antrean mutasi, sinkronisasi, status online | `lib`, `types` |
| `stores/` | Zustand: `auth`, `cart`, `sound` | `lib`, `types` |
| `types/` | Tipe domain bersama (`User`, `Pelanggan`, `Produk`, `Role`) | — |
| `styles/` | `index.css` (import Tailwind + token tema) | — |

### 3.3 Standar Modul Fitur

Setiap fitur **hanya membuat folder yang dibutuhkan**.

```text
features/<nama>/
├── pages/             # halaman route, wajib berakhiran *Page.tsx
├── components/        # komponen khusus fitur
├── hooks/             # hook khusus fitur
├── api.ts             # panggilan HTTP fitur
├── schemas.ts         # validasi Zod / form fitur
├── types.ts           # tipe domain fitur
├── constants.ts       # konstanta fitur (opsional)
├── utils.ts           # helper murni fitur
├── mock/              # data demo fitur (opsional, mis. pelanggan)
└── index.ts           # public API fitur (wajib jika diimpor fitur lain)
```

Contoh modul yang memakai pemisahan lengkap: `features/piutang/` (`api.ts`, `schemas.ts`, `types.ts`, `pages/`, `components/`, `hooks/`).

Contoh modul dengan public API: `features/qris/index.ts` dan `features/pelanggan/index.ts`.

**Aturan `index.ts` fitur:**

- Hanya mengekspor yang memang dipakai lintas fitur (API, tipe, util publik).
- Jangan mengekspor komponen internal hanya agar "rapi".
- Fitur lain **wajib** mengimpor dari `@/features/<nama>`, bukan menembus `components/`, `hooks/`, atau `schemas.ts` secara langsung.

### 3.4 Halaman (Pages)

- Semua halaman route berada di `features/<nama>/pages/*Page.tsx`.
- Nama komponen = nama file, mis. `PelangganPage`.
- Halaman boleh menyusun komponen fitur, hook, dan API, tetapi **tidak** menyimpan util domain yang dipakai fitur lain.
- `app/router.tsx` adalah satu-satunya tempat halaman didaftarkan ke router.

---

## 4. Backend

### 4.1 Struktur `backend/src`

```text
backend/src/
├── app.ts             # membuat instance Fastify + registrasi semua route
├── server.ts          # entry point + job latar belakang
├── config/            # env (Zod) dan konstanta
├── middleware/        # authenticate, authorize, error-handler, rate-limit
├── modules/           # modul API per domain
├── jobs/              # job berkala (mis. heartbeat QRIS)
└── shared/            # util lintas modul
```

### 4.2 Tanggung Jawab Folder Backend

| Folder | Isi |
|---|---|
| `config/` | `env.ts` (validasi environment), `constants.ts` (konstanta domain). |
| `middleware/` | Hook Fastify lintas route: autentikasi, otorisasi, error handler, rate limit. |
| `modules/<domain>/` | Route + logic domain. Detail di 4.3. |
| `jobs/` | Job yang dijalankan saat server start (mis. `qris-heartbeat.job.ts`). |
| `shared/` | `db` (Prisma), `errors`, `mail`, `pdf`, `csv`, `phone`, `rupiah`, `storage`. |
| `app.ts` | Composition root: CORS, JWT, rate limit, error handler, registrasi route ber-prefix `/api/*`. |
| `server.ts` | Menjalankan `buildApp()` dan job. |

### 4.3 Standar Modul Backend

Layer dibuat **sesuai kebutuhan**, bukan seragam:

```text
modules/<domain>/
├── <domain>.routes.ts       # deklarasi endpoint + hook, tanpa query Prisma berat
├── <domain>.controller.ts   # parsing request, panggil service, kirim response
├── <domain>.service.ts      # aturan bisnis, orkestrasi
├── <domain>.repository.ts   # akses data Prisma
├── <domain>.schema.ts       # validasi Zod
├── <domain>.export.ts       # export CSV/PDF (jika ada)
├── types.ts                 # tipe domain (jika ada)
└── <domain>.test.ts         # test modul (colocated)
```

Aturan:

- `routes` hanya menangani HTTP (path, method, hook) dan **tidak boleh** diimpor modul lain.
- Helper yang dipakai lintas modul harus diletakkan di `service` (mis. `pengaturan/pengaturan.service.ts`), bukan di `routes`.
- Modul boleh memakai `service` modul lain, tidak boleh menembus `repository` atau `routes` modul lain.
- Akses database langsung dari `routes` masih ada di modul sederhana; modul yang punya aturan bisnis lebih kompleks (mis. `piutang`) memakai `controller` + `service` + `repository`.
- Semua modul memakai `shared/` untuk utilitas umum. `shared/` tidak boleh mengimpor `modules/`.

### 4.4 Registrasi Route

Tambahkan modul baru di `app.ts`:

```ts
import { contohRoutes } from "./modules/contoh/contoh.routes.js";

await app.register(contohRoutes, { prefix: "/api/contoh" });
```

Route wajib memakai `authenticate` (langsung atau via `preHandler`) kecuali endpoint publik yang memang disengaja.

---

## 5. Aturan Import & Arah Dependensi

### 5.1 Frontend

```text
app  ──────────────► features/*/pages
 │                        │
 │                        ▼
 └──────────────► components / hooks / lib / stores / types
                          │
                          ▼
                        lib / types
```

| Dari | Boleh | Dilarang |
|---|---|---|
| `app/` | `features/*/pages`, `components`, `stores`, `lib` | detail internal fitur |
| `features/A/` | `components`, `hooks`, `lib`, `stores`, `types`, `features/B` (via `index.ts`) | `components` mengimpor fitur; fitur menembus internal fitur lain |
| `components/` | `components/ui`, `lib`, `hooks` | `features/*` |
| `lib/` | `types`, library npm | `components`, `features`, `stores`, `hooks` |
| `hooks/` | `lib`, `stores`, `types` | `features`, `components` |
| `stores/` | `lib`, `types` | `features`, `components` |
| `offline/` | `lib`, `types` | `features`, `components` |
| `types/` | — | semua kode runtime |

Aturan tambahan:

- Gunakan alias `@/` untuk semua import lintas folder.
- Import relatif hanya untuk file dalam folder yang sama.
- Fitur tidak boleh mengimpor `@/features/<lain>/api`, `/types`, `/schemas`, atau `/components` secara langsung. Tambahkan ekspor di `index.ts` fitur tersebut.

### 5.2 Backend

```text
app/server ──► modules/*/routes ──► controller ──► service ──► repository ──► shared/db
                    │                                  │
                    └──────────────► shared ◄──────────┘
```

- `modules/A` → `modules/B` hanya melalui `B/*.service.ts`.
- `modules/*` → `shared/*`, `config/*`, `middleware/*`: boleh.
- `shared/*` → `modules/*`: dilarang.
- `modules/*` → `app.ts`/`server.ts`: dilarang.
- Semua specifier relatif memakai `.js` (NodeNext ESM), termasuk saat mengimpor file `.ts`.

---

## 6. Standar Komponen Reusable

Sebelum membuat komponen baru:

1. Cek `components/ui/index.ts`, `components/table`, dan `components/shared`.
2. Tentukan cakupan: hanya satu fitur → taruh di `features/<nama>/components/`; dua fitur atau lebih → `components/shared/`; primitif desain → `components/ui/`.
3. Jangan membuat komponen baru hanya untuk mengganti warna/ukuran; gunakan `variant`, `size`, atau `tone`.

Ketentuan komponen:

- Props bertipe eksplisit (`interface Props`), mendukung `className`, dan meneruskan atribut native bila relevan.
- Tanpa logic bisnis atau panggilan API di `components/ui` dan `components/table`.
- Memakai token tema (`text-app-text`, `bg-app-surface`, dst.), bukan warna hardcode.
- Mendukung light/dark mode dan responsif mobile-first.
- Aksesibel: label/`aria-*`, navigasi keyboard, focus ring terlihat, target sentuh memadai.
- Data tabular memakai `DataTable` agar pencarian, filter, empty/error, dan pagination konsisten.
- Format angka dan tanggal memakai `@/lib/format` (`formatRupiah`, `formatAngka`, `formatTanggal`, `formatTanggalSingkat`).

---

## 7. Standar Penamaan

| Jenis | Aturan | Contoh |
|---|---|---|
| Komponen React | PascalCase, satu komponen utama per file | `DataTable.tsx`, `MetodeBayarBadge.tsx` |
| Halaman | PascalCase + akhiran `Page` | `PosPage.tsx`, `RiwayatPage.tsx` |
| Hook | camelCase diawali `use` | `useApi.ts`, `useDashboard.ts` |
| Util / fungsi | camelCase | `formatRupiah`, `waLink`, `buildDynamicQris` |
| Konstanta | SCREAMING_SNAKE_CASE | `DEFAULT_PAGE_SIZE`, `METODE_TONE` |
| Tipe / interface | PascalCase | `PelangganRow`, `DataTableProps` |
| File util | camelCase | `format.ts`, `permissions.ts` |
| File backend | `<domain>.<layer>.ts` | `payments.service.ts`, `piutang.repository.ts` |
| Folder | kebab-case atau satu kata huruf kecil | `quick-qris`, `quickaction`, `pengaturan` |
| Route API | `/api/<domain>` | `/api/pelanggan`, `/api/qris` |

Nama file harus mencerminkan isi. Hindari nama generik seperti `utils.tsx` untuk kumpulan tipe + helper sekaligus; pisahkan `types.ts` dan `utils.ts`.

### 7.1 Standar Istilah Domain

Label yang tampil di UI memakai istilah baku berikut. Simpan label di `frontend/src/lib/istilah.ts` sebagai satu sumber kebenaran.

| Istilah | Arti | Catatan |
|---|---|---|
| **Nota** | Bukti transaksi pembelian atau penjualan | Dipakai untuk bukti transaksi POS |
| **Bon** | Catatan tagihan; pembelian yang belum dibayar | Nama model/domain backend tetap `piutang`/`bon` |
| **Struk** | Bukti pembayaran yang dicetak dari mesin kasir | Hasil cetak, bukan dokumen transaksi |
| **Kasbon** | Aktivitas dan nama tab untuk bon pelanggan | Hanya label aktivitas/tab, bukan nama tabel |

Nama tabel/kolom database dan path API **tidak diubah** hanya demi istilah ini.

---

## 8. Alur Data Frontend

```text
Page ──► feature hook / api.ts ──► lib/api-client.ts ──► Backend /api/*
  │
  ├── stores (Zustand) untuk state global (auth, cart, sound)
  └── offline/ (Dexie + queue) untuk operasi saat jaringan bermasalah
```

- `lib/api-client.ts` menangani base URL, token, dan normalisasi error.
- `features/<nama>/api.ts` mendefinisikan endpoint domain dan tipenya.
- Hook fitur membungkus loading/error dan memanggil `api.ts`.
- Halaman tidak memanggil `fetch` langsung.

---

## 9. Checklist Menambah Fitur Baru

1. Buat `features/<nama>/pages/<Nama>Page.tsx`.
2. Tambahkan `api.ts`, `types.ts`, `schemas.ts`, `components/`, atau `hooks/` hanya jika diperlukan.
3. Jika fitur lain perlu mengaksesnya, buat `index.ts` dan ekspor seperlunya.
4. Daftarkan halaman di `app/router.tsx` dan menu di `app/menu.config.ts`.
5. Taruh komponen yang dipakai ≥2 fitur di `components/shared/`; primitif di `components/ui/`.
6. Backend: buat `modules/<nama>/` dengan `routes` + `service`, tambahkan `controller`/`repository`/`schema` bila kompleks.
7. Daftarkan route di `app.ts` dengan prefix `/api/<nama>`.
8. Jalankan `cd frontend && npx tsc --noEmit && npx vite build` dan `cd backend && npx tsc --noEmit && npm test`.

---

## 10. Batasan yang Sengaja Dipertahankan

- **Tidak ada `index.ts` di setiap folder.** Barrel hanya dibuat di `components/ui` dan pada fitur yang benar-benar diimpor lintas fitur (`qris`, `pelanggan`).
- **Tidak semua modul backend memakai controller/repository.** Modul sederhana tetap `routes` + query langsung; pemisahan layer ditambah saat kompleksitasnya menuntut.
- **Mock pelanggan tetap ada** karena dipakai sebagai data demo halaman pelanggan tanpa backend, tetapi sekarang berada di dalam fitur (`features/pelanggan/mock/`), bukan di `lib/`.
- **Tabel primitif** berada di `components/table/Table.tsx`; `components/ui` tidak lagi me-re-export tabel agar arah dependensi tetap jelas.
