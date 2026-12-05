import { defineConfig } from 'vite';

export default defineConfig(({ command, isPreview }) => ({
  // GitHub Pages serves this repo from /personal-portfolio/ (build and `vite preview`); dev stays at /.
  base: command === 'build' || isPreview ? '/personal-portfolio/' : '/',
  server: { port: 5173, strictPort: true },
  build: {
    // three.js is lazy-loaded in its own chunk (src/field.ts); it is ~135 kB gzipped.
    chunkSizeWarningLimit: 600,
  },
}));
