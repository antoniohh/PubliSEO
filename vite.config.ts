import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { localFetchProxy } from './local-api.ts'

export default defineConfig({
  plugins: [react(), tailwindcss(), localFetchProxy()],
  server: {
    port: 5173,
  },
  build: {
    outDir: 'dist',
  },
})
