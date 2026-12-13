import React, { useState } from 'react'
import { StoreProvider, useStore } from './store.js'
import { fmt, cls } from './ui.js'
import Overview from './pages/Overview.js'
import Cash from './pages/Cash.js'
import Portfolios from './pages/Portfolios.js'
import Funds from './pages/Funds.js'
import Activity from './pages/Activity.js'
import Settings from './pages/Settings.js'
import Stub from './pages/Stub.js'

const NAV = [
  { id: 'overview', label: 'Overview', icon: '◧' },
  { id: 'cash', label: 'Apex Cash', icon: '💵' },
  { id: 'wealth', label: 'My Wealth', icon: '🎯' },
  { id: 'portfolios', label: 'Managed Portfolios', icon: '🏛' },
  { id: 'funds', label: 'Funds', icon: '🌐' },
  { id: 'distributions', label: 'Distributions', icon: '💸' },
  { id: 'brokerage', label: 'Brokerage', icon: '📈' },
  { id: 'forex', label: 'Forex', icon: '💱' },
  { id: 'retirement', label: 'Retirement', icon: '🛡' },
  { id: 'activity', label: 'Activity', icon: '≡' },
  { id: 'reports', label: 'Reports', icon: '📄' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
]

function Shell() {
  const [route, setRoute] = useState('overview')
  const { engine, customerId } = useStore()
  const b = engine.balances(customerId)

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">A</span>
          <div>
            <b>Apex One</b>
            <span className="brand-sub">Wealth Management</span>
          </div>
        </div>
        <nav>
          {NAV.map((n) => (
            <button
              key={n.id}
              className={cls('nav-item', route === n.id && 'active')}
              onClick={() => setRoute(n.id)}
            >
              <span className="nav-icon">{n.icon}</span>
              {n.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className="brand-sub">Available cash</span>
          <b>{fmt(b.availableMinor)}</b>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <h1>{NAV.find((n) => n.id === route)?.label}</h1>
          <div className="topbar-right">
            <span className="chip chip-cash">Cash {fmt(b.availableMinor)}</span>
          </div>
        </header>
        {route === 'overview' && <Overview go={setRoute} />}
        {route === 'cash' && <Cash go={setRoute} />}
        {route === 'portfolios' && <Portfolios />}
        {route === 'funds' && <Funds />}
        {route === 'activity' && <Activity />}
        {route === 'settings' && <Settings />}
        {route === 'wealth' && (
          <Stub
            title="Apex Wealth"
            version="Milestone 2–3 (V3)"
            items={[
              'Financial profile: income, expenses, risk tolerance, horizon',
              'Wealth goals with progress tracking and projections',
              'Recurring contribution plans with pause / resume / cancel',
              'Portfolio analysis and cash-flow insights',
              'AI-powered financial intelligence (explain, never auto-execute)',
            ]}
          />
        )}
        {route === 'distributions' && (
          <Stub
            title="Distributions"
            version="Milestone 2 (V2)"
            items={[
              'Quarterly distribution engine: income → declaration → entitlement → payment',
              'Cash payout or reinvestment preference per portfolio',
              'Distribution history with gross, deductions and net amounts',
              'Distinct records for income, return of capital and tax withholding',
            ]}
          />
        )}
        {route === 'brokerage' && (
          <Stub
            title="Apex Brokerage"
            version="Milestone 3 (V4)"
            items={[
              'Self-directed stocks and ETFs, separate from managed portfolios',
              'Watchlists, research, order tickets and positions',
              'Order history and brokerage performance reporting',
              'Introduced through a registered broker-dealer and clearing partner',
            ]}
          />
        )}
        {route === 'forex' && (
          <Stub
            title="Apex FX"
            version="Milestone 3 (V5)"
            items={[
              'Own FX account structure: equity, margin, positions — separate from Apex Managed',
              'Currency pairs with live or simulated prices, charts and tickets',
              'Stop-loss and take-profit instructions, risk alerts',
              'Jurisdiction-configurable leverage; registered FX provider required',
            ]}
          />
        )}
        {route === 'retirement' && (
          <Stub
            title="Retirement"
            version="Milestone 3 (V4)"
            items={[
              'Traditional, Roth and SEP IRAs with proper trustee / custodian structures',
              'Rollover workflows: direct and indirect, per IRS requirements',
              'Retirement contributions and positions reporting',
            ]}
          />
        )}
        {route === 'reports' && (
          <Stub
            title="Reports"
            version="Milestone 2+"
            items={[
              'Quarterly statements per account',
              'Performance and fee reporting',
              'Tax documents (1099-DIV etc.) — V7 with real fund structures',
            ]}
          />
        )}
      </main>
    </div>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  )
}
