import React, { useState } from 'react'
import type { MembershipPlanId } from '@apex/types'
import { useStore } from '../store.js'
import { Card, Button, Disclaimer, ErrorText, Field } from '../ui.js'

export default function Settings() {
  const { engine, customerId, reset, bump, signOut } = useStore()
  const customer = engine.customer(customerId)
  const currentPlan = engine.membershipPlan(customerId)
  const plans = engine.membershipPlans()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [password, setPassword] = useState('')

  const choose = (planId: MembershipPlanId) => {
    try {
      setError('')
      engine.subscribeMembership(customerId, planId)
      bump()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const act = (fn: () => void, okMessage?: string) => {
    try {
      setError('')
      setNotice('')
      fn()
      if (okMessage) setNotice(okMessage)
      bump()
    } catch (e) {
      setNotice('')
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="page">
      <Card title="Profile" subtitle="Account opened through the Apex One application and KYC review">
        <table className="tbl kv-table">
          <tbody>
            <tr>
              <td>Name</td>
              <td>
                <b>{customer.name}</b>
              </td>
            </tr>
            <tr>
              <td>Email</td>
              <td>{customer.email}</td>
            </tr>
            <tr>
              <td>Jurisdiction</td>
              <td>{customer.jurisdiction}</td>
            </tr>
            <tr>
              <td>Status</td>
              <td>
                <span className="chip chip-paid">{customer.status}</span>
              </td>
            </tr>
            <tr>
              <td>Customer ID</td>
              <td className="muted">{customer.id}</td>
            </tr>
          </tbody>
        </table>
      </Card>

      <Card title="Security" subtitle="Two-factor authentication and sign-in credentials (simulated)">
        <ErrorText>{error}</ErrorText>
        {notice && <p className="muted small" style={{ marginTop: 0 }}>{notice}</p>}
        <div className="goal-form">
          <div>
            <b>Two-factor authentication</b>
            <p className="muted small" style={{ margin: '4px 0' }}>
              {customer.twoFactorEnabled
                ? 'Enabled — sign-in asks for a 6-digit authenticator code.'
                : 'Disabled — add a second step at sign-in. In this prototype any 6-digit code is accepted.'}
            </p>
          </div>
          <Button
            variant={customer.twoFactorEnabled ? 'ghost' : 'gold'}
            onClick={() => act(() => engine.setTwoFactor(customerId, !customer.twoFactorEnabled), customer.twoFactorEnabled ? 'Two-factor authentication disabled.' : 'Two-factor authentication enabled.')}
          >
            {customer.twoFactorEnabled ? 'Disable 2FA' : 'Enable 2FA'}
          </Button>
        </div>
        <div className="goal-form" style={{ marginTop: 12 }}>
          <Field label="New password (min 8 characters)">
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </Field>
          <Button
            variant="ghost"
            disabled={password.length < 8}
            onClick={() => act(() => { engine.setCredentials(customerId, password); setPassword('') }, 'Password updated.')}
          >
            Change password
          </Button>
        </div>
        <div style={{ marginTop: 12 }}>
          <Button variant="ghost" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </Card>

      <Card title="Membership" subtitle="Optional platform plans — essential account rights are never restricted">
        <ErrorText>{error}</ErrorText>
        <div className="plan-grid">
          {plans.map((p) => (
            <div key={p.id} className={`plan-card ${currentPlan === p.id ? 'current' : ''}`}>
              <header>
                <b>{p.name}</b>
                <span className="plan-price">{p.priceMinor === 0 ? 'Free' : `$${(p.priceMinor / 100).toFixed(2)}/mo`}</span>
              </header>
              <ul className="bullets">
                {p.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {currentPlan === p.id ? (
                <span className="chip chip-paid">Current plan</span>
              ) : p.priceMinor === 0 ? (
                <Button variant="ghost" onClick={() => choose(p.id)}>
                  Downgrade
                </Button>
              ) : (
                <Button variant="gold" onClick={() => choose(p.id)}>
                  Subscribe (simulated)
                </Button>
              )}
            </div>
          ))}
        </div>
        <p className="muted small">
          Billing is simulated: each simulated month on a paid plan records a billing event in Reports without
          moving money in the ledger.
        </p>
      </Card>

      <Card title="Demo data">
        <p className="muted">
          The financial core runs entirely in memory for the prototype. Resetting reseeds the
          demo customer, balances, allocations and market history.
        </p>
        <Button variant="danger" onClick={reset}>
          Reset demo account
        </Button>
      </Card>
      <Disclaimer />
    </div>
  )
}
