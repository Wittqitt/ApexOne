const API_ORIGIN = 'https://finnhub.io/api/v1'
const CACHE_TTL_MS = 15_000
const CANDLE_CACHE_TTL_MS = 300_000
const REQUEST_TIMEOUT_MS = 6_000
const MAX_REQUESTS_PER_MINUTE = 120
const cache = new Map()
const requestsByIp = new Map()
const streamClients = new Set()
const latestQuotes = new Map()
let upstreamSocket
let reconnectTimer
let idleTimer
let heartbeatTimer
let reconnectAttempt = 0
let streamStatus = 'offline'
let streamFailed = false

function usdPriceToMinor(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null
  const match = String(value).match(/^(\d+)(?:\.(\d+))?$/)
  if (!match) return null
  const fraction = match[2] ?? ''
  let minor = BigInt(match[1]) * 100n + BigInt((fraction + '00').slice(0, 2))
  // Quotes are shown in USD cents; round half up once at the display boundary.
  if ((fraction[2] ?? '0') >= '5') minor += 1n
  if (minor > BigInt(Number.MAX_SAFE_INTEGER)) return null
  return Number(minor)
}

const json = (response, status, body) => {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.end(JSON.stringify(body))
}

function allowRequest(ip) {
  const now = Date.now()
  const record = requestsByIp.get(ip)
  if (!record || now - record.startedAt >= 60_000) {
    requestsByIp.set(ip, { startedAt: now, count: 1 })
    return true
  }
  record.count += 1
  if (requestsByIp.size > 10_000) {
    for (const [key, value] of requestsByIp) if (now - value.startedAt >= 60_000) requestsByIp.delete(key)
  }
  return record.count <= MAX_REQUESTS_PER_MINUTE
}

