# Dokumentasi Komponen DataTable

**Lokasi:** `frontend/src/components/table/`
**Dokumen ini:** Untuk referensi AI dan dokumentasi internal project Kasirku.

---

## 1. Ringkasan

`DataTable` adalah komponen tabel lengkap yang mengelola:
- Definisi kolom & baris data
- Pencarian (`search`) dan filter per kolom
- Pagination (navigasi halaman + pilihan baris per halaman)
- State loading, empty, error
- Mode scroll dalam tabel (`scrollInside`)
- Baris yang bisa dibuka detail (`expandedRowId` + `renderExpanded`)
- Responsif: desktop (grid 2 kolom) vs mobile (single column, stacked fields)

**Kelas komponen utama:**
- `DataTable<T>` — komponen utama
- `DataTableToolbar` — pencarian + filter
- `Pagination` — navigasi halaman
- `Table` — primitif table (Table, TableHead, TableBody, TableRow, TableCell)

---

## 2. Interface Utama

### `DataTableColumn<T>`

| Properti | Tipe | Deskripsi |
|---|---|---|
| `id` | `string` | ID unik kolom (wajib) |
| `header` | `ReactNode` | Judul header tabel |
| `cell` | `(row: T, index: number) => ReactNode` | Render nilai sel per baris |
| `align` | `"left" \| "right" \| "center"` | Rata teks (default: left) |
| `hideBelow` | `Breakpoint` | Sembunyikan kolom di bawah breakpoint ini (tumpuk di bawah kolom pertama) |
| `mobileLabel` | `string` | Label kecil di mobile saat kolom ditumpuk (mis. "Sejak") |
| `mobileCell` | `(row: T) => ReactNode` | Render khusus saat mobile; return null/false untuk menyembunyikan |
| `width` | `string` | Lebar kolom (CSS) |
| `nowrap` | `boolean` | Mencegah pemotongan teks (`whitespace-nowrap`) |
| `className` / `headerClassName` | `string` | Class CSS tambahan |

### `DataTableProps<T>`

| Properti | Tipe | Default | Deskripsi |
|---|---|---|---|
| `columns` | `DataTableColumn<T>[]` | — | **Wajib.** Definisi kolom |
| `data` | `readonly T[]` | — | **Wajib.** Data baris |
| `getRowId` | `(row: T) => string \| number` | — | **Wajib.** Fungsi ambil ID unik baris |
| `loading` | `boolean` | `false` | Menampilkan skeleton rows |
| `error` | `string \| null` | `null` | Menampilkan error state dengan tombol retry |
| `onRetry` | `() => void` | — | Tombol retry saat error |
| `emptyTitle` | `string` | `"Data tidak ditemukan"` | Judul saat data kosong |
| `emptyDescription` | `string` | — | Deskripsi data kosong |
| `search` | `string` | — | Nilai pencarian saat ini |
| `onSearchChange` | `(q: string) => void` | — | Handler perubahan search |
| `searchPlaceholder` | `string` | `"Cari…"` | Placeholder input search |
| `filters` | `FilterConfig[]` | `[]` | Daftar konfigurasi filter per kolom |
| `filterValues` | `FilterValues` | `{}` | Nilai filter aktif per kunci |
| `onFilterChange` | `(values: FilterValues) => void` | — | Handler perubahan filter |
| `paginated` | `boolean` | `true` | Aktifkan pagination |
| `defaultPageSize` | `number` | `10` | Default baris per halaman (mobile) |
| `desktopPageSize` | `number \| null` | `10` | Baris tetap di desktop; `null` = matikan pilihan di desktop |
| `pageSizeOptions` | `number[]` | `[10, 25, 50, 100]` | Opsi pilihan baris per halaman |
| `noun` | `string` | `"data"` | Kata benda untuk teks "menampilkan X dari Y noun" |
| `onRowClick` | `(row: T) => void` | — | Handler klik baris |
| `expandedRowId` | `string \| number \| null` | `null` | ID baris yang sedang terbuka detail |
| `renderExpanded` | `(row: T) => ReactNode` | — | Konten detail dropdown di bawah baris |
| `stickyHeader` | `boolean` | `true` | Header menempel saat scroll |
| `fixedLayout` | `boolean` | `true` | `table-layout: fixed` untuk kolom lebar konsisten |
| `skeletonRows` | `number` | `6` | Jumlah baris skeleton saat loading |
| `scrollInside` | `boolean` | `false` | Scroll hanya di area tabel (toolbar/pagination tetap) |
| `headerClassName` | `string` | `"bg-app-bg"` | Class latar header |
| `className` | `string` | — | Class CSS tambahan penampung |

