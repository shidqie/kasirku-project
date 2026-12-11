# Struktur Folder Project Kasirku

Dokumentasi susunan folder project **Kasirku** (Vite + React + Tailwind di `frontend`, Fastify + Prisma di `backend`).

## Ringkasan

- `frontend/` — aplikasi Vite + React + Tailwind.
- `backend/` — API Fastify + Prisma.
- `docs/` — dokumentasi API, prompt, dan prototype desain.
- `node_modules/`, `dist/`, `.git/`, `.env`, `.env.local`, `.neon`, dan `*.tsbuildinfo` tidak ditampilkan karena bersifat generated atau rahasia.
- File `.env.example` dan `package-lock.json` tetap ditampilkan karena memang bagian dari source project.

## Palet Warna Aplikasi
@import "tailwindcss";

@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --font-sans: "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "Anonymous Pro", ui-monospace, monospace;

  --animate-fade-up: fade-up 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;

  @keyframes fade-up {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
}

/* Token semantik: satu sumber kebenaran untuk warna UI (palet hangam bergaya Claude). */
@theme inline {
  --color-app-bg: var(--app-bg);
  --color-app-sidebar: var(--app-sidebar);
  --color-app-surface: var(--app-surface);
  --color-app-elevated: var(--app-elevated);
  --color-app-border: var(--app-border);
  --color-app-muted-border: var(--app-muted-border);
  --color-app-text: var(--app-text);
  --color-app-muted: var(--app-muted);
  --color-app-subtle: var(--app-subtle);
  --color-app-primary: var(--app-primary);
  --color-app-primary-fg: var(--app-primary-fg);
  --color-app-accent: var(--app-accent);
  --color-success: var(--color-success);
  --color-warning: var(--color-warning);
  --color-danger: var(--color-danger);
  --color-info: var(--color-info);
}

:root {
  --app-bg: #faf9f5;
  --app-sidebar: #f5f4ef;
  --app-surface: #ffffff;
  --app-elevated: #ffffff;
  --app-border: #e6e4dd;
  --app-muted-border: #efede6;
  --app-text: #141413;
  --app-muted: #73726c;
  --app-subtle: #eeece3;
  --app-primary: #141413;
  --app-primary-fg: #faf9f5;
  --app-accent: #d97757;

  --color-primary: #141413;
  --color-secondary: #73726c;
  --color-surface: #faf9f5;
  --color-text: #141413;

  --color-success: #16a34a;
  --color-warning: #d97706;
  --color-danger: #dc2626;
  --color-info: #2563eb;
}

.dark {
  --app-bg: #262624;
  --app-sidebar: #1f1e1d;
  --app-surface: #30302e;
  --app-elevated: #363634;
  --app-border: #3e3d3a;
  --app-muted-border: #343330;
  --app-text: #faf9f5;
  --app-muted: #a8a69f;
  --app-subtle: #3a3936;
  --app-primary: #faf9f5;
  --app-primary-fg: #1f1e1d;
  --app-accent: #d97757;

  --color-primary: #faf9f5;
  --color-secondary: #a8a69f;
  --color-surface: #262624;
  --color-text: #faf9f5;
}

body {
  background-color: var(--app-bg);
  color: var(--app-text);
}

.font-mono-label {
  font-family: var(--font-mono);
}

## Struktur Lengkap

