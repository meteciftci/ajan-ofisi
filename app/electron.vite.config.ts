import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import type { Plugin } from 'vite';

// CSP yalnız derlemede eklenir; geliştirme sunucusunun satır içi betiğini engellemesin.
const csp: Plugin = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: "default-src 'self'; style-src 'self' 'unsafe-inline'" }, injectTo: 'head-prepend' },
  ],
};

export default defineConfig({
  main: {},
  // sandbox açık pencerede preload CommonJS olmalı.
  preload: { build: { rollupOptions: { output: { format: 'cjs', entryFileNames: 'index.cjs' } } } },
  renderer: { plugins: [react(), csp] },
});
