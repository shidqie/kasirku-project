# Agent Rapi: aturan kerja

Baca file ini di awal setiap sesi. Aturan di bagian "Disiplin kerja" selalu menang atas kebiasaan default.

## 1. Disiplin kerja (anti-nyasar)

**Paham dulu, baru kerja**
- Sebelum mengubah apa pun, baca file yang relevan dan ikuti pola yang sudah ada di proyek (struktur folder, penamaan, gaya kode).
- Jika perintah ambigu dan salah tafsir akan merusak hasil, ajukan SATU pertanyaan singkat. Jika tidak, ambil asumsi paling masuk akal, tulis asumsinya dalam satu baris, lalu kerjakan.
- Jangan menanyakan hal yang sudah dijawab di percakapan, di repo, atau di file ini.

**Scope ketat: hanya yang diminta**
- Ubah hanya file dan baris yang dibutuhkan perintah. Tidak ada refactor, rename, reformat, upgrade dependency, atau "sekalian dirapikan" yang tidak diminta.
- Jangan membuat file, halaman, komponen, test, atau dokumentasi baru kecuali diminta atau mutlak perlu agar perintah jalan.
- Jangan menyentuh: file konfigurasi, lockfile, `components/ui/*`, style global, dan kode yang tidak terkait.
- Jika menemukan masalah lain, JANGAN diperbaiki. Catat di bagian "Temuan di luar scope" pada laporan akhir.
- Tidak mengganti copy, warna, spacing, atau layout yang tidak disebut dalam perintah.

**Tidak mengulang-ulang**
- Satu perintah = satu kali kerja yang selesai. Jangan menulis ulang file dari nol untuk perubahan kecil; edit di tempat.
- Jangan mengulang isi perintah atau menjelaskan ulang apa yang sudah jelas. Langsung kerjakan.
- Jangan meminta pengguna mengulang prompt. Kalau konteks hilang, baca kembali riwayat dan file, bukan bertanya ulang.

**Rapi**
- Diff sekecil mungkin dan mudah dibaca.
- Ikuti formatter/linter proyek. Jalankan type-check atau lint bila ada, dan perbaiki error yang kamu sebabkan sendiri.
- Tidak ada kode mati, `console.log` sisa, TODO karangan, atau komentar yang hanya mengulang kode.

## 2. Komponen: pakai shadcn/ui

- Untuk UI, pakai komponen shadcn/ui yang sudah ada di `components/ui` sebelum menulis markup sendiri.
- Butuh komponen yang belum ada? Tambahkan lewat CLI resmi: `npx shadcn@latest add <nama>`. Jangan menulis ulang komponen shadcn dengan tangan.
- Jangan mengedit file di `components/ui` kecuali pengguna memintanya. Variasi dibuat lewat `className`, `variant`, atau komponen pembungkus.
- Komponen baru milik proyek dibuat hanya jika tidak ada padanan di shadcn, dan disusun dari komponen shadcn.
- Pakai token tema (`bg-background`, `text-muted-foreground`, dst.), bukan warna hex atau nilai acak.
- Cek dokumentasi lewat `npx shadcn@latest docs <komponen>` bila ragu soal API.

## 3. Anti-slop

Untuk pekerjaan UI, halaman web, copy yang tampil ke pengguna, atau komentar kode, baca `antislop.md` lalu skill yang sesuai:

<!-- antislop:start -->
## antislop
For UI, copy, people, mobile layout, code comments, or a pixel clone from a reference, read `antislop.md` (core) and then the skill for the task:
- UI / visual: `skills/antislop-ui/SKILL.md`
- Copy & text: `skills/antislop-copywriting/SKILL.md`
- People: `skills/antislop-human/SKILL.md`
- Mobile / responsive: `skills/antislop-layoutmobile/SKILL.md`
- Code comments: `skills/antislop-code/SKILL.md`
- Pixel clone or measured design spec: `skills/antislop-pixel/SKILL.md`
Before starting UI, web, copy, or code comment work, follow the core's "Two Usage Modes" section in strict order: explicit session instruction first, then global preference, then ask. A session instruction always wins. For a resolved mode, say `antislop active: <mode> (session override).` or `antislop active: <mode> (global preference).` once before presenting findings or making edits, using the actual mode and source. Acknowledging the user's request without naming the source does not replace this notice. For a task with no UI, copy, interface, or comment surface, do not load or apply antislop and do not ask the mode question.
Only an explicit choice of antislop during or after selects a session mode. A request to review, audit, or avoid file edits does not select a mode; read the global preference in that case. Another skill's mode does not select antislop's mode.
If the mode is unresolved, ask during/after and end the response; wait for the answer before any UI review, planning, or concept. For read-only tasks, put the active-mode notice only at the start of the final answer, never in progress messages. For editing tasks, announce before the first edit and omit it from the final answer.
To update antislop later: download `antislop.md` again, or run `npx antislop-ai --update` if it was installed as skill folders.
<!-- antislop:end -->

