# Tech Stack Kasirku-v1

Dokumentasi teknologi, pustaka, dan layanan cloud yang digunakan pada proyek **Kasirku-v1** (POS & Manajemen Piutang UMKM).

---

## 1. Ringkasan Arsitektur

| Lapisan | Teknologi Utama |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS 4 |
| **State & Offline** | Zustand, Dexie (IndexedDB), PWA (`manifest.json`) |
| **Backend** | Node.js, Fastify 5, TypeScript, Zod |
| **Database & ORM** | PostgreSQL (Neon), Prisma ORM 6 |
| **Realtime** | Neon Realtime (`@neon/realtime`, `@neon/realtime-react`) |
| **Object Storage** | Neon Object Storage (S3-compatible via `files-sdk` & AWS SDK v3) |
| **Autentikasi & Keamanan** | JWT (`@fastify/jwt`), `bcryptjs`, Google Sign-In (`google-auth-library`), `@fastify/rate-limit`, HMAC-SHA256 |
| **Email** | Resend REST API |
| **Testing & Tooling** | Vitest 3, `tsx`, Docker & Docker Compose |

---

## 2. Frontend (`frontend/`)

- **Core & Build:**
  - `react` (`^19.0.0`) & `react-dom` (`^19.0.0`)
  - `typescript` (`^5.8.2`)
  - `vite` (`^6.2.2`) dengan `@vitejs/plugin-react` (`^4.3.4`) dan proxy `/api` ke `http://localhost:3000`
  - `react-router-dom` (`^7.4.0`) untuk routing SPA
- **UI & Styling:**
  - `tailwindcss` (`^4.0.14`), `@tailwindcss/postcss` (`^4.0.14`), `postcss` (`^8.5.3`) — mendukung **Light & Dark theme** (`@custom-variant dark`)
  - `lucide-react` (`^0.483.0`) untuk ikon
  - `clsx` (`^2.1.1`) & `tailwind-merge` (`^3.7.3`)
  - Tipografi: **Plus Jakarta Sans** & **Anonymous Pro**
- **State Management, Validasi & Offline-First:**
  - `zustand` (`^5.0.3`) untuk state auth (`auth.store.ts`), keranjang (`cart.store.ts`), tema, dan suara
  - `dexie` (`^4.0.11`) untuk antrean transaksi offline di IndexedDB dan sinkronisasi otomatis saat online
  - `zod` (`^3.24.2`) untuk validasi schema form
- **Realtime:**
  - `@neon/realtime` (`^0.2.2`) & `@neon/realtime-react` (`^0.2.0`) (`RealtimeProvider`, `useLiveQuery`)

---

## 3. Backend (`backend/`)

- **Server & HTTP Framework:**
  - `fastify` (`^5.2.1`)
  - `@fastify/cors` (`^10.0.2`)
  - `@fastify/jwt` (`^9.0.4`) untuk token sesi JWT
  - `@fastify/rate-limit` (`^10.2.2`) untuk proteksi rate limit global dan endpoint auth sensitif
- **Database & ORM:**
  - **PostgreSQL** (hosted di **Neon**, mendukung pooled `DATABASE_URL` dan direct `DATABASE_URL_UNPOOLED`)
  - `prisma` (`^6.5.0`) & `@prisma/client` (`^6.5.0`)
- **Autentikasi, Keamanan & Validasi:**
  - `bcryptjs` (`^2.4.3`) untuk hashing password & PIN Owner
  - `google-auth-library` (`^11.3.4`) untuk verifikasi Google `idToken` (`OAuth2Client.verifyIdToken`)
  - `zod` (`^3.24.2`) untuk validasi payload request dan environment variables (`src/config/env.ts`)
  - `node:crypto` (SHA-256, `randomBytes`, `timingSafeEqual`, HMAC-SHA256) untuk token reset password & webhook QRIS
- **Storage, Realtime & Email:**
  - `files-sdk` (`^3.2.1`) dengan adapter `files-sdk/neon` + `@aws-sdk/client-s3`, `@aws-sdk/s3-presigned-post`, `@aws-sdk/s3-request-presigner` (`^3.1185.0`) untuk bucket `uploads` di Neon Object Storage
  - `@neon/realtime` (`^0.2.2`) untuk sealing live SQL query (`createRealtime`, `rawSql`)
  - **Resend API** (via `fetch`) untuk pengiriman email reset password
- **Runtime, Environment & Testing:**
  - `dotenv` (`^18.0.10`)
  - `tsx` (`^4.19.3`) untuk menjalankan TypeScript saat dev dan seed
  - `vitest` (`^3.0.9`) untuk unit & integration test

---

## 4. Infrastruktur & Kontrak (`root` & `docs/`)

- **Neon (`neon.ts`):** Infrastructure-as-Code (`@neon/config/v1`) untuk **Postgres**, **Object Storage** (bucket `uploads`), dan **Realtime**.
- **Kontainerisasi (`docker-compose.yml`, `backend/Dockerfile`):** Postgres 16 Alpine + Backend Node 22 Alpine.
- **Kontrak API:** OpenAPI 3.0.3 ([docs/api/openapi.yaml](api/openapi.yaml)).
