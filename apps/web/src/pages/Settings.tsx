import React, { useState } from 'react'
import type { MembershipPlanId } from '@apex/types'
import { useStore } from '../store.js'
import { Card, Button, Disclaimer, ErrorText } from '../ui.js'

export default function Settings() {
  const { engine, customerId, reset, bump } = useStore()
  const customer = engine.customer(customerId)
  const currentPlan = engine.membershipPlan(customerId)
  const plans = engine.membershipPlans()
  const [error, setError] = useState('')

  const choose = (planId: MembershipPlanId) => {
    try {
      setError('')
      engine.subscribeMembership(customerId, planId)
      bump()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="page">
      <Card title="Profile" subtitle="Simulated account — registration and KYC arrive in V7">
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
              <td>Customer ID</td>
              <td className="muted">{customer.id}</td>
            </tr>
          </tbody>
        </table>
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
