# Dokumentasi Komponen UI Kasirku

**Lokasi:** `frontend/src/components/ui/`
**Dokumen ini:** Referensi AI dan dokumentasi internal untuk semua komponen antarmuka pengguna.

---

## 1. Ringkasan

Project Kasirku menggunakan komponen UI reusable yang konsisten dengan desain sistem:
- **Token warna semantik** dari `styles/index.css` (bg-app-bg, text-app-text, text-success, dll.)
- **Hanya Tailwind class semantik** — dilarang warna hex di className/style
- **Font:** Plus Jakarta Sans (default), `.font-mono-label` untuk ID/kode/nominal
- **Dark mode:** via class `.dark`, semua komponen wajib punya varian dark

Daftar komponen yang telah ada (total 35+):
- Button, IconButton, Badge, Card, Stat, Tabs
- Input, Select, Field, Textarea
- Tabel: Table primitif + DataTable (lihat dokumentasi terpisah)
- Layover: Modal, Drawer, FormSheet, Popover, Tooltip, Dropdown, Menu
- Feedback: Toast, Skeleton, Empty, Alert
- Navigasi: PageHeader, PagePlaceholder, Section, Grid, Stack
- Aksi: SliderDrawer, ConfirmDialog, DisabledMenuItem, Spinner

Semua komponen di-export dari `src/components/ui/index.ts` dengan alias `@/components/ui`.

---

## 2. Komponen per Kelompok

### 2.1 Tombol & Aksi

#### `Button`

```tsx
import { Button } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `variant` | `"primary" \| "secondary" \| "ghost" \| "danger"` | `"primary"` | Gaya tombol |
| `size` | `"sm" \| "md" \| "lg"` | `"md"` | Ukuran tombol |
| `responsive` | `boolean` | `true` | Compact di mobile, penuh di md+ |
| `loading` | `boolean` | `false` | Menampilkan spinner |
| `success` | `boolean` | `false` | Menampilkan check icon |
| `progress` | `number` (0-100) | — | Progress bar dalam |
| `loadingLabel` | `string` | — | Teks saat loading |
| `successLabel` | `string` | — | Teks saat sukses (tampil 1.5s) |
| `icon` | `ReactNode` | — | Ikon utama (desktop: ikon+teks, mobile: ikon saja) |
| `iconAnim` | `"none" \| "rot" \| ...` | `"none"` | Animasi ikon hover |
| `leftIcon` / `rightIcon` | `ReactNode` | — | Ikon kiri/kanan tetap |
| `fullWidth` | `boolean` | `false` | Lebar penuh |
| `iconOnly` | `boolean` | `false` | Hanya ikon, teks tersembunyi |
| `onClick` | `(e) => void \| Promise` | — | Handler klik |
| `disabled` | `boolean` | `false` | Non-aktif |
| `className` | `string` | — | Class tambahan |
| `children` | `ReactNode` | — | Label tombol |

**Varian tersedia:**
- `primary` — biru utama
- `secondary` — abu-abu
- `ghost` — transparan (hanya border + teks)
- `danger` — merah untuk aksi berbahaya

**Gaya utama (semua via token):**
- `bg-app-bg`, `text-app-text`, `bg-app-subtle`, `border-app-border`
- `text-app-muted`, `text-success`, `text-warning`, `text-danger`, `text-info`
- `focus-visible:ring-2 focus-visible:ring-app-primary`

**Contoh:**
```tsx
<Button variant="primary" size="md">
  Bayar & Simpan
</Button>

<Button variant="danger" onClick={hapusItem}>
  <Trash2 className="h-4 w-4" /> Hapus
</Button>

<Button variant="ghost" icon={<Sun />} mode="gelap">
</Button>

<Button iconOnly size="sm">
  <Search className="h-4 w-4" />
</Button>
```

#### `IconButton`

```tsx
import { IconButton } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `label` | `string` | — | Aria-label |
| `icon` | `ReactNode` | — | Ikon |
| `variant` | `"ghost" \| "primary"` | `"ghost"` | Gaya |
| `size` | `"sm" \| "md" \| "lg"` | `"md"` | Ukuran |
| `onClick` | `(e) => void` | — | Handler klik |
| `className` | `string` | — | Class tambahan |
| `iconOnly` | `boolean` (dari class) | — | — |