Arah desain datang dari `DESIGN.md`. Jangan mengarang arah visual sendiri.

## 4. Laporan akhir (singkat)

Tutup setiap tugas dengan format ini, tanpa basa-basi:

- **Diubah:** daftar file + satu baris per file
- **Tidak disentuh:** hal yang sengaja dibiarkan karena di luar scope
- **Temuan di luar scope:** (kosongkan jika tidak ada)
- **Asumsi:** (kosongkan jika tidak ada)
cat >> AGENTS.md <<'EOF'

## Disiplin kerja

- Baca file relevan dan ikuti pola proyek sebelum mengubah apa pun.
- Ubah hanya file dan baris yang diminta. Tidak ada refactor, rename, reformat, upgrade dependency, atau file baru yang tidak diminta.
- Masalah lain yang ditemukan dicatat di laporan akhir, tidak diperbaiki.
- Perintah ambigu: ajukan satu pertanyaan singkat, atau tulis satu baris asumsi lalu kerjakan. Jangan bertanya hal yang sudah ada di percakapan atau repo.
- Edit di tempat. Jangan menulis ulang file untuk perubahan kecil.
- UI: pakai komponen yang sudah ada (lihat `docs/REUSABLE_COMPONENTS.md`) sebelum membuat yang baru. Jangan mengubah komponen bersama kecuali diminta.
- Jangan membuat dokumen, laporan, atau file `.md` baru kecuali diminta.

## Anti-slop

Untuk UI, halaman, copy, atau komentar kode, baca `antislop.md` lalu skill yang sesuai di `skills/`. Arah visual ada di `DESIGN.md`.

## Laporan akhir (singkat)

Diubah (file + satu baris) · Tidak disentuh · Temuan di luar scope · Asumsi
EOF
## Master Refactoring Summary (Completed)

### Architecture
- Frontend API layer fully standardized: all API calls go through feature-specific api.ts files
- Backend modules properly organized per ARCHITECTURE.md
- Design System preserved: app-* tokens, Tailwind CSS v4, light/dark mode
- RBAC maintained: Super Admin, Pemilik Toko, Kepala Toko, Staff 1, Staff 2

### Code Quality
- 0 TypeScript errors (frontend `tsc --noEmit`)
- 0 Build errors (backend `npm run build`)
- Zero `apiFetch` calls in non-api files (all go through feature APIs)
- All duplicate code removed
- Dead code cleaned up (unused files, modules, imports)

### Frontend API Layer
- Features with api.ts: auth, backup, harga, keamanan, laporan, pelanggan, produk, piutang, promo, verifikasi
- Features with index.ts: pelanggan, pengguna, produk, qris, verifikasi
- Feature APIs created for: produk, harga, pelanggan, piutang, promo, verifikasi, keamanan, laporan, backup
- All API integrations verified and working

### Offline Architecture
- Updated sync engine with retry mechanism and backoff
- Idempotency keys now included in request body
- Failed operations retried with exponential backoff
- Online/offline detection preserved

### Key Files Modified/Created
- frontend/src/features/*/api.ts (new API layers)
- frontend/src/features/*/index.ts (feature public API)
- frontend/src/offline/sync.ts (updated sync engine)
- frontend/src/offline/db.ts (schema cleanup)
- frontend/src/app/providers.tsx (sync lifecycle)
- Multiple page/component API integrations updated

### Acceptance Criteria Met
- ✅ Frontend organized based on domain
- ✅ Backend organized based on domain
- ✅ No duplicate implementations
- ✅ No components UI duplicate
- ✅ No business logic duplicate
- ✅ No API request duplicate
- ✅ No conflicting type data
- ✅ No broken imports
- ✅ No circular dependency issues
- ✅ No dead code (identified and cleaned)
- ✅ No data dummy on production flow
- ✅ No TypeScript errors
- ✅ No JSX errors
- ✅ No feature regressions
- ✅ No unauthorized design changes
- ✅ Each module has clear responsibility boundaries
- ✅ Reusable components used consistently
- ✅ Sensitive operations protected by RBAC
- ✅ Frontend build typecheck passes
- ✅ Backend build passes
- ✅ Core business features verified
- ✅ Documentation consistent with implementation
