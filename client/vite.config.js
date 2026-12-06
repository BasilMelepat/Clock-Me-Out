import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

// Two pages: the sign-in/admin page (/) and the app (/app/). Each loads only its own CSS.
export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version.split("+")[0]) },
  build: {
    rollupOptions: {
      input: { main: resolve(__dirname, "index.html"), app: resolve(__dirname, "app/index.html") },
    },
  },
});
