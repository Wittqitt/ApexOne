import React from 'react'
import { packageById } from '@apex/config'
import { useStore } from '../store.js'
import { Card, Stat, Disclaimer, fmt, cls } from '../ui.js'

export default function Reports() {
  const { engine, customerId } = useStore()
  const fees = engine.listFees(customerId)
  const distributions = engine.listDistributions(customerId)
  const billing = engine.billingEvents(customerId)
  const ov = engine.overview(customerId)

  const billed = fees.filter((f) => f.status === 'billed')
  const skipped = fees.filter((f) => f.status === 'skipped-insufficient-funds')
  const totalFees = billed.reduce((s, f) => s + f.amountMinor, 0)
  const totalNet = distributions.reduce((s, d) => s + d.netMinor, 0)
  const totalMembership = billing.reduce((s, b) => s + b.amountMinor, 0)
  const reconciled = engine.ledger.totalNet() === 0

  return (
    <div className="page">
      <div className="stat-grid">
        <Stat label="Management fees" value={fmt(totalFees)} sub={`${billed.length} billed`} />
        <Stat label="Distributions received" value={fmt(totalNet)} sub={`${distributions.length} declarations`} />
        <Stat label="Membership billed" value={fmt(totalMembership)} sub={`${billing.length} simulated cycles`} />
        <Stat
          label="Ledger reconciliation"
          value={reconciled ? 'Balanced' : 'Mismatch'}
          tone={reconciled ? 'pos' : 'neg'}
          sub="total debits = total credits"
        />
      </div>

      <Card title="Account statement summary" subtitle="Current position across all Apex One divisions">
        <table className="tbl kv-table">
          <tbody>
            <tr><td>Apex Cash — available</td><td><b>{fmt(ov.cash.availableMinor)}</b></td></tr>
            <tr><td>Apex Cash — pending</td><td>{fmt(ov.cash.pendingInMinor)}</td></tr>
            <tr><td>Apex Cash — reserved</td><td>{fmt(ov.cash.reservedMinor)}</td></tr>
            {ov.managed.map((m) => (
              <tr key={m.managedAccountId}>
                <td>{packageById(m.packageId).name} — portfolio value</td>
                <td>{fmt(m.valueMinor)}</td>
              </tr>
            ))}
            {ov.funds.map((f) => (
              <tr key={f.fundId}>
                <td>Apex Endowment Fund — units value</td>
                <td>{fmt(f.valueMinor)}</td>
              </tr>
            ))}
            <tr>
              <td><b>Total account value</b></td>
              <td><b>{fmt(ov.totalMinor)}</b></td>
            </tr>
          </tbody>
        </table>
      </Card>

      <Card title="Fee history" subtitle="Monthly AUM fees on managed portfolios — never on Apex Cash">
        {fees.length === 0 && <p className="muted">No fees billed yet. Run a simulated month from the Distributions page.</p>}
        {fees.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Date</th>
                <th>Package</th>
                <th className="right">Portfolio value</th>
                <th className="right">Rate</th>
                <th className="right">Fee</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {fees.map((f) => (
                <tr key={f.id}>
                  <td className="muted">{new Date(f.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                  <td>{packageById(f.packageId).name}</td>
                  <td className="right">{fmt(f.valueMinor)}</td>
                  <td className="right">{(f.feeBpsAnnual / 100).toFixed(2)}%</td>
                  <td className={cls('right', f.status === 'billed' ? 'neg' : 'muted')}>{fmt(f.amountMinor)}</td>
                  <td>
                    <span className={`chip ${f.status === 'billed' ? 'chip-fee' : 'chip-other'}`}>
                      {f.status === 'billed' ? 'Billed' : 'Skipped — insufficient funds'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {skipped.length > 0 && (
          <p className="muted small">
            {skipped.length} billing cycle{skipped.length === 1 ? '' : 's'} skipped because available Apex Cash could not cover the fee.
          </p>
        )}
      </Card>

      <Card title="Membership billing" subtitle="Simulated charges — no real payment processing in the prototype">
        {billing.length === 0 && <p className="muted">No membership billing events. Subscribe to Apex Plus or Apex Private in Settings.</p>}
        {billing.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Date</th>
                <th>Plan</th>
                <th className="right">Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {billing.map((b) => (
                <tr key={b.id}>
                  <td className="muted">{new Date(b.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                  <td>Apex {b.planId === 'plus' ? 'Plus' : 'Private'}</td>
                  <td className="right">{fmt(b.amountMinor)}</td>
                  <td><span className="chip chip-other">{b.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <Disclaimer />
    </div>
  )
}
