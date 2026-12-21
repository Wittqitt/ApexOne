import React, { useState } from 'react'
import { PACKAGES } from '@apex/config'
import { Donut } from '../charts.js'
import { Button, Field, ErrorText } from '../ui.js'
import { useStore } from '../store.js'
import { OnboardingWizard } from './Onboarding.js'

type HomeMode = 'home' | 'signin' | 'apply'

const allocation = [
  { name: 'Public equities', value: 45, color: '#173c37' },
  { name: 'Fixed income', value: 35, color: '#54776a' },
  { name: 'Real assets', value: 10, color: '#bd9e57' },
  { name: 'Private credit', value: 5, color: '#a9b7a9' },
  { name: 'Cash reserve', value: 5, color: '#d9ddd4' },
]

const pillars = [
  { number: '01', title: 'Apex Cash', text: 'Keep uninvested money visible and accessible.' },
  { number: '02', title: 'Apex Managed', text: 'Choose a mandate. Each package has its own portfolio.' },
  { number: '03', title: 'Apex Brokerage', text: 'Follow listed securities in a separate account.' },
  { number: '04', title: 'Retirement & FX', text: 'View specialist account types in the same workspace.' },
]

function Brand() {
  return (
    <a className="home-brand" href="#top" aria-label="Apex One home">
      <span className="home-brand-mark">A</span>
      <span><b>Apex One</b><small>WEALTH, IN ONE VIEW</small></span>
    </a>
  )
}

function HeroIllustration() {
  return (
    <div className="hero-board" aria-label="Illustration of a diversified portfolio">
      <div className="hero-board-top">
        <div><span className="eyebrow">A CLEARER VIEW</span><b>One plan. Distinct accounts.</b></div>
        <span className="board-menu" aria-hidden="true">•••</span>
      </div>
      <div className="hero-chart" aria-hidden="true">
        <div className="chart-labels"><span>PUBLIC</span><span>PRIVATE</span><span>CASH</span></div>
        <svg viewBox="0 0 520 210" role="presentation" preserveAspectRatio="none">
          <defs>
            <linearGradient id="apex-chart-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#739185" stopOpacity=".28" />
              <stop offset="100%" stopColor="#739185" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[40, 85, 130, 175].map((y) => <line key={y} x1="0" x2="520" y1={y} y2={y} stroke="#e8ebe5" strokeDasharray="4 6" />)}
          <path d="M0 156 C35 146 48 162 79 138 S128 122 151 136 S193 115 220 119 S255 83 284 99 S330 71 359 85 S400 55 425 68 S474 32 520 42 L520 210 L0 210Z" fill="url(#apex-chart-fill)" />
          <path d="M0 156 C35 146 48 162 79 138 S128 122 151 136 S193 115 220 119 S255 83 284 99 S330 71 359 85 S400 55 425 68 S474 32 520 42" fill="none" stroke="#31594d" strokeWidth="3" />
          <circle cx="520" cy="42" r="5" fill="#c29d51" stroke="white" strokeWidth="3" />
        </svg>
        <div className="chart-foot"><span>Portfolio view</span><span>Illustrative · no performance data</span></div>
      </div>
      <div className="hero-board-bottom">
        <div className="mini-stat"><span>One login</span><b>Every account</b></div>
        <div className="mini-stat"><span>Cash stays</span><b>Yours to direct</b></div>
        <span className="hero-seal" aria-hidden="true">A</span>
      </div>
    </div>
  )
}

