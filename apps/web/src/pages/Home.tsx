import React, { useState } from 'react'
import { PACKAGES } from '@apex/config'
import { useStore } from '../store.js'
import { Button, Field, ErrorText } from '../ui.js'
import { OnboardingWizard } from './Onboarding.js'

export default function Home() {
  const { engine, signIn, bump } = useStore()
  const [mode, setMode] = useState<'pitch' | 'signin' | 'apply'>('pitch')
  const [email, setEmail] = useState('avery@example.com')
  const [password, setPassword] = useState('')
  const [totp, setTotp] = useState('')
  const [error, setError] = useState('')
  const needsTotp = engine
    .allCustomers()
    .some((c) => c.email === email.trim() && c.twoFactorEnabled)

  function submit() {
    setError('')
    try {
      signIn(email, password, totp || undefined)
      bump()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="home">
      <header className="home-nav">
        <div className="brand">
          <span className="brand-mark">A</span>
          <div>
            <b>Apex One</b>
            <span className="brand-sub">Wealth Management</span>
          </div>
        </div>
        <div className="btn-row">
          <Button variant="ghost" onClick={() => setMode('signin')}>Sign in</Button>
          <Button variant="primary" onClick={() => setMode('apply')}>Open an account</Button>
        </div>
      </header>

      {mode === 'apply' && <OnboardingWizard onCancel={() => setMode('pitch')} />}

      {mode === 'signin' ? (
        <section className="home-hero narrow">
          <h1>Sign in to Apex One</h1>
          <p className="muted">
            Demo credentials: avery@example.com / demo1234. Two-factor codes are simulated — any 6 digits are accepted.
          </p>
          <div className="card sign-in-card">
            <Field label="Email">
              <input value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Password">
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            {needsTotp && (
              <Field label="2FA code (6 digits)">
                <input value={totp} onChange={(e) => setTotp(e.target.value)} maxLength={6} />
              </Field>
            )}
            <ErrorText>{error}</ErrorText>
            <Button onClick={submit} disabled={!password}>Sign in</Button>
            <p className="muted small">
              New to Apex One? <a href="#open-account" onClick={() => setMode('pitch')}>Open an account</a> — applications are
              reviewed by the Apex onboarding team.
            </p>
          </div>
        </section>
      ) : (
        <>
          <section className="home-hero">
            <h1>Build, manage and grow your wealth — from one account.</h1>
            <p className="muted">
              Professionally managed portfolios, self-directed brokerage, retirement accounts and FX trading,
              unified with intelligent cash management. You decide how much stays in cash and how much is invested.
            </p>
            <div className="btn-row">
              <Button variant="primary" onClick={() => setMode('apply')}>Open an account</Button>
              <Button variant="ghost" onClick={() => setMode('signin')}>Sign in</Button>
            </div>
            <p className="muted small">
              Prototype disclosure: Apex One is a simulated platform. No real money, custody, securities execution
              or FX dealer services are provided.
            </p>
          </section>

          <section className="home-grid" id="open-account">
            <div className="card">
              <h3>Apex Managed</h3>
              <p className="muted small">Five professionally managed strategies with individual portfolios you own.</p>
              <table className="tbl">
                <thead>
                  <tr><th>Package</th><th className="right">Minimum</th><th className="right">Fee</th></tr>
                </thead>
                <tbody>
                  {PACKAGES.map((p) => (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td className="right">${(p.minimumMinor / 100).toLocaleString('en-US')}</td>
                      <td className="right">{p.feeBpsAnnual == null ? 'Custom' : `${(p.feeBpsAnnual / 100).toFixed(2)}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card">
              <h3>Everything else, in one place</h3>
              <ul className="home-list">
                <li><b>Apex Cash</b> — deposits with realistic collection holds, withdrawals reviewed by our operations team, interest-bearing sweep.</li>
                <li><b>Apex Brokerage</b> — market, limit, stop and trailing-stop orders with T+1 settlement.</li>
                <li><b>Apex Retirement</b> — Traditional, Roth, SEP and inherited IRAs with rollovers, beneficiaries and RMD tracking.</li>
                <li><b>Apex FX</b> — major and minor pairs up to 50:1, margin monitoring, stop-outs, price alerts and client sentiment.</li>
                <li><b>Apex Endowment Fund</b> — optional pooled endowment-style fund with quarterly liquidity windows.</li>
                <li><b>Apex Wealth</b> — goals, projections and consolidated reporting with annual statements and CSV export.</li>
              </ul>
            </div>
          </section>

          <section className="home-steps card">
            <h3>Becoming a customer</h3>
            <ol className="steps">
              <li><b>Apply</b> — tell us about you, your finances and your objectives.</li>
              <li><b>Identity verification</b> — a simulated KYC check of your document details.</li>
              <li><b>Accept agreements</b> — account agreement, fee schedule, Form CRS and risk disclosures.</li>
              <li><b>Review</b> — the Apex onboarding team reviews and approves your application.</li>
              <li><b>Fund</b> — make your first deposit and choose your allocations.</li>
            </ol>
            <Button variant="gold" onClick={() => setMode('apply')}>Start your application</Button>
          </section>
        </>
      )}
      <footer className="home-foot muted small">
        Apex One prototype · Simulated data only · Not an offer of financial services
      </footer>
    </div>
  )
}
