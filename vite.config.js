import { defineConfig } from 'vite'

export default defineConfig({
  root: 'public',
  build: {
    outDir: '../dist',
    emptyOutDir: true
  },
  server: {
    port: 5173,
    proxy: {
      '/calculate': 'http://localhost:3000',
      '/health': 'http://localhost:3000'
    }
  }
})
