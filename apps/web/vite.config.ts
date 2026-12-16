import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  plugins: [react()],
  // Yahoo's public chart endpoint is used only for prototype quote display.
  // Keep the upstream host server-side during local development to avoid browser CORS.
  server: {
    proxy: {
      '/api/marketdata': {
        target: 'https://query1.finance.yahoo.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/marketdata/, '/v8/finance/chart'),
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