---

## 3. Contoh Pemakaian

### Contoh Dasar — Daftar Produk

```tsx
import { DataTable, currencyColumn } from "@/components/table";

interface Produk {
  id: string;
  nama: string;
  sku: string;
  hargaJual: number;
  stok: number;
  barcode?: string;
}

const columns = [
  {
    id: "nama",
    header: "Nama Produk",
    cell: (row) => <p className="truncate text-sm font-medium text-app-text">{row.nama}</p>,
    width: "200px",
  },
  {
    id: "sku",
    header: "SKU",
    cell: (row) => <p className="font-mono-label text-xs text-app-muted">{row.sku}</p>,
  },
  {
    id: "hargaJual",
    header: "Harga Jual",
    cell: (row) => <p className="font-semibold tabular-nums text-app-text">{formatRupiah(row.hargaJual)}</p>,
    align: "right",
  },
  {
    id: "stok",
    header: "Stok",
    cell: (row) => <p className="text-app-muted">{row.stok}</p>,
    align: "center",
  },
];

<DataTable<Produk>
  columns={columns}
  data={produkList}
  getRowId={(row) => row.id}
  loading={isLoading}
  error={errorMessage}
  onRetry={refetchData}
  search={searchQuery}
  onSearchChange={setSearchQuery}
/>
```

### Contoh dengan Filter & Pagination

```tsx
const filterConfigs = [
  {
    key: "status",
    label: "Status",
    options: [
      { value: "all", label: "Semua" },
      { value: "active", label: "Aktif" },
      { value: "inactive", label: "Nonaktif" },
    ],
  },
];

<DataTable<Produk
  columns={columns}
  data={produkList}
  getRowId={(row) => row.id}
  filters={filterConfigs}
  filterValues={filterValues}
  onFilterChange={setFilterValues}
  paginated={true}
  defaultPageSize={10}
  desktopPageSize={20}
  noun="produk"
/>
```

### Contoh Baris Ditel Detail (Expandable)

```tsx
const [expandedRowId, setExpandedRowId] = useState<number | null>(null);

const renderExpanded = (row: Produk) => (
  <div className="p-4">
    <p><strong>Barcode:</strong> {row.barcode ?? "—"}</p>
    <p><strong>Deskripsi:</strong> {row.deskripsi ?? "—"}</p>
  </div>
);

<DataTable<Produk
  columns={columns}
  data={produkList}
  getRowId={(row) => row.id}
  expandedRowId={expandedRowId}
  renderExpanded={renderExpanded}
  onRowClick={(row) => setExpandedRowId(row.id)}
/>
```

### Contoh Mode Scroll Inside

```tsx
// Parent halaman harus punya: className="flex h-full min-h-0 flex-col gap-3"
<DataTable<Produk
  columns={columns}
  data={produkList}
  getRowId={(row) => row.id}
  scrollInside={true}
/>
```

---

## 4. Pola Responsif & Breakpoint

| Breakpoint | Ketika Aktif | Perilaku |
|---|---|---|
| `sm` | `min-width: 640px` | Desktop sangat kecil |
| `md` | `min-width: 768px` | Tablet |
| `lg` | `min-width: 1024px` | Desktop standar |
| `xl` | `min-width: 1280px` | Desktop lebar |
| `2xl` | `min-width: 1536px` | Desktop sangat lebar |

**Logika tampilan kolom:**
- Kolom dengan `hideBelow="md"` akan:
  - **Di mobile (< md)**: disembunyikan, isi di-*stack* di bawah kolom pertama dengan label `mobileLabel`
  - **Di desktop (>= md)**: tampil normal di tabel

- Kolom tanpa `hideBelow`:
  - Selalu tampil di semua breakpoint
  - Urutan kolom tetap, tapi lebar menyesuaikan

---

## 5. Filter Config

```ts
interface FilterOption {
  value: string;   // key yang akan disimpan di filterValues
  label: string;   // tampil di UI
  icon?: ReactNode; // opsional
}

interface FilterConfig {
  key: string;      // kunci unik di filterValues
  label: string;    // label tampil di toolbar
  icon?: ReactNode; // opsional
  options: FilterOption[];
}
```

