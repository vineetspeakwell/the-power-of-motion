import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// `base: './'` keeps every asset path relative, so the same build works at a
// domain root on Vercel, in a sub-folder, or from any static host.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    target: 'es2022',
    // Three.js with its renderer and effects is one lazy chunk, about 260 kB gzipped
    chunkSizeWarningLimit: 1100,
    assetsInlineLimit: 2048,
  },
  test: { include: ['tests/**/*.test.ts'] },
})
