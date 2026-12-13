# DESIGN.md: Kasirku

Arah desain diambil dari 7 screenshot aplikasi yang sudah ada (Dashboard, Daftar Pelanggan, sheet Tambah Pelanggan, Detail Bon Pelanggan, Quick QRIS: input nominal, QR tampil, bukti terlampir).

Warna diukur langsung dari piksel screenshot. Ukuran (px), radius, dan font adalah **estimasi visual**: screenshot dua kali resolusi layar dan tidak memuat CSS. Bagian bertanda `(estimasi)` harus dicocokkan dengan kode yang sudah ada sebelum dipakai sebagai kebenaran.

Dokumen ini mendeskripsikan desain yang SUDAH ada. Agent tidak boleh mengubah tampilan yang sudah ada hanya karena dokumen ini. Dokumen ini dipakai untuk menjaga halaman dan komponen baru konsisten dengan yang lama.

---

## 1. Karakter

Alat kasir untuk toko kecil. Tenang, hangat, padat informasi, minim dekorasi. Hierarki dibangun dari ukuran dan berat huruf, bukan dari warna atau bayangan. Hampir seluruh layar netral hangat (krem dan arang), dengan satu aksen hitam untuk aksi utama. Warna lain hanya muncul sebagai penanda status.

Tidak ada: gradien, bayangan tebal, ilustrasi dekoratif, ikon dalam lingkaran berwarna, kartu statistik bergaya SaaS.

---

## 2. Warna (terukur)

| Peran | Hex | Dipakai di |
|---|---|---|
| Latar halaman | `#faf9f5` | area konten, top bar |
| Latar sidebar | `#f5f4ef` | sidebar |
| Latar item aktif / baris terbuka | `#eeece3` | item menu aktif, hover |
| Latar permukaan terangkat | `#ffffff` | sheet, modal Quick QRIS |
| Teks utama | `#141413` | judul, angka, label aktif |
| Teks sekunder | `#73726c` | label, placeholder, tanggal, ikon menu |
| Garis | `#e6e4dd` | pemisah baris, border input, border sidebar |
| Garis halus | `#efede6` | garis bawah top bar |
| Aksi utama | `#141413` | tombol Tambah, Simpan, halaman aktif pagination |
| Tombol nonaktif | `#f5f4f1` dengan teks `#73726c` | Tampilkan QRIS, Simpan sebelum bukti ada |
| Chip nominal | `#e7e7e7` | +5rb, +10rb, +20rb, +50rb |
| Overlay | sekitar `#898987` (hitam transparan di atas `#faf9f5`) | di belakang sheet dan modal |
| Status online | `#16a34a` | titik hijau di top bar |
| Sukses: teks / latar | `#007a55` / `#e5f8f2` | chip "Berlaku 14:58" |
| Lunas: teks / latar | `#40b067` / `#e4eee3` | badge Lunas |
| Info QRIS: teks / latar | `#2563eb` / `#e5eaf4` | badge QRIS di riwayat |

Aturan pakai:
- Teks dan ikon hanya `#141413` atau `#73726c`. Jangan menambah abu-abu baru.
- Warna hijau dan biru hanya untuk status dan jenis pembayaran, tidak untuk dekorasi atau tombol.
- Mode gelap ada (tombol bulan di top bar) tetapi **tidak ada di screenshot**, jadi nilainya belum terukur. Ambil dari token yang sudah ada di kode.

### Pemetaan ke token shadcn/ui

| Variabel shadcn | Nilai |
|---|---|
| `--background` | `#faf9f5` |
| `--foreground` | `#141413` |
| `--card`, `--popover` | `#ffffff` |
| `--muted` | `#f5f4ef` |
| `--muted-foreground` | `#73726c` |
| `--accent` | `#eeece3` |
| `--primary` | `#141413` |
| `--primary-foreground` | `#faf9f5` |
| `--border`, `--input` | `#e6e4dd` |
| `--sidebar` | `#f5f4ef` |

Jika token di proyek sudah berisi nilai lain, nilai di proyek yang berlaku. Jangan menimpa.

---

## 3. Tipografi

