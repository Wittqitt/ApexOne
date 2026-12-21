import { createReadStream } from 'node:fs'
import { access, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createAuthHandler } from './auth.mjs'
import { getPool } from './db.mjs'
import { createMarketDataHandler } from './marketdata.mjs'
import { createPaperProviderHandler } from './paper-providers.mjs'
import { createOpenRatesHandler } from './openrates.mjs'

const appDir = fileURLToPath(new URL('.', import.meta.url))
const webRoot = resolve(appDir, 'dist')
const port = Number(process.env.PORT || 4173)
const symbols = ['AAPL', 'MSFT', 'NVDA', 'SPY', 'QQQ', 'IEF', 'TLT']
const auth = createAuthHandler()
const marketData = createMarketDataHandler({ symbols })
const paperProviders = createPaperProviderHandler()
const fxRates = createOpenRatesHandler()
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}

try {
  await access(join(webRoot, 'index.html'))
} catch {
  throw new Error('Production bundle is missing. Run npm run build before starting the web server.')
}

if (process.env.NODE_ENV === 'production') {
  await getPool().query('SELECT code FROM apex.jurisdictions LIMIT 1')
}

const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('X-Frame-Options', 'DENY')
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')

  if (request.url === '/api/health') {
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    response.end(JSON.stringify({ status: 'ok', marketDataConfigured: Boolean(process.env.FINNHUB_API_KEY) }))
    return
  }

  if (request.url?.startsWith('/api/auth/') || ['/api/profile', '/api/settings'].includes(new URL(request.url ?? '/', 'http://localhost').pathname)) {
    await auth(request, response)
    return
  }

  if (request.url?.startsWith('/api/marketdata/')) {
    await marketData(request, response)
    return
  }

  if (request.url?.startsWith('/api/fxrates/')) {
    await fxRates(request, response)
    return
  }

  if (request.url?.startsWith('/api/trading/')) {
    // The current adapter uses one process-wide provider account and has no
    // authenticated customer or staff session. Keep it unavailable in a
    // production deployment until the authenticated, tenant-scoped trading
    // API replaces it.
    if (process.env.NODE_ENV === 'production') {
      response.writeHead(503, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      response.end(JSON.stringify({ error: 'trading_api_not_production_ready' }))
      return
    }
    await paperProviders(request, response)
    return
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' })
    response.end()
    return
  }

  const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
  let decodedPath
  try { decodedPath = decodeURIComponent(pathname) } catch {
    response.writeHead(400)
    response.end('Bad request')
    return
  }
  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '')
  let filePath = resolve(webRoot, relativePath)
  if (filePath !== webRoot && !filePath.startsWith(webRoot + sep)) {
    response.writeHead(400)
    response.end('Bad request')
    return
  }

  try {
    const fileStat = await stat(filePath)
    if (!fileStat.isFile()) throw new Error('not a file')
  } catch {
    filePath = join(webRoot, 'index.html')
  }

  response.setHeader('Content-Type', contentTypes[extname(filePath)] ?? 'application/octet-stream')
  response.setHeader('Cache-Control', filePath.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable')
  if (request.method === 'HEAD') {
    response.writeHead(200)
    response.end()
    return
  }
  response.writeHead(200)
  createReadStream(filePath).pipe(response)
})

server.listen(port, '0.0.0.0', () => {
  console.log(`Apex One web server listening on port ${port}`)
})
