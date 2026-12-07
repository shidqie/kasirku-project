# Struktur Folder Project Kasirku

Dokumentasi susunan folder project **Kasirku** (Vite + React + Tailwind di `frontend`, Fastify + Prisma di `backend`).

## Ringkasan

- `frontend/` — aplikasi Vite + React + Tailwind.
- `backend/` — API Fastify + Prisma.
- `docs/` — dokumentasi API, prompt, dan prototype desain.
- `node_modules/`, `dist/`, `.git/`, `.env`, `.env.local`, `.neon`, dan `*.tsbuildinfo` tidak ditampilkan karena bersifat generated atau rahasia.
- File `.env.example` dan `package-lock.json` tetap ditampilkan karena memang bagian dari source project.

## Struktur Lengkap

```text
.
├── backend
│   ├── prisma
│   │   ├── migrations
│   │   │   └── 20261207000000_add_google_sub_and_password_reset_tokens
│   │   │       └── migration.sql
│   │   ├── schema.prisma
│   │   └── seed.ts
│   ├── src
│   │   ├── config
│   │   │   ├── constants.ts
│   │   │   └── env.ts
│   │   ├── jobs
│   │   │   ├── backup.job.ts
│   │   │   └── qris-heartbeat.job.ts
│   │   ├── middleware
│   │   │   ├── authenticate.ts
│   │   │   ├── authorize.ts
│   │   │   ├── error-handler.ts
│   │   │   ├── rate-limit.ts
│   │   │   └── require-owner-pin.ts
│   │   ├── modules
│   │   │   ├── audit
│   │   │   │   └── audit.routes.ts
│   │   │   ├── auth
│   │   │   │   ├── auth.controller.ts
│   │   │   │   ├── auth.routes.ts
│   │   │   │   ├── auth.schema.ts
│   │   │   │   ├── auth.service.ts
│   │   │   │   ├── auth.test.ts
│   │   │   │   └── pin-owner.service.ts
│   │   │   ├── dashboard
│   │   │   │   └── dashboard.routes.ts
│   │   │   ├── harga
│   │   │   │   └── harga.routes.ts
│   │   │   ├── laporan
│   │   │   │   └── laporan.routes.ts
│   │   │   ├── pelanggan
│   │   │   │   └── pelanggan.routes.ts
│   │   │   ├── pengaturan (folder kosong)
│   │   │   ├── piutang
│   │   │   │   ├── piutang.controller.ts
│   │   │   │   ├── piutang.export.ts
│   │   │   │   ├── piutang.repository.ts
│   │   │   │   ├── piutang.routes.ts
│   │   │   │   ├── piutang.schema.ts
│   │   │   │   ├── piutang.service.ts
│   │   │   │   └── piutang.test.ts
│   │   │   ├── produk
│   │   │   │   └── produk.routes.ts
│   │   │   ├── promo
│   │   │   │   └── promo.routes.ts
│   │   │   ├── qris
│   │   │   │   └── qris.routes.ts
│   │   │   ├── realtime
│   │   │   │   └── realtime.routes.ts
│   │   │   ├── stok
│   │   │   │   └── stok.routes.ts
│   │   │   ├── storage
│   │   │   │   └── storage.routes.ts
│   │   │   ├── sync
│   │   │   │   └── sync.routes.ts
│   │   │   ├── transaksi
│   │   │   │   └── transaksi.routes.ts
│   │   │   └── users
│   │   │       └── users.routes.ts
│   │   ├── shared
│   │   │   ├── csv.ts
│   │   │   ├── db.ts
│   │   │   ├── errors.ts
│   │   │   ├── hmac.ts
│   │   │   ├── mail.ts
│   │   │   ├── pagination.ts
│   │   │   ├── pdf.ts
│   │   │   ├── rupiah.ts
│   │   │   └── storage.ts
│   │   ├── app.ts
│   │   └── server.ts
│   ├── test
│   │   └── app.integration.test.ts
│   ├── .env.example
│   ├── Dockerfile
│   ├── package-lock.json
│   ├── package.json
│   └── tsconfig.json
├── docs
│   ├── api
│   │   └── openapi.yaml
│   ├── prompts
│   │   ├── Prototype Bottom Nav + Quick Action.html
│   │   ├── Prototype.html
│   │   ├── prompt-BOTTOMNAV.md
│   │   ├── prompt-FULL.md
│   │   └── prompt-PIUTANG.md
│   ├── REUSABLE_COMPONENTS.md
│   └── STRUKTUR_FOLDER.md
├── frontend
│   ├── public
│   │   ├── favicon.svg
│   │   ├── logo.png
│   │   └── manifest.json
│   ├── src
│   │   ├── app
│   │   │   ├── AppShell.tsx
│   │   │   ├── menu.config.ts
│   │   │   ├── providers.tsx
│   │   │   └── router.tsx
│   │   ├── components
│   │   │   ├── layout
│   │   │   │   ├── navigation
│   │   │   │   │   ├── BottomNav.tsx
│   │   │   │   │   └── BottomNavItem.tsx
│   │   │   │   ├── quickaction
│   │   │   │   │   └── QuickActionFab.tsx
│   │   │   │   ├── Header.tsx
│   │   │   │   ├── Logo.tsx
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   ├── useSafeBottom.tsx
│   │   │   │   └── useUiScale.tsx
│   │   │   ├── shared
│   │   │   │   └── BarcodeScanner.tsx
│   │   │   └── ui
│   │   │       ├── Empty.tsx
│   │   │       ├── FormSheet.tsx
│   │   │       ├── Menu.tsx
│   │   │       ├── Modal.tsx
│   │   │       ├── NavIcon.tsx
│   │   │       ├── PagePlaceholder.tsx
│   │   │       ├── Section.tsx
│   │   │       ├── Select.tsx
│   │   │       ├── Skeleton.tsx
│   │   │       ├── Toast.tsx
│   │   │       └── nav-icons.ts
│   │   ├── features
│   │   │   ├── auth
│   │   │   │   └── LoginPage.tsx
│   │   │   ├── dashboard
│   │   │   │   ├── components
│   │   │   │   │   ├── GreetingHeader.tsx
│   │   │   │   │   ├── PriceChangeCard.tsx
│   │   │   │   │   ├── PriceChangeList.tsx
│   │   │   │   │   ├── RevenueSummary.tsx
│   │   │   │   │   ├── Section.tsx
│   │   │   │   │   ├── TransactionList.tsx
│   │   │   │   │   └── TransactionRow.tsx
│   │   │   │   ├── hooks
│   │   │   │   │   └── useDashboard.ts
│   │   │   │   ├── pages
│   │   │   │   │   └── DashboardPage.tsx
│   │   │   │   └── types.ts
│   │   │   ├── harga
│   │   │   │   └── HargaPage.tsx
│   │   │   ├── keamanan
│   │   │   │   ├── AturPinPage.tsx
│   │   │   │   ├── RiwayatLoginPage.tsx
│   │   │   │   └── UbahPasswordPage.tsx
│   │   │   ├── laporan
│   │   │   │   ├── LaporanKeuanganPage.tsx
│   │   │   │   ├── LaporanPage.tsx
│   │   │   │   ├── LaporanPersediaanPage.tsx
│   │   │   │   └── LaporanPiutangPage.tsx
│   │   │   ├── menulainnya
│   │   │   │   └── MenuLainnyaPage.tsx
│   │   │   ├── pelanggan
│   │   │   │   ├── PelangganPage.tsx
│   │   │   │   └── PelangganTeratasPage.tsx
│   │   │   ├── pengaturan
│   │   │   │   ├── BackupRestorePage.tsx
│   │   │   │   ├── PengaturanPembayaranPage.tsx
│   │   │   │   ├── PenggunaPeranPage.tsx
│   │   │   │   ├── PerangkatPrinterPage.tsx
│   │   │   │   ├── PreferensiSistemPage.tsx
│   │   │   │   └── ProfilTokoPage.tsx
│   │   │   ├── piutang
│   │   │   │   ├── components
│   │   │   │   │   ├── AddKasbonForm.tsx
│   │   │   │   │   ├── BonPanel.tsx
│   │   │   │   │   ├── PayItemModal.tsx
│   │   │   │   │   ├── PiutangRowMenu.tsx
│   │   │   │   │   └── PiutangSummary.tsx
│   │   │   │   ├── hooks
│   │   │   │   │   ├── useBonList.ts
│   │   │   │   │   ├── usePayKasbon.ts
│   │   │   │   │   └── usePiutang.ts
│   │   │   │   ├── pages
│   │   │   │   │   ├── PiutangDetailPage.tsx
│   │   │   │   │   └── PiutangPage.tsx
│   │   │   │   ├── api.ts
│   │   │   │   ├── schemas.ts
│   │   │   │   └── types.ts
│   │   │   ├── pos
│   │   │   │   └── PosPage.tsx
│   │   │   ├── produk
│   │   │   │   ├── KategoriProdukPage.tsx
│   │   │   │   ├── ProdukPage.tsx
│   │   │   │   └── SatuanKonversiPage.tsx
│   │   │   ├── profil
│   │   │   │   └── ProfilSayaPage.tsx
│   │   │   ├── promo
│   │   │   │   └── PromoPage.tsx
│   │   │   ├── qris
│   │   │   │   └── QrisPage.tsx
│   │   │   ├── riwayat
│   │   │   │   └── RiwayatPage.tsx
│   │   │   ├── stok
│   │   │   │   ├── BarangKeluarPage.tsx
│   │   │   │   ├── BarangMasukPage.tsx
│   │   │   │   ├── StokOpnamePage.tsx
│   │   │   │   └── StokPage.tsx
│   │   │   ├── supplier
│   │   │   │   └── SupplierPage.tsx
│   │   │   └── transaksi
│   │   │       └── TutupKasirPage.tsx
│   │   ├── hooks
│   │   │   ├── useApi.ts
│   │   │   ├── useDebounce.ts
│   │   │   ├── useEscapeKey.ts
│   │   │   ├── useTheme.ts
│   │   │   └── useToast.ts
│   │   ├── lib
│   │   │   ├── api-client.ts
│   │   │   ├── format.ts
│   │   │   ├── permissions.ts
│   │   │   ├── realtime.ts
│   │   │   └── sound.ts
│   │   ├── offline
│   │   │   ├── db.ts
│   │   │   ├── queue.ts
│   │   │   ├── sync.ts
│   │   │   └── useOnlineStatus.ts
│   │   ├── stores
│   │   │   ├── auth.store.ts
│   │   │   ├── cart.store.ts
│   │   │   └── sound.store.ts
│   │   ├── styles
│   │   │   └── index.css
│   │   ├── types
│   │   │   └── index.ts
│   │   ├── main.tsx
│   │   └── vite-env.d.ts
│   ├── .env.example
│   ├── index.html
│   ├── package-lock.json
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   └── vite.config.ts
├── .env.example
├── .gitignore
├── README.md
├── neon.ts
├── package-lock.json
└── package.json
```

