import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  root: resolve(__dirname, "frontend"),
  plugins: [react()],
  build: {
    outDir: resolve(__dirname, "frontend/dist"),
    emptyOutDir: true,
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:3780",
    },
  },
});