import React, { useMemo, useState } from 'react'
import { useStore } from '../store.jsx'
import { FUND } from '../data.js'
import { Card, Button, Confirm, Disclaimer, LineChart, Donut, Stat } from '../components/ui.jsx'
import { fmtUSD, fmtNum, cls } from '../utils.js'

export default function Fund() {
  const { state, dispatch } = useStore()
  const [amount, setAmount] = useState('1000')
  const [mode, setMode] = useState('invest')
  const [confirm, setConfirm] = useState(false)
  const [years, setYears] = useState(10)
  const [rate, setRate] = useState(7)

  const fundValue = state.fund.shares * FUND.nav
  const gain = fundValue - state.fund.invested
  const amt = Number(amount) || 0

  const valid =
    mode === 'invest'
      ? amt >= FUND.minimum && amt <= state.cash
      : amt > 0 && amt <= fundValue

  const projection = useMemo(() => {
    const pts = []
    let v = fundValue
    const monthly = mode === 'invest' ? amt : 0
    const r = rate / 100 / 12
    const date = new Date()
    for (let m = 0; m <= years * 12; m++) {
      if (m > 0) v = v * (1 + r) + monthly
      if (m % 6 === 0 || m === years * 12) {
        const d = new Date(date.getFullYear(), date.getMonth() + m, 1)
        pts.push({ t: d.toISOString().slice(0, 7), v: Math.round(v) })
      }
    }
    return pts
  }, [fundValue, amt, rate, years, mode])

  const projFinal = projection[projection.length - 1]?.v ?? fundValue

  function submit() {
    if (mode === 'invest') dispatch({ type: 'FUND_INVEST', amount: amt })
    else dispatch({ type: 'FUND_REDEEM', amount: amt })
    setConfirm(false)
    setAmount('1000')
  }

  return (
    <div className="page">
      <div className="stat-grid">
        <Stat label="Your fund value" value={fmtUSD(fundValue)} tone={cls(gain >= 0 ? 'pos' : 'neg')} />
        <Stat label="Shares" value={fmtNum(state.fund.shares)} sub={`@ NAV $${FUND.nav}`} />
        <Stat label="Invested" value={fmtUSD(state.fund.invested)} />
        <Stat
          label="Unrealized gain"
          value={fmtUSD(gain)}
          tone={cls(gain >= 0 ? 'pos' : 'neg')}
          sub={state.fund.invested > 0 ? `${((gain / state.fund.invested) * 100).toFixed(2)}%` : null}
        />
      </div>

      <div className="grid-2">
        <Card title={FUND.name} subtitle={`Inception ${FUND.inception} · NAV $${FUND.nav} · sim`}>
          <p className="fund-strategy">{FUND.strategy}</p>
          <Donut
            items={FUND.allocations.map((a) => ({ name: a.name, value: a.target, color: a.color }))}
            center={{ big: '8', small: 'asset classes' }}
          />
        </Card>

        <Card title={mode === 'invest' ? 'Invest in the fund' : 'Redeem from the fund'}>
          <div className="tabs">
            <button className={cls('tab', mode === 'invest' && 'active')} onClick={() => setMode('invest')}>
              Invest
            </button>
            <button className={cls('tab', mode === 'redeem' && 'active')} onClick={() => setMode('redeem')}>
              Redeem
            </button>
          </div>
          <label className="field">
            <span>Amount (USD)</span>
            <input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <div className="quick-row">
            {[1000, 5000, 10000].map((q) => (
              <Button key={q} variant="ghost" onClick={() => setAmount(String(q))}>
                ${q.toLocaleString()}
              </Button>
            ))}
            {mode === 'invest' && (
              <Button variant="ghost" onClick={() => setAmount(String(Math.floor(state.cash)))}>
                Max cash
              </Button>
            )}
          </div>
          <p className="muted small">
            {mode === 'invest'
              ? `Minimum $${FUND.minimum.toLocaleString()} · available cash ${fmtUSD(state.cash)} · ≈ ${fmtNum(amt / FUND.nav)} shares`
              : `You hold ${fmtUSD(fundValue)} in the fund`}
          </p>
          {mode === 'invest' && amt > 0 && amt < FUND.minimum && (
            <p className="error">Minimum investment is $1,000.</p>
          )}
          <Button disabled={!valid} onClick={() => setConfirm(true)}>
            Review {mode === 'invest' ? 'investment' : 'redemption'}
          </Button>
        </Card>
      </div>

      <Card title="Growth projection" subtitle="Hypothetical, not a guarantee">
        <div className="proj-controls">
          <label className="field inline">
            <span>Years</span>
            <input type="range" min="1" max="30" value={years} onChange={(e) => setYears(+e.target.value)} />
            <b>{years}</b>
          </label>
          <label className="field inline">
            <span>Annual return</span>
            <input type="range" min="2" max="12" step="0.5" value={rate} onChange={(e) => setRate(+e.target.value)} />
            <b>{rate}%</b>
          </label>
          {mode === 'invest' && (
            <label className="field inline">
              <span>Monthly contribution</span>
              <input
                type="number"
                value={amt}
                onChange={(e) => setAmount(e.target.value)}
                disabled={mode !== 'invest'}
              />
            </label>
          )}
        </div>
        <LineChart points={projection} />
        <p>
          Projected value in {years} years: <b>{fmtUSD(projFinal)}</b>
        </p>
      </Card>

      <Confirm
        open={confirm}
        title={mode === 'invest' ? 'Confirm investment' : 'Confirm redemption'}
        confirmLabel={mode === 'invest' ? 'Invest now' : 'Redeem now'}
        onCancel={() => setConfirm(false)}
        onConfirm={submit}
      >
        <p>
          {mode === 'invest' ? 'Invest' : 'Redeem'} <b>{fmtUSD(amt)}</b>
          {mode === 'invest' ? ` (≈ ${fmtNum(amt / FUND.nav)} shares)` : ''} in {FUND.name}.
        </p>
        <p className="muted small">
          Private-market sleeves are illiquid; redemptions may take longer than public assets in a
          real fund. Simulated for the prototype.
        </p>
      </Confirm>
      <Disclaimer />
    </div>
  )
}
