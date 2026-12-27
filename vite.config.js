import { defineConfig } from 'vite';

// Relative base ensures assets work both at https://nsysops.github.io/soberonly/
// and at the custom domain root https://www.soberonly.com/ or https://soberonly.com/.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true
  },
  server: {
    port: 5173
  }
});
