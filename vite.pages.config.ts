import { copyFileSync, existsSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const rootDir = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(rootDir, "dist-pages");

function githubPagesFinishPlugin(): Plugin {
  return {
    name: "sylvan:github-pages-finish",
    closeBundle() {
      const indexHtml = resolve(outDir, "index.html");
      if (existsSync(indexHtml)) {
        copyFileSync(indexHtml, resolve(outDir, "404.html"));
        writeFileSync(resolve(outDir, ".nojekyll"), "");
      }
    },
  };
}

/**
 * Pure static SPA Vite config for GitHub Pages deployment.
 * Uses relative `./` base so the built site works cleanly on any GitHub Pages
 * project subpath (`https://<user>.github.io/<repo>/`) or custom domain.
 */
export default defineConfig({
  root: resolve(rootDir, "pages"),
  publicDir: resolve(rootDir, "public"),
  base: "./",
  resolve: {
    alias: {
      "@": resolve(rootDir, "src"),
      "/src": resolve(rootDir, "src"),
    },
  },
  plugins: [tailwindcss(), viteReact(), githubPagesFinishPlugin()],
  build: {
    outDir,
    emptyOutDir: true,
    sourcemap: false,
  },
});