**Contoh:**
```tsx
<IconButton label="Keluar" onClick={logout}>
  <LogOut className="h-5 w-5" />
</IconButton>

<IconButton variant="primary" size="sm" icon={<Save />} />
```

---

#### `Badge`

```tsx
import { Badge } from "@/components/ui";
```

**Gunakan di:** `components/shared/MetodeBayarBadge` juga ada.

**Props (standar):**
- `children` — label badge
- `tone` — `"default" \| "primary" \| "success" \| "warning" \| "danger"` (via `tone="success"` dst)
- `className` — class tambahan

**Contoh:**
```tsx
<Badge tone="success">Tunai</Badge>
<Badge tone="warning">QRIS</Badge>
<Badge tone="danger">Belum Diverifikasi</Badge>
<Badge>Normal</Badge>
```

---

### 2.2 Kontainer & Layout

#### `Card`

```tsx
import { Card, CardContent, CardHeader, CardFooter } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `className` | `string` | — | Class tambahan |

**Sub-Komponen:**
- `CardHeader` — judul di atas card
- `CardContent` — konten utama
- `CardFooter` — footer di bawah card

**Contoh:**
```tsx
<Card>
  <CardHeader>Judul Card</CardHeader>
  <CardContent>
    <p>Isi card</p>
  </CardContent>
  <CardFooter>
    <Button>Aksi</Button>
  </CardFooter>
</Card>
```

#### `Modal`

```tsx
import { Modal } from "@/components/ui";
```

**Props Wajib:**
| Prop | Tipe | Deskripsi |
|---|---|---|
| `open` | `boolean` | Menampilkan/membunyikan modal |
| `onClose` | `() => void` | Handler tutup |

**Props Opsional:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `title` | `string` | — | Judul modal |
| `description` | `string` | — | Deskripsi di bawah judul |
| `children` | `ReactNode` | — | Konten body |
| `footer` | `ReactNode` | — | Konten footer (tombol ok/batal) |
| `size` | `"sm" \| "md" \| "lg"` | `"md"` | Lebar modal |
| `variant` | `"default" \| "floating"` | `"default"` | "default": dialog center, "floating": kartu melayang di bawah (mobile) |
| `closeOnBackdrop` | `boolean` | `true` | Tutup saat klik area gelap |
| `className` | `string` | — | Class tambahan |

**Fitur:**
- Esc key tutup (via `useEscapeKey` hook)
- Focus dipindahkan ke elemen pertama saat buka, kembali setelah tutup
- Scroll body di-kunci saat terbuka
- Floating variant: melayang di bawah layar di mobile, handle di bawah

**Contoh (default):**
```tsx
<Modal open={isOpen} onClose={() => setIsOpen(false)}>
  <h3>Konfirmasi</h3>
  <p>Yakin ingin menghapus item ini?</p>
  <footer>
    <Button variant="secondary" onClose>
      Batal
    </Button>
    <Button variant="danger" onClose>
      Hapus
    </Button>
  </footer>
</Modal>
```

**Contoh (floating - mobile):**
```tsx
<Modal open={isOpen} onClose={() => setIsOpen(false)} variant="floating">
  <p>Pilihan floating hanya ada di mobile</p>
</Modal>
```

#### `Drawer`

```tsx
import { Drawer } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `open` | `boolean` | — | Menampilkan/membunyikan |
| `onClose` | `() => void` | — | Handler tutup |
| `title` | `string` | — | Judul di header |
| `children` | `ReactNode` | — | Konten |
| `size` | `"sm" \| "md" \| "lg"` | `"md"` | Lebar |
| `className` | `string` | — | Class tambahan |

**Contoh:**
```tsx
<Drawer open={open} onClose={() => setOpen(false)}>
  <p>Isi drawer</p>
</Drawer>
```

#### `FormSheet`

```tsx
import { FormSheet } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `open` | `boolean` | — | Menampilkan/membunyikan |
| `onClose` | `() => void` | — | Handler tutup |
| `title` | `string` | — | Judul |
| `children` | `ReactNode` | — | Form konten |
| `footer` | `ReactNode` | — | Footer aksi |
| `className` | `string` | — | Class tambahan |

**Contoh:**
```tsx
<FormSheet open={open} onClose={() => setOpen(false)}>
  <p>Form isi</p>
