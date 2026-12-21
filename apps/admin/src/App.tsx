import React, { useState } from 'react'
import { StoreProvider, useStore } from './store.js'
import { fmt, cls } from './ui.js'
import Dashboard from './pages/Dashboard.js'
import Kyc from './pages/Kyc.js'
import Customers from './pages/Customers.js'
import Transactions from './pages/Transactions.js'
import Managed from './pages/Managed.js'
import Packages from './pages/Packages.js'
import FxMonitor from './pages/FxMonitor.js'
import LedgerPage from './pages/LedgerPage.js'
import Audit from './pages/Audit.js'

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: '▤' },
  { id: 'kyc', label: 'KYC Review', icon: '🛡' },
  { id: 'customers', label: 'Customers', icon: '👤' },
  { id: 'transactions', label: 'Cash Transactions', icon: '💵' },
  { id: 'managed', label: 'Managed & Distributions', icon: '🏦' },
  { id: 'packages', label: 'Package Config', icon: '⚙' },
  { id: 'fx', label: 'FX Monitoring', icon: '💹' },
  { id: 'ledger', label: 'Ledger & Reconciliation', icon: '📚' },
  { id: 'audit', label: 'Audit Logs', icon: '🛡' },
]

function Shell() {
  const [route, setRoute] = useState('dashboard')
  const { engine, version, bump, reset, ready, syncStatus } = useStore()
  const customers = engine.allCustomers()

  if (!ready) return <div className="market-data-loading">Connecting to shared Apex One state…</div>

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">A</span>
          <div>
            <b>Apex Control</b>
            <span className="brand-sub">Operations Console</span>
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
          <span className="brand-sub">Simulated environment</span>
          <span className="small muted">{customers.length} customer(s) · v{version}</span>
          <button className="btn ghost small" onClick={reset}>Reset demo data</button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <h1>{NAV.find((n) => n.id === route)?.label}</h1>
          <div className="topbar-right">
            <span className="chip chip-cash">Operator: ops-admin (simulated)</span>
            <button className="btn ghost" onClick={bump}>Refresh</button>
          </div>
        </header>
        {syncStatus !== 'connected' && <div className="risk-banner warn">Shared signup state is {syncStatus}. Start or restart both customer and admin dev servers; new applications will not sync until the shared API reconnects.</div>}
        {route === 'dashboard' && <Dashboard go={setRoute} />}
        {route === 'kyc' && <Kyc />}
        {route === 'customers' && <Customers />}
        {route === 'transactions' && <Transactions />}
        {route === 'managed' && <Managed />}
        {route === 'packages' && <Packages />}
        {route === 'fx' && <FxMonitor />}
        {route === 'ledger' && <LedgerPage />}
        {route === 'audit' && <Audit />}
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
