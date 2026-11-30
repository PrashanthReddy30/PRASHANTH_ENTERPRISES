import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0', // Enables access from mobile/tablets over local Wi-Fi / Intranet
    port: 5173
  }
});