</FormSheet>
```

---

### 2.3 Form & Input

#### `Input`

```tsx
import { Input } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `invalid` | `boolean` | `false` | Border merah saat invalid |
| `inputSize` | `"sm" \| "md" \| "lg" \| "responsive"` | `"md"` | Ukuran height |
| `variant` | `"default" \| "underline"` | `"default"` | Gaya border (rounded atau underline) |
| `leadingIcon` | `ReactNode` | — | Ikon kiri |
| `trailingIcon` | `ReactNode` | — | Ikon kanan |
| `className` | `string` | — | Class tambahan |
| `disabled` | — | dari native | — |

**Ukuran:**
- `sm`: `h-9 text-sm`
- `md`: `h-10 text-sm` (default)
- `lg`: `h-11 text-base`
- `responsive`: `h-9 text-sm lg:h-10`

**Variant:**
- `default`: rounded-lg border ( standar)
- `underline`: rounded-none, hanya border bawah, fokus border-app-text

**Contoh:**
```tsx
<!-- Input biasa -->
<Input placeholder="Masukkan nama" />

<!-- Input invalid -->
<Input invalid placeholder="Field wajib" />

<!-- Input dengan ikon -->
<Input leadingIcon={<Search className="h-4 w-4" />} placeholder="Cari..." />

<!-- Input underline variant -->
<Input variant="underline" placeholder="Email" />
```

#### `Select`

```tsx
import { Select } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `options` | `SelectOption[]` | — | **Wajib.** `{ value, label }` |
| `invalid` | `boolean` | `false` | Border merah |
| `className` | `string` | — | Class tambahan |
| `...props` | — | — | Native select props |

**SelectOption:**
```ts
{ value: "aktif", label: "Aktif" }
```

**Contoh:**
```tsx
<Select
  options={[
    { value: "all", label: "Semua" },
    { value: "active", label: "Aktif" },
    { value: "inactive", label: "Nonaktif" },
  ]}
  invalid
/>
```

#### `Field` *(belum tersedia — checklist di REUSABLE_COMPONENTS.md)*

Status: ❌ Belum dibuat. Saat ini label + hint + error masih inline di halaman.

---

### 2.4 Tabel & Daftar

#### `Table` primitives

Lihat dokumentasi `DataTable` di `docs/datatable-documentation.md` untuk tabel lengkap.

**Primitif dasar** (`src/components/table/Table.tsx`):
- `Table` — wrapper `<table>` dengan density/stickyHeader
- `TableHeader` — `<th>` dengan header padding
- `TableBody` — `<tbody>` dengan divide-y
- `TableRow` — `<tr>` hover effect
- `TableHead` — `<th>` align & padding
- `TableCell` — `<td>` align & padding

**Contoh sederhana:**
```tsx
<Table stickyHeader fixedLayout>
  <TableHeader>
    <TableRow>
      <TableHead>Nama</TableHead>
      <TableHead>Harga</TableHead>
    </TableRow>
  </TableHeader>
  <TableBody>
    <TableRow>
      <TableCell>Produk A</TableCell>
      <TableCell>15.000</TableCell>
    </TableRow>
  </TableBody>
</Table>
```

#### `ListRow`

Lihat `components/shared/ListRow` — baris list standar untuk mobile.

---

### 2.5 Feedback & Notifikasi

#### `Toast` / `ToastContainer`

```tsx
import { useToast } from "@/hooks/useToast";
// atau langsung pake ToastContainer di layout

<ToastContainer />
```

**Hook `useToast`** mengembalikan `remove(id)` dan komponen `ToastContainer` harus diletakkan di root/layout.

**Cara gunakan:**
```tsx
const { toast } = useToast();

<button onClick={() => toast.error("Gagal simpan")}>
  Simpan
</button>

// Atau dengan auto-close:
toast.success({ message: "Berhasil!", duration: 3000 });
```

**Jenis tone:**
- `success` — cek green
- `info` — info abu-abu
- `error` — alert merah

**Contoh:**
```tsx
import { useToast } from "@/hooks/useToast";

const { toast } = useToast();

<Button onClick={() => {
  toast.error("Gagal menyimpan transaksi");
}}>Simpan</Button>

