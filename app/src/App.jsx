import React, { useState } from 'react'
import { StoreProvider, useStore } from './store.jsx'
import { FUND } from './data.js'
import { cls, fmtUSD } from './utils.js'
import Dashboard from './pages/Dashboard.jsx'
import Fund from './pages/Fund.jsx'
import Trade from './pages/Trade.jsx'
import Retirement from './pages/Retirement.jsx'
import Transfers from './pages/Transfers.jsx'

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: '◧' },
  { id: 'fund', label: 'Endowment Fund', icon: '🏛' },
  { id: 'trade', label: 'Invest & Trade', icon: '📈' },
  { id: 'retirement', label: 'Retirement', icon: '🛡' },
  { id: 'transfers', label: 'Transfers & Cash', icon: '⇄' },
]

function Shell() {
  const [route, setRoute] = useState('dashboard')
  const [tradeTab, setTradeTab] = useState('stocks')
  const { state } = useStore()
  const netWorth =
    state.cash +
    state.fund.shares * FUND.nav +
    state.retirement.reduce((s, a) => s + a.value, 0)

  function go(id) {
    if (id === 'trade') setTradeTab('stocks')
    setRoute(id)
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">A</span>
          <div>
            <b>Apex One</b>
            <span className="muted small">All-in-one investing</span>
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
          <span className="muted small">Simulated account</span>
          <b>{fmtUSD(netWorth)}</b>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <h1>{NAV.find((n) => n.id === route)?.label}</h1>
          <div className="topbar-right">
            <span className="chip chip-cash">Cash {fmtUSD(state.cash)}</span>
          </div>
        </header>
        {route === 'dashboard' && <Dashboard go={go} />}
        {route === 'fund' && <Fund />}
        {route === 'trade' && <Trade tab={tradeTab} />}
        {route === 'retirement' && <Retirement />}
        {route === 'transfers' && <Transfers />}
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
