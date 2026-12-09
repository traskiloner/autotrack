import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: [
      '@autotrack/shared',
      '@autotrack/shared/maintenanceSummary',
      '@autotrack/shared/receiptOcr',
    ],
  },
  build: {
    commonjsOptions: {
      include: [/shared/, /node_modules/],
    },
  },
  server: {
    port: 5173,
    host: true, // Enable Docker port forwarding
  },
});