```text
.
├── backend
│   ├── prisma
│   │   ├── fix-pelanggan.sql
│   │   ├── migrations
│   │   │   └── 0_init
│   │   │       └── migration.sql
│   │   ├── migrations_backup
│   │   │   ├── 20261207000000_add_google_sub_and_password_reset_tokens
│   │   │   │   └── migration.sql
│   │   │   └── 20261207120000_add_qris_static_payments
│   │   │       └── migration.sql
│   │   ├── schema.prisma
│   │   └── seed.ts
│   ├── src
│   │   ├── app.ts
│   │   ├── config
│   │   │   ├── constants.ts
│   │   │   └── env.ts
│   │   ├── jobs
│   │   │   └── qris-heartbeat.job.ts
│   │   ├── middleware
│   │   │   ├── authenticate.ts
│   │   │   ├── authorize.ts
│   │   │   ├── error-handler.ts
│   │   │   └── rate-limit.ts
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
│   │   │   ├── payments
│   │   │   │   ├── payments.routes.ts
│   │   │   │   ├── payments.schema.ts
│   │   │   │   ├── payments.service.ts
│   │   │   │   └── payments.test.ts
│   │   │   ├── pelanggan
│   │   │   │   └── pelanggan.routes.ts
│   │   │   ├── pengaturan
│   │   │   │   ├── pengaturan.routes.ts
│   │   │   │   └── pengaturan.service.ts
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
│   │   ├── server.ts
│   │   └── shared
│   │       ├── audit.ts
│   │       ├── csv.ts
│   │       ├── db.ts
│   │       ├── errors.ts
│   │       ├── kas.ts
│   │       ├── mail.ts
│   │       ├── pdf.ts
│   │       ├── phone.ts
│   │       ├── rupiah.ts
│   │       ├── storage.ts
│   │       ├── tanggal.ts
│   │       ├── tx.ts
│   │       └── urutan.ts
│   ├── test
│   │   ├── app.integration.test.ts
│   │   └── pelanggan.test.ts
│   ├── .env.example
│   ├── Dockerfile
│   ├── package-lock.json
│   ├── package.json
│   └── tsconfig.json
├── docs
│   ├── api
│   │   └── openapi.yaml
│   ├── prompts
│   │   ├── Buttom.md
│   │   ├── prompt-BOTTOMNAV.md
│   │   ├── prompt-FULL.md
│   │   ├── prompt-PIUTANG.md
│   │   ├── Prototype Bottom Nav + Quick Action.html
│   │   └── Prototype.html
│   ├── ARCHITECTURE.md
│   ├── REUSABLE_COMPONENTS.md
│   ├── STRUKTUR_FOLDER.md
│   └── TECH_STACK.md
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
│   │   │   │   ├── Header.tsx
│   │   │   │   ├── Logo.tsx
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   ├── navigation
│   │   │   │   │   ├── BottomNav.tsx
│   │   │   │   │   └── BottomNavItem.tsx
│   │   │   │   ├── quickaction
│   │   │   │   │   └── QuickActionFab.tsx
│   │   │   │   ├── useSafeBottom.tsx
│   │   │   │   └── useUiScale.tsx
│   │   │   ├── quick-qris
│   │   │   │   ├── QuickQRIS.tsx
│   │   │   │   └── QuickQRISContainer.tsx
│   │   │   ├── shared
│   │   │   │   ├── BarcodeScanner.tsx
│   │   │   │   ├── ImageUploadField.tsx
│   │   │   │   └── MetodeBayarBadge.tsx
│   │   │   ├── table
│   │   │   │   ├── DataTable.tsx
│   │   │   │   ├── DataTableToolbar.tsx
│   │   │   │   ├── Pagination.tsx
│   │   │   │   └── Table.tsx
│   │   │   └── ui
│   │   │       ├── Alert.tsx
│   │   │       ├── AppButtons.tsx
│   │   │       ├── Avatar.tsx
│   │   │       ├── Badge.tsx
│   │   │       ├── Button.tsx
│   │   │       ├── ButtonAnimations.tsx
│   │   │       ├── ButtonStyle.tsx
│   │   │       ├── Card.tsx
│   │   │       ├── Checkbox.tsx
│   │   │       ├── ConfirmDialog.tsx
│   │   │       ├── DisabledMenuItem.tsx
│   │   │       ├── Drawer.tsx
│   │   │       ├── Dropdown.tsx
│   │   │       ├── Empty.tsx
│   │   │       ├── Field.tsx
│   │   │       ├── FormError.tsx
│   │   │       ├── FormSheet.tsx
│   │   │       ├── Grid.tsx
│   │   │       ├── IconButton.tsx
│   │   │       ├── Input.tsx
│   │   │       ├── ListRow.tsx
│   │   │       ├── Menu.tsx
│   │   │       ├── Modal.tsx
│   │   │       ├── NavIcon.tsx
│   │   │       ├── PageHeader.tsx
│   │   │       ├── PagePlaceholder.tsx
│   │   │       ├── Popover.tsx
│   │   │       ├── Section.tsx
│   │   │       ├── Select.tsx
│   │   │       ├── Skeleton.tsx
│   │   │       ├── SliderDrawer.tsx
│   │   │       ├── Spinner.tsx
│   │   │       ├── Stack.tsx
│   │   │       ├── Stat.tsx
│   │   │       ├── Switch.tsx
│   │   │       ├── Tabs.tsx
│   │   │       ├── Textarea.tsx
│   │   │       ├── Toast.tsx
│   │   │       ├── Tooltip.tsx
│   │   │       ├── icons.tsx
│   │   │       ├── index.ts
│   │   │       └── nav-icons.ts
│   │   ├── features
│   │   │   ├── auth
│   │   │   │   └── pages
│   │   │   │       └── LoginPage.tsx
│   │   │   ├── backup
│   │   │   │   └── pages
│   │   │   │       └── BackupRestorePage.tsx
│   │   │   ├── dashboard
│   │   │   │   ├── components
│   │   │   │   │   ├── GreetingHeader.tsx
│   │   │   │   │   ├── PriceChangeCard.tsx
│   │   │   │   │   ├── PriceChangeList.tsx
│   │   │   │   │   ├── RevenueSummary.tsx
│   │   │   │   │   ├── TransactionList.tsx
│   │   │   │   │   └── TransactionRow.tsx
│   │   │   │   ├── hooks
│   │   │   │   │   └── useDashboard.ts
│   │   │   │   ├── pages
│   │   │   │   │   └── DashboardPage.tsx
│   │   │   │   └── types.ts
│   │   │   ├── harga
│   │   │   │   └── pages
│   │   │   │       └── HargaPage.tsx
│   │   │   ├── kategori
│   │   │   │   └── pages
│   │   │   │       └── KategoriProdukPage.tsx
│   │   │   ├── keamanan
│   │   │   │   └── pages
│   │   │   │       ├── AturPinPage.tsx
│   │   │   │       ├── RiwayatLoginPage.tsx
│   │   │   │       └── UbahPasswordPage.tsx
│   │   │   ├── laporan
│   │   │   │   └── pages
│   │   │   │       ├── LaporanKeuanganPage.tsx
│   │   │   │       ├── LaporanPage.tsx
│   │   │   │       ├── LaporanPersediaanPage.tsx
│   │   │   │       └── LaporanPiutangPage.tsx
│   │   │   ├── menu-lainnya
│   │   │   │   └── pages
│   │   │   │       └── MenuLainnyaPage.tsx
│   │   │   ├── pelanggan
│   │   │   │   ├── api.ts
│   │   │   │   ├── components
│   │   │   │   │   ├── AddPelangganForm.tsx
│   │   │   │   │   └── PelangganActions.tsx
│   │   │   │   ├── index.ts
│   │   │   │   ├── mock
│   │   │   │   │   ├── index.ts
│   │   │   │   │   └── pelanggan.mock.ts
│   │   │   │   ├── pages
│   │   │   │   │   ├── PelangganForm.tsx
│   │   │   │   │   └── PelangganPage.tsx
│   │   │   │   ├── schemas.ts
│   │   │   │   └── types.ts
│   │   │   ├── pembayaran
│   │   │   │   └── pages
│   │   │   │       └── MetodePembayaranPage.tsx
│   │   │   ├── pengguna
│   │   │   │   └── pages
│   │   │   │       └── PenggunaPeranPage.tsx
│   │   │   ├── perangkat
│   │   │   │   └── pages
│   │   │   │       └── PerangkatPrinterPage.tsx
│   │   │   ├── persediaan
│   │   │   │   └── pages
│   │   │   │       ├── BarangKeluarPage.tsx
│   │   │   │       └── BarangMasukPage.tsx
│   │   │   ├── piutang
│   │   │   │   ├── api.ts
│   │   │   │   ├── components
│   │   │   │   │   ├── AddKasbonForm.tsx
│   │   │   │   │   ├── BonPanel.tsx
│   │   │   │   │   ├── PayItemModal.tsx
│   │   │   │   │   ├── PiutangHeaderMenu.tsx
│   │   │   │   │   ├── PiutangRowMenu.tsx
│   │   │   │   │   └── PiutangSummary.tsx
│   │   │   │   ├── hooks
│   │   │   │   │   ├── useBonList.ts
│   │   │   │   │   ├── usePageScrollLockOnMobile.ts
│   │   │   │   │   ├── usePayKasbon.ts
│   │   │   │   │   └── usePiutang.ts
│   │   │   │   ├── pages
│   │   │   │   │   ├── PiutangDetailPage.tsx
│   │   │   │   │   └── PiutangPage.tsx
│   │   │   │   ├── schemas.ts
│   │   │   │   └── types.ts
│   │   │   ├── preferensi
│   │   │   │   └── pages
│   │   │   │       └── PreferensiSistemPage.tsx
│   │   │   ├── produk
│   │   │   │   └── pages
│   │   │   │       └── ProdukPage.tsx
│   │   │   ├── profil
│   │   │   │   └── pages
│   │   │   │       └── ProfilSayaPage.tsx
│   │   │   ├── promo
│   │   │   │   └── pages
│   │   │   │       └── PromoPage.tsx
│   │   │   ├── qris
│   │   │   │   ├── api.ts
│   │   │   │   ├── index.ts
│   │   │   │   ├── pages
│   │   │   │   │   ├── QrisPage.tsx
│   │   │   │   │   └── VerifikasiPembayaranPage.tsx
│   │   │   │   └── types.ts
│   │   │   ├── satuan
│   │   │   │   └── pages
│   │   │   │       └── SatuanKonversiPage.tsx
│   │   │   ├── stok
│   │   │   │   └── pages
│   │   │   │       ├── StokOpnamePage.tsx
│   │   │   │       └── StokPage.tsx
│   │   │   ├── supplier
│   │   │   │   └── pages
│   │   │   │       └── SupplierPage.tsx
│   │   │   ├── toko
│   │   │   │   └── pages
│   │   │   │       └── ProfilTokoPage.tsx
│   │   │   └── transaksi
│   │   │       └── pages
│   │   │           ├── PosPage.tsx
│   │   │           ├── RiwayatPage.tsx
│   │   │           └── TutupKasirPage.tsx
│   │   ├── hooks
│   │   │   ├── useApi.ts
│   │   │   ├── useEscapeKey.ts
│   │   │   ├── useTheme.ts
│   │   │   └── useToast.ts
│   │   ├── lib
│   │   │   ├── api-client.ts
│   │   │   ├── cn.ts
│   │   │   ├── format.ts
│   │   │   ├── permissions.ts
│   │   │   ├── qris.ts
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
├── implementation-report.md
├── neon.ts
├── package-lock.json
├── package.json
└── README.md
```

