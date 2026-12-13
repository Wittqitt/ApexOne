import React, { useState } from 'react'
import { SECURITIES } from '@apex/config'
import { useStore } from '../store.js'
import { Card, Button, Stat, Field, ErrorText, Disclaimer, fmt, cls } from '../ui.js'

function fmtPrice(priceCents: number): string {
  return `$${(priceCents / 100).toFixed(2)}`
}

export default function Brokerage() {
  const { engine, customerId, bump } = useStore()
  const [error, setError] = useState('')
  const [amount, setAmount] = useState('1000')
  const [securityId, setSecurityId] = useState('useq')
  const [watchNew, setWatchNew] = useState('divg')

  const balance = engine.brokerageBalance(customerId)
  const valuation = engine.brokerageValue(customerId)
  const positions = engine.brokeragePositions(customerId)
  const orders = engine.brokerageOrders(customerId)
  const watchlist = engine.watchlist(customerId)
  const tradable = engine.tradableSecurities()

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

        <Card title="Trade ticket" subtitle="Simulated market orders at the current price">
          <div className="goal-form">
            <Field label="Security">
              <select value={securityId} onChange={(e) => setSecurityId(e.target.value)}>
                {tradable.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {fmtPrice(engine.priceCents(s.id))}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Amount ($)">
              <input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Button onClick={() => act(() => engine.placeBrokerageOrder(customerId, 'buy', securityId, toMinor(amount)))}>
              Buy
            </Button>
            <Button variant="ghost" onClick={() => act(() => engine.placeBrokerageOrder(customerId, 'sell', securityId, toMinor(amount)))}>
              Sell
            </Button>
          </div>
          <p className="muted small">
            Private-market sleeves are not tradable in the brokerage — they are only available inside managed
            mandates.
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
                    <td className="right">{fmtPrice(engine.priceCents(id))}</td>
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

      <Card title="Positions" subtitle="Self-directed holdings, separate from managed portfolios">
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

      <Card title="Order history" subtitle="Every filled simulated order">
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
