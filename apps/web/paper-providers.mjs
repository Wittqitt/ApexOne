import { createHmac, randomUUID } from 'node:crypto'
import https from 'node:https'

const providers = new Set(['alpaca', 'bybit', 'oanda', 'ibkr'])
const symbols = new Set(['AAPL', 'MSFT', 'NVDA', 'SPY', 'QQQ', 'IEF', 'TLT'])
const cryptoSymbols = new Set(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT'])
const fxPairs = new Set(['EUR_USD', 'GBP_USD', 'AUD_USD', 'NZD_USD'])
const recvWindow = '5000'
const MAX_BODY_BYTES = 32 * 1024
const requestCounts = new Map()
const paperOrderingEnabled = () => process.env.APEX_PAPER_ORDERING_ENABLED === 'true'

function json(response, status, body) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.end(JSON.stringify(body))
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('request too large'), { statusCode: 413 }))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) }
      catch { reject(Object.assign(new Error('invalid JSON'), { statusCode: 400 })) }
    })
    request.on('error', reject)
  })
}

function limited(request) {
  const key = request.socket?.remoteAddress ?? 'local'
  const now = Date.now()
  const previous = requestCounts.get(key)
  if (!previous || now - previous.startedAt >= 60_000) {
    requestCounts.set(key, { startedAt: now, count: 1 })
    return false
  }
  previous.count += 1
  return previous.count > 60
}

function credentials(provider) {
  if (provider === 'alpaca') return process.env.ALPACA_PAPER_API_KEY && process.env.ALPACA_PAPER_API_SECRET
    ? { key: process.env.ALPACA_PAPER_API_KEY, secret: process.env.ALPACA_PAPER_API_SECRET }
    : null
  if (provider === 'bybit') return process.env.BYBIT_DEMO_API_KEY && process.env.BYBIT_DEMO_API_SECRET
    ? { key: process.env.BYBIT_DEMO_API_KEY, secret: process.env.BYBIT_DEMO_API_SECRET }
    : null
  if (provider === 'oanda') return process.env.OANDA_PRACTICE_TOKEN && process.env.OANDA_PRACTICE_ACCOUNT_ID
    ? { token: process.env.OANDA_PRACTICE_TOKEN, accountId: process.env.OANDA_PRACTICE_ACCOUNT_ID }
    : null
  if (provider === 'ibkr') return process.env.IBKR_GATEWAY_URL
    ? { gatewayUrl: process.env.IBKR_GATEWAY_URL.replace(/\/$/, ''), accountId: process.env.IBKR_ACCOUNT_ID ?? '', allowSelfSigned: process.env.IBKR_ALLOW_SELF_SIGNED === 'true' }
    : null
  return null
}

function fail(statusCode, message) {
  return Object.assign(new Error(message), { statusCode })
}

function bybitSignature(secret, timestamp, key, payload) {
  return createHmac('sha256', secret).update(`${timestamp}${key}${recvWindow}${payload}`).digest('hex')
}

async function upstream(url, init = {}) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) })
  const raw = await response.text()
  let result
  try { result = raw ? JSON.parse(raw) : {} } catch { throw fail(502, 'Provider returned an invalid response') }
  if (!response.ok) {
    const message = result.message ?? result.msg ?? result.retMsg ?? result.errorMessage ?? `Provider request failed (${response.status})`
    throw fail(response.status >= 400 && response.status < 500 ? 400 : 502, String(message).slice(0, 300))
  }
  return result
}

