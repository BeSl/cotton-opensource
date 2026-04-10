import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@cotton/chat-core": path.resolve(__dirname, "../packages/chat-core/src"),
    },
  },
  server: {
    port: 4173,
  },
});
