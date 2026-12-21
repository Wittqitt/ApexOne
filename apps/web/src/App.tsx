import React, { useState } from 'react'
import { StoreProvider, useStore } from './store.js'
import { fmt, cls, Button } from './ui.js'
import Overview from './pages/Overview.js'
import Cash from './pages/Cash.js'
import Portfolios from './pages/Portfolios.js'
import Funds from './pages/Funds.js'
import Distributions from './pages/Distributions.js'
import Wealth from './pages/Wealth.js'
import Reports from './pages/Reports.js'
import Brokerage from './pages/Brokerage.js'
import Crypto from './pages/Crypto.js'
import Retirement from './pages/Retirement.js'
import Fx from './pages/Fx.js'
import Activity from './pages/Activity.js'
import Settings from './pages/Settings.js'
import Home from './pages/Home.js'
import Onboarding from './pages/Onboarding.js'
import NotificationsBell from './NotificationsBell.js'

const NAV = [
  { id: 'overview', label: 'Overview', icon: '◧' },
  { id: 'cash', label: 'Apex Cash', icon: '💵' },
  { id: 'wealth', label: 'My Wealth', icon: '🎯' },
  { id: 'portfolios', label: 'Managed Portfolios', icon: '🏛' },
  { id: 'funds', label: 'Funds', icon: '🌐' },
  { id: 'distributions', label: 'Distributions', icon: '💸' },
  { id: 'brokerage', label: 'Brokerage', icon: '📈' },
  { id: 'crypto', label: 'Digital Assets', icon: '₿' },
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
            <NotificationsBell />
          </div>
        </header>
        {route === 'overview' && <Overview go={setRoute} />}
        {route === 'cash' && <Cash go={setRoute} />}
        {route === 'portfolios' && <Portfolios />}
        {route === 'funds' && <Funds />}
        {route === 'activity' && <Activity />}
        {route === 'settings' && <Settings />}
        {route === 'forex' && <Fx />}
        {route === 'wealth' && <Wealth />}
        {route === 'distributions' && <Distributions />}
        {route === 'reports' && <Reports />}
        {route === 'brokerage' && <Brokerage />}
        {route === 'crypto' && <Crypto />}
        {route === 'retirement' && <Retirement />}
      </main>
    </div>
  )
}

function AuthGate() {
  const { status, ready, authUser, signOut } = useStore()
  if (authUser) return <main className="auth-stage"><section className="auth-card"><div className="auth-brand"><span className="home-brand-mark">A</span><span className="eyebrow">APEX ONE ACCOUNT</span></div><h1>You're signed in.</h1><p className="auth-intro">{authUser.email}</p><p className="auth-intro">Your identity is verified. Apex customer account data must be provisioned before financial account views are available.</p><Button variant="ghost" onClick={signOut}>Sign out</Button></section></main>
  if (!ready && status === 'home') return <Home />
  if (!ready) return <div className="market-data-loading" role="status"><span className="loading-mark">A</span><b>Connecting to Apex One</b><span>Your workspace will appear as soon as local state is ready.</span></div>
  if (status === 'active') return <Shell />
  if (status === 'pending-review' || status === 'rejected') return <Onboarding />
  return <Home />
}

export default function App() {
  return (
    <StoreProvider>
      <AuthGate />
    </StoreProvider>
  )
}
