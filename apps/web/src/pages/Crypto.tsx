import React, { useEffect, useMemo, useState } from 'react'

type Interval = '1' | '5' | '15' | '60' | 'D'
type Category = 'spot' | 'linear'
type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number }
type Level = { price: number; size: number }
type Trade = { price: number; size: number; time: number; side: 'Buy' | 'Sell' }
type Ticker = { lastPrice: number; changePct: number; high: number; low: number; volume: number; bid: number; ask: number; mark?: number; funding?: number }
type ProviderAccount = { connected: boolean; ordersEnabled: boolean; environment: string; accountId?: string; equity?: string; cash?: string; available?: string; message?: string }
type ProviderOrder = { orderId: string; orderLinkId?: string; orderStatus?: string; side?: string; orderType?: string; qty?: string; cumExecQty?: string; avgPrice?: string; price?: string; createdTime?: string; updatedTime?: string; symbol?: string; coin?: string; size?: string; walletBalance?: string; positionValue?: string; equity?: string; unrealisedPnl?: string }

const SYMBOLS = [
  { symbol: 'BTCUSDT', base: 'BTC', name: 'Bitcoin' },
  { symbol: 'ETHUSDT', base: 'ETH', name: 'Ethereum' },
  { symbol: 'SOLUSDT', base: 'SOL', name: 'Solana' },
  { symbol: 'XRPUSDT', base: 'XRP', name: 'XRP' },
]
const INTERVALS: { id: Interval; label: string }[] = [
  { id: '1', label: '1m' }, { id: '5', label: '5m' }, { id: '15', label: '15m' }, { id: '60', label: '1h' }, { id: 'D', label: '1D' },
]

const api = 'https://api.bybit.com'
const socketUrl: Record<Category, string> = {
  spot: 'wss://stream.bybit.com/v5/public/spot',
  linear: 'wss://stream.bybit.com/v5/public/linear',
}

