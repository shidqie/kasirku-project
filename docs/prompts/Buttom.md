# Panduan tombol (untuk AI dan developer)

Semua tombol di aplikasi ini memakai komponen di `@/components/ui`. Ikuti aturan di bawah setiap kali membuat atau mengubah UI yang punya tombol.

## File yang terlibat

| File | Fungsi |
| --- | --- |
| `ButtonStyle.ts(x)` | Daftar varian warna (`variantClasses`) |
| `Button.tsx` | Komponen dasar: bentuk pil, animasi, status loading/progres/sukses |
| `AppButtons.tsx` | Tombol siap pakai untuk aksi umum (Tambah, Hapus, Simpan, dst.) |
| `Buttom/animations.tsx` | Komponen `<ButtonAnimations />`, dipasang sekali di root app |

Jangan menulis ulang CSS animasi di file lain. Semua keyframes ada di `ButtonAnimations`.

## Aturan utama

1. Untuk aksi yang sudah punya tombol siap pakai, SELALU pakai komponen dari `AppButtons.tsx`. Jangan merakit `<Button>` + ikon + teks sendiri.
2. Pakai `Button` langsung hanya untuk aksi yang belum ada di daftar. Beri `icon` dan `iconAnim`, jangan `leftIcon`, supaya tombol ikut menyusut di mobile.
3. Jangan membuat dua versi teks (`<span className="sm:hidden">` dan `<span className="hidden sm:inline">`). Tombol ber-`icon` sudah menyusut jadi ikon saja di bawah lebar `md`. Cukup satu teks sebagai children.
4. Semua tombol berbentuk pil (`rounded-full`). Jangan menimpanya dengan `rounded-*` lain lewat `className`.
5. Satu tampilan hanya punya satu tombol `primary`. Tombol lain memakai varian bawaan (`outline`) atau varian semantik.
6. Teks tombol: kata kerja, 1 sampai 3 kata, huruf awal kapital, tanpa tanda baca. Contoh: "Tambah kasbon", "Cetak Struk".

## Daftar tombol siap pakai

| Komponen | Teks bawaan | Varian | Status bawaan |
| --- | --- | --- | --- |
| `AddButton` | Tambah | outline | - |
| `CancelButton` | Batal | outline | - |
| `DeleteButton` | Hapus | danger | - |
| `ExportButton` | Export | outline | Mengekspor, Terekspor |
| `ImportButton` | Import | outline | Mengimpor, Terimpor |
| `DownloadButton` | Download | outline | Mengunduh, Selesai |
| `DownloadPdfButton` | Download PDF | outline | Membuat PDF, PDF siap |
| `ScannerButton` | Scanner | outline | - |
| `FilterButton` | Filter | outline | - |
| `PendingButton` | Pending | warning | - |
| `EditButton` | Edit | outline | - |
| `PrintButton` | Cetak | outline | Mencetak, Tercetak |
| `DetailButton` | Detail | outline | - |
| `DuplicateButton` | Duplikat | outline | - |
| `WhatsAppButton` | Chat WA | successSoft | Membuka WhatsApp, Terbuka |
| `SaveButton` | Simpan | primary | Menyimpan |
| `PayButton` | Lunasi | success | Memproses, Lunas |

Semua menerima props `Button` biasa (`onClick`, `size`, `variant`, `fullWidth`, `disabled`, `className`, dst.) ditambah `icon` dan `iconAnim` untuk mengganti ikon atau gerakannya.

## Cara pakai

### Aksi biasa

```tsx
<AddButton onClick={() => setOpen(true)} />
<AddButton variant="primary" onClick={() => setOpen(true)}>Tambah kasbon</AddButton>
<DeleteButton onClick={askConfirm} />
```

### Aksi async (loading lalu sukses otomatis)

Jika `onClick` mengembalikan Promise dan tombol punya `loadingLabel`/`successLabel` (semua tombol berstatus di tabel sudah punya), tombol otomatis berganti: sibuk, sukses sekitar 1,5 detik, lalu normal. Kembalikan Promise-nya, jangan dibuang.

