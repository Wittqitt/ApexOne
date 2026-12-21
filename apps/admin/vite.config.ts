import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  server: {
    port: 5174,
    strictPort: true,
    proxy: {
      '/api/state': {
        target: 'http://[::1]:5173',
        changeOrigin: true,
      },
    },
  },
  resolve: {
    alias: {
      '@apex/types': r('../../packages/types/src/index.ts'),
      '@apex/config': r('../../packages/config/src/index.ts'),
      '@apex/financial-core': r('../../packages/financial-core/src/index.ts'),
    },
  },
})