**FilterValues** adalah `Record<string, string>` — misal:
```ts
{ status: "active", kategori: "1" }
```

---

## 6. Aksesibilitas

- Setiap header kolom (`TableHead`) memiliki `scope="col"`
- Tombol navigasi pagination memiliki `aria-label`, `aria-current="page"` untuk halaman aktif
- Dropdown filter memiliki `role="listbox"`, `aria-label`, `aria-expanded`, `aria-controls`
- Tombol prev/next pagination memiliki `aria-label="Halaman sebelumnya"/"Halaman berikutnya"`
- Checkbox di dropdown filter memiliki `aria-selected`
- Touch target minimal 44px di semua tombol interaktif
- Focus ring terlihat via `focus-visible:ring-2 focus-visible:ring-app-primary`

---

## 7. Contoh Penggunaan di Halaman (Lihat Referensi)

### DashboardPage (`frontend/src/features/dashboard/pages/DashboardPage.tsx`)

```tsx
// Menggunakan DataTable dengan skeleton loading dan error state
{loading ? (
  <Skeleton className="h-36 w-full" />
) : error || !data ? (
  <p className="text-sm text-danger">Ringkasan hari ini gagal dimuat. Muat ulang halaman untuk mencoba lagi.</p>
) : (
  <RevenueSummary {...data} />
)}
```

### Lihat juga fitur lain yang pakai DataTable:
- `PelangganPage` — daftar pelanggan
- `PiutangPage` — daftar piutang pelanggan
- `StokPage` — daftar stok barang
- `ProdukPage` — daftar produk (dengan filter kategori)

---

## 8. Troubleshooting

| Masalah | Penyebab | Solusi |
|---|---|---|
| Tabel tidak menampilkan data | `data` kosong atau `getRowId` return duplikat | Pastikan data non-empty dan `getRowId` mengembalikan ID unik |
| Kolom "terjepit" atau lebar aneh | `fixedLayout` tidak aktif atau kolom width konflik | Aktifkan `fixedLayout={true}` dan pastikan setiap kolom punya `width` yang konsisten |
| Filter tidak bekerja | `onFilterChange` tidak memperbarui state | Pastikan handler mereturn `onChange({ ...values, [key]: v })` |
| Mode `scrollInside` menyebabkan layout patah | Parent tabel tidak punya tinggi yang jelas (tidak ada `flex`/`min-h-0`) | Tambahkan `className="flex h-full min-h-0 flex-col gap-3"` ke parent |
| Skeleton rows tidak muncul | `loading={true}` tapi `data.length > 0` | Set `loading=true` saat data masih memuat, atau gunakan `initialLoading` logika |
| Pagination tidak berjalan | `onChange` handler tidak memanggil `setPage` | Pastikan pagination menerima `onChange: (page: number) => void` |

---

## 9. Catatan Penting (Menurut AGENTS.md)

1. **Semua input divalidasi Zod** — DataTable menerima data sudah-divalidasi dari API
2. **Error handling** — Gunakan `error` + `onRetry` props untuk menampilkan kesalahan; jangan sembelih error di console tanpa UI
3. **Paginasi server-side** — List endpoint pakai `{ data, meta: { total, page, limit } }`; DataTable menangani `totalItems` dan `pageSize`
4. **List endpoint** — Gunakan pagination server-side dengan response `{ data, meta: { total, page, limit } }`
5. **Error dilempar lewat kelas** di `shared/errors.ts`; format response ditangani `middleware/error-handler.ts`

---

## 10. Versi & Pemeliharaan

- **Dokumen dibuat:** 2026-12-13
- **Versi komponen:** sesuai `package.json` project
- **Update terakhir:** lihat `git log` atau `CHANGELOG` di repo
- **Penulis:** Tim Development Kasirku

---

### 📌 Ringkasan Singkat untuk AI

> **DataTable** adalah komponen tabel full-fit untuk Kasirku yang mengelola kolom, filter, pagination, loading/empty/error state, dan mode scroll dalam. Gunakan dengan menyediakan `columns`, `data`, `getRowId`, dan opsional `filters`/`search`. Kolom bisa `hideBelow` untuk tampilan mobile yang berbeda. Pastikan parent memiliki `flex h-full min-h-0` kalau pakai `scrollInside=true`. Error ditampilkan via `error` prop yang menampilkan Empty + tombol retry. Gunakan `currencyColumn` helper untuk kolom nominal Rupiah (rata kanan, font monospaced).<