function sendEvent(response, event, payload) {
  try { response.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`) } catch { /* disconnected client */ }
}

function broadcastStatus(status, message) {
  streamStatus = status
  const payload = { status, message }
  for (const client of streamClients) sendEvent(client, 'status', payload)
}

function scheduleReconnect(symbols, getApiKey) {
  if (reconnectTimer || streamClients.size === 0) return
  const delay = Math.min(30_000, 1_000 * (2 ** Math.min(reconnectAttempt, 5)))
  reconnectAttempt += 1
  reconnectTimer = setTimeout(() => {
    reconnectTimer = undefined
    connectUpstream(symbols, getApiKey)
  }, delay)
  reconnectTimer.unref?.()
}

function disconnectUpstream() {
  if (reconnectTimer) clearTimeout(reconnectTimer)
  reconnectTimer = undefined
  if (heartbeatTimer) clearInterval(heartbeatTimer)
  heartbeatTimer = undefined
  const socket = upstreamSocket
  upstreamSocket = undefined
  if (socket && socket.readyState < 2) socket.close(1000, 'No Apex One subscribers')
  streamStatus = 'offline'
}

function connectUpstream(symbols, getApiKey) {
  if (upstreamSocket || streamClients.size === 0) return
  if (streamFailed) {
    broadcastStatus('unavailable', 'The configured market data key was rejected. Update it and restart the API server.')
    return
  }
  const apiKey = getApiKey()
  if (!apiKey) {
    broadcastStatus('unavailable', 'Set FINNHUB_API_KEY on the API server to enable real-time quotes.')
    return
  }
  if (typeof WebSocket === 'undefined') {
    broadcastStatus('unavailable', 'The server runtime does not support WebSocket market streams.')
    return
  }

  try {
    const url = new URL('wss://ws.finnhub.io')
    url.searchParams.set('token', apiKey)
    const socket = new WebSocket(url)
    upstreamSocket = socket
    broadcastStatus('connecting', 'Connecting to the market data stream…')
    socket.addEventListener('open', () => {
      if (upstreamSocket !== socket) return
      reconnectAttempt = 0
      for (const symbol of symbols) socket.send(JSON.stringify({ type: 'subscribe', symbol }))
      broadcastStatus('live', 'Finnhub real-time trade stream connected.')
    })
    socket.addEventListener('message', (event) => {
      if (upstreamSocket !== socket) return
      try {
        const message = JSON.parse(String(event.data))
        if (message.type === 'error') {
          streamFailed = true
          upstreamSocket = undefined
          broadcastStatus('unavailable', 'The configured market data key or subscription was rejected by the provider.')
          socket.close(1000, 'Provider rejected market data subscription')
          return
        }
        if (message.type !== 'trade' || !Array.isArray(message.data)) return
        for (const trade of message.data) {
          const symbol = typeof trade.s === 'string' ? trade.s.toUpperCase() : ''
          const priceMinor = usdPriceToMinor(trade.p)
          if (!symbols.includes(symbol) || priceMinor === null || typeof trade.t !== 'number' || !Number.isFinite(trade.t)) continue
          const quote = {
            symbol,
            priceMinor,
            currency: 'USD',
            marketTime: Math.floor(trade.t / 1000),
            fetchedAt: Date.now(),
            provider: 'Finnhub',
          }
          latestQuotes.set(symbol, quote)
          cache.set(symbol, { fetchedAt: quote.fetchedAt, payload: quote })
          for (const client of streamClients) sendEvent(client, 'quote', quote)
        }
      } catch { /* ignore malformed provider frames */ }
    })
    socket.addEventListener('close', () => {
      if (upstreamSocket !== socket) return
      upstreamSocket = undefined
      broadcastStatus(streamClients.size ? 'reconnecting' : 'offline', 'Market stream disconnected; reconnecting automatically.')
      scheduleReconnect(symbols, getApiKey)
    })
    socket.addEventListener('error', () => {
      if (upstreamSocket === socket) broadcastStatus('reconnecting', 'Market stream temporarily unavailable.')
    })
  } catch {
    upstreamSocket = undefined
    broadcastStatus('reconnecting', 'Market stream temporarily unavailable.')
    scheduleReconnect(symbols, getApiKey)
  }
}

function openEventStream(response, symbols, getApiKey) {
  if (streamClients.size >= 100) {
    json(response, 503, { error: 'stream_capacity_reached', message: 'The quote stream is currently at capacity.' })
    return
  }
  response.statusCode = 200
  response.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  response.setHeader('Cache-Control', 'no-cache, no-transform')
  response.setHeader('Connection', 'keep-alive')
  response.setHeader('X-Accel-Buffering', 'no')
  response.flushHeaders?.()
  response.write('retry: 5000\n\n')
  streamClients.add(response)
  if (!heartbeatTimer) {
    heartbeatTimer = setInterval(() => {
      for (const client of streamClients) {
        try { client.write(': keep-alive\n\n') } catch { /* disconnected client */ }
      }
    }, 25_000)
    heartbeatTimer.unref?.()
  }
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = undefined
  sendEvent(response, 'status', { status: streamStatus, message: 'Market stream status.' })
  for (const quote of latestQuotes.values()) sendEvent(response, 'quote', quote)
  response.on('close', () => {
    streamClients.delete(response)
    if (streamClients.size === 0) {
      idleTimer = setTimeout(disconnectUpstream, 30_000)
      idleTimer.unref?.()
    }
  })
  connectUpstream(symbols, getApiKey)
}

export function createMarketDataHandler({ symbols, fetchImpl = fetch, getApiKey = () => process.env.FINNHUB_API_KEY } = {}) {
  const allowed = new Set(symbols ?? ['AAPL', 'MSFT', 'NVDA', 'SPY', 'QQQ', 'IEF', 'TLT'])

  return async function marketDataHandler(request, response) {
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (url.pathname === '/api/marketdata/stream') {
      if (request.method !== 'GET') {
        json(response, 405, { error: 'method_not_allowed' })
        return true
      }
      openEventStream(response, [...allowed], getApiKey)
      return true
    }
    if (url.pathname === '/api/marketdata/candles') {
      if (request.method !== 'GET') {
        json(response, 405, { error: 'method_not_allowed' })
        return true
      }
      const symbol = (url.searchParams.get('symbol') ?? '').trim().toUpperCase()
      const resolution = (url.searchParams.get('resolution') ?? 'D').trim()
      const count = Math.min(Math.max(Math.round(Number(url.searchParams.get('count'))) || 120, 30), 500)
      if (!allowed.has(symbol)) {
        json(response, 404, { error: 'unknown_symbol' })
        return true
      }
      if (!/^(1|5|15|30|60|D|W|M)$/.test(resolution)) {
        json(response, 400, { error: 'invalid_resolution', message: 'resolution must be one of 1, 5, 15, 30, 60, D, W, M' })
        return true
      }
      const ip = request.socket?.remoteAddress ?? 'local'
      if (!allowRequest(ip)) {
        json(response, 429, { error: 'rate_limited', message: 'Please wait before refreshing chart data.' })
        return true
      }
      const apiKey = getApiKey()
      if (!apiKey) {
        json(response, 503, { error: 'market_data_not_configured', message: 'Set FINNHUB_API_KEY on the API server and restart it.' })
        return true
      }
      const cacheKey = `candles:${symbol}:${resolution}:${count}`
      const cached = cache.get(cacheKey)
      if (cached && Date.now() - cached.fetchedAt < CANDLE_CACHE_TTL_MS) {
        json(response, 200, cached.payload)
        return true
      }
      const to = Math.floor(Date.now() / 1000)
      const from = to - count * 86400
      try {
        const upstreamUrl = new URL(`${API_ORIGIN}/stock/candle`)
        upstreamUrl.searchParams.set('symbol', symbol)
        upstreamUrl.searchParams.set('resolution', resolution)
        upstreamUrl.searchParams.set('from', String(from))
        upstreamUrl.searchParams.set('to', String(to))
        const upstream = await fetchImpl(upstreamUrl, {
          headers: { 'X-Finnhub-Token': apiKey, Accept: 'application/json' },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        })
        if (!upstream.ok) {
          json(response, upstream.status === 429 ? 503 : 502, {
            error: upstream.status === 401 || upstream.status === 403 ? 'candles_not_entitled' : 'provider_unavailable',
            message:
              upstream.status === 401 || upstream.status === 403
                ? 'The Finnhub account does not include historical candle access. The chart falls back to practice data.'
                : 'The market data provider could not return candles. Try again shortly.',
          })
          return true
        }
        const data = await upstream.json()
        if (data.s !== 'ok' || !Array.isArray(data.t) || data.t.length === 0) {
          json(response, 404, { error: 'candles_unavailable', message: 'The provider returned no candles for this symbol and range.' })
          return true
        }
        const candles = data.t
          .map((t, i) => ({
            time: t,
            open: Number(data.o?.[i]),
            high: Number(data.h?.[i]),
            low: Number(data.l?.[i]),
            close: Number(data.c?.[i]),
            volume: Number(data.v?.[i] ?? 0),
          }))
          .filter((c) => Number.isFinite(c.time) && Number.isFinite(c.open) && Number.isFinite(c.high) && Number.isFinite(c.low) && Number.isFinite(c.close) && c.low > 0)
        if (candles.length === 0) {
          json(response, 404, { error: 'candles_unavailable', message: 'The provider returned no usable candles.' })
          return true
        }
        const payload = { symbol, resolution, provider: 'finnhub', candles }
        cache.set(cacheKey, { fetchedAt: Date.now(), payload })
        json(response, 200, payload)
      } catch {
        json(response, 502, { error: 'provider_unavailable', message: 'The market data provider could not be reached. Try again shortly.' })
      }
      return true
    }
    const match = url.pathname.match(/^\/api\/marketdata\/([A-Za-z.]+)$/)
    if (!match) return false
    if (request.method !== 'GET') {
      json(response, 405, { error: 'method_not_allowed' })
      return true
    }

    const symbol = match[1].toUpperCase()
    if (!allowed.has(symbol)) {
      json(response, 404, { error: 'unknown_symbol' })
      return true
    }

    const ip = request.socket?.remoteAddress ?? 'local'
    if (!allowRequest(ip)) {
      json(response, 429, { error: 'rate_limited', message: 'Please wait before refreshing market quotes.' })
      return true
    }

    const apiKey = getApiKey()
    if (!apiKey) {
      json(response, 503, { error: 'market_data_not_configured', message: 'Set FINNHUB_API_KEY on the API server and restart it.' })
      return true
    }

    const cached = cache.get(symbol)
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      json(response, 200, cached.payload)
      return true
    }

    try {
      const upstreamUrl = new URL(`${API_ORIGIN}/quote`)
      upstreamUrl.searchParams.set('symbol', symbol)
      const upstream = await fetchImpl(upstreamUrl, {
        headers: { 'X-Finnhub-Token': apiKey, Accept: 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (!upstream.ok) {
        json(response, upstream.status === 429 ? 503 : 502, {
          error: upstream.status === 429 ? 'provider_rate_limited' : 'provider_unavailable',
          message: 'The market data provider could not return a quote. Try again shortly.',
        })
        return true
      }

      const quote = await upstream.json()
      const priceMinor = usdPriceToMinor(quote.c)
      if (priceMinor === null || typeof quote.t !== 'number' || !Number.isFinite(quote.t) || quote.t <= 0) {
        json(response, 502, { error: 'quote_unavailable', message: 'The provider returned no current quote for this symbol.' })
        return true
      }

      const fetchedAt = Date.now()
      const payload = {
        symbol,
        priceMinor,
        currency: 'USD',
        marketTime: quote.t,
        fetchedAt,
        provider: 'Finnhub',
      }
      cache.set(symbol, { fetchedAt, payload })
      latestQuotes.set(symbol, payload)
      json(response, 200, payload)
    } catch {
      json(response, 502, { error: 'provider_unavailable', message: 'The market data provider could not be reached. Try again shortly.' })
    }
    return true
  }
}
