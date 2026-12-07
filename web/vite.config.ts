import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
  // Relative stier til den statiske demo (VITE_ROUTER=hash)
  base: process.env.VITE_ROUTER === 'hash' ? './' : '/',
  resolve: {
    alias: { '@shared': path.resolve(__dirname, '../shared') },
  },
  server: {
    fs: { allow: ['..'] },
    // Lokal backend: VITE_API_MODE=http npm run dev
    proxy: { '/api': 'http://localhost:8080' },
  },
  test: { environment: 'node' },
} as never)
