import React, { useCallback, useEffect, useState } from 'react'

type Provider = 'alpaca' | 'oanda' | 'ibkr'
type Instrument = { value: string; label: string }
type Account = { connected: boolean; ordersEnabled: boolean; environment: string; accountId?: string; status?: string; currency?: string; cash?: string; equity?: string; buyingPower?: string; marginAvailable?: string; message?: string }
type ProviderOrder = Record<string, unknown>
type Price = { instrument: string; bids?: { price: string }[]; asks?: { price: string }[]; time?: string; tradeable?: boolean }

function value(order: ProviderOrder, ...keys: string[]): string {
  for (const key of keys) if (order[key] != null && String(order[key]) !== '') return String(order[key])
  return '—'
}

function idOf(order: ProviderOrder) { return value(order, 'id', 'orderId', 'client_order_id') }
function statusOf(order: ProviderOrder) { return value(order, 'status', 'orderStatus', 'state') }
function canCancel(order: ProviderOrder) { return ['new', 'accepted', 'pending_new', 'partially_filled', 'PENDING', 'PartiallyFilled', 'Untriggered'].includes(statusOf(order)) }

export default function ProviderPracticePanel({ provider, instruments, assetClass }: { provider: Provider; instruments: Instrument[]; assetClass?: 'equity' | 'crypto' }) {
  const [account, setAccount] = useState<Account | null>(null)
  const [orders, setOrders] = useState<ProviderOrder[]>([])
  const [positions, setPositions] = useState<ProviderOrder[]>([])
  const [prices, setPrices] = useState<Price[]>([])
  const [instrument, setInstrument] = useState(instruments[0]?.value ?? '')
  const [side, setSide] = useState<'buy' | 'sell'>('buy')
  const [type, setType] = useState<'market' | 'limit'>('market')
  const [quantity, setQuantity] = useState(provider === 'alpaca' ? '1' : '1000')
  const [limitPrice, setLimitPrice] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const name = provider === 'alpaca' ? 'Alpaca Paper' : provider === 'ibkr' ? 'IBKR Paper' : 'OANDA Practice'
  const query = `provider=${provider}`

  const refresh = useCallback(async () => {
    try {
      const [statusResponse, ordersResponse, positionsResponse] = await Promise.all([fetch(`/api/trading/status?${query}`), fetch(`/api/trading/orders?${query}`), fetch(`/api/trading/positions?${query}`)])
      const statusData = await statusResponse.json()
      if (!statusResponse.ok) throw new Error(statusData.message || `${name} status unavailable`)
      setAccount(statusData)
      if (statusData.connected && ordersResponse.ok) {
        const orderData = await ordersResponse.json()
        setOrders(orderData.orders ?? [])
        setError('')
      } else if (statusData.connected) {
        const orderData = await ordersResponse.json()
        setError(orderData.message || `${name} order history unavailable`)
      }
      if (statusData.connected && positionsResponse.ok) {
        const positionData = await positionsResponse.json()
        setPositions(positionData.positions ?? [])
      }
      if (provider === 'oanda' && statusData.connected) {
        const priceResponse = await fetch('/api/trading/prices?provider=oanda&instruments=EUR_USD,GBP_USD,AUD_USD,NZD_USD')
        const priceData = await priceResponse.json()
        if (!priceResponse.ok) throw new Error(priceData.message || 'OANDA Practice prices unavailable')
        setPrices(priceData.prices ?? [])
      }
    } catch (e) { setError(e instanceof Error ? e.message : `${name} connection unavailable`) }
  }, [name, query])

  useEffect(() => {
    let active = true
    void refresh()
    const timer = window.setInterval(() => { if (active) void refresh() }, 5_000)
    return () => { active = false; window.clearInterval(timer) }
  }, [refresh])

  const submit = async () => {
    setBusy(true); setError(''); setNotice('')
    try {
      const body = provider === 'alpaca'
        ? { symbol: instrument, assetClass: assetClass ?? 'equity', side, type, qty: quantity, ...(type === 'limit' ? { limitPrice } : {}) }
        : provider === 'ibkr'
          ? { symbol: instrument, side, type, qty: quantity, ...(type === 'limit' ? { limitPrice } : {}) }
          : { instrument, side, type, qty: quantity, ...(type === 'limit' ? { limitPrice } : {}) }
      const response = await fetch(`/api/trading/orders?${query}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || `${name} rejected the order`)
      const result = data.result ?? {}
      const order = result.order ?? result.orderCreateTransaction ?? result
      setNotice(`${name} accepted provider order ${value(order, 'id', 'orderId', 'client_order_id')}. The provider controls its execution status.`)
      await refresh()
    } catch (e) { setError(e instanceof Error ? e.message : `${name} order request failed`) }
    finally { setBusy(false) }
  }

  const cancel = async (order: ProviderOrder) => {
    setError('')
    try {
      const response = await fetch(`/api/trading/orders?${query}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId: idOf(order) }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || `${name} did not accept the cancel request`)
      setNotice(`Cancel request accepted for provider order ${idOf(order)}.`)
      await refresh()
    } catch (e) { setError(e instanceof Error ? e.message : 'Cancel request failed') }
  }

  return <section className="provider-practice-panel">
    <header className="provider-practice-head"><div><span>CONNECTED EXECUTION</span><h3>{name}</h3><p>Provider API orders · provider-reported balances and lifecycle</p></div><b className={`provider-status ${account?.connected ? 'connected' : ''}`}>{account?.connected ? account.environment.toUpperCase() : 'NOT CONNECTED'}</b></header>
    {account?.connected ? <>
      <div className="provider-practice-summary"><div><span>Provider account</span><b>{account.accountId}</b></div><div><span>Equity</span><b>{account.currency ? `${account.currency} ` : '$'}{account.equity ?? '—'}</b></div><div><span>{provider === 'alpaca' ? 'Buying power' : 'Available margin'}</span><b>{account.currency ? `${account.currency} ` : '$'}{account.buyingPower ?? account.marginAvailable ?? '—'}</b></div><div><span>Environment</span><b>{account.environment}</b></div></div>
      {provider === 'oanda' && <div className="provider-live-prices"><b>OANDA Practice prices</b>{prices.map((price) => <span key={price.instrument}>{price.instrument.replace('_', '/')} <strong>{price.bids?.[0]?.price ?? '—'} / {price.asks?.[0]?.price ?? '—'}</strong></span>)}</div>}
      <div className="provider-practice-form"><label>Instrument<select value={instrument} onChange={(e) => setInstrument(e.target.value)}>{instruments.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label>Side<select value={side} onChange={(e) => setSide(e.target.value as 'buy' | 'sell')}><option value="buy">Buy</option><option value="sell">Sell</option></select></label><label>Type<select value={type} onChange={(e) => setType(e.target.value as 'market' | 'limit')}><option value="market">Market</option><option value="limit">Limit</option></select></label><label>Quantity<input inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></label>{type === 'limit' && <label>Limit price<input inputMode="decimal" value={limitPrice} onChange={(e) => setLimitPrice(e.target.value)} /></label>}<button disabled={!account.ordersEnabled || busy || !quantity || (type === 'limit' && !limitPrice)} onClick={() => void submit()}>{busy ? `Sending to ${name}…` : account.ordersEnabled ? 'Submit provider paper order' : 'Order entry disabled'}</button></div>
      {!account.ordersEnabled && <p className="provider-practice-note">Order entry is disabled. Configure the provider credentials and set APEX_PAPER_ORDERING_ENABLED=true on the server to enable paper orders.</p>}
      <div className="provider-practice-orders"><strong>Provider order history</strong>{orders.length ? <div className="provider-order-list">{orders.slice(0, 12).map((order, index) => <div className="provider-order-row" key={`${idOf(order)}-${index}`}><span className="provider-order-symbol">{value(order, 'symbol', 'instrument')}</span><span>{value(order, 'side', 'units')}</span><span>{value(order, 'type', 'order_type')}</span><span>{statusOf(order)}</span><code>{idOf(order)}</code>{canCancel(order) && <button onClick={() => void cancel(order)}>Cancel</button>}</div>)}</div> : <p className="provider-practice-note">No recent provider orders.</p>}</div>
      <div className="provider-practice-orders"><strong>Provider positions</strong>{positions.length ? <div className="provider-order-list">{positions.slice(0, 16).map((position, index) => <div className="provider-position-row" key={`${value(position, 'asset_id', 'tradeID', 'coin', 'conid')}-${index}`}><b>{value(position, 'symbol', 'instrument', 'coin', 'ticker', 'contractDesc')}</b><span>Qty {value(position, 'qty', 'units', 'walletBalance', 'position')}</span><span>Value {value(position, 'market_value', 'unrealizedPL', 'equity')}</span><span>P/L {value(position, 'unrealized_pl', 'unrealizedPL', 'unrealisedPnl')}</span></div>)}</div> : <p className="provider-practice-note">No open positions in the provider account.</p>}</div>
    </> : <div className="provider-practice-unavailable">{provider === 'alpaca' ? 'Set ALPACA_PAPER_API_KEY and ALPACA_PAPER_API_SECRET on the server.' : provider === 'ibkr' ? 'Set IBKR_GATEWAY_URL (and optionally IBKR_ACCOUNT_ID) on the server, then run and authenticate the IBKR Client Portal gateway.' : 'Set OANDA_PRACTICE_TOKEN and OANDA_PRACTICE_ACCOUNT_ID on the server.'} Credentials remain on the server and the connector uses only the provider’s practice environment.</div>}
    {error && <p className="provider-practice-error">{error}</p>}{notice && <p className="provider-practice-notice">{notice}</p>}
  </section>
}
