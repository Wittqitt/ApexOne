import React, { useMemo } from 'react'
import { useStore, usePrices } from '../store.jsx'
import { FUND, STOCKS } from '../data.js'
import { Card, Donut, LineChart, Stat, Disclaimer } from '../components/ui.jsx'
import { fmtUSD, fmtPct, cls } from '../utils.js'

const STOCK_COLOR = '#2563eb'
const FUND_COLORS = {
  'Public Equities': '#3b82f6',
  'Fixed Income': '#0ea5e9',
  'Private Equity': '#7c3aed',
  'Venture Capital': '#a855f7',
  'Private Credit': '#ec4899',
  'Real Estate': '#f59e0b',
  Infrastructure: '#10b981',
  'Special Situations': '#64748b',
}

export default function Dashboard({ go }) {
  const { state } = useStore()
  const prices = usePrices()

  const calc = useMemo(() => {
    const brokerage = state.positions.reduce((s, p) => s + p.shares * (prices[p.symbol] ?? 0), 0)
    const brokerageCost = state.positions.reduce((s, p) => s + p.shares * p.cost, 0)
    const fundValue = state.fund.shares * FUND.nav
    const fxMargin = state.fxPositions.reduce((s, p) => s + p.margin, 0)
    const retirement = state.retirement.reduce((s, a) => s + a.value, 0)
    const total = brokerage + fundValue + fxMargin + retirement + state.cash
    return { brokerage, brokerageCost, fundValue, fxMargin, retirement, total }
  }, [state, prices])

  const first = state.history[0]?.v ?? calc.total
  const changePct = ((calc.total - first) / first) * 100

  const donutItems = useMemo(() => {
    const items = []
    if (calc.brokerage > 0) items.push({ name: 'Brokerage (stocks/ETFs)', value: calc.brokerage, color: STOCK_COLOR })
    if (calc.fundValue > 0)
      items.push({ name: 'Endowment Fund', value: calc.fundValue, color: '#7c3aed' })
    if (calc.fxMargin > 0) items.push({ name: 'FX Margin', value: calc.fxMargin, color: '#ef4444' })
    if (calc.retirement > 0) items.push({ name: 'Retirement', value: calc.retirement, color: '#10b981' })
    if (state.cash > 0) items.push({ name: 'Cash', value: state.cash, color: '#64748b' })
    return items
  }, [calc, state.cash])

  return (
    <div className="page">
      <div className="stat-grid">
        <Stat label="Total net worth" value={fmtUSD(calc.total)} sub="across all pillars" />
        <Stat label="Available cash" value={fmtUSD(state.cash)} />
        <Stat
          label="Endowment Fund"
          value={fmtUSD(calc.fundValue)}
          sub={`${state.fund.shares.toFixed(2)} shares @ $${FUND.nav}`}
        />
        <Stat label="5-yr return (mock)" value={fmtPct(changePct)} tone={cls(changePct >= 0 ? 'pos' : 'neg')} />
      </div>

      <div className="grid-2">
        <Card title="Portfolio performance" subtitle="Last 60 months (simulated)">
          <LineChart points={state.history} />
        </Card>
        <Card title="Consolidated allocation" subtitle="All pillars, one view">
          <Donut
            items={donutItems}
            center={{ big: fmtUSD(calc.total, { cents: false }), small: 'net worth' }}
          />
        </Card>
      </div>

      <div className="grid-3">
        <button className="pillar-tile" onClick={() => go('fund')}>
          <span className="pillar-icon">🏛️</span>
          <span className="pillar-name">Endowment Fund</span>
          <span className="pillar-desc">8 asset classes, $1,000 min, private markets included</span>
          <span className="pillar-value">{fmtUSD(calc.fundValue)}</span>
        </button>
        <button className="pillar-tile" onClick={() => go('trade')}>
          <span className="pillar-icon">📈</span>
          <span className="pillar-name">Brokerage</span>
          <span className="pillar-desc">Self-directed stocks & ETFs</span>
          <span className="pillar-value">{fmtUSD(calc.brokerage)}</span>
        </button>
        <button className="pillar-tile" onClick={() => go('trade')}>
          <span className="pillar-icon">💱</span>
          <span className="pillar-name">Forex</span>
          <span className="pillar-desc">80+ pairs, up to 30:1 leverage, demo mode</span>
          <span className="pillar-value">{fmtUSD(calc.fxMargin)} margin</span>
        </button>
      </div>

      <Card title="Recent activity">
        <ul className="activity">
          {state.activity.slice(0, 8).map((a) => (
            <li key={a.id}>
              <span className={`chip chip-${a.kind}`}>{a.kind}</span>
              <span>{a.text}</span>
              <span className="muted small right">
                {new Date(a.ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Disclaimer />
    </div>
  )
}
