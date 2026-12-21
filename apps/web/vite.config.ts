import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { SECURITIES } from '../../packages/config/src/index.js'
import { createMarketDataHandler } from './marketdata.mjs'
import { createSharedStateHandler } from './shared-state.mjs'
import { createPaperProviderHandler } from './paper-providers.mjs'

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig(async ({ command, mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), '')
  if (env.FINNHUB_API_KEY) process.env.FINNHUB_API_KEY = env.FINNHUB_API_KEY
  for (const key of ['ALPACA_PAPER_API_KEY', 'ALPACA_PAPER_API_SECRET', 'BYBIT_DEMO_API_KEY', 'BYBIT_DEMO_API_SECRET', 'OANDA_PRACTICE_TOKEN', 'OANDA_PRACTICE_ACCOUNT_ID', 'IBKR_GATEWAY_URL', 'IBKR_ACCOUNT_ID', 'IBKR_ALLOW_SELF_SIGNED', 'APEX_PAPER_ORDERING_ENABLED']) {
    if (env[key]) process.env[key] = env[key]
  }
  for (const key of ['DATABASE_URL', 'DB_SSL', 'DB_POOL_MAX', 'APP_ORIGIN', 'BASE_URL', 'OIDC_ISSUER_URL', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET', 'OIDC_REDIRECT_URI', 'ISSUER_BASE_URL', 'CLIENT_ID', 'CLIENT_SECRET', 'APEX_ALLOW_CUSTOMER_SIGNUP']) {
    if (env[key]) process.env[key] = env[key]
  }
  const plugins = [react()]
  if (command === 'serve') {
    const { createAuthHandler } = await import('./auth.mjs')
    const { createOpenRatesHandler } = await import('./openrates.mjs')
    const symbols = SECURITIES.filter((security) => ['stock', 'etf'].includes(security.instrumentType ?? '') && security.symbol).map((security) => security.symbol!)
    const marketData = createMarketDataHandler({ symbols })
    const sharedState = createSharedStateHandler()
    const paperProviders = createPaperProviderHandler()
    const fxRates = createOpenRatesHandler()
    const auth = createAuthHandler()
    plugins.push({
      name: 'apex-local-api',
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          if (request.url?.startsWith('/api/auth/') || ['/api/profile', '/api/settings'].includes(new URL(request.url ?? '/', 'http://localhost').pathname)) {
            void auth(request, response).then((handled) => { if (!handled) next() })
          } else if (request.url?.startsWith('/api/state')) {
            void sharedState(request, response).then((handled) => { if (!handled) next() })
          } else if (request.url?.startsWith('/api/marketdata/')) {
            void marketData(request, response).then((handled) => { if (!handled) next() })
          } else if (request.url?.startsWith('/api/fxrates/')) {
            void fxRates(request, response).then((handled) => { if (!handled) next() })
          } else if (request.url?.startsWith('/api/trading/')) {
            void paperProviders(request, response).then((handled) => { if (!handled) next() })
          } else {
            next()
          }
        })
      },
    })
  }

  return {
    plugins,
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            charts: ['lightweight-charts'],
          },
        },
      },
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/admin': {
          target: 'http://[::1]:5174',
          changeOrigin: true,
          ws: true,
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
  }
})
