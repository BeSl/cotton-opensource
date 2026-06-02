/// <reference types="vitest/config" />
import path from "node:path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), "");
    const rawApiBase = env.VITE_API_BASE_URL || "http://127.0.0.1:8008";
    const proxyTarget = rawApiBase.replace(/\/+$/, "");
    return {
        plugins: [react()],
        resolve: {
            alias: {
                "@cotton/chat-core": path.resolve(__dirname, "../packages/chat-core/src"),
            },
        },
        test: {
            globals: true,
            environment: "jsdom",
            setupFiles: "./src/test/setup.ts",
            css: { modules: { classNameStrategy: "non-scoped" } },
        },
        server: {
            host: "0.0.0.0",
            port: 4173,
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
    };
});
