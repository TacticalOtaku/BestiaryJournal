import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    svelte({
      emitCss: false,
      compilerOptions: {
        runes: true,
        css: "injected",
      },
    }),
  ],
  build: {
    lib: {
      entry: "src/main.js",
      formats: ["es"],
      fileName: () => "bestiary-journal.js",
    },
    outDir: "build",
    emptyOutDir: true,
    sourcemap: true,
    target: "es2022",
  },
});
