import React from 'react'
import { packageById } from '@apex/config'
import type { AnnualSummary, MonthStatement } from '@apex/financial-core'
import { useStore } from '../store.js'
import { Card, Stat, Button, Disclaimer, fmt, cls } from '../ui.js'

function csvEscape(v: string | number): string {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const lines = [headers, ...rows].map((r) => r.map(csvEscape).join(','))
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export default function Reports() {
  const { engine, customerId } = useStore()
  const fees = engine.listFees(customerId)
  const distributions = engine.listDistributions(customerId)
  const billing = engine.billingEvents(customerId)
  const ov = engine.overview(customerId)
  const years = engine.annualSummaries(customerId)
  const statements = engine.listStatements(customerId)
  const activity = engine.activity(customerId)

  const billed = fees.filter((f) => f.status === 'billed')
  const skipped = fees.filter((f) => f.status === 'skipped-insufficient-funds')
  const totalFees = billed.reduce((s, f) => s + f.amountMinor, 0)
  const totalNet = distributions.reduce((s, d) => s + d.netMinor, 0)
  const totalMembership = billing.reduce((s, b) => s + b.amountMinor, 0)
  const reconciled = engine.ledger.totalNet() === 0

  const summaryCsv = () => {
    const headers = ['Year', 'Deposits', 'Withdrawals', 'Distributions gross', 'Distributions net', 'Management fees', 'Contributions', 'Membership', 'Retirement contributions']
    const rows = years.map((y) => [
      y.year,
      (y.depositsMinor / 100).toFixed(2),
      (y.withdrawalsMinor / 100).toFixed(2),
      (y.distributionsGrossMinor / 100).toFixed(2),
      (y.distributionsNetMinor / 100).toFixed(2),
      (y.feesMinor / 100).toFixed(2),
      (y.contributionsMinor / 100).toFixed(2),
      (y.membershipMinor / 100).toFixed(2),
      (y.retirementContributionsMinor / 100).toFixed(2),
    ])
    downloadCsv(`apex-annual-statements-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows)
  }

  const activityCsv = () => {
    const headers = ['Date', 'Description', 'Kind', 'Cash movement']
    const rows = activity.map((a) => [
      new Date(a.ts).toISOString(),
      a.description,
      a.kind,
      (a.cashDeltaMinor / 100).toFixed(2),
    ])
    downloadCsv(`apex-activity-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows)
  }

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

      <Card
        title="Annual statements"
        subtitle="Calendar-year totals across cash, managed, brokerage, retirement and FX"
        right={years.length > 0 && <Button variant="ghost" onClick={summaryCsv}>Export CSV</Button>}
      >
        {years.length === 0 && <p className="muted">No statement history yet. Complete deposits, distributions or fee cycles to build your annual summary.</p>}
        {years.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Year</th>
                <th className="right">Deposits</th>
                <th className="right">Withdrawals</th>
                <th className="right">Distributions (net)</th>
                <th className="right">Management fees</th>
                <th className="right">Contributions</th>
                <th className="right">Membership</th>
                <th className="right">Retirement</th>
              </tr>
            </thead>
            <tbody>
              {years.map((y: AnnualSummary) => (
                <tr key={y.year}>
                  <td><b>{y.year}</b></td>
                  <td className="right pos">{fmt(y.depositsMinor)}</td>
                  <td className="right neg">{fmt(y.withdrawalsMinor)}</td>
                  <td className="right pos">{fmt(y.distributionsNetMinor)}</td>
                  <td className="right neg">{fmt(y.feesMinor)}</td>
                  <td className="right">{fmt(y.contributionsMinor)}</td>
                  <td className="right">{fmt(y.membershipMinor)}</td>
                  <td className="right">{fmt(y.retirementContributionsMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="muted small">
          Prototype tax-document stand-in: gross distributions per year correspond to the amounts that would appear on a 1099-DIV in production. No tax withholding is simulated.
        </p>
      </Card>

      <Card
        title="Monthly statements"
        subtitle="One summary per simulated month — like Fidelity's monthly account statements"
      >
        {statements.length === 0 && <p className="muted">No monthly statements yet. Run a simulated month from the Distributions page.</p>}
        {statements.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Month</th>
                <th className="right">Cash sweep interest</th>
                <th className="right">Contributions</th>
                <th className="right">Distributions paid</th>
                <th className="right">Management fees</th>
                <th className="right">Membership</th>
                <th className="right">Brokerage settled</th>
                <th>Events</th>
              </tr>
            </thead>
            <tbody>
              {statements.map((s: MonthStatement, i: number) => {
                const events: string[] = []
                if (s.fxStopsClosed > 0) events.push(`${s.fxStopsClosed} FX stop${s.fxStopsClosed === 1 ? '' : 's'}`)
                if (s.fxStopOutsClosed > 0) events.push(`${s.fxStopOutsClosed} stop-out${s.fxStopOutsClosed === 1 ? '' : 's'}`)
                if (s.rolloversExpired > 0) events.push(`${s.rolloversExpired} rollover expiry`)
                if (s.pendingOrdersFilled > 0) events.push(`${s.pendingOrdersFilled} order${s.pendingOrdersFilled === 1 ? '' : 's'} filled`)
                if (s.alertsTriggered > 0) events.push(`${s.alertsTriggered} alert${s.alertsTriggered === 1 ? '' : 's'}`)
                if (s.feesSkipped > 0) events.push(`${s.feesSkipped} fee cycle skipped`)
                return (
                  <tr key={s.id}>
                    <td><b>Month {i + 1}</b><span className="muted small"> ({s.days} days)</span></td>
                    <td className="right pos">{fmt(s.sweepInterestMinor)}</td>
                    <td className="right">{fmt(s.contributionsMinor)}</td>
                    <td className="right pos">{fmt(s.distributionsPaidMinor)}</td>
                    <td className="right neg">{fmt(s.feesBilledMinor)}</td>
                    <td className="right">{fmt(s.membershipBilledMinor)}</td>
                    <td className="right">{fmt(s.brokerageSettledMinor)}</td>
                    <td className="muted small">{events.length > 0 ? events.join(' · ') : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        <p className="muted small">
          Statements are generated from the ledger at each month boundary and never restated —
          corrections appear as separate entries in later periods, as regulated statements do.
        </p>
      </Card>

      <Card
        title="Exports"
        subtitle="Download your records as CSV — produced locally from your account history"
      >
        <div className="btn-row">
          <Button variant="ghost" onClick={activityCsv} disabled={activity.length === 0}>Download activity CSV</Button>
          <Button variant="ghost" onClick={summaryCsv} disabled={years.length === 0}>Download annual statements CSV</Button>
        </div>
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
