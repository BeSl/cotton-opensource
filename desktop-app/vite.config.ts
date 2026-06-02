import { defineConfig, loadEnv } from "vite";
import path from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const profile = (env.VITE_COTTON_ENV_PROFILE || env.APP_ENV || mode).toLowerCase();
  const fallbackApiBase =
    profile === "development" || profile === "dev" || mode === "development"
      ? "http://127.0.0.1:8008/api/v1"
      : "http://45.131.214.96:8008/api/v1";
  const rawApiBase = env.VITE_API_BASE_URL || fallbackApiBase;
  const proxyTarget = rawApiBase.replace(/\/api\/v1\/?$/, "");

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@cotton/chat-core": path.resolve(__dirname, "../packages/chat-core/src"),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('react') || id.includes('react-dom')) {
                return 'react-vendor';
              }
              if (id.includes('livekit-client')) {
                return 'livekit';
              }
              if (id.includes('@emoji-mart')) {
                return 'emoji';
              }
              if (id.includes('framer-motion')) {
                return 'framer-motion';
              }
              if (id.includes('lucide-react')) {
                return 'icons';
              }
            }
          },
        },
      },
      chunkSizeWarningLimit: 600,
    },
    server: {
      host: "0.0.0.0",
      port: 1420,
      strictPort: true,
      proxy: {
        "/api/v1": {
          target: proxyTarget,
          changeOrigin: true,
          secure: false,
        },
        "/ws": {
          target: proxyTarget.replace(/^http/, "ws"),
          changeOrigin: true,
          secure: false,
          ws: true,
        },
        "/ready": {
          target: proxyTarget,
          changeOrigin: true,
          secure: false,
        },
        "/live": {
          target: proxyTarget,
          changeOrigin: true,
          secure: false,
        },
        "/health": {
          target: proxyTarget,
          changeOrigin: true,
          secure: false,
        },
        "/uploads": {
          target: proxyTarget,
          changeOrigin: true,
          secure: false,
        },
      },
    },
    preview: {
      host: "0.0.0.0",
      port: 4173,
      strictPort: true,
    },
  };
});
