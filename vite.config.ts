import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // Proxy API calls to the local Pages Functions server (wrangler pages dev)
      // during `vite dev`. Start it with: npx wrangler pages dev --proxy 5173
      "/api": "http://localhost:8788",
    },
  },
});