<Button onClick={() => {
  toast.success("Transaksi berhasil disimpan");
}}>Simpan</Button>

<Button onClick={() => {
  toast.info("Info: data sedang sinkronisasi");
}}>Cek</Button>
```

#### `Alert`

```tsx
import { Alert } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `tone` | `"info" \| "success" \| "warning" \| "danger"` | `"info"` | Warna & ikon |
| `title` | `string` | — | Judul alert |
| `children` | `ReactNode` | — | Pesan detail |
| `className` | `string` | — | Class tambahan |
| `onDismiss` | `() => void` | — | Tombol close (hanya danger) |

**Contoh:**
```tsx
<Alert tone="error">
  <p>Gagal menyimpan data.</p>
</Alert>

<Alert tone="warning" onDismiss={() => console.log("dismissed")}>
  <p>Perhatian: data tidak lengkap.</p>
  <button className="-mr-1">×</button>
</Alert>

<Alert tone="success">
  <p>Berhasil menyimpan!</p>
</Alert>
```

#### `Skeleton`

```tsx
import { Skeleton } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `className` | `string` | `"h-12 w-full"` | Class tambahan (animate-pulse bg-app-subtle) |

**Contoh:**
```tsx
<div className="grid grid-cols-2 gap-4">
  <Skeleton className="h-6 w-full" /> {/* Baris 1 */}
  <Skeleton className="h-4 w-3/4" /> {/* Baris 2 */}
  <Skeleton className="h-3 w-1/2 animate-pulse" />
</div>
```

#### `Empty`

```tsx
import { Empty } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `title` | `string` | — | **Wajib.** Judul |
| `description` | `string` | — | Deskripsi pendek |
| `className` | `string` | — | Class tambahan |

**Desain:** rounded-xl, border-dashed border-app-border, p-8, text-center

**Contoh:**
```tsx
<Empty title="Data tidak ditemukan" description="Tidak ada produk yang cocok dengan pencarian ini." />
```

---

### 2.6 Navigasi & Header

#### `PageHeader`

```tsx
import { PageHeader } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `title` | `string` | — | **Wajib.** Judul halaman |
| `description` | `string` | — | Deskripsi pendek di bawah title |
| `actions` | `ReactNode` | — | Aksi di kanan (tombol/ikon) |
| `className` | `string` | — | Class tambahan |

**Desain:** flex-col md:flex-row, gap-3 sm:items-center sm:justify-between

**Contoh:**
```tsx
<PageHeader title="Daftar Pelanggan">
  <Button variant="ghost" size="sm">
    <Plus className="h-4 w-4" />
  </Button>
</PageHeader>

<PageHeader title="Transaksi" actions={<Search />}>
  <!-- Search di kanan header -->
</PageHeader>
```

#### `PagePlaceholder`

```tsx
import { PagePlaceholder } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Deskripsi |
|---|---|---|
| `title` | `string` | Judul halaman |
| `fileName` | `string` | Nama file (hanya di development) |

**Gunakan:** ketika halaman masih dalam persiapan. Menampilkan card dengan title "Halaman ini masih dalam persiapan."

**Contoh:**
```tsx
<PagePlaceholder title="Pengaturan QRIS" fileName="PengaturanQrisPage.tsx" />
```

---

### 2.7 Aksir & Overlay

#### `Popover`

```tsx
import { Popover } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `open` | `boolean` | — | Menampilkan/membunyikan |
| `onClose` | `() => void` | — | Handler tutup |
| `trigger` | `"click" \| "hover"` | `"click"` | Cara menampilkan popover |
| `children` | `ReactNode` | — | Konten di dalam popover |

**Contoh:**
```tsx
<Popover open={open} onClose={() => setOpen(false)} trigger="click">
  <button>Klik untuk popover</button>
  <div>Isi popover yang tampil di atas tombol</div>
</Popover>
```

#### `Tooltip`

```tsx
import { Tooltip } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `open` | `boolean` | — | Menampilkan/membunyikan |
| `onClose` | `() => void` | — | Handler tutup |
| `placement` | `"top" \| "bottom" \| "left" \| "right"` | `"top"` | Posisi teks |
| `children` | `ReactNode` | — | Teks tooltip |

