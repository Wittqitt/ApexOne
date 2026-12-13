import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      '@apex/types': r('./packages/types/src/index.ts'),
      '@apex/config': r('./packages/config/src/index.ts'),
      '@apex/financial-core': r('./packages/financial-core/src/index.ts'),
    },
  },
  test: {
    include: ['packages/**/*.test.ts'],
  },
})