- Keluarga huruf: sans geometris bersih dengan angka tabular yang rapi. Nama font tidak bisa dipastikan dari screenshot, jadi baca dari kode yang ada dan jangan diganti.
- Hanya dua berat yang terlihat: regular dan medium/semibold (judul, angka penting, nilai total).
- Huruf kapital semua hanya untuk label kecil seperti "KASBON" di dalam baris yang terbuka. Selain itu sentence case.

| Peran | Ukuran (estimasi) | Berat |
|---|---|---|
| Angka hero (Pendapatan hari ini) | 64–72 px | semibold |
| Sapaan halaman ("Halo, Akhfa") | 40–44 px | semibold |
| Judul halaman ("Pelanggan") | 32–36 px | semibold |
| Angka pendukung (Tunai, QRIS, ringkasan piutang) | 32–40 px | regular |
| Judul bagian ("Riwayat Transaksi") | 20–22 px | semibold |
| Isi, menu, baris tabel | 16 px | regular |
| Label, kepala kolom, tanggal, keterangan | 14 px | regular, `#73726c` |
| Badge | 12–13 px | medium |

Nominal rupiah ditulis `Rp 2.000` (titik ribuan, spasi setelah Rp). Angka dalam kolom rata kanan.

---

## 4. Layout

- Sidebar kiri tetap, lebar sekitar 256 px (estimasi), latar `#f5f4ef`, border kanan `#e6e4dd`. Footer sidebar berisi avatar inisial, nama, peran, dan tombol keluar.
- Top bar setinggi sekitar 52 px: logo + judul halaman di kiri; status online, lonceng, dan tombol tema di kanan. Garis bawah `#efede6`.
- Konten berada dalam kolom tengah dengan lebar maksimum sekitar 940–960 px (estimasi), rata kiri dan kanan dengan margin otomatis.
- Dashboard: kolom kiri angka hero; kolom tengah dua angka (Tunai, QRIS) bertumpuk; kolom kanan "Perubahan Harga". Dipisahkan garis tipis, bukan kartu.
- Jarak vertikal antar blok besar sekitar 48–64 px; antar baris tabel sekitar 16–24 px padding vertikal.
- Pemisah memakai garis 1 px `#e6e4dd`, bukan kotak berbayang.

---

## 5. Komponen

Semua komponen dibuat dari shadcn/ui. Gaya di bawah dicapai lewat token dan `className`, bukan dengan menulis ulang komponen.

**Sidebar (`Sidebar`)**
- Grup diberi judul kecil `#73726c` (Utama, Admin, Transaksi, Pelanggan, Produk).
- Item: ikon garis tipis 20 px + teks 16 px, tinggi sekitar 40 px, radius sekitar 12 px.
- Aktif: latar `#eeece3`. Saat fokus keyboard terlihat cincin hitam 2 px (pada screenshot pertama).

**Tombol (`Button`)**
- Utama: pil penuh (radius maksimal), latar `#141413`, teks `#faf9f5`, tinggi sekitar 48 px, ikon `+` di kiri teks bila menambah.
- Sekunder: pil penuh, latar putih, border `#e6e4dd`, teks `#141413` (Batal, Ubah).
- Nonaktif: latar `#f5f4f1`, teks `#73726c`, tanpa border.
- Ikon aksi di tabel (pesan, ubah, hapus): ikon polos 24 px tanpa latar.

**Input dan filter (`Input`, `Select`)**
- Bidang pencarian dan filter: tinggi sekitar 44 px, border `#e6e4dd`, radius sekitar 12 px, ikon di kiri, panah di kanan untuk dropdown. Placeholder `#73726c`.
- Dalam sheet formulir: bidang bergaya garis bawah saja (tanpa kotak), label di atas dengan teks utama, placeholder abu-abu. Awalan seperti `+62` atau `Rp` berada di dalam baris yang sama.

**Tabel (`Table`)**
- Tanpa zebra dan tanpa kotak. Kepala kolom `#73726c` 14 px, garis bawah `#e6e4dd`.
- Sel pertama dua baris: nama (teks utama) dan "Sejak 9 Des 2026" (sekunder).
- Kolom angka rata kanan. Nilai kosong ditulis `–` abu-abu.
- Baris dapat dibuka (panah ke atas/bawah); area terbuka berlatar `#f6f5f0`, berisi label "KASBON" di tengah, meta (Jam, Diambil oleh, Kasir) dan sub-tabel barang dengan baris Jumlah tebal.