**Contoh:**
```tsx
<Tooltip open={open} onClose={() => setOpen(false)} placement="bottom">
  <span>Hover saya untuk tooltip</span>
</Tooltip>
```

#### `Dropdown`

```tsx
import { Dropdown } from "@/components/ui";
```

**Props:**
| Prop | Tipe | Default | Deskripsi |
|---|---|---|---|
| `open` | `boolean` | — | Menampilkan/membunyikan |
| `onClose` | `() => void` | — | Handler tutup |
| `items` | `{ label: string; onClick: () => void }[]` | — | Daftar item |
| `trigger` | `"click" \| "hover"` | `"click"` | Cara menampilkan |

**Contoh:**
```tsx
<Dropdown open={open} onClose={() => setOpen(false)} items={[
  { label: "Edit", onClick: () => editItem() },
  { label: "Hapus", onClick: () => hapusItem(), tone: "danger" },
]}>
  <button>More</button>
</Dropdown>
```

#### `Menu`

```tsx
import { Menu } from "@/components/ui";
```

**Gunakan** untuk navigasi dropdown kanan bawah.

---

### 2.8 Navigasi Bawah

#### `BottomNav`

Lihat `components/layout/navigation/BottomNav` — navigasi di bawah halaman dengan QuickActionFab.

**Fitur:**
- Menghindari `BottomNav` dengan `useSafeBottom` hook
- Items di-definisikan di `app/menu.config.ts`
- Responsif: mobile tampil bottom nav, desktop bisa disembunyikan

---

### 2.9 Statistik & Tabs

#### `Stat`

Lihat `components/shared/Stat` — menampilkan angka ringkasan dengan ikon (seperti RevenueSummary di dashboard).

#### `Tabs`

Lihat `components/ui/Tabs` — tab navigasi horizontaL.

---

### 2.10 Komponen Lainnya

- **`Section`** — container section dengan border bawah
- **`Grid`** — grid responsif konsisten
- **`Stack`** — vertikal/horizontal spacing konsisten
- **`SliderDrawer`** — drawer yang geser dari sisi
- **`ConfirmDialog`** — dialog konfirmasi hapus/aksi berbahaya
- **`DisabledMenuItem`** — item menu yang tidak bisa diklik
- **`Spinner`** — loading spinner kecil
- **`RupiahInput`** — input khusus nominal uang (format rupiah)
- **`nav-icons.ts`** — daftar ikon navigasi
- **`icons.tsx`** — ekspor icone lucide

---

## 3. Konvensi & Aturan Penting (dari AGENTS.md)

### 3.1 Styling
- **Hanya token semantik** dari `styles/index.css`:
  - `bg-app-bg`, `bg-app-sidebar`, `bg-app-surface`, `bg-app-elevated`
  - `border-app-border`, `border-app-muted-border`
  - `text-app-text`, `text-app-muted`
  - `bg-app-subtle`, `bg-app-primary`, `text-app-primary-fg`
  - `text-success`, `text-warning`, `text-danger`, `text-info`
- **Dilarang:** warna hex di className/style, kelas warna default Tailwind (`bg-gray-100`, `text-blue-600`, dll.), gradien & bayangan berlebihan
- **Dark mode:** via class `.dark`, semua komponen wajib punya varian dark

### 3.2 Responsif
- **Breakpoint utama:** `md` (768 px)
- **Di bawah md:** tabel menjadi daftar kartu (`ListRow`), filter pindah ke `FormSheet`/`Drawer` bawah
- **Touch target minimal:** 44 px
- **Hormati `BottomNav` dan `QuickActionFab`:** pakai `useSafeBottom` agar konten tidak tertutup

### 3.3 Aksesibilitas
- `aria-*` dan `role` yang sesuai
- Focus ring terlihat: `focus-visible:ring-2 focus-visible:ring-app-primary`
- Navigasi keyboard: `Tab`, `Enter`, `Esc`, tombol panah
- Label form terhubung ke input (`htmlFor` / `id`)
- Kontras warna memadai di light dan dark mode

### 3.4 Export & Import
- Semua komponen diekspor dari `src/components/ui/index.ts`
- Alias import: `@/components/ui`
- Barrel export wajib ada untuk import rapi

