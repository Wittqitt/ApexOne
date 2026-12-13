import React, { useState } from 'react'
import type { CurrencyPairDef } from '@apex/config'
import { useStore } from '../store.js'
import { Card, Button, Stat, Field, ErrorText, Disclaimer, fmt, cls } from '../ui.js'

function fmtPriceMilli(milli: number, places = 4): string {
  return `$${(milli / 1000).toFixed(places)}`
}

export default function Fx() {
  const { engine, customerId, bump } = useStore()
  const [error, setError] = useState('')
  const [amount, setAmount] = useState('1000')
  const [pairId, setPairId] = useState('eurusd')
  const [stopLoss, setStopLoss] = useState('')
  const [takeProfit, setTakeProfit] = useState('')
  const [stopPositionId, setStopPositionId] = useState('')

  const pairs = engine.fxPairs()
  const valuation = engine.fxValuation(customerId)
  const alerts = engine.fxRiskAlerts(customerId)
  const positions = engine.fxPositions(customerId)
  const trades = engine.fxTrades(customerId)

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

        <Card title="Trading ticket" subtitle={`Simulated market order · leverage ${selectedPair.major ? '50:1' : '20:1'} (US limits)`}>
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
            simulated pairs are USD-quoted.
          </p>
        </Card>
      </div>

      <Card
        title="Open positions"
        subtitle="Live simulated prices, margin and floating P/L"
        right={
          <Button variant="ghost" onClick={() => act(() => { engine.advanceMarket(1); engine.evaluateFxStops(customerId); engine.enforceFxStopOut(customerId) })}>
            Advance market (1 day) & check stops
          </Button>
        }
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
      </Card>

      <Card title="Trade history" subtitle="Every simulated FX open and close">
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
