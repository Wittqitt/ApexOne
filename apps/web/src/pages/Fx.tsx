import React, { useEffect, useState } from 'react'
import type { CurrencyPairDef } from '@apex/config'
import { useStore } from '../store.js'
import { Card, Button, Stat, Field, ErrorText, Disclaimer, fmt, cls } from '../ui.js'
import ProviderPracticePanel from '../components/ProviderPracticePanel.js'
import { PriceChart } from '../components/PriceChart.js'
import { simulatorPairCandles } from '../candles.js'

function fmtPriceMilli(milli: number, places = 4): string {
  return `$${(milli / 1000).toFixed(places)}`
}

type ReferenceRates = { base: string; date: string; rates: Record<string, number> }

function ReferenceRatesCard() {
  const [rates, setRates] = useState<ReferenceRates | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const response = await fetch('/api/fxrates/latest?base=USD&symbols=EUR,GBP,JPY,CHF,AUD,CAD,NZD')
        const data = await response.json()
        if (!active) return
        if (!response.ok) throw new Error(data.message || 'Reference rates unavailable')
        setRates(data)
        setError('')
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Reference rates unavailable — the Apex dev server provides /api/fxrates')
      }
    }
    void load()
    const timer = window.setInterval(load, 5 * 60_000)
    return () => { active = false; window.clearInterval(timer) }
  }, [])

  return (
    <Card
      title="Reference rates (ECB)"
      subtitle="Daily mid-market rates via OpenRates · display and conversion only, not executable pricing"
    >
      {error && <p className="muted small">{error}</p>}
      {rates && (
        <table className="tbl">
          <thead>
            <tr>
              <th>Currency</th>
              <th className="right">Per 1 USD</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(rates.rates).sort(([a], [b]) => a.localeCompare(b)).map(([code, rate]) => (
              <tr key={code}>
                <td><b>{code}</b></td>
                <td className="right">{rate.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {rates && <p className="muted small">European Central Bank reference rates as of {rates.date}. Free and keyless — used for statement conversion and display; trading prices come from the execution venue.</p>}
    </Card>
  )
}

function FxChartCard({ pairId, onSelect, pairs }: { pairId: string; onSelect: (id: string) => void; pairs: CurrencyPairDef[] }) {
  const { engine } = useStore()
  const candles = simulatorPairCandles(engine, pairId)
  const selected = pairs.find((p) => p.id === pairId)
  return (
    <Card
      title="Price chart"
      subtitle="Practice candles from the Apex market simulator · TradingView Lightweight Charts"
      right={
        <select value={pairId} onChange={(e) => onSelect(e.target.value)} aria-label="Chart pair">
          {pairs.map((p) => (
            <option key={p.id} value={p.id}>{p.base}/{p.quote}</option>
          ))}
        </select>
      }
    >
      <PriceChart candles={candles} label={`${selected?.name ?? pairId} practice candles`} />
      <p className="muted small">Simulator bars, one step per candle. This selection drives the trading ticket. ECB reference rates above are display-only and never used as tradable prices.</p>
    </Card>
  )
}

export default function Fx() {
  const { engine, customerId, bump } = useStore()
  const [error, setError] = useState('')
  const [amount, setAmount] = useState('1000')
  const [pairId, setPairId] = useState('eurusd')
  const [stopLoss, setStopLoss] = useState('')
  const [takeProfit, setTakeProfit] = useState('')
  const [stopPositionId, setStopPositionId] = useState('')
  const [pendingType, setPendingType] = useState<'limit' | 'stop'>('limit')
  const [pendingTrigger, setPendingTrigger] = useState('')
  const [pendingSide, setPendingSide] = useState<'long' | 'short'>('long')
  const [trailPositionId, setTrailPositionId] = useState('')
  const [trailBps, setTrailBps] = useState('150')
  const [alertDirection, setAlertDirection] = useState<'above' | 'below'>('above')
  const [alertLevel, setAlertLevel] = useState('')

  const pairs = engine.fxPairs()
  const valuation = engine.fxValuation(customerId)
  const alerts = engine.fxRiskAlerts(customerId)
  const positions = engine.fxPositions(customerId)
  const trades = engine.fxTrades(customerId)
  const pending = engine.listFxPendingOrders(customerId)
  const priceAlerts = engine.listPriceAlerts(customerId)
  const sentiment = engine.fxSentiment(pairId)
  const calendar = engine.economicCalendar()
  const step = engine.marketStep()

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
  const selectedPair = pairs.find((p) => p.id === pairId) as CurrencyPairDef

  return (
    <div className="page">
      <ProviderPracticePanel provider="ibkr" instruments={pairs.map((pair) => ({ value: `${pair.base}${pair.quote}`, label: pair.name }))} />
      <FxChartCard pairId={pairId} onSelect={setPairId} pairs={pairs} />
      <ReferenceRatesCard />
      <div className="stat-grid">
        <Stat label="FX cash" value={fmt(valuation.cashMinor)} sub="free margin" />
        <Stat label="Margin used" value={fmt(valuation.marginUsedMinor)} sub={`${positions.length} open position${positions.length === 1 ? '' : 's'}`} />
        <Stat
          label="Unrealized P/L"
          value={fmt(valuation.unrealizedMinor)}
          tone={valuation.unrealizedMinor >= 0 ? 'pos' : 'neg'}
          sub="floating"
        />
        <Stat
          label="Equity"
          value={fmt(valuation.equityMinor)}
          sub={valuation.marginLevelPct != null ? `margin level ${valuation.marginLevelPct}%` : 'no open positions'}
        />
      </div>

      {alerts.length > 0 && (
        <div className={`risk-banner ${alerts[0].level}`}>
          <b>{alerts[0].level === 'critical' ? 'Stop-out risk' : 'Margin call warning'}</b> — {alerts[0].message}
        </div>
      )}
      <ErrorText>{error}</ErrorText>

      <div className="grid-2">
        <Card title="Funding" subtitle="FX is a separate account — leveraged trading here never touches Apex Managed or Apex Brokerage">
          <div className="goal-form">
            <Field label="Amount ($)">
              <input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Button onClick={() => act(() => engine.fundFx(customerId, toMinor(amount)))}>
              Transfer from Apex Cash
            </Button>
            <Button variant="ghost" onClick={() => act(() => engine.withdrawFx(customerId, toMinor(amount)))}>
              Withdraw to Apex Cash
            </Button>
          </div>
          <p className="muted small">Available in Apex Cash: {fmt(engine.balances(customerId).availableMinor)}</p>
        </Card>

        <Card title="Trading ticket" subtitle={`Practice account · leverage ${selectedPair.major ? '50:1' : '20:1'} (configured account limit)`}>
          <div className="goal-form">
            <Field label="Pair">
              <select value={pairId} onChange={(e) => setPairId(e.target.value)}>
                {pairs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {fmtPriceMilli(engine.fxPriceMilli(p.id))} ({p.major ? 'major' : 'minor'})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Notional ($)">
              <input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label="Stop-loss (price)">
              <input type="number" step="0.0001" value={stopLoss} placeholder="optional" onChange={(e) => setStopLoss(e.target.value)} />
            </Field>
            <Field label="Take-profit (price)">
              <input type="number" step="0.0001" value={takeProfit} placeholder="optional" onChange={(e) => setTakeProfit(e.target.value)} />
            </Field>
          </div>
          <div className="btn-row" style={{ justifyContent: 'flex-start' }}>
            <Button
              onClick={() =>
                act(() =>
                  engine.openFxPosition(customerId, pairId, 'long', toMinor(amount), {
                    stopLossPrice: stopLoss ? parseFloat(stopLoss) : undefined,
                    takeProfitPrice: takeProfit ? parseFloat(takeProfit) : undefined,
                  }),
                )
              }
            >
              Buy (long)
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                act(() =>
                  engine.openFxPosition(customerId, pairId, 'short', toMinor(amount), {
                    stopLossPrice: stopLoss ? parseFloat(stopLoss) : undefined,
                    takeProfitPrice: takeProfit ? parseFloat(takeProfit) : undefined,
                  }),
                )
              }
            >
              Sell (short)
            </Button>
          </div>
          <p className="muted small">
            Required margin on {fmt(toMinor(amount))} notional: {fmt(Math.round(toMinor(amount) / (selectedPair.major ? 50 : 20)))}. All
            practice pairs are USD-quoted.
          </p>
        </Card>
      </div>

      <Card
        title="Open positions"
        subtitle="Practice account prices, margin and floating P/L — risk monitoring and forced closeouts are handled by the Apex risk desk"
      >
        {positions.length === 0 && <p className="muted">No open FX positions.</p>}
        {positions.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Pair</th>
                <th>Side</th>
                <th className="right">Entry</th>
                <th className="right">Current</th>
                <th className="right">Margin</th>
                <th className="right">Unrealized P/L</th>
                <th>SL / TP</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {positions.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.pairName}</b></td>
                  <td>
                    <span className={`chip ${p.side === 'long' ? 'chip-cash' : 'chip-fee'}`}>{p.side}</span>
                  </td>
                  <td className="right">{fmtPriceMilli(p.entryPriceMilli)}</td>
                  <td className="right">{fmtPriceMilli(p.currentPriceMilli)}</td>
                  <td className="right">{fmt(p.marginMinor)}</td>
                  <td className={cls('right', p.unrealizedMinor >= 0 ? 'pos' : 'neg')}>{fmt(p.unrealizedMinor)}</td>
                  <td className="muted small">
                    {p.stopLossMilli != null ? fmtPriceMilli(p.stopLossMilli) : '—'} /{' '}
                    {p.takeProfitMilli != null ? fmtPriceMilli(p.takeProfitMilli) : '—'}
                  </td>
                  <td className="right">
                    <div className="btn-row">
                      <Button variant="ghost" onClick={() => setStopPositionId(p.id === stopPositionId ? '' : p.id)}>
                        Stops
                      </Button>
                      <Button variant="ghost" onClick={() => setTrailPositionId(p.id === trailPositionId ? '' : p.id)}>
                        Trail
                      </Button>
                      <Button variant="danger" onClick={() => act(() => engine.closeFxPosition(customerId, p.id))}>
                        Close
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {stopPositionId && positions.some((p) => p.id === stopPositionId) && (
          <div className="goal-form" style={{ marginTop: 12 }}>
            <Field label="Stop-loss price">
              <input type="number" step="0.0001" value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} />
            </Field>
            <Field label="Take-profit price">
              <input type="number" step="0.0001" value={takeProfit} onChange={(e) => setTakeProfit(e.target.value)} />
            </Field>
            <Button
              variant="gold"
              onClick={() =>
                act(() =>
                  engine.setFxStops(customerId, stopPositionId, {
                    stopLossPrice: stopLoss ? parseFloat(stopLoss) : null,
                    takeProfitPrice: takeProfit ? parseFloat(takeProfit) : null,
                  }),
                )
              }
            >
              Apply stops
            </Button>
            <Button variant="ghost" onClick={() => setStopPositionId('')}>
              Cancel
            </Button>
          </div>
        )}
        {trailPositionId && positions.some((p) => p.id === trailPositionId) && (
          <div className="goal-form" style={{ marginTop: 12 }}>
            <Field label="Trail distance (bps, 100 = 1%)">
              <input type="number" min="1" value={trailBps} onChange={(e) => setTrailBps(e.target.value)} />
            </Field>
            <Button
              variant="gold"
              onClick={() => act(() => engine.setFxTrailingStop(customerId, trailPositionId, parseInt(trailBps, 10)))}
            >
              Set trailing stop
            </Button>
            <Button variant="ghost" onClick={() => act(() => engine.clearFxTrailingStop(customerId, trailPositionId))}>
              Remove trailing stop
            </Button>
            <Button variant="ghost" onClick={() => setTrailPositionId('')}>
              Cancel
            </Button>
          </div>
        )}
      </Card>

      <Card title="Pending orders" subtitle="Limit and stop-entry orders rest until the market reaches your trigger">
        <div className="goal-form">
          <Field label="Pair">
            <select value={pairId} onChange={(e) => setPairId(e.target.value)}>
              {pairs.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Notional ($)">
            <input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Side">
            <select value={pendingSide} onChange={(e) => setPendingSide(e.target.value as typeof pendingSide)}>
              <option value="long">Long</option>
              <option value="short">Short</option>
            </select>
          </Field>
          <Field label="Order type">
            <select value={pendingType} onChange={(e) => setPendingType(e.target.value as typeof pendingType)}>
              <option value="limit">Limit — enter at or better</option>
              <option value="stop">Stop — enter on breakout</option>
            </select>
          </Field>
          <Field label={`Trigger price — current ${fmtPriceMilli(engine.fxPriceMilli(pairId))}`}>
            <input type="number" step="0.0001" min="0.0001" value={pendingTrigger} onChange={(e) => setPendingTrigger(e.target.value)} placeholder={(engine.fxPriceMilli(pairId) / 1000).toFixed(4)} />
          </Field>
          <Button
            onClick={() =>
              act(() =>
                engine.placeFxPendingOrder(customerId, pairId, pendingSide, toMinor(amount), {
                  type: pendingType,
                  triggerPrice: parseFloat(pendingTrigger),
                  stopLossPrice: stopLoss ? parseFloat(stopLoss) : undefined,
                  takeProfitPrice: takeProfit ? parseFloat(takeProfit) : undefined,
                }),
              )
            }
            disabled={!pendingTrigger || toMinor(amount) <= 0}
          >
            Place pending order
          </Button>
        </div>
        {pending.length === 0 ? (
          <p className="muted">No pending FX orders.</p>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Pair</th>
                <th>Side</th>
                <th>Type</th>
                <th className="right">Notional</th>
                <th className="right">Trigger</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pending.map((o) => (
                <tr key={o.id}>
                  <td>{pairs.find((p) => p.id === o.pairId)?.name ?? o.pairId}</td>
                  <td>
                    <span className={`chip ${o.side === 'long' ? 'chip-cash' : 'chip-fee'}`}>{o.side}</span>
                  </td>
                  <td>{o.type}</td>
                  <td className="right">{fmt(o.notionalMinor)}</td>
                  <td className="right">{fmtPriceMilli(o.triggerPriceMilli)}</td>
                  <td><span className="chip chip-contribution">{o.status}</span></td>
                  <td className="right">
                    {o.status === 'working' && (
                      <Button variant="ghost" onClick={() => act(() => engine.cancelFxPendingOrder(customerId, o.id))}>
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

      <div className="grid-2">
        <Card title="Price alerts" subtitle="Get notified when a pair crosses your level">
          <div className="goal-form">
            <Field label="Pair">
              <select value={pairId} onChange={(e) => setPairId(e.target.value)}>
                {pairs.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Direction">
              <select value={alertDirection} onChange={(e) => setAlertDirection(e.target.value as typeof alertDirection)}>
                <option value="above">Rises above</option>
                <option value="below">Falls below</option>
              </select>
            </Field>
            <Field label="Level (price)">
              <input type="number" step="0.0001" min="0.0001" value={alertLevel} onChange={(e) => setAlertLevel(e.target.value)} placeholder={(engine.fxPriceMilli(pairId) / 1000).toFixed(4)} />
            </Field>
            <Button
              disabled={!alertLevel}
              onClick={() =>
                act(() => {
                  engine.createPriceAlert(customerId, 'pair', pairId, alertDirection, parseFloat(alertLevel))
                  setAlertLevel('')
                })
              }
            >
              Create alert
            </Button>
          </div>
          {priceAlerts.length === 0 ? (
            <p className="muted">No FX price alerts.</p>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Pair</th>
                  <th>Condition</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {priceAlerts.map((a) => (
                  <tr key={a.id}>
                    <td>{pairs.find((p) => p.id === a.targetId)?.name ?? a.targetId}</td>
                    <td className="muted small">{a.direction} ${a.level.toFixed(4)}</td>
                    <td><span className={`chip ${a.status === 'active' ? 'chip-contribution' : 'chip-paid'}`}>{a.status}</span></td>
                    <td className="right">
                      {a.status === 'active' && (
                        <Button variant="ghost" onClick={() => act(() => engine.cancelPriceAlert(customerId, a.id))}>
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

        <Card title="Market intelligence" subtitle={`Client positioning on ${selectedPair.name} · upcoming economic events`}>
          <div className="stat-grid">
            <Stat label="Clients long" value={`${sentiment.longPct}%`} tone={sentiment.longPct >= sentiment.shortPct ? 'pos' : 'neg'} sub={`${sentiment.sampleSize} accounts`} />
            <Stat label="Clients short" value={`${sentiment.shortPct}%`} tone={sentiment.shortPct > sentiment.longPct ? 'pos' : 'neg'} sub="practice positioning" />
          </div>
          <div style={{ display: 'flex', height: 10, borderRadius: 5, overflow: 'hidden', margin: '10px 0' }}>
            <div style={{ flexBasis: `${sentiment.longPct}%`, background: 'var(--ok, #1a7f4b)' }} />
            <div style={{ flexBasis: `${sentiment.shortPct}%`, background: '#b3403a' }} />
          </div>
          <p className="muted small">
            Contrarian read: when positioning is heavily one-sided, the crowd is often exposed to a
            squeeze — the same sentiment data retail FX platforms like tastyfx publish.
          </p>
          <table className="tbl">
            <thead>
              <tr>
                <th>Day</th>
                <th>Event</th>
                <th>Currency</th>
                <th>Impact</th>
              </tr>
            </thead>
            <tbody>
              {calendar.map((ev) => (
                <tr key={`${ev.step}-${ev.name}`}>
                  <td className="muted">day {ev.step}</td>
                  <td>{ev.name}</td>
                  <td>{ev.currency}</td>
                  <td>
                    <span className={`chip ${ev.impact === 'high' ? 'chip-fee' : 'chip-cash'}`}>{ev.impact}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">Current practice market day: {step}. High-impact releases can move account prices sharply.</p>
        </Card>
      </div>

      <Card title="Trade history" subtitle="FX opens and closes recorded in this practice account">
        {trades.length === 0 && <p className="muted">No FX trades yet.</p>}
        {trades.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Date</th>
                <th>Action</th>
                <th>Pair</th>
                <th>Side</th>
                <th className="right">Price</th>
                <th className="right">Realized P/L</th>
              </tr>
            </thead>
            <tbody>
              {trades.map((t) => (
                <tr key={t.id}>
                  <td className="muted">{new Date(t.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                  <td>
                    <span className={`chip ${t.kind === 'fx-open' ? 'chip-contribution' : 'chip-fee'}`}>
                      {t.kind === 'fx-open' ? 'open' : 'close'}
                    </span>
                  </td>
                  <td>{pairs.find((p) => p.id === t.pairId)?.name ?? t.pairId}</td>
                  <td>{t.side}</td>
                  <td className="right">{fmtPriceMilli(t.priceMilli)}</td>
                  <td className={cls('right', t.kind === 'fx-open' ? 'muted' : t.realizedMinor >= 0 ? 'pos' : 'neg')}>
                    {t.kind === 'fx-open' ? '—' : fmt(t.realizedMinor)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="muted small">
          FX runs on its own account structure with its own margin and risk controls. A real US launch requires a
          registered FX dealer, and leverage limits are jurisdiction-specific — never one universal number.
        </p>
      </Card>
      <Disclaimer />
    </div>
  )
}
