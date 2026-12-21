import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: true },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // libraries change rarely, so they get their own long-cached files and the app code stays small
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          net: ['axios', 'socket.io-client'],
          firebase: ['firebase/app', 'firebase/auth'],
        },
      },
    },
  },
});