**Badge (`Badge`)**
- Kecil, radius penuh, latar pastel + teks warna sama pekatnya: QRIS (biru), Lunas (hijau). Tanpa border.

**Tab (`Tabs`)**
- Tab teks; tab aktif tebal dengan garis bawah hitam 2 px, tab lain `#73726c`. Garis dasar `#e6e4dd`.

**Pagination**
- Teks "Menampilkan 1–10 dari 14 pelanggan" di kiri (angka ditebalkan). Di kanan halaman aktif berupa lingkaran hitam 48 px berisi angka putih; halaman lain tanpa latar.

**Sheet samping (`Sheet`)**
- Muncul dari kanan, latar putih, tanpa radius, lebar sekitar 480 px (estimasi). Judul besar + tombol tutup `×`.
- Bagian opsional diberi keterangan "(opsional)" di label. Dua tombol pil di dasar: Batal (outline) dan Simpan (hitam), lebar sama.

**Modal Quick QRIS (`Drawer`/`Dialog`)**
- Panel putih, radius atas sekitar 28 px, pegangan geser kecil di tengah atas, lebar sekitar 450 px (estimasi).
- Langkah 1: label "Masukkan Nominal", angka `Rp 0` besar di tengah, empat chip `+5rb +10rb +20rb +50rb`, numpad 3×4 (`1–9`, `0`, `000`, hapus) tanpa latar tombol, tombol "Tampilkan QRIS" nonaktif sampai ada nominal.
- Langkah 2: nominal besar, nama toko, kode QR, chip hijau "Berlaku mm:ss" (hitung mundur) dan chip "Perbesar" abu-abu, area unggah bukti dengan border putus-putus, tombol Ubah dan Simpan. Simpan nonaktif sampai bukti terlampir.
- Langkah 3: area unggah berubah menjadi baris file (ikon, nama file, ikon hapus) dan Simpan menjadi hitam.

---

## 6. Status dan umpan balik

- Kosong: satu kalimat abu-abu pendek di tempat konten ("Belum ada perubahan harga.", "Belum ada anggota.").
- Tombol utama yang belum boleh ditekan tampil nonaktif, bukan disembunyikan.
- Countdown QR memakai warna sukses; jangan diganti merah kecuali sudah kedaluwarsa (belum ada contoh di screenshot).
- Tidak ada toast, spinner, atau skeleton di screenshot. Jangan menambahkannya tanpa diminta.

---

## 7. Bahasa dan copy

- Bahasa Indonesia sehari-hari, singkat, kata kerja di depan: "Tambah pelanggan", "Tampilkan QRIS", "Tambah bukti transaksi".
- Judul tombol dan menu sentence case ("Riwayat Transaksi" pada menu adalah pengecualian yang sudah ada; ikuti yang ada).
- Tanggal: "Minggu, 13 Desember 2026", "Jum, 11 Des 2026, 13.03". Jam memakai titik dan zona: "08.19 WIB".
- Placeholder memberi contoh nyata: "Cari nama, WhatsApp, atau alamat…", "Mis. langganan warung sebelah, bayar tiap akhir bulan".
- Tidak ada tanda seru, emoji, atau kalimat promosi.

---

## 8. Dilarang

- Warna aksen baru, gradien, bayangan tebal, border tebal berwarna.
- Kartu dengan ikon dalam lingkaran berwarna dan angka statistik yang dihias.
- Mengisi layar kosong dengan data karangan, ilustrasi, atau teks ajakan.
- Mengganti ikon garis tipis dengan ikon solid atau gaya lain.
- Mengubah radius tombol utama dari pil penuh.
- Menambah tombol, kolom, filter, atau bagian yang tidak diminta.

---

## 9. Belum terukur

- Nama font dan ukuran teks eksak (hanya estimasi).
- Mode gelap.
- Status galat, hover, dan loading.
- Tampilan layar sempit (semua screenshot lebar desktop kecuali modal).
- Halaman Kasir, Produk & Harga, Piutang (daftar), Satuan & Konversi, Kategori, Aturan Promo.

Kalau agent perlu desain untuk hal di atas, ia harus membaca kode atau meminta screenshot, bukan menebak.
