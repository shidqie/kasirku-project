# Kebutuhan Komponen Reusable

Dokumen ini adalah daftar kebutuhan dan checklist untuk membangun komponen UI yang reusable di project **Kasirku**.

Stack: React 19 + TypeScript + Vite + Tailwind CSS v4.

---

## 1. Fondasi (wajib sebelum membuat komponen baru)

| Kebutuhan | Status | Catatan |
|---|---|---|
| Struktur folder konsisten | ✅ Ada | `components/ui`, `components/layout`, `components/shared` |
| Alias import `@/` | ✅ Ada | Aktif di `vite.config.ts` |
| Naming & file | ⚠️ Sebagian | Gunakan `PascalCase.tsx`, satu komponen satu file |
| Utility `cn()` (clsx + tailwind-merge) | ❌ Belum | Perlu `npm i clsx tailwind-merge` + `src/lib/cn.ts` |
| Design token | ⚠️ Sebagian | Token ada di `tailwind.config.ts`, tapi komponen masih hardcode `slate-*` / `neutral-*` |
| Barrel export (`components/ui/index.ts`) | ❌ Belum | Agar import rapi: `import { Button, Card } from "@/components/ui"` |
| Konvensi dark mode | ✅ Ada | Semua komponen wajib punya versi `dark:` |
| Konvensi responsive | ✅ Ada | Mobile-first, breakpoint `sm`, `md`, `lg` |
| Konvensi aksesibilitas | ⚠️ Sebagian | Lihat bagian 4 |

### Aturan dasar
- Tidak ada logic bisnis di dalam komponen UI.
- Warna dan spacing memakai token/Tailwind, bukan nilai acak.
- Komponen yang sama tidak boleh dibuat dua kali (cek dulu sebelum membuat baru).

---

## 2. Standar API Komponen

- [ ] Props bertipe eksplisit (`interface Props`, diekspor bila perlu).
- [ ] Extend props native, contoh: `React.ButtonHTMLAttributes<HTMLButtonElement>`.
- [ ] Mendukung `className` untuk override.
- [ ] Mendukung `variant`, `size`, `tone` — bukan membuat komponen baru per warna.
- [ ] Mendukung controlled & uncontrolled (`value` / `defaultValue` / `onChange`).
- [ ] Mendukung komposisi (`children`, sub-komponen seperti `Card.Header`).
- [ ] Meneruskan `ref` dan atribut native lainnya (`...rest`).
- [ ] Prop `disabled`, `loading`, dan `aria-*` ditangani dengan benar.

---

## 3. Daftar Komponen

### 3.1 Form
| Komponen | Status | Kebutuhan |
|---|---|---|
| `Field` (label + hint + error) | ❌ Belum | Saat ini masih inline di `LoginPage` |
| `Input` | ❌ Belum | Teks, email, password, number |
| `Textarea` | ❌ Belum | — |
| `Select` | ✅ Ada | `components/ui/Select.tsx` |
| `Checkbox` | ❌ Belum | — |
| `Switch` | ❌ Belum | — |
| `Button` | ❌ Belum | Varian: primary, secondary, ghost, danger; size: sm, md, lg |
| `IconButton` | ❌ Belum | Untuk aksi ikon |
| `Badge` | ❌ Belum | Status transaksi, stok, peran |
| `Spinner` | ❌ Belum | Loading indicator |
| `FormError` | ❌ Belum | Pesan error form |

### 3.2 Feedback
| Komponen | Status | Kebutuhan |
|---|---|---|
| `Toast` | ✅ Ada | `components/ui/Toast.tsx` |
| `Skeleton` | ✅ Ada | `components/ui/Skeleton.tsx` |
| `Empty` | ✅ Ada | `components/ui/Empty.tsx` |
| `Alert` / `Banner` | ❌ Belum | Info, sukses, warning, error |
| `ConfirmDialog` | ❌ Belum | Konfirmasi hapus/aksi berbahaya |

