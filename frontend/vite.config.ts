import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "node:path";

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, path.resolve(__dirname, ".."), "");
  const realtimeUrl =
    rootEnv.VITE_NEON_REALTIME_URL || rootEnv.NEON_REALTIME_URL || "";

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: ["icon-192.png", "icon-512.png"],
        manifest: {
          name: "Kasirku",
          short_name: "Kasirku",
          display: "standalone",
          start_url: "/",
          background_color: "#ffffff",
          theme_color: "#ffffff",
          icons: [
            { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallback: "/index.html",
          // API dan koneksi realtime jangan dialihkan ke index.html
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              // Semua GET API baca (kecuali auth/realtime/sync/owner/backup) untuk mode offline menyeluruh
              urlPattern: ({ url, request }) =>
                request.method === "GET" &&
                url.pathname.startsWith("/api/") &&
                !url.pathname.startsWith("/api/health") &&
                !url.pathname.startsWith("/api/sync/") &&
                !url.pathname.startsWith("/api/realtime/") &&
                !url.pathname.startsWith("/api/scan-session/") &&
                !url.pathname.startsWith("/api/auth/") &&
                !url.pathname.startsWith("/api/owner/") &&
                !url.pathname.startsWith("/api/backup/"),
              handler: "NetworkFirst",
              options: {
                cacheName: "api-offline-read",
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 250,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
              },
            },
            {
              // Gambar dan font tetap tampil saat offline
              urlPattern: ({ request }) =>
                request.destination === "image" || request.destination === "font",
              handler: "CacheFirst",
              options: {
                cacheName: "static-media-offline",
                expiration: {
                  maxEntries: 200,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
          ],
        },
        // aktifkan service worker juga saat `npm run dev` untuk uji cepat
        devOptions: { enabled: false },
      }),
    ],
    define: {
      "import.meta.env.VITE_NEON_REALTIME_URL": JSON.stringify(realtimeUrl),
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            exceljs: ["exceljs"],
          },
        },
      },
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": {
          target: "http://localhost:3000",
          changeOrigin: true,
        },
      },
    },
  };
});