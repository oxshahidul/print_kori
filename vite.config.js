import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { printBridgePlugin } from './server/printBridge.js';

export default defineConfig({
  plugins: [react(), tailwindcss(), printBridgePlugin()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
  preview: {
    host: true,
    port: 4173,
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
  optimizeDeps: {
    include: ['pdfjs-dist'],
  },
});