function Landing({ onSignIn, onApply }: { onSignIn: () => void; onApply: () => void }) {
  return (
    <div className="marketing-home" id="top">
      <header className="marketing-nav">
        <Brand />
        <nav className="marketing-links" aria-label="Main navigation">
          <a href="#approach">Our approach</a>
          <a href="#accounts">Accounts</a>
          <a href="#packages">Strategies</a>
        </nav>
        <div className="marketing-actions">
          <Button variant="ghost" onClick={onSignIn}>Sign in</Button>
          <Button onClick={onApply}>Get started <span aria-hidden="true">↗</span></Button>
        </div>
      </header>

      <main>
        <section className="marketing-hero">
          <div className="hero-copy">
            <span className="eyebrow"><i /> A MORE CONNECTED WAY TO BUILD WEALTH</span>
            <h1>Your financial life,<br /><em>in better balance.</em></h1>
            <p>Bring cash, managed portfolios, brokerage and retirement into one thoughtful view. Choose what to invest, and what to keep close.</p>
            <div className="hero-ctas">
              <Button onClick={onApply}>Explore Apex One <span aria-hidden="true">↗</span></Button>
              <a className="text-link" href="#approach">See how it works <span aria-hidden="true">↓</span></a>
            </div>
            <div className="hero-note"><span className="note-icon">✳</span><span>Designed around your whole financial picture.<br /><b>Every account stays distinct.</b></span></div>
          </div>
          <HeroIllustration />
          <div className="hero-index" aria-hidden="true"><span>01</span><i /> A MORE COMPLETE PICTURE</div>
        </section>

        <section className="principle-strip" id="approach">
          <p><span className="eyebrow">THE APEX APPROACH</span><b>Clarity for the whole journey.</b></p>
          <div><span>01</span><b>One financial home</b><small>See each account together.</small></div>
          <div><span>02</span><b>Room to choose</b><small>Allocate on your terms.</small></div>
          <div><span>03</span><b>Built with intention</b><small>Understand the role of each piece.</small></div>
        </section>

        <section className="section-block accounts-section" id="accounts">
          <div className="section-heading">
            <div><span className="eyebrow">ONE ACCOUNT, MANY PURPOSES</span><h2>See how it all<br />fits together.</h2></div>
            <p>Keep separate financial activities organized in one place, with cash, investments and goals easier to understand at a glance.</p>
          </div>
          <div className="account-map">
            <div className="account-map-center"><span className="home-brand-mark">A</span><b>Apex One</b><small>Your financial home</small></div>
            <div className="account-map-branches">
              {pillars.map((p) => <article className="account-branch" key={p.number}><span>{p.number}</span><div><b>{p.title}</b><small>{p.text}</small></div><i aria-hidden="true">↗</i></article>)}
            </div>
          </div>
        </section>

        <section className="section-block infographic-section">
          <div className="infographic-card">
            <div className="infographic-copy"><span className="eyebrow">A STRATEGY, MADE VISIBLE</span><h2>Understand what<br />you’re invested in.</h2><p>Every Apex Managed package has its own objective, allocation and risk profile. This example shows how one balanced mandate can combine different asset groups.</p><small>Illustrative target mix based on Apex Balanced. Not a recommendation or a representation of actual client holdings.</small></div>
            <div className="allocation-graphic"><Donut items={allocation} size={196} thickness={25} centerBig="Balanced" centerSmall="illustrative mix" /><div className="allocation-caption"><span className="allocation-dot" /> Diversification across asset classes</div></div>
          </div>
          <div className="insight-cards">
            <article><span className="eyebrow">CASH</span><b>Stay in control</b><p>Uninvested cash is shown separately from invested assets.</p><span className="insight-arrow">↗</span></article>
            <article><span className="eyebrow">PORTFOLIOS</span><b>Keep ownership clear</b><p>Each managed package has an individual portfolio view.</p><span className="insight-arrow">↗</span></article>
            <article><span className="eyebrow">REPORTING</span><b>See the full picture</b><p>Review balances, activity and progress across account types.</p><span className="insight-arrow">↗</span></article>
          </div>
        </section>

        <section className="section-block strategy-section" id="packages">
          <div className="section-heading"><div><span className="eyebrow">APEX MANAGED</span><h2>Find a strategy<br />that fits your goals.</h2></div><p>Explore the mandate, minimum and annual management fee for each simulated package. Allocations are optional and remain under your direction.</p></div>
          <div className="strategy-grid">
            {PACKAGES.map((p) => <article className="strategy-card" key={p.id}><div className="strategy-code">{p.code}</div><div className="strategy-meta"><span>{p.riskLevel} approach</span><span>{p.horizon}</span></div><h3>{p.name}</h3><p>{p.description}</p><div className="strategy-facts"><div><small>Starting allocation</small><b>${(p.minimumMinor / 100).toLocaleString('en-US')}</b></div><div><small>Annual fee</small><b>{p.feeBpsAnnual == null ? 'Custom' : `${(p.feeBpsAnnual / 100).toFixed(2)}%`}</b></div></div><button className="strategy-link" onClick={onApply}>View account options <span aria-hidden="true">↗</span></button></article>)}
          </div>
        </section>

        <section className="closing-banner">
          <div><span className="eyebrow">A MORE INTENTIONAL NEXT STEP</span><h2>Make room for<br /><em>the whole picture.</em></h2><p>Explore a connected wealth workspace designed to keep every part of your plan in view.</p></div>
          <Button variant="gold" onClick={onApply}>Open an account <span aria-hidden="true">↗</span></Button>
          <span className="closing-mark" aria-hidden="true">A</span>
        </section>
      </main>

      <footer className="marketing-footer"><Brand /><p>Apex One is a simulated prototype. No real accounts, market execution, custody, banking or investment advisory services are provided.</p><span>© 2026 Apex One · For demonstration only</span></footer>
    </div>
  )
}