function money(value: number, digits = 2) {
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

async function loadCandles(category: Category, symbol: string, interval: Interval): Promise<Candle[]> {
  const query = new URLSearchParams({ category, symbol, interval, limit: '180' })
  const response = await fetch(`${api}/v5/market/kline?${query}`)
  const json = await response.json()
  if (!response.ok || json.retCode !== 0 || !Array.isArray(json.result?.list)) throw new Error(json.retMsg || 'Unable to load chart history')
  return json.result.list.map((row: string[]) => ({
    time: Number(row[0]), open: Number(row[1]), high: Number(row[2]), low: Number(row[3]), close: Number(row[4]), volume: Number(row[5]),
  })).filter((bar: Candle) => Number.isFinite(bar.time) && [bar.open, bar.high, bar.low, bar.close].every(Number.isFinite)).reverse()
}

function CandleChart({ candles, interval }: { candles: Candle[]; interval: Interval }) {
  const plot = useMemo(() => {
    const width = 980, height = 410, left = 10, right = 920, top = 18, bottom = 336, volumeBottom = 394
    const data = candles.slice(-100)
    if (!data.length) return null
    const min = Math.min(...data.map((bar) => bar.low)), max = Math.max(...data.map((bar) => bar.high))
    const pad = (max - min || max * 0.005) * 0.08
    const lo = min - pad, hi = max + pad, candleSpace = (right - left) / data.length
    const y = (value: number) => top + ((hi - value) / (hi - lo)) * (bottom - top)
    const maxVolume = Math.max(...data.map((bar) => bar.volume), 1)
    const bars = data.map((bar, i) => ({
      ...bar, x: left + i * candleSpace + candleSpace / 2,
      wickY: y(bar.high), wickH: Math.max(1, y(bar.low) - y(bar.high)),
      bodyY: y(Math.max(bar.open, bar.close)), bodyH: Math.max(1.5, Math.abs(y(bar.open) - y(bar.close))),
      volumeY: volumeBottom - (bar.volume / maxVolume) * 48, volumeH: (bar.volume / maxVolume) * 48,
    }))
    return { width, height, left, right, top, bottom, volumeBottom, lo, hi, y, candleSpace, bars, data }
  }, [candles])

  if (!plot) return <div className="crypto-chart-empty">Waiting for market data…</div>
  const last = plot.data[plot.data.length - 1]
  const precision = last.close < 10 ? 4 : 2
  const dateLabel = (time: number) => new Date(time).toLocaleString('en-US', interval === 'D' ? { month: 'short', day: 'numeric' } : { hour: '2-digit', minute: '2-digit' })
  return (
    <div className="crypto-chart-wrap">
      <div className="crypto-chart-legend"><b>OHLC</b><span>O {money(last.open, precision)}</span><span>H {money(last.high, precision)}</span><span>L {money(last.low, precision)}</span><span>C {money(last.close, precision)}</span></div>
      <svg className="crypto-chart" viewBox={`0 0 ${plot.width} ${plot.height}`} role="img" aria-label="Live cryptocurrency candlestick chart">
        {[0, 1, 2, 3, 4].map((i) => {
          const yy = plot.top + (i * (plot.bottom - plot.top)) / 4
          const value = plot.hi - ((plot.hi - plot.lo) * i) / 4
          return <g key={i}><line x1={plot.left} x2={plot.right} y1={yy} y2={yy} className="crypto-gridline" /><text x={plot.right + 8} y={yy + 4} className="crypto-axis-label">{money(value, last.close < 10 ? 4 : 0)}</text></g>
        })}
        <line x1={plot.left} x2={plot.right} y1={plot.volumeBottom + 5} y2={plot.volumeBottom + 5} className="crypto-gridline" />
        {plot.bars.map((bar, i) => {
          const up = bar.close >= bar.open
          const color = up ? '#19a978' : '#e45b6b'
          const barWidth = Math.max(2, Math.min(8, plot.candleSpace * 0.62))
          return <g key={`${bar.time}-${i}`}><line x1={bar.x} x2={bar.x} y1={bar.wickY} y2={bar.wickY + bar.wickH} stroke={color} strokeWidth="1.2" /><rect x={bar.x - barWidth / 2} y={bar.bodyY} width={barWidth} height={bar.bodyH} rx=".6" fill={color} /><rect x={bar.x - barWidth / 2} y={bar.volumeY} width={barWidth} height={bar.volumeH} fill={color} opacity=".36" /></g>
        })}
        {[0, 1, 2, 3, 4].map((i) => { const index = Math.min(plot.data.length - 1, Math.floor((i * (plot.data.length - 1)) / 4)); return <text key={i} x={plot.left + (index / Math.max(1, plot.data.length - 1)) * (plot.right - plot.left)} y="407" textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'} className="crypto-axis-label">{dateLabel(plot.data[index].time)}</text> })}
      </svg>
    </div>
  )
}

export default function Crypto() {
  const [category, setCategory] = useState<Category>('spot')
  const [symbol, setSymbol] = useState('BTCUSDT')
  const [interval, setInterval] = useState<Interval>('5')
  const [candles, setCandles] = useState<Candle[]>([])
  const [book, setBook] = useState<{ bids: Level[]; asks: Level[] }>({ bids: [], asks: [] })
  const [trades, setTrades] = useState<Trade[]>([])
  const [ticker, setTicker] = useState<Ticker | null>(null)
  const [status, setStatus] = useState<'connecting' | 'live' | 'reconnecting' | 'unavailable'>('connecting')
  const [error, setError] = useState('')
  const [bookError, setBookError] = useState('')
  const [provider, setProvider] = useState<ProviderAccount | null>(null)
  const [providerError, setProviderError] = useState('')
  const [providerOrders, setProviderOrders] = useState<ProviderOrder[]>([])
  const [providerPositions, setProviderPositions] = useState<ProviderOrder[]>([])
  const [orderSide, setOrderSide] = useState<'buy' | 'sell'>('buy')
  const [orderType, setOrderType] = useState<'market' | 'limit'>('market')
  const [quantity, setQuantity] = useState('0.001')
  const [limitPrice, setLimitPrice] = useState('')
  const [orderBusy, setOrderBusy] = useState(false)
  const [orderNotice, setOrderNotice] = useState('')

  useEffect(() => {
    let active = true
    const refresh = async () => {
      try {
        const [statusResponse, ordersResponse, positionsResponse] = await Promise.all([
          fetch('/api/trading/status?provider=bybit'),
          fetch(`/api/trading/orders?provider=bybit&category=${category}&symbol=${symbol}`),
          fetch(`/api/trading/positions?provider=bybit&category=${category}`),
        ])
        const statusData = await statusResponse.json()
        if (!active) return
        setProvider(statusData)
        if (!statusResponse.ok) throw new Error(statusData.message || 'Unable to check Bybit Demo connection')
        if (statusData.connected && ordersResponse.ok) {
          const orderData = await ordersResponse.json()
          if (active) { setProviderOrders(orderData.orders ?? []); setProviderError('') }
        } else if (statusData.connected) {
          const orderData = await ordersResponse.json()
          if (active) setProviderError(orderData.message || 'Unable to load provider order history')
        }
        if (statusData.connected && positionsResponse.ok) {
          const positionData = await positionsResponse.json()
          if (active) setProviderPositions(positionData.positions ?? [])
        }
      } catch (e) {
        if (active) setProviderError(e instanceof Error ? e.message : 'Provider connection unavailable')
      }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 5_000)
    return () => { active = false; window.clearInterval(timer) }
  }, [category, symbol])

  const submitProviderOrder = async () => {
    setOrderBusy(true); setProviderError(''); setOrderNotice('')
    try {
      const response = await fetch('/api/trading/orders?provider=bybit', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, symbol, side: orderSide, type: orderType, qty: quantity, ...(orderType === 'limit' ? { limitPrice } : {}) }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Bybit Demo did not accept the order')
      const result = data.result?.result ?? {}
      setOrderNotice(`Provider accepted order ${result.orderId ?? 'request'}${result.orderLinkId ? ` · client ID ${result.orderLinkId}` : ''}. Status will update from Bybit.`)
      const refreshed = await fetch(`/api/trading/orders?provider=bybit&category=${category}&symbol=${symbol}`)
      const orderData = await refreshed.json()
      if (refreshed.ok) setProviderOrders(orderData.orders ?? [])
    } catch (e) {
      setProviderError(e instanceof Error ? e.message : 'Order request failed')
    } finally { setOrderBusy(false) }
  }

  const cancelProviderOrder = async (orderId: string) => {
    setProviderError('')
    try {
      const response = await fetch('/api/trading/orders?provider=bybit', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, category, symbol }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Provider did not accept the cancel request')
      setOrderNotice(`Cancel request accepted for ${orderId}. Waiting for provider status.`)
      setProviderOrders((current) => current.map((order) => order.orderId === orderId ? { ...order, orderStatus: 'Cancel requested' } : order))
    } catch (e) { setProviderError(e instanceof Error ? e.message : 'Cancel request failed') }
  }

  useEffect(() => {
    let active = true
    setStatus('connecting'); setError(''); setTicker(null); setTrades([]); setBook({ bids: [], asks: [] }); setBookError('')
    const bidMap = new Map<string, number>(), askMap = new Map<string, number>()
    let hasSnapshot = false, lastUpdateId = 0
    let socket: WebSocket | null = null
    let reconnectTimer: number | undefined
    let reconnectAttempt = 0
    const publishBook = () => {
      const bids = [...bidMap].map(([price, size]) => ({ price: Number(price), size })).filter((x) => x.size > 0).sort((a, b) => b.price - a.price).slice(0, 16)
      const asks = [...askMap].map(([price, size]) => ({ price: Number(price), size })).filter((x) => x.size > 0).sort((a, b) => a.price - b.price).slice(0, 16)
      setBook({ bids, asks })
    }
    void loadCandles(category, symbol, interval).then((data) => { if (active) setCandles(data) }).catch((e) => { if (active) setError(e instanceof Error ? e.message : 'Chart history unavailable') })
    const connect = () => {
      if (!active) return
      hasSnapshot = false; lastUpdateId = 0; bidMap.clear(); askMap.clear()
      const connection = new WebSocket(socketUrl[category])
      socket = connection
      connection.addEventListener('open', () => {
        if (!active || socket !== connection) return
        setStatus('connecting')
        connection.send(JSON.stringify({ op: 'subscribe', args: [`tickers.${symbol}`, `orderbook.50.${symbol}`, `publicTrade.${symbol}`, `kline.${interval}.${symbol}`] }))
      })
      connection.addEventListener('message', (event) => {
      if (!active) return
      try {
        const message = JSON.parse(String(event.data))
        const topic: string = message.topic ?? ''
        const data = message.data
        if (topic === `tickers.${symbol}` && data) {
          const d = Array.isArray(data) ? data[0] : data
          if (!Number.isFinite(Number(d.lastPrice)) || Number(d.lastPrice) <= 0) return
          setStatus('live'); setError(''); reconnectAttempt = 0
          setTicker({ lastPrice: Number(d.lastPrice), changePct: Number(d.price24hPcnt) * 100, high: Number(d.highPrice24h), low: Number(d.lowPrice24h), volume: Number(d.turnover24h ?? d.volume24h), bid: Number(d.bid1Price), ask: Number(d.ask1Price), mark: d.markPrice ? Number(d.markPrice) : undefined, funding: d.fundingRate ? Number(d.fundingRate) * 100 : undefined })
        } else if (topic.startsWith(`orderbook.50.${symbol}`) && data) {
          if (message.type === 'snapshot' || Number(data.u) === 1) {
            bidMap.clear(); askMap.clear()
            for (const [price, size] of data.b ?? []) bidMap.set(price, Number(size))
            for (const [price, size] of data.a ?? []) askMap.set(price, Number(size))
            hasSnapshot = true
          } else if (hasSnapshot) {
            const updateId = Number(data.u)
            if (lastUpdateId > 0 && updateId > lastUpdateId + 1) {
              hasSnapshot = false
              setBookError('Order book update gap; reconnecting for a fresh snapshot.')
              connection.close()
              return
            }
            for (const [price, sizeText] of data.b ?? []) { const size = Number(sizeText); if (size === 0) bidMap.delete(price); else bidMap.set(price, size) }
            for (const [price, sizeText] of data.a ?? []) { const size = Number(sizeText); if (size === 0) askMap.delete(price); else askMap.set(price, size) }
          }
          lastUpdateId = Number(data.u) || lastUpdateId
          if (hasSnapshot) { setBookError(''); publishBook() }
        } else if (topic.startsWith(`publicTrade.${symbol}`) && Array.isArray(data)) {
          const incoming = data.map((trade: { p: string; v: string; T: number; S: 'Buy' | 'Sell' }) => ({ price: Number(trade.p), size: Number(trade.v), time: Number(trade.T), side: trade.S }))
          setTrades((current) => [...incoming.reverse(), ...current].slice(0, 40))
        } else if (topic === `kline.${interval}.${symbol}` && Array.isArray(data)) {
          setCandles((current) => {
            const next = [...current]
            for (const row of data) {
              const candle = { time: Number(row.start), open: Number(row.open), high: Number(row.high), low: Number(row.low), close: Number(row.close), volume: Number(row.volume) }
              const last = next[next.length - 1]
              if (last?.time === candle.time) next[next.length - 1] = candle
              else if (!last || candle.time > last.time) next.push(candle)
            }
            return next.slice(-400)
          })
        }
      } catch { /* ignore malformed provider messages */ }
      })
      connection.addEventListener('close', () => {
        if (!active || socket !== connection) return
        setStatus('reconnecting')
        setBookError((current) => current || 'Market stream disconnected; reconnecting…')
        const delay = Math.min(30_000, 1_000 * (2 ** Math.min(reconnectAttempt, 5)))
        reconnectAttempt += 1
        reconnectTimer = window.setTimeout(connect, delay)
      })
      connection.addEventListener('error', () => { if (active && socket === connection) { setStatus('reconnecting'); setError('Live market stream interrupted; reconnecting…') } })
    }
    connect()
    return () => { active = false; if (reconnectTimer) window.clearTimeout(reconnectTimer); socket?.close() }
  }, [category, symbol, interval])

  const asset = SYMBOLS.find((item) => item.symbol === symbol)!
  const spread = ticker && ticker.bid && ticker.ask ? ticker.ask - ticker.bid : null
  const bookMax = Math.max(...book.bids.map((x) => x.size), ...book.asks.map((x) => x.size), 0.00001)

  return (
    <div className="crypto-terminal">
      <header className="crypto-terminal-header">
        <div><span className="crypto-eyebrow">APEX MARKETS</span><h2>Digital assets</h2><p>Live exchange data and market depth</p></div>
        <div className={`crypto-feed-pill ${status}`}><i />{status === 'live' ? 'LIVE DATA' : status === 'connecting' ? 'CONNECTING' : status === 'reconnecting' ? 'RECONNECTING' : 'FEED UNAVAILABLE'}</div>
      </header>

      <section className="crypto-market-strip">
        <div className="crypto-selectors">
          <select value={category} onChange={(e) => setCategory(e.target.value as Category)} aria-label="Market type"><option value="spot">Spot</option><option value="linear">Perpetual</option></select>
          <select value={symbol} onChange={(e) => setSymbol(e.target.value)} aria-label="Trading pair">{SYMBOLS.map((s) => <option key={s.symbol} value={s.symbol}>{s.base}/USDT</option>)}</select>
        </div>
        <div className="crypto-market-identity"><b className="crypto-coin-mark">{asset.base === 'BTC' ? '₿' : asset.base.slice(0, 1)}</b><div><strong>{asset.base}/USDT</strong><span>{asset.name} · Bybit {category === 'spot' ? 'Spot' : 'USDT Perpetual'}</span></div></div>
        <div className="crypto-market-price"><strong>{ticker ? `$${money(ticker.lastPrice, ticker.lastPrice < 10 ? 4 : 2)}` : '—'}</strong><span className={ticker ? ticker.changePct >= 0 ? 'up' : 'down' : ''}>{ticker ? `${ticker.changePct >= 0 ? '+' : ''}${money(ticker.changePct, 2)}%` : '24h change'}</span></div>
        <div className="crypto-market-metric"><span>24h High</span><b>{ticker ? `$${money(ticker.high, ticker.high < 10 ? 4 : 2)}` : '—'}</b></div>
        <div className="crypto-market-metric"><span>24h Low</span><b>{ticker ? `$${money(ticker.low, ticker.low < 10 ? 4 : 2)}` : '—'}</b></div>
        <div className="crypto-market-metric"><span>24h Turnover</span><b>{ticker ? `$${money(ticker.volume, 0)}` : '—'}</b></div>
        {category === 'linear' && <div className="crypto-market-metric"><span>Mark / Funding</span><b>{ticker?.mark ? `$${money(ticker.mark, 2)} · ${ticker.funding?.toFixed(4) ?? '—'}%` : '—'}</b></div>}
      </section>

      <section className="crypto-workspace">
        <div className="crypto-main-column">
          <div className="crypto-panel crypto-chart-panel">
            <div className="crypto-panel-head"><div><strong>Price chart</strong><span>OHLC candles · volume</span></div><div className="crypto-timeframes">{INTERVALS.map((item) => <button key={item.id} className={interval === item.id ? 'active' : ''} onClick={() => setInterval(item.id)}>{item.label}</button>)}</div></div>
            {error && <div className="crypto-inline-error">{error}</div>}
            <CandleChart candles={candles} interval={interval} />
            <div className="crypto-chart-attribution">Source: Bybit public {category} market data · UTC</div>
          </div>
          <div className="crypto-panel crypto-trades-panel"><div className="crypto-panel-head"><div><strong>Recent trades</strong><span>Exchange prints</span></div></div><div className="crypto-table-scroll"><table className="crypto-table"><thead><tr><th>Price (USDT)</th><th>Size ({asset.base})</th><th className="right">Time</th></tr></thead><tbody>{trades.length ? trades.map((trade, i) => <tr key={`${trade.time}-${i}`}><td className={trade.side === 'Buy' ? 'up' : 'down'}>{money(trade.price, trade.price < 10 ? 4 : 2)}</td><td>{money(trade.size, 5)}</td><td className="right muted">{new Date(trade.time).toLocaleTimeString()}</td></tr>) : <tr><td colSpan={3} className="crypto-empty-row">Waiting for trades…</td></tr>}</tbody></table></div></div>
        </div>
        <aside className="crypto-side-column">
          <div className="crypto-panel crypto-book-panel"><div className="crypto-panel-head"><div><strong>Order book</strong><span>50 levels · exchange snapshot & updates</span></div><span className="crypto-live-dot" /></div>
            {bookError && <div className="crypto-book-error">{bookError}</div>}
            <div className="crypto-book-table"><div className="crypto-book-head"><span>Price (USDT)</span><span className="right">Size ({asset.base})</span></div>
              <div className="crypto-asks">{book.asks.slice(0, 12).reverse().map((level) => <div className="crypto-book-row" key={`a-${level.price}`}><i style={{ width: `${Math.max(3, level.size / bookMax * 100)}%` }} /><span className="down">{money(level.price, level.price < 10 ? 4 : 2)}</span><span className="right">{money(level.size, 4)}</span></div>)}</div>
              <div className="crypto-book-mid">{ticker ? <><strong>${money((ticker.bid + ticker.ask) / 2, ticker.lastPrice < 10 ? 4 : 2)}</strong>{spread != null && <span>Spread {money(spread, ticker.lastPrice < 10 ? 4 : 2)}</span>}</> : 'Waiting for quote…'}</div>
              <div className="crypto-bids">{book.bids.slice(0, 12).map((level) => <div className="crypto-book-row" key={`b-${level.price}`}><i style={{ width: `${Math.max(3, level.size / bookMax * 100)}%` }} /><span className="up">{money(level.price, level.price < 10 ? 4 : 2)}</span><span className="right">{money(level.size, 4)}</span></div>)}</div>
            </div>
          </div>
          <div className="crypto-panel crypto-ticket-panel"><div className="crypto-panel-head"><div><strong>Order entry</strong><span>Bybit Demo · {category === 'spot' ? 'Spot' : 'USDT perpetual'}</span></div><span className={`provider-status ${provider?.connected ? 'connected' : ''}`}>{provider?.connected ? 'CONNECTED' : 'NOT CONNECTED'}</span></div>
            {provider?.connected ? <>
              <div className="crypto-provider-account"><span>Provider practice equity</span><b>{provider.equity ? `$${money(Number(provider.equity), 2)}` : '—'} USDT</b><small>Provider account ID {provider.accountId}</small></div>
              <div className="crypto-order-form"><label>Side<select value={orderSide} onChange={(e) => setOrderSide(e.target.value as 'buy' | 'sell')}><option value="buy">Buy</option><option value="sell">Sell</option></select></label><label>Order type<select value={orderType} onChange={(e) => setOrderType(e.target.value as 'market' | 'limit')}><option value="market">Market</option><option value="limit">Limit</option></select></label><label>Quantity ({asset.base})<input inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></label>{orderType === 'limit' && <label>Limit price (USDT)<input inputMode="decimal" value={limitPrice} onChange={(e) => setLimitPrice(e.target.value)} placeholder={ticker ? String(ticker.lastPrice) : ''} /></label>}
                <button className="crypto-submit-order" disabled={!provider.ordersEnabled || orderBusy || !quantity || (orderType === 'limit' && !limitPrice)} onClick={() => void submitProviderOrder()}>{orderBusy ? 'Submitting to Bybit…' : provider.ordersEnabled ? `${orderSide === 'buy' ? 'Buy' : 'Sell'} ${asset.base} on Bybit Demo` : 'Order entry disabled'}</button>
              </div>
              <p className="crypto-order-caption">Orders are submitted to the connected Bybit Demo account. Provider response IDs and order states are shown below. These orders use provider demo funds.</p>
            </> : <div className="crypto-connect-state"><span className="crypto-lock">⌑</span><b>Bybit Demo is not configured</b><p>Add Bybit Demo API credentials to the server environment, then restart the API process. Credentials never enter the browser.</p></div>}
            {providerError && <div className="crypto-inline-error">{providerError}</div>}{orderNotice && <div className="crypto-order-notice">{orderNotice}</div>}
          </div>
          <div className="crypto-disclosure">Live prices and depth are provided by Bybit. Market data may be delayed or unavailable during network or provider incidents. Trading is unavailable until an authorized execution connection is configured.</div>
        </aside>
      </section>
      <section className="crypto-panel crypto-provider-orders"><div className="crypto-panel-head"><div><strong>Bybit Demo orders</strong><span>Provider order history · refreshes every 5 seconds</span></div><span className="crypto-order-count">{providerOrders.length} recent</span></div>{providerOrders.length ? <div className="crypto-table-scroll"><table className="crypto-table"><thead><tr><th>Provider ID</th><th>Side</th><th>Type</th><th>Qty</th><th>Filled</th><th>Avg. fill</th><th>Status</th><th /></tr></thead><tbody>{providerOrders.map((order) => <tr key={order.orderId}><td className="crypto-order-id">{order.orderId}</td><td className={order.side === 'Buy' ? 'up' : 'down'}>{order.side}</td><td>{order.orderType}</td><td>{order.qty}</td><td>{order.cumExecQty ?? '0'}</td><td>{order.avgPrice && Number(order.avgPrice) ? `$${money(Number(order.avgPrice), 2)}` : '—'}</td><td><span className="crypto-order-status">{order.orderStatus}</span></td><td className="right">{['New', 'PartiallyFilled', 'Untriggered'].includes(order.orderStatus ?? '') && <button className="crypto-cancel-order" onClick={() => void cancelProviderOrder(order.orderId)}>Cancel</button>}</td></tr>)}</tbody></table></div> : <div className="crypto-orders-empty">{provider?.connected ? 'No recent orders from this Bybit Demo account.' : 'Connect Bybit Demo to view provider order history.'}</div>}</section>
      <section className="crypto-panel crypto-provider-orders"><div className="crypto-panel-head"><div><strong>Bybit Demo positions</strong><span>Provider account inventory · refreshes every 5 seconds</span></div><span className="crypto-order-count">{providerPositions.length} assets</span></div>{providerPositions.length ? <div className="crypto-table-scroll"><table className="crypto-table"><thead><tr><th>Asset / Pair</th><th>Quantity</th><th>Market value / P&amp;L</th></tr></thead><tbody>{providerPositions.map((position, index) => <tr key={`${position.symbol ?? position.coin}-${index}`}><td>{position.symbol ?? position.coin}</td><td>{position.size ?? position.walletBalance ?? '—'}</td><td>{position.positionValue ?? position.equity ?? position.unrealisedPnl ?? '—'}</td></tr>)}</tbody></table></div> : <div className="crypto-orders-empty">{provider?.connected ? 'No open positions or non-zero spot assets in the provider account.' : 'Connect Bybit Demo to view provider positions.'}</div>}</section>
    </div>
  )
}
