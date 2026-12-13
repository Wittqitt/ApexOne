import React, { useState } from 'react'
import { useStore } from '../store.jsx'
import { Card, Button, Confirm, Disclaimer, Stat } from '../components/ui.jsx'
import { fmtUSD, cls } from '../utils.js'

export default function Retirement() {
  const { state, dispatch } = useStore()
  const [openKind, setOpenKind] = useState(null)
  const [rolloverOpen, setRolloverOpen] = useState(false)
  const [rolloverAmount, setRolloverAmount] = useState('25000')

  const total = state.retirement.reduce((s, a) => s + a.value, 0)
  const amt = Number(rolloverAmount) || 0

  const kinds = ['Roth IRA', 'Traditional IRA', 'SEP IRA', 'Inherited IRA', 'Custodial IRA']

  return (
    <div className="page">
      <div className="stat-grid">
        <Stat label="Retirement assets" value={fmtUSD(total)} />
        <Stat label="Accounts" value={String(state.retirement.length)} />
        <Stat label="Tax advantage" value="Tax-free / tax-deferred" />
      </div>

      <div className="grid-2">
        <Card title="Your retirement accounts">
          <table className="tbl">
            <thead>
              <tr>
                <th>Account</th>
                <th>Provider</th>
                <th className="right">Value</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {state.retirement.map((a) => (
                <tr key={a.id}>
                  <td>
                    <b>{a.kind}</b>
                  </td>
                  <td className="muted">{a.provider}</td>
                  <td className="right">{fmtUSD(a.value)}</td>
                  <td className="muted small">{a.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="quick-row">
            <Button onClick={() => setOpenKind('Roth IRA')}>Open Roth IRA</Button>
            <Button variant="ghost" onClick={() => setOpenKind('Traditional IRA')}>
              Open Traditional IRA
            </Button>
            <Button variant="ghost" onClick={() => setOpenKind('SEP IRA')}>
              Open SEP IRA
            </Button>
          </div>
          <p className="muted small">
            In production: IRA custodial agreement, beneficiary designation, and fiduciary
            rollover disclosure required.
          </p>
        </Card>

        <Card title="401(k) rollover" subtitle="Move a former employer plan into an Apex IRA">
          <ol className="steps">
            <li>Start the rollover with your prior plan administrator (check for any lock or fee).</li>
            <li>Choose account type: Traditional IRA (pre-tax) or Roth IRA (after-tax conversion).</li>
            <li>Funds arrive by check or ACAT transfer — typically 1–2 weeks.</li>
            <li>Invest across all Apex pillars once settled.</li>
          </ol>
          <label className="field">
            <span>Estimated rollover amount (USD)</span>
            <input type="number" min="0" value={rolloverAmount} onChange={(e) => setRolloverAmount(e.target.value)} />
          </label>
          <Button onClick={() => setRolloverOpen(true)}>Start rollover (simulated)</Button>
          <p className="muted small">Consult a tax advisor before converting pre-tax to Roth.</p>
        </Card>
      </div>

      <Confirm
        open={!!openKind}
        title={`Open ${openKind}`}
        confirmLabel="Open account"
        onCancel={() => setOpenKind(null)}
        onConfirm={() => {
          dispatch({ type: 'OPEN_RETIREMENT', kind: openKind })
          setOpenKind(null)
        }}
      >
        <p>
          Open a simulated <b>{openKind}</b>. In production this triggers KYC + custodial
          agreement e-sign.
        </p>
      </Confirm>

      <Confirm
        open={rolloverOpen}
        title="Confirm 401(k) rollover"
        confirmLabel="Confirm rollover"
        onCancel={() => setRolloverOpen(false)}
        onConfirm={() => {
          dispatch({ type: 'OPEN_RETIREMENT', kind: 'Rollover IRA', value: amt })
          setRolloverOpen(false)
        }}
      >
        <p>
          Simulated rollover of <b>{fmtUSD(amt)}</b> into a new <b>Rollover IRA</b>. No tax
          event for a like-for-like pre-tax rollover.
        </p>
      </Confirm>
      <Disclaimer />
    </div>
  )
}