### 3.5 Tema
- **Light mode:** default (warna pale)
- **Dark mode:** diaktifkan via class `.dark` di `<html>` atau `<body>`
- Semua warna harus memiliki varian dark mode yang konsisten

### 3.6 Prioritas Implementasi (AGENTS.md point 8)
1. Install `clsx` + `tailwind-merge`, buat `src/lib/cn.ts`
2. Satukan `Section` yang duplikat
3. Buat komponen inti: `Button`, `Input`, `Field`, `Card`, `Alert`
4. Buat barrel export `src/components/ui/index.ts`
5. Dokumentasikan contoh pemakaian setiap komponen
6. Migrasi halaman yang masih memakai elemen ad-hoc ke komponen reusable

---

## 4. Contoh Penggunaan Lengkap di Satu Halaman

```tsx
import {
  PageHeader,
  Button,
  Alert,
  Skeleton,
  Empty,
  Toast,
  useToast,
} from "@/components/ui";
import { useAuthStore } from "@/stores/auth.store";

function ContohHalaman() {
  const { toast } = useToast();
  const user = useAuthStore((s) => s.user);

  return (
    <PageHeader
      title="Dashboard"
      description="Selamat datang kembali, {user?.nama}"
      actions={<Button variant="ghost" size="sm">Profil</Button>}
    />

    {/* Contoh Alert */}
    <Alert tone="warning">
      <p>Terdapat {3} transaksi menunggu verifikasi.</p>
    </Alert>

    {/* Contoh Skeleton saat loading */}
    <div className="grid grid-cols-2 gap-4">
      <Skeleton className="h-6 w-full" />
      <Skeleton className="h-4 w-3/4" />
    </div>

    {/* Contoh Empty */}
    <Empty
      title="Belum ada transaksi"
      description="Transaksi pertama Anda akan tampil di sini."
    />

    {/* Contoh Toast dari button click */}
    <Button
      variant="primary"
      onClick={() => toast.success("Aksi berhasil disimpan!")}
    >
      Kirim
    </Button>
  );
}
```

---

## 5. Troubleshooting Umum

| Masalah | Penyebab | Solusi |
|---|---|---|
| Warna tidak sesuai desain | Gunakan warna hex bukan token | Ganti dengan token: `text-app-text` vs `#111111` |
| Layout patah di mobile | Lupa `useSafeBottom` atau `md` breakpoint | Cek `BottomNav` height dan `useSafeBottom` hook |
| Tombol tidak responsif | Lupa `responsive={true}` di Button | Pastikan `responsive` prop atau gunakan versi md+ |
| Error: "cannot find module" | Import dari path salah | Gunakan `@/components/ui` alias (ada di vite.config.ts) |
| Dark mode tidak bekerja | Lupa varian dark di Tailwind config | Pastikan `darkMode: "class"` dan class `.dark` ada |
| Touch target terl kecil | Lupa konvensi 44px | Pastikan padding/min-height minimal 44px di tombol sentuh |

---

## 6. Versi & Pemeliharaan

- **Dokumen dibuat:** 2026-12-13
- **Total komponen:** 35+ reusable components
- **Versi komponen:** sesuai `package.json` project
- **Penulis:** Tim Development Kasirku

**File:** `docs/ui-components-documentation.md`

---

### 📌 Ringkasan Singkat untuk AI

> **Kasirku memiliki 35+ komponen UI reusable** di `frontend/src/components/ui/`, diekspor melalui `@/components/ui`. Semua menggunakan **token warna semantik** (tidak ada hex warna langsung), **responsif mobile-first** dengan breakpoint `md` (768px), dan **dark mode support** via `.dark`. Komponen kunci: `Button` (varian primary/secondary/ghost/danger + loading/success progress), `Input` (variant default/underline + leading/trailing icon), `Alert` (tone info/success/warning/danger dengan optional dismiss), `Toast` (via `useToast` hook), `Modal` (default dialog center / floating mobile), `Table` primitives + `DataTable` (lihat docs terpisah), `Empty` (skeleton-like kosong state), `Skeleton` (pulse animate), dan `PageHeader` (title + description + actions). Semua komponen wajib punya **accessibility** (aria-label, focus ring), **disabled state**, dan **responsive behavior** menurut konvensi AGENTS.md.