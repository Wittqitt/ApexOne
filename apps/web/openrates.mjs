const UPSTREAM = 'https://api.openrates.io'
const CACHE_TTL_MS = 60 * 60 * 1000
const cache = new Map()

function respond(response, status, body) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.end(JSON.stringify(body))
}

function fail(statusCode, message) {
  return Object.assign(new Error(message), { statusCode })
}

async function upstreamJson(url) {
  const cached = cache.get(url)
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.data
  const httpResponse = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  const raw = await httpResponse.text()
  let data
  try { data = JSON.parse(raw) } catch { throw fail(502, 'OpenRates returned an invalid response') }
  if (!httpResponse.ok) throw fail(502, data?.error ?? `OpenRates request failed (${httpResponse.status})`)
  cache.set(url, { at: Date.now(), data })
  return data
}

function validCurrency(value) {
  return /^[A-Za-z]{3}$/.test(String(value ?? ''))
}

function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''))
}

export function createOpenRatesHandler() {
  return async function openRatesHandler(request, response) {
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith('/api/fxrates/')) return false
    if (request.method !== 'GET') {
      response.setHeader('Allow', 'GET')
      respond(response, 405, { error: 'method_not_allowed' })
      return true
    }
    const path = url.pathname.slice('/api/fxrates/'.length)
    try {
      if (path === 'status') {
        respond(response, 200, { provider: 'openrates', upstream: UPSTREAM, environment: 'public', connected: true, note: 'ECB daily reference rates — display and conversion only, not executable pricing' })
        return true
      }
      if (path === 'latest') {
        const base = url.searchParams.get('base') ?? 'USD'
        if (!validCurrency(base)) throw fail(400, 'base must be a 3-letter currency code')
        const symbols = (url.searchParams.get('symbols') ?? '').split(',').filter(Boolean)
        if (symbols.length > 30 || symbols.some((s) => !validCurrency(s))) throw fail(400, 'symbols must be a short list of 3-letter currency codes')
        const params = new URLSearchParams({ base: base.toUpperCase() })
        if (symbols.length > 0) params.set('symbols', symbols.map((s) => s.toUpperCase()).join(','))
        const data = await upstreamJson(`${UPSTREAM}/latest?${params.toString()}`)
        respond(response, 200, { provider: 'openrates', base: data.base, date: data.date, rates: data.rates })
        return true
      }
      if (path === 'convert') {
        const from = url.searchParams.get('from') ?? ''
        const to = url.searchParams.get('to') ?? ''
        const amount = Number(url.searchParams.get('amount') ?? '1')
        if (!validCurrency(from) || !validCurrency(to)) throw fail(400, 'from and to must be 3-letter currency codes')
        if (!Number.isFinite(amount) || amount < 0 || String(url.searchParams.get('amount') ?? '').length > 15) throw fail(400, 'amount must be a non-negative number')
        const data = await upstreamJson(`${UPSTREAM}/latest?base=USD`)
        const usdPerFrom = from.toUpperCase() === 'USD' ? 1 : data.rates?.[from.toUpperCase()]
        const usdPerTo = to.toUpperCase() === 'USD' ? 1 : data.rates?.[to.toUpperCase()]
        if (!usdPerFrom || !usdPerTo) throw fail(400, 'unsupported currency code')
        respond(response, 200, {
          provider: 'openrates',
          from: from.toUpperCase(),
          to: to.toUpperCase(),
          amount,
          rate: usdPerTo / usdPerFrom,
          result: (amount * usdPerTo) / usdPerFrom,
          date: data.date,
        })
        return true
      }
      if (path === 'history') {
        const start = url.searchParams.get('start') ?? ''
        const end = url.searchParams.get('end') ?? ''
        if (!validDate(start) || !validDate(end)) throw fail(400, 'start and end must be YYYY-MM-DD dates')
        const symbols = (url.searchParams.get('symbols') ?? '').split(',').filter(Boolean)
        if (symbols.length > 30 || symbols.some((s) => !validCurrency(s))) throw fail(400, 'symbols must be a short list of 3-letter currency codes')
        const params = new URLSearchParams({ start_at: start, end_at: end })
        if (symbols.length > 0) params.set('symbols', symbols.map((s) => s.toUpperCase()).join(','))
        const data = await upstreamJson(`${UPSTREAM}/history?${params.toString()}`)
        respond(response, 200, { provider: 'openrates', base: data.base, start_at: data.start_at, end_at: data.end_at, rates: data.rates })
        return true
      }
      respond(response, 404, { error: 'not_found' })
    } catch (error) {
      respond(response, error.statusCode ?? 502, { error: 'fxrates_request_failed', message: error.message ?? 'OpenRates request failed' })
    }
    return true
  }
}
