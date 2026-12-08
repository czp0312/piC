import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:6789",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://127.0.0.1:6789",
        ws: true,
      },
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, "/");
          if (norm.includes("/node_modules/recharts/") || norm.includes("/node_modules/d3-")) {
            return "vendor-charts";
          }
          if (
            norm.includes("/node_modules/katex/") ||
            norm.includes("/node_modules/rehype-katex/") ||
            norm.includes("/node_modules/remark-math/")
          ) {
            return "vendor-math";
          }
          if (
            norm.includes("/node_modules/react-markdown/") ||
            norm.includes("/node_modules/remark-") ||
            norm.includes("/node_modules/unified/") ||
            norm.includes("/node_modules/highlight.js/")
          ) {
            return "vendor-markdown";
          }
          if (norm.includes("/node_modules/lucide-react/")) {
            return "vendor-icons";
          }
          return undefined;
        },
      },
    },
  },
});
