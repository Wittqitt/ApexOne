import React, { useState } from 'react'
import { fmtMinor } from '@apex/financial-core'
import { useStore } from '../store.js'
import { Card, Button, Stat, Field, ErrorText, Chip, Disclaimer, fmt, cls } from '../ui.js'
import type { Op } from '@apex/financial-core'

export default function Cash({ go }: { go: (r: string) => void }) {
  const { engine, customerId, bump } = useStore()
  const b = engine.balances(customerId)
  const ops = engine.customerOps(customerId).filter((o) => o.kind === 'deposit' || o.kind === 'withdrawal')

  const [depAmount, setDepAmount] = useState('10000')
  const [depMethod, setDepMethod] = useState('ach')
  const [depError, setDepError] = useState<string | undefined>()
  const [wdrAmount, setWdrAmount] = useState('1000')
  const [wdrDestination, setWdrDestination] = useState('Bank ••1234')
  const [wdrError, setWdrError] = useState<string | undefined>()

  const depMinor = Math.round(Number(depAmount) * 100)
  const wdrMinor = Math.round(Number(wdrAmount) * 100)

  function submitDeposit() {
    setDepError(undefined)
    try {
      engine.deposit(customerId, depMinor, { method: depMethod })
      bump()
    } catch (e) {
      setDepError(e instanceof Error ? e.message : String(e))
    }
  }

  function submitWithdrawal() {
    setWdrError(undefined)
    try {
      engine.requestWithdrawal(customerId, wdrMinor, { destination: wdrDestination })
      bump()
    } catch (e) {
      setWdrError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="page">
      <div className="stat-grid">
        <Stat label="Available cash" value={fmt(b.availableMinor)} sub="tradeable now" />
        <Stat label="Withdrawable now" value={fmt(b.withdrawableMinor)} sub="net of collection holds" />
        <Stat label="Under collection hold" value={fmt(b.availableMinor - b.withdrawableMinor)} sub="recent ACH pull / check deposits" />
        <Stat label="Pending deposits" value={fmt(b.pendingInMinor)} sub="awaiting settlement" />
        <Stat label="Reserved" value={fmt(b.reservedMinor)} sub="committed to withdrawals" />
      </div>

      <Card title="Cash sweep" subtitle="Uninvested Apex Cash earns 2.00% APY (simulated)">
        <p className="muted small">
          Your available cash sweeps into an interest-bearing program and is credited with interest
          once per simulated month at a 2.00% APY. Interest posts to your Apex Cash as a ledger
          entry and appears in your monthly statement — this mirrors broker sweep programs at
          Fidelity and other major brokerages.
        </p>
      </Card>

      <div className="grid-2">
        <Card title="Deposit" subtitle="Requests are reviewed and settled by the Apex operations team">
          <Field label="Amount (USD)">
            <input
              type="number"
              min="0"
              value={depAmount}
              onChange={(e) => setDepAmount(e.target.value)}
            />
          </Field>
          <Field label="Funding method">
            <select value={depMethod} onChange={(e) => setDepMethod(e.target.value)}>
              <option value="ach-push">ACH push from bank — no hold</option>
              <option value="ach-pull">ACH pull — 3-day collection hold</option>
              <option value="wire">Wire — no hold</option>
              <option value="check">Check — 4-day collection hold</option>
            </select>
          </Field>
          <ErrorText>{depError}</ErrorText>
          <Button onClick={submitDeposit} disabled={depMinor <= 0}>
            Deposit {fmt(depMinor)}
          </Button>
          <p className="muted small">
            Deposits stay pending until the Apex operations team confirms settlement — they are
            not available cash until then. Pull-style deposits (ACH pull, checks) become tradeable
            on settlement but not withdrawable until the collection hold expires, like Fidelity's
            trade-vs-withdraw availability split.
          </p>
        </Card>

        <Card title="Withdraw" subtitle="Requests are reviewed by the Apex operations team — available cash only">
          <Field label="Amount (USD)">
            <input
              type="number"
              min="0"
              value={wdrAmount}
              onChange={(e) => setWdrAmount(e.target.value)}
            />
          </Field>
          <Field label="Destination">
            <select value={wdrDestination} onChange={(e) => setWdrDestination(e.target.value)}>
              <option>Bank ••1234</option>
              <option>Bank ••9876</option>
            </select>
          </Field>
          <ErrorText>{wdrError}</ErrorText>
          <Button onClick={submitWithdrawal} disabled={wdrMinor <= 0}>
            Withdraw {fmt(wdrMinor)}
          </Button>
          <p className="muted small">
            Approved withdrawals leave your account on completion (about 2 days). To withdraw
            invested money, request a redemption from the portfolio first (Managed Portfolios →
            Withdraw).
          </p>
        </Card>
      </div>

      <Card
        title="Cash operations"
        subtitle="Deposit and withdrawal requests are reviewed and settled by Apex — you'll see status changes here"
        right={<Button variant="ghost" onClick={() => go('portfolios')}>Allocate cash to packages</Button>}
      >
        {ops.length === 0 && <p className="muted">No deposits or withdrawals yet.</p>}
        {ops.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Type</th>
                <th>Detail</th>
                <th className="right">Amount</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {ops.map((op: Op) => (
                <tr key={op.id}>
                  <td>
                    <Chip kind={op.kind} />
                  </td>
                  <td>
                    {op.kind === 'deposit'
                      ? `via ${(op as { method: string }).method.toUpperCase()}${
                          (op as { holdDays?: number }).holdDays
                            ? ` · ${(op as { holdDays: number }).holdDays}-day hold`
                            : ''
                        }`
                      : `to ${(op as { destination: string }).destination} · arrives in ~2 days`}
                  </td>
                  <td className="right">{fmt(op.amountMinor)}</td>
                  <td>
                    <span
                      className={cls(
                        'status',
                        op.status === 'completed' && 'status-ok',
                        op.status === 'failed' && 'status-fail',
                      )}
                    >
                      {op.status}
                    </span>
                  </td>
                  <td className="right muted small">
                    {(op.status === 'pending' || op.status === 'processing') && 'In review — Apex operations'}
                  </td>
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

export { fmtMinor }
