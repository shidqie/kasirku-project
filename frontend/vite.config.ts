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
          navigateFallback: "/index.html",
          // API dan koneksi realtime jangan dialihkan ke index.html
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              // data master katalog & pelanggan: dipakai kasir saat offline
              urlPattern: ({ url }) =>
                url.pathname.startsWith("/api/produk") ||
                url.pathname.startsWith("/api/products") ||
                url.pathname.startsWith("/api/kategori") ||
                url.pathname.startsWith("/api/satuan") ||
                url.pathname.startsWith("/api/pelanggan") ||
                url.pathname.startsWith("/api/promo"),
              handler: "NetworkFirst",
              options: {
                cacheName: "api-pos-offline",
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 100,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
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