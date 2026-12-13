#!/usr/bin/env bash
# Jalankan di ROOT proyek Anda (Next.js / Vite / dll. yang sudah ada).
set -e
npx shadcn@latest init          # tanya framework, style, warna dasar
npx shadcn@latest add button card input dialog   # contoh; tambah sesuai kebutuhan
echo "Selesai. Salin AGENTS.md, CLAUDE.md, antislop.md, skills/ dan .claude/ dari agent-rapih ke root proyek."