```tsx
<PayButton onClick={() => pay(id, { mode: "SEMUA", metode: "TUNAI" })} />
<SaveButton onClick={() => save(form)} />
<PrintButton onClick={() => cetakStruk(id)}>Cetak Struk</PrintButton>
```

Benar: `onClick={() => pay(id)}` (mengembalikan Promise).
Salah: `onClick={() => { void pay(id); }}` atau `onClick={async () => { pay(id); }}` yang tidak menunggu. Tombol akan langsung kembali normal.

### Progres (Export, Import, Download, Download PDF)

Untuk proses yang punya persentase, kendalikan manual dengan `loading` dan `progress` (0 sampai 100). Persen tampil di teks dan mengisi latar tombol. Di mobile, persen tampil di dalam lingkaran.

```tsx
<DownloadPdfButton loading={busy} progress={pct} onClick={startDownload} />
<ImportButton loading={importing} progress={percent} />
```

Selesai: ubah `loading` jadi `false` lalu `success` jadi `true` sebentar, atau biarkan `onClick` mengembalikan Promise bila persentasenya tidak tersedia (tombol akan menampilkan spinner saja).

### Mengganti ikon atau gerakan

```tsx
<DeleteButton icon={<MyTrashIcon />} />
<DeleteButton iconAnim="none" />
<Button icon={<Star />} iconAnim="grow" variant="outline">Favorit</Button>
```

Nilai `iconAnim`: `none`, `rot`, `tilt`, `up`, `grow`, `shake`, `bounce`, `spin`, `peek`, `dup`, `out`, `in`, `scan`, `squeeze`, `ring`.

### Tombol baru yang belum ada

Buat dengan `createAppButton` di `AppButtons.tsx` (bukan di halaman), lalu ekspor:

```tsx
export const ArchiveButton = createAppButton({
  name: "ArchiveButton",
  label: "Arsipkan",
  icon: <Archive size={ic} />,
  anim: "bounce",
  variant: "outline",
});
```

## Pemilihan varian

- `primary`: aksi utama tampilan (satu saja)
- `outline`: aksi biasa dan sekunder (bawaan hampir semua tombol)
- `danger`: aksi merusak (Hapus)
- `warning`: status menunggu (Pending)
- `success`: aksi menyelesaikan (Lunasi)
- `successSoft`: aksi hijau yang lembut (Chat WA)
- `ghost`, `secondary`, `successOutline`, `dangerOutline`: untuk kebutuhan khusus

## Yang tidak boleh

- Jangan memakai `disabled` untuk menandai proses berjalan. Pakai `loading`. Prop `disabled` membuat tombol redup dan hanya untuk aksi yang memang tidak tersedia.
- Jangan menambah `transition-*`, `animate-*`, atau `hover:scale-*` sendiri di tombol. Gerakan hover, tekan, dan ikon sudah diatur komponen.
- Jangan menaruh teks panjang di tombol. Di mobile teksnya disembunyikan, jadi ikon harus cukup jelas sebagai penanda.
- Jangan memasang `<ButtonAnimations />` lebih dari sekali. Cukup di root (`App.tsx` atau `main.tsx`).
- Jangan menambah ikon dari pustaka lain tanpa alasan. Pakai `lucide-react` seperti ikon bawaan.

## Aksesibilitas dan gerakan

- Di mobile, teks tombol disembunyikan secara visual tetapi tetap terbaca pembaca layar. Jangan menambah `aria-label` ganda kecuali tombolnya hanya berisi ikon (`iconOnly`).
- Pengguna dengan "Reduce motion" tidak melihat gerakan apa pun. Jangan menimpanya.
- Kecepatan animasi diatur lewat `<ButtonAnimations fast={150} slow={300} />`.

## Contoh lengkap

```tsx
<header className="flex items-center justify-between gap-3">
  <h1>Piutang &amp; Kasbon</h1>
  <div className="flex shrink-0 items-center gap-2">
    <FilterButton onClick={openFilter} />
    <DownloadPdfButton loading={busy} progress={pct} onClick={startPdf} />
    <AddButton variant="primary" onClick={() => setOpenAdd(true)}>
      Tambah kasbon
    </AddButton>
  </div>
</header>
```