### 3.3 Overlay
| Komponen | Status | Kebutuhan |
|---|---|---|
| `Modal` | ✅ Ada | `components/ui/Modal.tsx` |
| `FormSheet` | ✅ Ada | `components/ui/FormSheet.tsx` |
| `Menu` | ✅ Ada | `components/ui/Menu.tsx` |
| `Tooltip` | ❌ Belum | — |
| `Popover` | ❌ Belum | — |

### 3.4 Layout & Navigasi
| Komponen | Status | Kebutuhan |
|---|---|---|
| `Section` | ⚠️ Duplikat | Ada di `components/ui/Section.tsx` dan `features/dashboard/components/Section.tsx` → harus disatukan |
| `PageHeader` | ❌ Belum | Judul + aksi halaman |
| `Stack` | ❌ Belum | Vertikal/horizontal spacing konsisten |
| `Grid` | ❌ Belum | Grid responsif |
| `Tabs` | ❌ Belum | — |
| `Pagination` | ❌ Belum | — |
| `Breadcrumb` | ❌ Belum | Bila diperlukan |

### 3.5 Data Display
| Komponen | Status | Kebutuhan |
|---|---|---|
| `Card` | ❌ Belum | Container konten |
| `Stat` | ❌ Belum | Angka ringkasan (mirip `RevenueSummary`) |
| `Avatar` | ❌ Belum | Inisial pengguna |
| `Table` / `DataTable` | ❌ Belum | Daftar produk, transaksi, dll. |
| `ListRow` | ❌ Belum | Baris list standar |
| `PagePlaceholder` | ✅ Ada | `components/ui/PagePlaceholder.tsx` |

---

## 4. Aksesibilitas

- [ ] `aria-*` dan `role` yang sesuai.
- [ ] Navigasi keyboard: `Tab`, `Enter`, `Esc`, tombol panah.
- [ ] Focus ring terlihat; jangan hilangkan outline tanpa pengganti.
- [ ] Touch target minimal 44px.
- [ ] Dukung `prefers-reduced-motion`.
- [ ] Label form terhubung ke input (`htmlFor` / `id`).
- [ ] Kontras warna memadai di light dan dark mode.

---

## 5. Tema & Responsif

- [ ] Semua komponen tampil benar di light dan dark mode.
- [ ] Tidak hardcode warna di luar token.
- [ ] Diuji minimal 3 ukuran: **390px** (mobile), **820px** (tablet), **1440px** (desktop).
- [ ] Tidak ada horizontal overflow.
- [ ] Elemen bawah mendukung `env(safe-area-inset-*)`.
- [ ] Layout dashboard: 1 kolom di mobile, 2 kolom di desktop.

---

## 6. Dokumentasi & Pengujian

- [ ] Setiap komponen punya contoh pemakaian (di `docs/` atau JSDoc).
- [ ] Daftar props terdokumentasi.
- [ ] Test render/interaksi dasar (Vitest + Testing Library — belum terpasang).
- [ ] Cek duplikasi komponen sebelum menambah yang baru.

---

## 7. Tata Kelola

- [ ] Satu sumber kebenaran untuk style (token + `cn`).
- [ ] Review sebelum menambah komponen baru.
- [ ] Changelog/versioning jika komponen dipakai lintas fitur.
- [ ] Hapus komponen yang tidak terpakai.

---

## 8. Prioritas Implementasi

1. Install `clsx` + `tailwind-merge`, buat `src/lib/cn.ts`.
2. Satukan `Section` yang duplikat.
3. Buat komponen inti: `Button`, `Input`, `Field`, `Card`, `Alert`.
4. Buat barrel export `src/components/ui/index.ts`.
5. Dokumentasikan contoh pemakaian setiap komponen.
6. Migrasi halaman yang masih memakai elemen ad-hoc ke komponen reusable.

---

## 9. Definition of Done Komponen

Sebuah komponen dianggap selesai jika:

- [ ] Punya tipe props yang jelas dan dapat di-extend.
- [ ] Mendukung `className` dan varian yang dibutuhkan.
- [ ] Tampil benar di light & dark mode.
- [ ] Responsif di mobile, tablet, dan desktop.
- [ ] Aksesibel (keyboard + ARIA).
- [ ] Ada contoh pemakaian.
- [ ] Tidak menduplikasi komponen yang sudah ada.
