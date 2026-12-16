import React, { useState } from 'react'
import { packageById } from '@apex/config'
import { fmtMinor } from '@apex/financial-core'
import { useStore } from '../store.js'
import { Card, Button, Stat, Chip, Disclaimer, fmt, cls } from '../ui.js'
import { Donut, LineChart } from '../charts.js'

const PACKAGE_COLORS: Record<string, string> = {
  preserve: '#3B6EA5',
  balanced: '#2F855A',
  growth: '#B8912F',
  income: '#7C5CBF',
  institutional: '#4A5568',
}

export default function Overview({ go }: { go: (r: string) => void }) {
  const { engine, customerId } = useStore()
  const ov = engine.overview(customerId)
  const customer = engine.customer(customerId)

  const donutItems = [
    ...(ov.cash.availableMinor > 0
      ? [{ name: 'Available cash', value: ov.cash.availableMinor, color: '#8B95A5' }]
      : []),
    ...ov.managed.map((m) => ({
      name: packageById(m.packageId).name,
      value: m.valueMinor,
      color: PACKAGE_COLORS[m.packageId],
    })),
    ...ov.funds.map((f) => ({
      name: 'Apex Endowment Fund',
      value: f.valueMinor,
      color: '#C9A227',
    })),
    ...(ov.cash.reservedMinor > 0
      ? [{ name: 'Reserved (withdrawals)', value: ov.cash.reservedMinor, color: '#D8B64F' }]
      : []),
    ...(ov.brokerageValueMinor > 0
      ? [{ name: 'Brokerage', value: ov.brokerageValueMinor, color: '#157F3D' }]
      : []),
    ...(ov.retirementValueMinor > 0
      ? [{ name: 'Retirement', value: ov.retirementValueMinor, color: '#4A5568' }]
      : []),
    ...(ov.fxEquityMinor > 0
      ? [{ name: 'FX equity', value: ov.fxEquityMinor, color: '#7C5CBF' }]
      : []),
  ]

  const histories = ov.managed.map((m) => engine.performance(m.managedAccountId, customerId))
  const combined = histories.length
    ? histories[0].map((_, i) => ({
        t: histories[0][i].t,
        v: histories.reduce((s, h) => s + h[i].v, 0),
      }))
    : []

  const totalInvested = ov.managed.reduce((s, m) => s + m.valueMinor, 0)

  return (
    <div className="page">
      <p className="muted welcome">
        Welcome back, {customer.name.split(' ')[0]} — here is your complete financial position.
      </p>

      <div className="stat-grid">
        <Stat label="Total wealth" value={fmt(ov.totalMinor)} sub="all accounts" />
        <Stat label="Available cash" value={fmt(ov.cash.availableMinor)} sub={`${fmt(ov.cash.withdrawableMinor)} withdrawable now`} />
        <Stat
          label="Managed investments"
          value={fmt(totalInvested)}
          sub={`${ov.managed.length} portfolio${ov.managed.length === 1 ? '' : 's'} · ${fmt(ov.incomeAccruedMinor)} income accrued`}
        />
        <Stat
          label="Pending & reserved"
          value={fmt(ov.cash.pendingInMinor + ov.cash.reservedMinor)}
          sub="settlements in progress"
        />
      </div>

      <div className="grid-2">
        <Card title="Wealth allocation" subtitle="Where your money sits today">
          {donutItems.length ? (
            <Donut items={donutItems} centerBig={fmt(ov.totalMinor)} centerSmall="total wealth" />
          ) : (
            <p className="muted">No balances yet — make your first deposit in Apex Cash.</p>
          )}
        </Card>
        <Card title="Managed portfolio performance" subtitle="Simulated 24-month history">
          {combined.length ? (
            <LineChart points={combined} />
          ) : (
            <p className="muted">Allocate to a package to see performance.</p>
          )}
        </Card>
      </div>

      <Card
        title="Your managed portfolios"
        subtitle="One individual portfolio per package"
        right={<Button variant="ghost" onClick={() => go('portfolios')}>Allocate capital</Button>}
      >
        {ov.managed.length === 0 && (
          <p className="muted">
            No allocations yet. Choose from the five Apex Managed packages.
          </p>
        )}
        {ov.managed.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Package</th>
                <th className="right">Invested (cost)</th>
                <th className="right">Current value</th>
                <th className="right">Unrealized P/L</th>
              </tr>
            </thead>
            <tbody>
              {ov.managed.map((m) => {
                const pkg = packageById(m.packageId)
                return (
                  <tr key={m.managedAccountId}>
                    <td>
                      <span className="dot" style={{ background: PACKAGE_COLORS[m.packageId] }} />
                      <b>{pkg.name}</b>
                    </td>
                    <td className="right">{fmt(m.costMinor)}</td>
                    <td className="right">{fmt(m.valueMinor)}</td>
                    <td className={cls('right', m.unrealizedMinor >= 0 ? 'pos' : 'neg')}>
                      {fmt(m.unrealizedMinor)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>

      <div className="pillar-grid">
        <button className="pillar-tile" onClick={() => go('cash')}>
          <span className="pillar-icon">💵</span>
          <span className="pillar-name">Apex Cash</span>
          <span className="pillar-desc">Deposit, withdraw, hold available cash</span>
          <span className="pillar-value">{fmt(ov.cash.availableMinor)}</span>
        </button>
        <button className="pillar-tile" onClick={() => go('portfolios')}>
          <span className="pillar-icon">🏛</span>
          <span className="pillar-name">Apex Managed</span>
          <span className="pillar-desc">Five professionally managed packages</span>
          <span className="pillar-value">{fmt(totalInvested)}</span>
        </button>
        <button className="pillar-tile" onClick={() => go('funds')}>
          <span className="pillar-icon">🌐</span>
          <span className="pillar-name">Funds</span>
          <span className="pillar-desc">Optional pooled products (AEF)</span>
          <span className="pillar-value">
            {fmt(ov.funds.reduce((s, f) => s + f.valueMinor, 0))}
          </span>
        </button>
        <button className="pillar-tile" onClick={() => go('brokerage')}>
          <span className="pillar-icon">📈</span>
          <span className="pillar-name">Brokerage</span>
          <span className="pillar-desc">Self-directed stocks and ETFs</span>
          <span className="pillar-value">{fmt(ov.brokerageValueMinor)}</span>
        </button>
        <button className="pillar-tile" onClick={() => go('retirement')}>
          <span className="pillar-icon">🛡</span>
          <span className="pillar-name">Retirement</span>
          <span className="pillar-desc">Traditional, Roth and SEP IRAs</span>
          <span className="pillar-value">{fmt(ov.retirementValueMinor)}</span>
        </button>
        <button className="pillar-tile" onClick={() => go('forex')}>
          <span className="pillar-icon">💹</span>
          <span className="pillar-name">Apex FX</span>
          <span className="pillar-desc">Leveraged currency trading</span>
          <span className="pillar-value">{fmt(ov.fxEquityMinor)}</span>
        </button>
      </div>

      <Card title="Recent activity" right={<Button variant="ghost" onClick={() => go('activity')}>View all</Button>}>
        <ul className="activity">
          {engine.activity(customerId).slice(0, 6).map((a) => (
            <li key={a.id}>
              <Chip kind={a.kind} />
              <span>{a.description}</span>
              {a.cashDeltaMinor !== 0 && (
                <span className={cls('right', a.cashDeltaMinor >= 0 ? 'pos' : 'neg')}>
                  {fmt(a.cashDeltaMinor)}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Card>
      <Disclaimer />
    </div>
  )
}
