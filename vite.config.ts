import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5173, strictPort: true },
  build: {
    // three.js is lazy-loaded in its own chunk (src/field.ts); it is ~133 kB gzipped.
    chunkSizeWarningLimit: 600,
  },
});
