import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The API runs on :3000 (npm start in the repo root); Vite proxies /api so
// the frontend can use relative URLs in development.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:3000", "/health": "http://localhost:3000" },
  },
});