async function alpaca(provider, method, path, body) {
  const creds = credentials(provider)
  if (!creds) throw fail(503, 'Alpaca Paper credentials are not configured on the server')
  return upstream(`https://paper-api.alpaca.markets${path}`, {
    method,
    headers: {
      'APCA-API-KEY-ID': creds.key,
      'APCA-API-SECRET-KEY': creds.secret,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
}

async function bybit(provider, method, path, params = {}, body) {
  const creds = credentials(provider)
  if (!creds) throw fail(503, 'Bybit Demo credentials are not configured on the server')
  const timestamp = String(Date.now())
  const payload = body ? JSON.stringify(body) : new URLSearchParams(Object.entries(params).sort(([a], [b]) => a.localeCompare(b))).toString()
  const signature = bybitSignature(creds.secret, timestamp, creds.key, payload)
  const headers = {
    'X-BAPI-API-KEY': creds.key,
    'X-BAPI-SIGN': signature,
    'X-BAPI-TIMESTAMP': timestamp,
    'X-BAPI-RECV-WINDOW': recvWindow,
    ...(body ? { 'Content-Type': 'application/json' } : {}),
  }
  const query = body ? '' : `?${payload}`
  const result = await upstream(`https://api-demo.bybit.com${path}${query}`, { method, headers, ...(body ? { body: payload } : {}) })
  if (result.retCode !== 0) throw fail(400, result.retMsg || 'Bybit Demo rejected the request')
  return result
}

async function oanda(provider, method, path, body) {
  const creds = credentials(provider)
  if (!creds) throw fail(503, 'OANDA Practice credentials are not configured on the server')
  return upstream(`https://api-fxpractice.oanda.com/v3/accounts/${encodeURIComponent(creds.accountId)}${path}`, {
    method,
    headers: { Authorization: `Bearer ${creds.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
}

const conidCache = new Map()

function ibkrRequest(creds, method, path, body) {
  return new Promise((resolve, reject) => {
    const target = new URL(`${creds.gatewayUrl}${path}`)
    const payload = body ? JSON.stringify(body) : null
    const req = https.request(target, {
      method,
      rejectUnauthorized: !creds.allowSelfSigned,
      timeout: 10_000,
      headers: {
        Accept: 'application/json',
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
    }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8')
        let result
        try { result = raw ? JSON.parse(raw) : {} } catch { reject(fail(502, 'IBKR gateway returned an invalid response')); return }
        if (res.statusCode && res.statusCode >= 400) {
          const message = result?.error ?? result?.message ?? `IBKR gateway request failed (${res.statusCode})`
          reject(fail(res.statusCode < 500 ? 400 : 502, String(message).slice(0, 300)))
          return
        }
        resolve(result)
      })
    })
    req.on('timeout', () => { req.destroy(); reject(fail(504, 'IBKR gateway timed out — is the Client Portal gateway running and logged in?')) })
    req.on('error', (error) => reject(fail(502, `IBKR gateway unreachable: ${error.message}`)))
    if (payload) req.write(payload)
    req.end()
  })
}

async function ibkrAccountId(creds) {
  if (creds.accountId) return creds.accountId
  const data = await ibkrRequest(creds, 'GET', '/v1/api/iserver/accounts')
  const id = Array.isArray(data?.accounts)
    ? (typeof data.accounts[0] === 'string' ? data.accounts[0] : data.accounts[0]?.accountId)
    : data?.accounts?.ids?.[0]
  if (!id) throw fail(502, 'IBKR gateway returned no accounts — complete the gateway login')
  return id
}

async function ibkrConidFor(symbol) {
  const cached = conidCache.get(symbol)
  if (cached) return cached
  const creds = credentials('ibkr')
  if (!creds) throw fail(503, 'IBKR gateway URL is not configured on the server')
  const data = await ibkrRequest(creds, 'GET', `/v1/api/iserver/secdef/search?symbol=${encodeURIComponent(symbol)}&name=true`)
  const conid = data?.conids?.[0]?.conid
  if (!conid) throw fail(400, `IBKR returned no contract for symbol ${symbol}`)
  conidCache.set(symbol, conid)
  return conid
}

async function account(provider) {
  if (provider === 'alpaca') {
    const data = await alpaca(provider, 'GET', '/v2/account')
    return { provider, environment: 'paper', connected: true, accountId: data.id, status: data.status, currency: data.currency, cash: data.cash, equity: data.equity, buyingPower: data.buying_power }
  }
  if (provider === 'bybit') {
    const data = await bybit(provider, 'GET', '/v5/account/wallet-balance', { accountType: 'UNIFIED' })
    const wallet = data.result?.list?.[0]
    if (!wallet) throw fail(502, 'Bybit Demo returned no unified account')
    return { provider, environment: 'demo', connected: true, accountId: wallet.accountType, equity: wallet.totalEquity, cash: wallet.totalWalletBalance, available: wallet.totalAvailableBalance, currency: 'USD' }
  }
  if (provider === 'ibkr') {
    const creds = credentials('ibkr')
    if (!creds) throw fail(503, 'IBKR gateway URL is not configured on the server')
    const [authStatus, accountId] = await Promise.all([
      ibkrRequest(creds, 'GET', '/v1/api/iserver/auth/status'),
      ibkrAccountId(creds),
    ])
    return {
      provider,
      environment: 'paper',
      connected: Boolean(authStatus?.authenticated && authStatus?.connected),
      accountId,
      status: authStatus?.authenticated ? 'OPEN' : 'SESSION_EXPIRED',
      currency: 'USD',
      message: authStatus?.authenticated ? undefined : 'Gateway session expired — re-authenticate the Client Portal gateway.',
    }
  }
  const data = await oanda(provider, 'GET', '/summary')
  const acct = data.account
  return { provider, environment: 'practice', connected: true, accountId: acct.id, status: acct.open ? 'OPEN' : 'CLOSED', currency: acct.currency, cash: acct.balance, equity: acct.NAV, marginUsed: acct.marginUsed, marginAvailable: acct.marginAvailable }
}

async function listOrders(provider, query) {
  if (provider === 'alpaca') return alpaca(provider, 'GET', '/v2/orders?status=all&limit=50&direction=desc')
  if (provider === 'bybit') {
    const category = query.category === 'linear' ? 'linear' : 'spot'
    const symbol = String(query.symbol ?? 'BTCUSDT').toUpperCase()
    if (!cryptoSymbols.has(symbol)) throw fail(400, 'Unsupported crypto symbol')
    const [open, history] = await Promise.all([
      bybit(provider, 'GET', '/v5/order/realtime', { category, symbol, limit: '50' }),
      bybit(provider, 'GET', '/v5/order/history', { category, symbol, limit: '50' }),
    ])
    const combined = new Map()
    for (const order of [...(history.result?.list ?? []), ...(open.result?.list ?? [])]) combined.set(order.orderId, order)
    return { result: { list: [...combined.values()].sort((a, b) => Number(b.createdTime) - Number(a.createdTime)).slice(0, 50) } }
  }
  if (provider === 'ibkr') {
    const creds = credentials('ibkr')
    if (!creds) throw fail(503, 'IBKR gateway URL is not configured on the server')
    const accountId = await ibkrAccountId(creds)
    return ibkrRequest(creds, 'GET', `/v1/api/iserver/account/${encodeURIComponent(accountId)}/orders`)
  }
  return oanda(provider, 'GET', '/orders?state=ALL&count=50')
}

async function listPositions(provider, query) {
  if (provider === 'alpaca') return alpaca(provider, 'GET', '/v2/positions')
  if (provider === 'bybit') {
    const category = query.category === 'linear' ? 'linear' : 'spot'
    if (category === 'spot') {
      const data = await bybit(provider, 'GET', '/v5/account/wallet-balance', { accountType: 'UNIFIED' })
      return { result: { list: (data.result?.list?.[0]?.coin ?? []).filter((coin) => Number(coin.walletBalance) > 0) } }
    }
    return bybit(provider, 'GET', '/v5/position/list', { category, settleCoin: 'USDT' })
  }
  if (provider === 'ibkr') {
    const creds = credentials('ibkr')
    if (!creds) throw fail(503, 'IBKR gateway URL is not configured on the server')
    const accountId = await ibkrAccountId(creds)
    return ibkrRequest(creds, 'GET', `/v1/api/portfolio/${encodeURIComponent(accountId)}/positions/0`)
  }
  return oanda(provider, 'GET', '/openTrades')
}

async function listFills(provider, query) {
  if (provider === 'alpaca') {
    const activities = await alpaca(provider, 'GET', '/v2/account/activities/FILL?pageSize=100')
    return (Array.isArray(activities) ? activities : []).map((a) => ({
      executionId: String(a.id ?? a.activity_id ?? ''),
      providerOrderId: a.order_id ?? undefined,
      symbol: String(a.symbol ?? '').toUpperCase(),
      side: String(a.side ?? '').toLowerCase() === 'sell' ? 'sell' : 'buy',
      qty: Number(a.qty),
      price: Number(a.price),
      ts: a.transaction_time ? Date.parse(a.transaction_time) : undefined,
    }))
  }
  if (provider === 'bybit') {
    const category = query.category === 'linear' ? 'linear' : 'spot'
    const data = await bybit(provider, 'GET', '/v5/execution/list', { category, limit: '50' })
    return (data.result?.list ?? []).map((e) => ({
      executionId: String(e.execId ?? ''),
      providerOrderId: e.orderId ?? undefined,
      symbol: String(e.symbol ?? '').toUpperCase(),
      side: String(e.side ?? '').toLowerCase() === 'sell' ? 'sell' : 'buy',
      qty: Number(e.execQty),
      price: Number(e.execPrice),
      ts: e.execTime ? Number(e.execTime) : undefined,
    }))
  }
  if (provider === 'ibkr') {
    const creds = credentials('ibkr')
    if (!creds) throw fail(503, 'IBKR gateway URL is not configured on the server')
    const data = await ibkrRequest(creds, 'GET', '/v1/api/iserver/account/trades')
    return (data?.trades ?? []).map((t) => ({
      executionId: String(t.executionId ?? t.reportId ?? ''),
      providerOrderId: t.orderId ?? undefined,
      symbol: String(t.symbol ?? t.contractDescription ?? '').toUpperCase(),
      side: String(t.side ?? '').toUpperCase() === 'SELL' ? 'sell' : 'buy',
      qty: Number(t.size),
      price: Number(t.price),
      ts: t.tradeTime ? Date.parse(t.tradeTime) : undefined,
    }))
  }
  const data = await oanda(provider, 'GET', '/transactions?pageSize=100')
  return (data.transactions ?? [])
    .filter((t) => t.type === 'ORDER_FILL')
    .map((t) => ({
      executionId: String(t.id ?? ''),
      providerOrderId: t.orderID ?? undefined,
      symbol: String(t.instrument ?? '').toUpperCase(),
      side: Number(t.units ?? 0) < 0 ? 'sell' : 'buy',
      qty: Math.abs(Number(t.units ?? 0)),
      price: Number(t.price),
      ts: t.time ? Date.parse(t.time) : undefined,
    }))
    .filter((f) => f.qty > 0)
}

function positive(value, label) {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0 || String(value).length > 30) throw fail(400, `${label} must be a positive number`)
  return number
}

async function placeOrder(provider, body) {
  const side = String(body.side ?? '')
  const type = String(body.type ?? 'market').toLowerCase()
  const id = randomUUID()
  if (!['buy', 'sell'].includes(side)) throw fail(400, 'Order side must be buy or sell')
  if (!['market', 'limit'].includes(type)) throw fail(400, 'Order type must be market or limit')
  const qty = positive(body.qty, 'Quantity')
  if (provider === 'alpaca') {
    const symbol = String(body.symbol ?? '').toUpperCase()
    const assetClass = body.assetClass === 'crypto' ? 'crypto' : 'equity'
    if (!(assetClass === 'crypto' ? cryptoSymbols.has(symbol) : symbols.has(symbol))) throw fail(400, 'Unsupported Alpaca Paper symbol')
    const request = { symbol, qty: String(body.qty), side, type, time_in_force: assetClass === 'crypto' ? 'gtc' : 'day', client_order_id: `apex-${id}` }
    if (type === 'limit') request.limit_price = String(positive(body.limitPrice, 'Limit price'))
    return alpaca(provider, 'POST', '/v2/orders', request)
  }
  if (provider === 'bybit') {
    const category = body.category === 'linear' ? 'linear' : 'spot'
    const symbol = String(body.symbol ?? '').toUpperCase()
    if (!cryptoSymbols.has(symbol)) throw fail(400, 'Unsupported Bybit Demo symbol')
    const request = { category, symbol, side: side === 'buy' ? 'Buy' : 'Sell', orderType: type === 'market' ? 'Market' : 'Limit', qty: String(body.qty), orderLinkId: `apex-${id.replaceAll('-', '')}` }
    if (type === 'limit') { request.price = String(positive(body.limitPrice, 'Limit price')); request.timeInForce = 'GTC' }
    else if (category === 'spot' && side === 'buy') request.marketUnit = 'baseCoin'
    return bybit(provider, 'POST', '/v5/order/create', {}, request)
  }
  if (provider === 'ibkr') {
    const creds = credentials('ibkr')
    if (!creds) throw fail(503, 'IBKR gateway URL is not configured on the server')
    const accountId = await ibkrAccountId(creds)
    const conid = Number(body.conid) > 0 ? Number(body.conid) : await ibkrConidFor(String(body.symbol ?? '').toUpperCase())
    const request = {
      conid,
      side: side === 'buy' ? 'BUY' : 'SELL',
      quantity: qty,
      type: type === 'limit' ? 'LMT' : 'MKT',
      tif: 'DAY',
      ...(type === 'limit' ? { price: positive(body.limitPrice, 'Limit price') } : {}),
    }
    const result = await ibkrRequest(creds, 'POST', `/v1/api/iserver/account/${encodeURIComponent(accountId)}/orders`, { orders: [request] })
    return Array.isArray(result) ? result[0] : result
  }
  const instrument = String(body.instrument ?? '').toUpperCase()
  if (!fxPairs.has(instrument)) throw fail(400, 'Unsupported OANDA Practice pair')
  const signedUnits = side === 'buy' ? qty : -qty
  if (type === 'limit') {
    const price = positive(body.limitPrice, 'Limit price')
    const request = { type: 'LIMIT', instrument, units: String(signedUnits), price: String(price), timeInForce: 'GTC', positionFill: 'DEFAULT' }
    return oanda(provider, 'POST', '/orders', { order: request })
  }
  return oanda(provider, 'POST', '/orders', { order: { type: 'MARKET', instrument, units: String(signedUnits), timeInForce: 'FOK', positionFill: 'DEFAULT' } })
}

async function cancelOrder(provider, body) {
  const orderId = String(body.orderId ?? '')
  if (!orderId || orderId.length > 128) throw fail(400, 'A valid provider order ID is required')
  if (provider === 'alpaca') return alpaca(provider, 'DELETE', `/v2/orders/${encodeURIComponent(orderId)}`)
  if (provider === 'bybit') {
    const category = body.category === 'linear' ? 'linear' : 'spot'
    const symbol = String(body.symbol ?? '').toUpperCase()
    if (!cryptoSymbols.has(symbol)) throw fail(400, 'Unsupported Bybit Demo symbol')
    return bybit(provider, 'POST', '/v5/order/cancel', {}, { category, symbol, orderId })
  }
  if (provider === 'ibkr') {
    const creds = credentials('ibkr')
    if (!creds) throw fail(503, 'IBKR gateway URL is not configured on the server')
    const accountId = await ibkrAccountId(creds)
    return ibkrRequest(creds, 'DELETE', `/v1/api/iserver/account/${encodeURIComponent(accountId)}/order/${encodeURIComponent(orderId)}`)
  }
  return oanda(provider, 'PUT', `/orders/${encodeURIComponent(orderId)}/cancel`)
}

export function createPaperProviderHandler() {
  return async function paperProviderHandler(request, response) {
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith('/api/trading/')) return false
    if (!['GET', 'POST', 'DELETE'].includes(request.method ?? '')) {
      response.setHeader('Allow', 'GET, POST, DELETE')
      json(response, 405, { error: 'method_not_allowed' })
      return true
    }
    if (limited(request)) { json(response, 429, { error: 'rate_limited', message: 'Please wait before retrying.' }); return true }
    const path = url.pathname.slice('/api/trading/'.length)
    const provider = String(url.searchParams.get('provider') ?? '')
    if (!providers.has(provider)) { json(response, 400, { error: 'invalid_provider', message: 'Choose Alpaca Paper, Bybit Demo, IBKR Paper, or OANDA Practice.' }); return true }
    try {
      if (path === 'status' && request.method === 'GET') {
        const configured = Boolean(credentials(provider))
        const data = configured ? await account(provider) : { provider, environment: { alpaca: 'paper', bybit: 'demo', oanda: 'practice', ibkr: 'paper' }[provider], connected: false, message: 'Provider credentials are not configured on the server.' }
        data.ordersEnabled = paperOrderingEnabled()
        json(response, 200, data); return true
      }
      if (path === 'orders' && request.method === 'GET') {
        if (!credentials(provider)) throw fail(503, 'Provider credentials are not configured on the server')
        const data = await listOrders(provider, url.searchParams)
        json(response, 200, { provider, orders: provider === 'bybit' ? data.result?.list ?? [] : provider === 'alpaca' ? data : data.orders ?? [] })
        return true
      }
      if (path === 'positions' && request.method === 'GET') {
        if (!credentials(provider)) throw fail(503, 'Provider credentials are not configured on the server')
        const data = await listPositions(provider, url.searchParams)
        json(response, 200, { provider, positions: Array.isArray(data) ? data : provider === 'oanda' ? data.trades ?? [] : data.result?.list ?? [] })
        return true
      }
      if (path === 'prices' && request.method === 'GET' && provider === 'oanda') {
        const requested = (url.searchParams.get('instruments') ?? '').split(',').filter(Boolean)
        const allowed = requested.length > 0 && requested.length <= fxPairs.size && requested.every((item) => fxPairs.has(item))
        if (!allowed) throw fail(400, 'Unsupported OANDA Practice instruments')
        const data = await oanda(provider, 'GET', `/pricing?instruments=${encodeURIComponent(requested.join(','))}`)
        json(response, 200, { provider, prices: data.prices ?? [] }); return true
      }
      if (path === 'fills' && request.method === 'GET') {
        if (!credentials(provider)) throw fail(503, 'Provider credentials are not configured on the server')
        const fills = await listFills(provider, url.searchParams)
        json(response, 200, { provider, fills })
        return true
      }
      if (path === 'orders' && request.method === 'POST') {
        if (!paperOrderingEnabled()) throw fail(403, 'Paper order entry is disabled. Set APEX_PAPER_ORDERING_ENABLED=true after configuring provider Demo, Paper, or Practice credentials.')
        const body = await readBody(request)
        const result = await placeOrder(provider, body)
        json(response, 201, { provider, result }); return true
      }
      if (path === 'orders' && request.method === 'DELETE') {
        if (!paperOrderingEnabled()) throw fail(403, 'Paper order entry is disabled. Set APEX_PAPER_ORDERING_ENABLED=true after configuring provider credentials.')
        const body = await readBody(request)
        const result = await cancelOrder(provider, body)
        json(response, 200, { provider, result }); return true
      }
      json(response, 404, { error: 'not_found' })
    } catch (error) {
      json(response, error.statusCode ?? 502, { error: 'provider_request_failed', message: error.message ?? 'Provider request failed' })
    }
    return true
  }
}