Total: **116 folder, 259 file** (tanpa `node_modules`, `dist`, `.git`, dan file rahasia).

## Penjelasan Folder Utama

| Folder | Fungsi |
|---|---|
| `backend/src/config` | Konfigurasi environment dan konstanta backend (`env.ts`, `constants.ts`). |
| `backend/src/middleware` | Hook Fastify lintas route: autentikasi, otorisasi, error handler, rate limit. |
| `backend/src/modules` | Modul API per domain: auth, produk, transaksi, piutang, stok, laporan, qris, pembayaran, dll. Tiap modul memisahkan routes/controller/service/repository/schema sesuai kebutuhan. |
| `backend/src/shared` | Utility bersama: database (`db`), error, mail, PDF, telepon, rupiah, CSV, storage, audit, kas, tanggal, tx, urutan. |
| `backend/src/jobs` | Job berkala yang dijalankan saat server start (mis. `qris-heartbeat.job.ts`). |
| `backend/prisma` | Schema, migration, dan seed database. Migrasi lama dipindah ke `migrations_backup`. |
| `backend/test` | Test integrasi backend. |
| `frontend/src/app` | Router, layout shell, provider, dan konfigurasi menu terpusat. |
| `frontend/src/components/layout` | Kerangka aplikasi: Header, Sidebar, Logo, BottomNav, Quick Action, dan hook tata letak. |
| `frontend/src/components/quick-qris` | Sheet QRIS cepat (`QuickQRIS` + `QuickQRISContainer`). |
| `frontend/src/components/shared` | Komponen lintas fitur yang mengandung domain ringan (`BarcodeScanner`, `ImageUploadField`, `MetodeBayarBadge`). |
| `frontend/src/components/table` | Sistem tabel reusable: `Table` (primitif), `DataTable`, `DataTableToolbar`, `Pagination`. |
| `frontend/src/components/ui` | Komponen UI reusable primitif (Modal, Select, Toast, Button, Dropdown, SliderDrawer, dll.). |
| `frontend/src/features` | Halaman dan logic per fitur, dipetakan dari domain menu. Setiap halaman route berada di `pages/*Page.tsx`. |
| `frontend/src/features/pelanggan` | Daftar Pelanggan, komponen, mock demo, tipe, util, dan skema validasi (dipakai modul lain lewat `index.ts`). |
| `frontend/src/features/piutang` | Piutang & detail bon: halaman, komponen, hook, API, dan tipe. |
| `frontend/src/features/qris` | Quick QRIS & Verifikasi Pembayaran, API, dan tipe. Modul lain mengimpor lewat `index.ts`. |
| `frontend/src/features/dashboard` | Dashboard: halaman, komponen, hook, dan tipe. |
| `frontend/src/features/transaksi` | Kasir (POS), Riwayat Transaksi, Tutup Kasir. |
| `frontend/src/features/produk` | Produk & Harga. |
| `frontend/src/features/harga` | Perubahan Harga. |
| `frontend/src/features/satuan` | Satuan & Konversi. |
| `frontend/src/features/kategori` | Kategori Produk. |
| `frontend/src/features/promo` | Aturan Promo. |
| `frontend/src/features/stok` | Stok Barang & Stok Opname. |
| `frontend/src/features/persediaan` | Barang Masuk & Barang Keluar. |
| `frontend/src/features/supplier` | Supplier. |
| `frontend/src/features/laporan` | Laporan Penjualan, Keuangan, Persediaan, dan Piutang. |
| `frontend/src/features/keamanan` | Ubah Password, Atur PIN, Riwayat Login. |
| `frontend/src/features/pengguna` | Pengguna & Peran. |
| `frontend/src/features/toko` | Profil Toko. |
| `frontend/src/features/pembayaran` | Metode Pembayaran. |
| `frontend/src/features/perangkat` | Perangkat & Printer. |
| `frontend/src/features/preferensi` | Preferensi Sistem. |
| `frontend/src/features/backup` | Backup & Restore. |
| `frontend/src/features/menu-lainnya` | Menu navigasi mobile (Menu Lainnya). |
| `frontend/src/features/auth` | Login (di luar AppShell/menu). |
| `frontend/src/hooks` | Hook global: API, escape key, tema, toast. |
| `frontend/src/lib` | API client, format angka/tanggal, permission, realtime, sound, util QRIS. |
| `frontend/src/offline` | Dexie, queue, sinkronisasi, dan status online. |
| `frontend/src/stores` | State Zustand: auth, cart, sound. |
| `frontend/src/styles` | CSS global dan Tailwind theme. |
| `frontend/src/types` | Tipe TypeScript bersama. |
| `frontend/public` | Aset statis: logo, favicon, manifest PWA. |
| `docs/api` | Spesifikasi OpenAPI. |
| `docs/prompts` | Prompt dan prototype desain. |

