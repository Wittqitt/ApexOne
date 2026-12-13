import React, { useState } from 'react'
import { packageById } from '@apex/config'
import { useStore } from '../store.js'
import { Card, Button, Stat, ErrorText, Disclaimer, fmt, cls } from '../ui.js'

export default function Distributions() {
  const { engine, customerId, bump } = useStore()
  const [error, setError] = useState('')
  const ov = engine.overview(customerId)
  const records = engine.listDistributions(customerId)
  const accounts = ov.managed

  const act = (fn: () => void) => {
    try {
      setError('')
      fn()
      bump()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const totalPaid = records.reduce((s, d) => s + d.netMinor, 0)

  return (
    <div className="page">
      <div className="stat-grid">
        <Stat label="Accrued income" value={fmt(ov.incomeAccruedMinor)} sub="awaiting declaration" />
        <Stat label="Declared, awaiting payment" value={fmt(ov.distributionsPendingMinor)} sub="payable after the payable date" />
        <Stat label="Distributions paid" value={fmt(totalPaid)} sub={`${records.length} declaration${records.length === 1 ? '' : 's'}`} />
        <Stat
          label="Latest declaration"
          value={records.length ? fmt(records[0].netMinor) : '—'}
          sub={records.length ? `via ${records[0].method}` : 'no distributions yet'}
        />
      </div>

      <Card
        title="Distribution engine"
        subtitle="Run a simulated month to accrue income from portfolio yields, then declare distributions"
        right={
          <div className="btn-row">
            <Button variant="ghost" onClick={() => act(() => engine.runMonth(customerId))}>
              Run simulated month
            </Button>
            <Button onClick={() => act(() => engine.declareDistributions(customerId))}>
              Declare distributions
            </Button>
            <Button
              variant="gold"
              onClick={() =>
                act(() => {
                  engine.advanceMarket(3)
                  engine.settleDistributions(customerId)
                })
              }
            >
              Advance 3 days & settle payable
            </Button>
          </div>
        }
      >
        {accounts.length === 0 && (
          <p className="muted">No managed portfolios yet — allocate capital to a package to start earning income.</p>
        )}
        {accounts.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Package</th>
                <th className="right">Accrued income</th>
                <th>Preference</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {accounts.map((m) => {
                const pkg = packageById(m.packageId)
                return (
                  <tr key={m.managedAccountId}>
                    <td>
                      <b>{pkg.name}</b>
                      <span className="muted small block">{m.managedAccountId}</span>
                    </td>
                    <td className={cls('right', m.incomeAccruedMinor > 0 && 'pos')}>{fmt(m.incomeAccruedMinor)}</td>
                    <td>
                      <span className={`chip ${m.distributionPreference === 'cash' ? 'chip-cash' : 'chip-reinvest'}`}>
                        {m.distributionPreference === 'cash' ? 'Cash payout' : 'Reinvest'}
                      </span>
                    </td>
                    <td className="right">
                      <div className="btn-row">
                        <Button
                          variant="ghost"
                          disabled={m.distributionPreference === 'cash'}
                          onClick={() => act(() => engine.setDistributionPreference(customerId, m.managedAccountId, 'cash'))}
                        >
                          Pay to cash
                        </Button>
                        <Button
                          variant="ghost"
                          disabled={m.distributionPreference === 'reinvest'}
                          onClick={() => act(() => engine.setDistributionPreference(customerId, m.managedAccountId, 'reinvest'))}
                        >
                          Reinvest
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        <ErrorText>{error}</ErrorText>
      </Card>

      <Card
        title="Distribution history"
        subtitle="Declaration → record → ex-dividend → payable dates, gross, deductions and net per declaration"
      >
        {records.length === 0 && <p className="muted">No distributions declared yet.</p>}
        {records.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Declared</th>
                <th>Dates (sim days)</th>
                <th>Package</th>
                <th className="right">Gross</th>
                <th className="right">Deductions</th>
                <th className="right">Net</th>
                <th>Treatment</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {records.map((d) => (
                <tr key={d.id}>
                  <td className="muted">
                    {new Date(d.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </td>
                  <td className="muted small">
                    record {d.recordStep} · ex-div {d.exDividendStep} · payable {d.payableStep}
                  </td>
                  <td>{packageById(d.packageId).name}</td>
                  <td className="right">{fmt(d.grossMinor)}</td>
                  <td className="right muted">{fmt(d.feeMinor + d.withheldMinor)}</td>
                  <td className="right pos">{fmt(d.netMinor)}</td>
                  <td>
                    <span className={`chip ${d.method === 'cash' ? 'chip-cash' : 'chip-reinvest'}`}>
                      {d.method === 'cash' ? 'Cash payout' : 'Reinvested'}
                    </span>
                  </td>
                  <td>
                    <span className={`chip ${d.status === 'paid' ? 'chip-paid' : 'chip-cash'}`}>{d.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="muted small">
          Distributions follow the mutual-fund date chain: declared, then record date, then the
          ex-dividend date (when the portfolio value drops by the distribution), then the payable date
          when cash lands or reinvestment executes. They depend on income actually generated by the
          underlying investments, are not a guaranteed quarterly return, and may include a return of
          capital.
        </p>
      </Card>
      <Disclaimer />
    </div>
  )
}