Total: **73 folder, 181 file** (tanpa `node_modules`, `dist`, `.git`, dan file rahasia).

## Penjelasan Folder Utama

| Folder | Fungsi |
|---|---|
| `backend/src/config` | Konfigurasi environment dan konstanta backend. |
| `backend/src/middleware` | Autentikasi, otorisasi, error handler, rate limit, PIN owner. |
| `backend/src/modules` | Modul API per domain: auth, produk, transaksi, piutang, stok, laporan, dll. |
| `backend/src/shared` | Utility bersama: database, error, mail, PDF, HMAC, storage. |
| `backend/prisma` | Schema, migration, dan seed database. |
| `backend/test` | Test integrasi backend. |
| `frontend/src/app` | Router, layout shell, provider, dan konfigurasi menu terpusat. |
| `frontend/src/components/layout` | Header, Sidebar, Logo, BottomNav, Quick Action. |
| `frontend/src/components/ui` | Komponen UI reusable: Modal, Select, Toast, Skeleton, PagePlaceholder, dll. |
| `frontend/src/features` | Halaman dan logic per fitur. |
| `frontend/src/features/dashboard` | Halaman, komponen, hook, dan tipe dashboard. |
| `frontend/src/features/piutang` | Halaman, komponen, hook, API, dan tipe piutang. |
| `frontend/src/hooks` | Hook global: API, debounce, escape key, tema, toast. |
| `frontend/src/lib` | API client, format, permission, realtime, sound. |
| `frontend/src/offline` | Dexie, queue, sinkronisasi, dan status online. |
| `frontend/src/stores` | State Zustand: auth, cart, sound. |
| `frontend/src/styles` | CSS global dan Tailwind theme. |
| `frontend/src/types` | Tipe TypeScript bersama. |
| `frontend/public` | Aset statis: logo, favicon, manifest PWA. |
| `docs/api` | Spesifikasi OpenAPI. |
| `docs/prompts` | Prompt dan prototype desain. |

## Catatan

- Folder `backend/src/modules/pengaturan/` saat ini kosong (belum ada file).
- File `.env`, `.env.local`, `.neon`, `node_modules/`, `dist/`, `.git/`, dan `*.tsbuildinfo` sengaja tidak dimasukkan ke dokumentasi ini karena generated/rahasia.
- `.env.example` dan `package-lock.json` tetap dicantumkan karena ikut di-commit ke repository.