function SignIn({ onBack, onApply }: { onBack: () => void; onApply: () => void }) {
  const { signIn } = useStore()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [totp, setTotp] = useState('')
  const [needsTotp, setNeedsTotp] = useState(false)
  const [error, setError] = useState('')
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    try {
      setError('')
      signIn(email, password, totp || undefined)
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      if (/6-digit code/i.test(message)) setNeedsTotp(true)
      setError(message)
    }
  }
  return (
    <main className="auth-stage">
      <button className="auth-back" onClick={onBack}>← <span>Back to Apex One</span></button>
      <section className="auth-card">
        <div className="auth-brand"><span className="home-brand-mark">A</span><span className="eyebrow">WELCOME BACK</span></div>
        <h1>Sign in to your account.</h1>
        <p className="auth-intro">Sign in with your Apex One practice credentials.</p>
        <form onSubmit={submit} className="goal-form">
          <Field label="Email">
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="avery@example.com" />
          </Field>
          <Field label="Password">
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {needsTotp && (
            <Field label="6-digit code">
              <input inputMode="numeric" maxLength={6} value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))} />
            </Field>
          )}
          <Button type="submit">Sign in</Button>
        </form>
        <ErrorText>{error}</ErrorText>
        <p className="muted small">Demo account: avery@example.com · demo1234. Applications approved by Apex Control can sign in here too.</p>
        <div className="auth-divider"><span>or</span></div>
        <Button type="button" variant="ghost" onClick={() => window.location.assign('/api/auth/login')}>Continue with secure sign-in <span aria-hidden="true">↗</span></Button>
        <p className="auth-switch">New to Apex One? <button onClick={onApply}>Explore account opening</button></p>
      </section>
      <p className="auth-disclosure">Practice sign-in runs on local prototype state. Secure single-sign-on requires the server identity provider and database to be configured.</p>
    </main>
  )
}

export default function Home() {
  const [mode, setMode] = useState<HomeMode>('home')
  if (mode === 'apply') return <div className="application-stage"><header className="application-nav"><Brand /><span className="application-safe-note">Prototype · no real identity documents collected</span></header><OnboardingWizard onCancel={() => setMode('home')} /></div>
  if (mode === 'signin') return <SignIn onBack={() => setMode('home')} onApply={() => setMode('apply')} />
  return <Landing onSignIn={() => setMode('signin')} onApply={() => setMode('apply')} />
}
