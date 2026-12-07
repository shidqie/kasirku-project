import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, path.resolve(__dirname, ".."), "");
  const realtimeUrl =
    rootEnv.VITE_NEON_REALTIME_URL || rootEnv.NEON_REALTIME_URL || "";

  return {
    plugins: [react()],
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
  strictPort: true, // gagal start kalau 5173 dipakai, tidak pindah ke 5174
  proxy: {
    "/api": {
      target: "http://localhost:3000",
      changeOrigin: true,
    },
  },
},
  };
});
