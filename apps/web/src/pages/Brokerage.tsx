import React, { useEffect, useState } from 'react'
import { SECURITIES } from '@apex/config'
import type { ExternalFill } from '@apex/financial-core'
import { useStore } from '../store.js'
import { Card, Button, Stat, Field, ErrorText, Disclaimer, fmt, cls } from '../ui.js'
import ProviderPracticePanel from '../components/ProviderPracticePanel.js'
import { PriceChart, type ChartCandle } from '../components/PriceChart.js'
import { simulatorSecurityCandles } from '../candles.js'

function fmtPrice(priceCents: number): string {
  return `$${(priceCents / 100).toFixed(2)}`
}

type NormalizedFill = {
  executionId: string
  symbol: string
  side: 'buy' | 'sell'
  qty: number
  price: number
  ts?: number
}

function ProviderFillsCard() {
  const { engine, customerId, bump } = useStore()
  const [provider, setProvider] = useState('alpaca')
  const [fills, setFills] = useState<NormalizedFill[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const sync = async () => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`/api/trading/fills?provider=${provider}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Fill sync failed')
      setFills(data.fills ?? [])
      setNotice(`${(data.fills ?? []).length} provider fill(s) loaded from ${provider}.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fill sync failed — the Apex dev server provides /api/trading')
    } finally {
      setBusy(false)
    }
  }

  const importFills = () => {
    let imported = 0
    let skipped = 0
    const problems: string[] = []
    for (const fill of fills) {
      try {
        engine.importExternalFill(customerId, {
          provider,
          executionId: fill.executionId,
          symbol: fill.symbol,
          side: fill.side,
          qty: fill.qty,
          price: fill.price,
          ts: fill.ts,
        } satisfies ExternalFill)
        imported += 1
      } catch (e) {
        skipped += 1
        if (problems.length < 3) problems.push(e instanceof Error ? e.message : String(e))
      }
    }
    bump()
    setNotice(`${imported} fill(s) posted to your Apex ledger · ${skipped} skipped.${problems.length > 0 ? ` First issue: ${problems[0]}` : ''}`)
  }

  const mappable = fills.filter((f) => SECURITIES.some((s) => (s.symbol ?? '').toUpperCase() === f.symbol.toUpperCase() && s.liquid))

  return (
    <Card
      title="Provider fills"
      subtitle="Pull executed fills from the paper provider and post them into your Apex ledger (idempotent)"
    >
      <div className="btn-row">
        <select value={provider} onChange={(e) => setProvider(e.target.value)}>
          <option value="alpaca">Alpaca Paper</option>
          <option value="ibkr">IBKR Paper</option>
          <option value="bybit">Bybit Demo</option>
        </select>
        <Button variant="ghost" disabled={busy} onClick={() => void sync()}>
          {busy ? 'Syncing…' : 'Sync fills'}
        </Button>
        <Button disabled={mappable.length === 0} onClick={importFills}>
          Import {mappable.length} fill{mappable.length === 1 ? '' : 's'} to ledger
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
      {notice && <p className="muted small">{notice}</p>}
      {fills.length === 0 ? (
        <p className="muted small">
          No fills loaded. Sync reads executed fills only — open orders are ignored. Requires provider
          credentials on the server (see PAPER_PROVIDER_SETUP.md).
        </p>
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>Symbol</th>
              <th>Side</th>
              <th className="right">Qty</th>
              <th className="right">Fill price</th>
              <th>Executed</th>
              <th>Apex mapping</th>
            </tr>
          </thead>
          <tbody>
            {fills.slice(0, 25).map((f) => {
              const security = SECURITIES.find((s) => (s.symbol ?? '').toUpperCase() === f.symbol.toUpperCase())
              return (
                <tr key={f.executionId}>
                  <td><b>{f.symbol}</b></td>
                  <td>
                    <span className={`chip ${f.side === 'buy' ? 'chip-cash' : 'chip-fee'}`}>{f.side}</span>
                  </td>
                  <td className="right">{f.qty}</td>
                  <td className="right">${f.price.toFixed(2)}</td>
                  <td className="muted small">{f.ts ? new Date(f.ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                  <td className="muted small">{security?.liquid ? security.name : 'no tradable Apex instrument'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <p className="muted small">
        Fills post at the provider fill price with T+1 settlement on sells, and are idempotent by
        provider execution ID — re-importing never double-counts. Crypto fills without an Apex
        equity mapping are shown but skipped.
      </p>
    </Card>
  )
}

type LiveQuote = { symbol: string; priceMinor: number; currency: 'USD'; marketTime: number; fetchedAt: number; provider: string }
type QuoteState = { status: 'live' | 'unavailable'; quote?: LiveQuote; error?: string }

function BrokerageChartCard({ securityId, onSelect }: { securityId: string; onSelect: (id: string) => void }) {
  const { engine } = useStore()
  const [candles, setCandles] = useState<ChartCandle[]>([])
  const [source, setSource] = useState<'provider' | 'practice'>('practice')
  const [note, setNote] = useState('')
  const security = SECURITIES.find((s) => s.id === securityId)

  useEffect(() => {
    let active = true
    const symbol = security?.symbol
    if (!symbol) return
    const load = async () => {
      try {
        const response = await fetch(`/api/marketdata/candles?symbol=${encodeURIComponent(symbol)}&resolution=D&count=120`)
        const payload = await response.json()
        if (!active) return
        if (response.ok && Array.isArray(payload.candles) && payload.candles.length > 0) {
          setCandles(payload.candles)
          setSource('provider')
          setNote(`Daily candles from ${payload.provider}. Exchange data entitlements must be confirmed before public production use.`)
          return
        }
        setNote(payload?.message ?? 'Provider candles unavailable.')
      } catch {
        if (active) setNote('')
      }
      if (active) {
        setCandles(simulatorSecurityCandles(engine, securityId))
        setSource('practice')
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [engine, securityId, security?.symbol])

  return (
    <Card
      title="Price chart"
      subtitle={source === 'provider' ? 'Provider daily candles · TradingView Lightweight Charts' : 'Practice candles from the Apex market simulator'}
      right={
        <select value={securityId} onChange={(e) => onSelect(e.target.value)} aria-label="Chart instrument">
          {SECURITIES.filter((s) => ['stock', 'etf'].includes(s.instrumentType ?? '') && s.symbol).map((s) => (
            <option key={s.id} value={s.id}>{s.symbol}</option>
          ))}
        </select>
      }
    >
      <PriceChart candles={candles} label={`${security?.symbol ?? securityId} daily candles`} />
      <p className="muted small">{source === 'provider' ? note : `${note} Configure FINNHUB_API_KEY on the server (with candle access) to display provider candles. This selection also drives the trade ticket below.`}</p>
    </Card>
  )
}

export default function Brokerage() {
  const { engine, customerId, bump } = useStore()
  const [error, setError] = useState('')
  const [amount, setAmount] = useState('1000')
  const [securityId, setSecurityId] = useState('useq')
  const [watchNew, setWatchNew] = useState('divg')
  const [orderType, setOrderType] = useState<'market' | 'limit' | 'stop' | 'trailing-stop'>('market')
  const [trigger, setTrigger] = useState('')
  const [trailBps, setTrailBps] = useState('200')
  const [timeInForce, setTimeInForce] = useState<'gtc' | 'gtd'>('gtc')
  const [expiresIn, setExpiresIn] = useState('10')
  const [quotes, setQuotes] = useState<Record<string, QuoteState>>({})
  const [quoteStatus, setQuoteStatus] = useState<'loading' | 'live' | 'partial' | 'unavailable'>('loading')
  const [quoteError, setQuoteError] = useState('')
  const [streamStatus, setStreamStatus] = useState<'offline' | 'connecting' | 'live' | 'reconnecting' | 'unavailable'>('connecting')

  const balance = engine.brokerageBalance(customerId)
  const valuation = engine.brokerageValue(customerId)
  const positions = engine.brokeragePositions(customerId)
  const orders = engine.brokerageOrders(customerId)
  const working = engine.pendingBrokerageOrders(customerId)
  const watchlist = engine.watchlist(customerId)
  const tradable = engine.tradableSecurities()
  const step = engine.marketStep()
  const instruments = tradable.filter((s) => ['stock', 'etf'].includes(s.instrumentType ?? '') && s.symbol)

  useEffect(() => {
    let active = true
    const load = async () => {
      const results = await Promise.all(instruments.map(async (s) => {
        try {
          const response = await fetch(`/api/marketdata/${encodeURIComponent(s.symbol!)}`)
          const payload = await response.json()
          if (!response.ok) throw new Error(payload?.message || `Quote request failed (${response.status})`)
          if (!Number.isSafeInteger(payload.priceMinor) || payload.priceMinor <= 0 || payload.currency !== 'USD' || typeof payload.marketTime !== 'number') {
            throw new Error(`No current quote for ${s.symbol}`)
          }
          return { id: s.id, state: { status: 'live', quote: payload as LiveQuote } as QuoteState }
        } catch (e) {
          return { id: s.id, state: { status: 'unavailable', error: e instanceof Error ? e.message : 'Quote feed unavailable' } as QuoteState }
        }
      }))
      if (!active) return
      setQuotes((previous) => Object.fromEntries(results.map(({ id, state }) => [id, state.status === 'live' ? state : { ...state, quote: previous[id]?.quote }])))
      const loaded = results.filter((result) => result.state.status === 'live').length
      setQuoteStatus((previous) => previous === 'live' ? 'live' : loaded === 0 ? 'unavailable' : loaded === instruments.length ? 'live' : 'partial')
      setQuoteError(results.find((result) => result.state.status === 'unavailable')?.state.error ?? '')
    }
    void load()
    const stream = new EventSource('/api/marketdata/stream')
    stream.addEventListener('status', (event) => {
      try {
        const status = JSON.parse((event as MessageEvent).data)
        if (active && ['offline', 'connecting', 'live', 'reconnecting', 'unavailable'].includes(status.status)) {
          setStreamStatus(status.status)
          if (status.status === 'live') setQuoteError('')
          if (status.status === 'unavailable') setQuoteError(status.message || 'Market data stream is not configured.')
        }
      } catch { /* ignore malformed stream status */ }
    })
    stream.addEventListener('quote', (event) => {
      try {
        const quote = JSON.parse((event as MessageEvent).data) as LiveQuote
        const instrument = instruments.find((item) => item.symbol === quote.symbol)
        if (!active || !instrument || !Number.isSafeInteger(quote.priceMinor) || quote.priceMinor <= 0) return
        setQuotes((previous) => ({ ...previous, [instrument.id]: { status: 'live', quote } }))
        setQuoteStatus('live')
        setQuoteError('')
      } catch { /* ignore malformed quote event */ }
    })
    stream.onerror = () => {
      if (active) setStreamStatus((current) => current === 'unavailable' ? current : 'reconnecting')
    }
    return () => { active = false; stream.close() }
  }, [instruments.map((s) => `${s.id}:${s.symbol}`).join('|')])

  const quotePriceCents = (id: string) => quotes[id]?.quote?.priceMinor ?? engine.priceCents(id)

  const act = (fn: () => void) => {
    try {
      setError('')
      fn()
      bump()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const toMinor = (s: string) => Math.round(parseFloat(s) * 100)

  return (
    <div className="page">
      <ProviderPracticePanel provider="alpaca" assetClass="equity" instruments={instruments.map((security) => ({ value: security.symbol!, label: `${security.symbol} · ${security.name}` }))} />
      <ProviderFillsCard />
      <div className="stat-grid">
        <Stat label="Brokerage cash" value={fmt(balance)} sub="settled funds" />
        <Stat label="Unsettled proceeds" value={fmt(valuation.unsettledMinor)} sub="sale proceeds settling T+1" />
        <Stat label="Positions value" value={fmt(valuation.positionsValueMinor)} sub={`${positions.length} holding${positions.length === 1 ? '' : 's'}`} />
        <Stat label="Account total" value={fmt(valuation.totalMinor)} sub="cash + positions" />
        <Stat
          label="Unrealized P/L"
          value={fmt(valuation.unrealizedMinor)}
          tone={valuation.unrealizedMinor >= 0 ? 'pos' : 'neg'}
          sub="vs cost basis"
        />
      </div>

      <Card title="Market board" subtitle="Finnhub real-time trade stream with initial quote snapshots">
        <div className={quoteStatus === 'live' ? 'banner-ok' : 'banner-warn'} style={{ marginBottom: 12 }}>
          {quoteStatus === 'loading' ? 'Loading initial quotes and connecting to the real-time feed…' : streamStatus === 'live' ? 'Real-time Finnhub trade stream connected. Exchange data entitlements and redistribution rights must be confirmed before public production use.' : quoteStatus === 'live' || quoteStatus === 'partial' ? `Showing latest Finnhub quotes${streamStatus === 'reconnecting' ? ' · reconnecting to real-time feed' : ' · live stream unavailable'}${quoteError ? `: ${quoteError}` : ''}. Unavailable symbols use practice prices.` : `External quotes are unavailable${quoteError ? `: ${quoteError}` : '. Configure FINNHUB_API_KEY on the server to enable them.'} Showing practice prices.`}
        </div>
        <table className="tbl"><thead><tr><th>Symbol</th><th>Instrument</th><th>Venue</th><th className="right">Price</th><th>Quote time</th></tr></thead>
          <tbody>{instruments.map((s) => {
            const state = quotes[s.id]
            const q = state?.quote
            return <tr key={s.id}><td><b>{s.symbol}</b></td><td>{s.name}</td><td className="muted">{s.exchange ?? '—'}</td><td className="right">{fmtPrice(q?.priceMinor ?? engine.priceCents(s.id))}{state?.status !== 'live' ? <span className="muted small"> · demo{q ? ' (last quote)' : ''}</span> : null}</td><td className="muted small">{q ? new Date(q.marketTime * 1000).toLocaleTimeString() : '—'}{state?.error ? <span className="quote-row-error"> · refresh failed</span> : null}</td></tr>
          })}</tbody>
        </table>
        <p className="muted small">Market quotes are for reference. This is a practice brokerage account; orders and valuations are recorded locally and are not sent to a broker.</p>
      </Card>

      <BrokerageChartCard securityId={securityId} onSelect={setSecurityId} />

      <div className="grid-2">
        <Card title="Funding" subtitle="Brokerage money moves only by explicit transfer — it never touches managed portfolios or FX">
          <div className="goal-form">
            <Field label="Amount ($)">
              <input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Button onClick={() => act(() => engine.fundBrokerage(customerId, toMinor(amount)))}>
              Transfer from Apex Cash
            </Button>
            <Button variant="ghost" onClick={() => act(() => engine.withdrawBrokerage(customerId, toMinor(amount)))}>
              Withdraw to Apex Cash
            </Button>
          </div>
          <ErrorText>{error}</ErrorText>
          <p className="muted small">Available in Apex Cash: {fmt(engine.balances(customerId).availableMinor)}</p>
        </Card>

        <Card title="Trade ticket" subtitle="Market, limit, stop and trailing-stop orders">
          <div className="goal-form">
            <Field label="Security">
              <select value={securityId} onChange={(e) => setSecurityId(e.target.value)}>
                {tradable.filter((s) => ['stock', 'etf', 'bond'].includes(s.instrumentType ?? '')).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {fmtPrice(quotePriceCents(s.id))}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Amount ($)">
              <input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label="Order type">
              <select value={orderType} onChange={(e) => setOrderType(e.target.value as typeof orderType)}>
                <option value="market">Market — fill now</option>
                <option value="limit">Limit — fill at or better</option>
                <option value="stop">Stop — trigger then market</option>
                <option value="trailing-stop">Trailing stop — sell with trail</option>
              </select>
            </Field>
            {orderType === 'limit' || orderType === 'stop' ? (
              <Field label={`Trigger price ($) — current ${fmtPrice(quotePriceCents(securityId))}`}>
                <input type="number" step="0.01" min="0.01" value={trigger} onChange={(e) => setTrigger(e.target.value)} placeholder={(engine.priceCents(securityId) / 100).toFixed(2)} />
              </Field>
            ) : null}
            {orderType === 'trailing-stop' ? (
              <Field label="Trail distance (bps, 100 = 1%)">
                <input type="number" min="1" value={trailBps} onChange={(e) => setTrailBps(e.target.value)} />
              </Field>
            ) : null}
            {orderType !== 'market' ? (
              <Field label="Time in force">
                <select value={timeInForce} onChange={(e) => setTimeInForce(e.target.value as typeof timeInForce)}>
                  <option value="gtc">Good til cancelled</option>
                  <option value="gtd">Good til date</option>
                </select>
              </Field>
            ) : null}
            {orderType !== 'market' && timeInForce === 'gtd' ? (
              <Field label="Expires in (days)">
                <input type="number" min="1" value={expiresIn} onChange={(e) => setExpiresIn(e.target.value)} />
              </Field>
            ) : null}
            <Button
              onClick={() =>
                act(() => {
                  if (orderType === 'market') {
                    engine.placeBrokerageOrder(customerId, 'buy', securityId, toMinor(amount))
                    return
                  }
                  engine.placePendingBrokerageOrder(customerId, 'buy', securityId, toMinor(amount), {
                    type: orderType,
                    ...(orderType !== 'trailing-stop' ? { triggerPrice: parseFloat(trigger) } : {}),
                    ...(orderType === 'trailing-stop' ? { trailBps: parseInt(trailBps, 10) } : {}),
                    timeInForce,
                    ...(timeInForce === 'gtd' ? { expiresStep: step + parseInt(expiresIn, 10) } : {}),
                  })
                })}
            >
              Buy
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                act(() => {
                  if (orderType === 'market') {
                    engine.placeBrokerageOrder(customerId, 'sell', securityId, toMinor(amount))
                    return
                  }
                  engine.placePendingBrokerageOrder(customerId, 'sell', securityId, toMinor(amount), {
                    type: orderType,
                    ...(orderType !== 'trailing-stop' ? { triggerPrice: parseFloat(trigger) } : {}),
                    ...(orderType === 'trailing-stop' ? { trailBps: parseInt(trailBps, 10) } : {}),
                    timeInForce,
                    ...(timeInForce === 'gtd' ? { expiresStep: step + parseInt(expiresIn, 10) } : {}),
                  })
                })}
            >
              Sell
            </Button>
          </div>
          <p className="muted small">
            Limit/stop orders rest until the market reaches your trigger (evaluated when the
            practice market advances); trailing stops lock in gains by following the peak price down by your trail
            distance. Private-market sleeves are not tradable in the brokerage — they are only
            available inside managed mandates.
          </p>
        </Card>
      </div>

      <Card
        title="Watchlist"
        subtitle="Track securities before you trade"
        right={
          <div className="btn-row">
            <select value={watchNew} onChange={(e) => setWatchNew(e.target.value)}>
              {SECURITIES.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <Button variant="ghost" onClick={() => act(() => engine.addToWatchlist(customerId, watchNew))}>
              Add
            </Button>
          </div>
        }
      >
        {watchlist.length === 0 && <p className="muted">Nothing on your watchlist yet.</p>}
        {watchlist.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Security</th>
                <th className="right">Price</th>
                <th>Tradable</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {watchlist.map((id) => {
                const s = SECURITIES.find((x) => x.id === id)
                if (!s) return null
                return (
                  <tr key={id}>
                    <td><b>{s.name}</b></td>
                    <td className="right">{fmtPrice(quotePriceCents(id))}{quotes[id]?.status !== 'live' && <span className="muted small"> · demo</span>}</td>
                    <td>{s.liquid ? 'Yes' : 'No — private sleeve'}</td>
                    <td className="right">
                      <Button variant="ghost" onClick={() => act(() => engine.removeFromWatchlist(customerId, id))}>
                        Remove
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Positions" subtitle="Self-directed practice holdings · separate from managed portfolios">
        {positions.length === 0 && <p className="muted">No positions yet — fund the account and place a buy order.</p>}
        {positions.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Security</th>
                <th className="right">Cost basis</th>
                <th className="right">Market value</th>
                <th className="right">Unrealized P/L</th>
              </tr>
            </thead>
            <tbody>
              {positions.map((p) => (
                <tr key={p.securityId}>
                  <td><b>{p.name}</b></td>
                  <td className="right">{fmt(p.costMinor)}</td>
                  <td className="right">{fmt(p.valueMinor)}</td>
                  <td className={cls('right', p.unrealizedMinor >= 0 ? 'pos' : 'neg')}>{fmt(p.unrealizedMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Working orders" subtitle="Resting limit, stop and trailing-stop orders">
        {working.length === 0 && <p className="muted">No working orders.</p>}
        {working.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Security</th>
                <th>Side</th>
                <th>Type</th>
                <th className="right">Amount</th>
                <th>Trigger</th>
                <th>TIF</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {working.map((o) => (
                <tr key={o.id}>
                  <td>{SECURITIES.find((s) => s.id === o.securityId)?.name ?? o.securityId}</td>
                  <td>
                    <span className={`chip ${o.side === 'buy' ? 'chip-cash' : 'chip-fee'}`}>{o.side}</span>
                  </td>
                  <td>{o.type}</td>
                  <td className="right">{fmt(o.amountMinor)}</td>
                  <td className="muted">
                    {o.type === 'trailing-stop' ? `trail ${o.trailBps} bps` : fmtPrice(o.triggerPriceCents ?? 0)}
                  </td>
                  <td className="muted">{o.timeInForce === 'gtd' ? `GTD day ${o.expiresStep}` : 'GTC'}</td>
                  <td><span className="chip chip-contribution">{o.status}</span></td>
                  <td className="right">
                    {o.status === 'working' && (
                      <Button variant="ghost" onClick={() => act(() => engine.cancelPendingBrokerageOrder(customerId, o.id))}>
                        Cancel
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Order history" subtitle="Orders recorded in this practice account">
        {orders.length === 0 && <p className="muted">No orders yet.</p>}
        {orders.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Date</th>
                <th>Side</th>
                <th>Security</th>
                <th className="right">Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="muted">{new Date(o.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                  <td>
                    <span className={`chip ${o.side === 'buy' ? 'chip-cash' : 'chip-fee'}`}>{o.side}</span>
                  </td>
                  <td>{SECURITIES.find((s) => s.id === o.securityId)?.name ?? o.securityId}</td>
                  <td className="right">{fmt(o.amountMinor)}</td>
                  <td><span className="chip chip-paid">{o.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <Disclaimer />
    </div>
  )
}
