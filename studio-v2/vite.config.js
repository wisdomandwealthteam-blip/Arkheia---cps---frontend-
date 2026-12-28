import { defineConfig } from 'vite';

// studio-v2 is intentionally isolated from the legacy root Vite app and render.yaml.
// Relative base keeps the built bundle portable under any static sub-path.
export default defineConfig({
  base: './',
  server: {
    port: 5174,
    strictPort: false,
  },
  preview: {
    port: 4174,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
  },
});
