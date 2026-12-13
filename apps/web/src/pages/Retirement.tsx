import React, { useState } from 'react'
import type { PackageCode } from '@apex/types'
import { SECURITIES, packageById } from '@apex/config'
import { useStore } from '../store.js'
import { Card, Button, Stat, Field, ErrorText, Disclaimer, fmt, cls } from '../ui.js'

const TYPE_LABELS: Record<string, string> = {
  traditional: 'Traditional IRA',
  roth: 'Roth IRA',
  sep: 'SEP IRA',
  inherited: 'Inherited IRA',
}

export default function Retirement() {
  const { engine, customerId, bump } = useStore()
  const [error, setError] = useState('')
  const [newType, setNewType] = useState<'traditional' | 'roth' | 'sep' | 'inherited'>('roth')
  const [amount, setAmount] = useState('500')
  const [model, setModel] = useState<PackageCode>('balanced')
  const [beneficiaries, setBeneficiaries] = useState<Record<string, string>>({})
  const rmds = engine.retirementRmd(customerId)

  const accounts = engine.retirementAccounts(customerId)
  const contributions = engine.retirementContributions(customerId)
  const rollovers = engine.indirectRolloverOps(customerId)
  const totalRetirement = accounts.reduce((s, a) => s + engine.retirementValue(a.id, customerId).totalMinor, 0)
  const totalContributed = contributions.reduce((s, c) => s + c.amountMinor, 0)

  const act = (fn: () => void) => {
    try {
      setError('')
      fn()
      bump()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const toMinor = (s: string) => Math.round(parseFloat(s) * 100)

  return (
    <div className="page">
      <div className="stat-grid">
        <Stat label="Retirement value" value={fmt(totalRetirement)} sub={`${accounts.length} account${accounts.length === 1 ? '' : 's'}`} />
        <Stat label="Total contributed" value={fmt(totalContributed)} sub="lifetime, simulated" />
        <Stat
          label="Investment growth"
          value={fmt(Math.max(0, totalRetirement - totalContributed))}
          tone={totalRetirement >= totalContributed ? 'pos' : 'neg'}
          sub="value above contributions"
        />
        <Stat label="Available in Apex Cash" value={fmt(engine.balances(customerId).availableMinor)} sub="fundable now" />
      </div>

      <Card title="Open a retirement account" subtitle="Simulated account structures — real launch uses proper trustees and custodians">
        <div className="goal-form">
          <Field label="Account type">
            <select value={newType} onChange={(e) => setNewType(e.target.value as typeof newType)}>
              <option value="traditional">Traditional IRA</option>
              <option value="roth">Roth IRA</option>
              <option value="sep">SEP IRA</option>
              <option value="inherited">Inherited IRA</option>
            </select>
          </Field>
          <Button onClick={() => act(() => engine.openRetirementAccount(customerId, newType))}>
            Open account
          </Button>
        </div>
        <p className="muted small">
          One account per type. Annual contributions are capped at the IRS limit ($7,000 simulated)
          across all your IRAs; rollovers are exempt. Direct rollovers move funds immediately;
          indirect rollovers must be redeposited within 60 simulated days and are limited to one per
          12 months, per IRS rules.
        </p>
      </Card>
      <ErrorText>{error}</ErrorText>

      {rmds.some((r) => r.rmdRequiredMinor > 0) && (
        <Card title="Required minimum distributions" subtitle="Roth IRAs are exempt; RMDs begin at age 73 (simulated IRS Uniform Lifetime Table)">
          <table className="tbl">
            <thead>
              <tr>
                <th>Account</th>
                <th className="right">Value</th>
                <th className="right">RMD required</th>
                <th className="right">Taken</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rmds.filter((r) => r.rmdRequiredMinor > 0).map((r) => (
                <tr key={r.accountId}>
                  <td>{TYPE_LABELS[r.type] ?? r.accountId}</td>
                  <td className="right">{fmt(r.valueMinor)}</td>
                  <td className="right">{fmt(r.rmdRequiredMinor)}</td>
                  <td className="right">{fmt(r.rmdTakenMinor)}</td>
                  <td className="right">
                    <Button
                      variant="ghost"
                      disabled={r.rmdTakenMinor >= r.rmdRequiredMinor}
                      onClick={() => act(() => engine.takeRmd(customerId, r.accountId, r.rmdRequiredMinor - r.rmdTakenMinor))}
                    >
                      Distribute remaining RMD
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">RMDs are paid from retirement cash — sell retirement holdings first if needed.</p>
        </Card>
      )}

      {!rmds.some((r) => r.rmdRequiredMinor > 0) && rmds.some((r) => r.beneficiary == null) && (
        <p className="muted small">
          Naming a beneficiary on each IRA keeps retirement assets out of probate — manage it on each account card below.
        </p>
      )}

      {rollovers.length > 0 && (
        <Card title="Indirect rollovers" subtitle="60-day redeposit window — missed windows become taxable distributions">
          <table className="tbl">
            <thead>
              <tr>
                <th>Account</th>
                <th className="right">Amount</th>
                <th>Requested (day)</th>
                <th>Deadline (day)</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rollovers.map((r) => (
                <tr key={r.id}>
                  <td>{TYPE_LABELS[accounts.find((a) => a.id === r.accountId)?.type ?? ''] ?? r.accountId}</td>
                  <td className="right">{fmt(r.amountMinor)}</td>
                  <td className="muted">{r.requestedStep}</td>
                  <td className="muted">{r.deadlineStep}</td>
                  <td>
                    <span className={`chip ${r.status === 'completed' ? 'chip-paid' : r.status === 'expired' ? 'chip-fee' : 'chip-cash'}`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="right">
                    {r.status === 'pending' && (
                      <Button variant="ghost" onClick={() => act(() => engine.confirmIndirectRollover(r.id))}>
                        Redeposit now
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {accounts.length === 0 && (
        <Card title="No retirement accounts yet">
          <p className="muted">Open a Traditional, Roth or SEP IRA to begin simulated retirement saving.</p>
        </Card>
      )}

      {accounts.map((acct) => {
        const v = engine.retirementValue(acct.id, customerId)
        return (
          <Card
            key={acct.id}
            title={TYPE_LABELS[acct.type]}
            subtitle={`${acct.id} · opened ${new Date(acct.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`}
          >
            <div className="stat-grid">
              <Stat label="Cash" value={fmt(v.cashMinor)} sub="uninvested" />
              <Stat label="Invested" value={fmt(v.positionsValueMinor)} sub="market value" />
              <Stat label="Unrealized P/L" value={fmt(v.unrealizedMinor)} tone={v.unrealizedMinor >= 0 ? 'pos' : 'neg'} sub="vs cost" />
              <Stat label="Total" value={fmt(v.totalMinor)} sub="account value" />
            </div>
            <div className="goal-form" style={{ marginTop: 14 }}>
              <Field label="Amount ($)">
                <input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </Field>
              <Button onClick={() => act(() => engine.contributeRetirement(customerId, acct.id, toMinor(amount)))}>
                Contribute
              </Button>
              <Field label="Beneficiary">
                <input
                  placeholder={acct.beneficiary ?? "None named"}
                  value={beneficiaries[acct.id] ?? ''}
                  onChange={(e) => setBeneficiaries({ ...beneficiaries, [acct.id]: e.target.value })}
                />
              </Field>
              <Button
                variant="ghost"
                disabled={!beneficiaries[acct.id]?.trim() || beneficiaries[acct.id].trim() === acct.beneficiary}
                onClick={() => act(() => engine.setRetirementBeneficiary(customerId, acct.id, beneficiaries[acct.id].trim()))}
              >
                Save beneficiary
              </Button>
              <Button variant="ghost" onClick={() => act(() => engine.contributeRetirement(customerId, acct.id, toMinor(amount), 'rollover'))}>
                Record direct rollover
              </Button>
              <Button variant="ghost" onClick={() => act(() => engine.requestIndirectRollover(customerId, acct.id, toMinor(amount)))}>
                Request indirect rollover (60-day)
              </Button>
              <Field label="Invest model">
                <select value={model} onChange={(e) => setModel(e.target.value as PackageCode)}>
                  {engine.packages().map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </Field>
              <Button variant="gold" onClick={() => act(() => engine.investRetirement(customerId, acct.id, null, model))}>
                Invest all cash
              </Button>
            </div>
            {acct.lots.length > 0 && (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Holding</th>
                    <th className="right">Cost basis</th>
                    <th className="right">Market value</th>
                    <th className="right">Unrealized P/L</th>
                  </tr>
                </thead>
                <tbody>
                  {acct.lots.map((lot) => {
                    const value = Math.round((lot.unitsMicro * engine.priceCents(lot.securityId)) / 1_000_000)
                    return (
                      <tr key={lot.securityId}>
                        <td>{SECURITIES.find((s) => s.id === lot.securityId)?.name ?? lot.securityId}</td>
                        <td className="right">{fmt(lot.costMinor)}</td>
                        <td className="right">{fmt(value)}</td>
                        <td className={cls('right', value - lot.costMinor >= 0 ? 'pos' : 'neg')}>{fmt(value - lot.costMinor)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </Card>
        )
      })}

      <Card title="Contribution history" subtitle="Contributions and rollovers across all retirement accounts">
        {contributions.length === 0 && <p className="muted">No contributions yet.</p>}
        {contributions.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Date</th>
                <th>Account</th>
                <th>Source</th>
                <th className="right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {contributions.map((c) => (
                <tr key={c.id}>
                  <td className="muted">{new Date(c.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                  <td>{TYPE_LABELS[accounts.find((a) => a.id === c.accountId)?.type ?? ''] ?? c.accountId}</td>
                  <td>
                    <span className={`chip ${c.source === 'rollover' ? 'chip-reinvest' : 'chip-contribution'}`}>{c.source}</span>
                  </td>
                  <td className="right">{fmt(c.amountMinor)}</td>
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
