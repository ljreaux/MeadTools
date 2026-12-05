import { defineConfig } from "vite";
import path from "path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Framework code changes less often than the app, so it caches across
        // deploys. Only packages the initial page already loads belong here.
        manualChunks(id) {
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id))
            return "react";
          if (/node_modules\/(@radix-ui|radix-ui|@floating-ui)\//.test(id))
            return "radix";
        },
      },
    },
  },
});