## Catatan

- Komponen tabel dipindah dari `components/ui` ke `components/table/` (`Table.tsx`, `DataTable.tsx`, `DataTableToolbar.tsx`, `Pagination.tsx`) sehingga arah dependensi tabel tetap jelas dan tidak bercampur dengan primitif UI di `components/ui`.
- Semua halaman route sekarang diletakkan di `features/<nama>/pages/*Page.tsx` (tidak lagi di root fitur).
- Fitur yang kaya internal (`pelanggan`, `piutang`, `qris`, `dashboard`) memiliki `api.ts`, `types.ts`, `schemas.ts`, `components/`, `hooks/`, dan `pages/`; fitur sederhana hanya punya `pages/`.
- Modul backend yang punya aturan bisnis kompleks (mis. `piutang`, `auth`, `payments`, `pengaturan`) memakai `controller` + `service` + `repository`; modul sederhana tetap hanya `routes`.
- `backend/shared/` tidak boleh mengimpor `backend/modules/`. Akses lintas modul antar backend dilakukan melalui `service`.
- File `.env`, `.env.local`, `.neon`, `node_modules/`, `dist/`, `.git/`, dan `*.tsbuildinfo` sengaja tidak dimasukkan ke dokumentasi ini karena generated/rahasia.
- `.env.example` dan `package-lock.json` tetap dicantumkan karena ikut di-commit ke repository.
