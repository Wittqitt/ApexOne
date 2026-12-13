import React, { useState } from 'react'
import { ASSET_COLORS, PACKAGES, packageById, securityById } from '@apex/config'
import { fmtMinor } from '@apex/financial-core'
import type { PackageCode } from '@apex/types'
import { useStore } from '../store.js'
import { Card, Button, Stat, Field, ErrorText, Modal, Disclaimer, fmt, cls } from '../ui.js'
import { Donut, LineChart } from '../charts.js'

export default function Portfolios() {
  const { engine, customerId } = useStore()
  const [selected, setSelected] = useState<string | null>(null)
  const detail = selected ? engine.managedAccounts(customerId).find((a) => a.id === selected) : null

  return (
    <div className="page">
      {detail ? (
        <PortfolioDetail managedAccountId={detail.id} onBack={() => setSelected(null)} />
      ) : (
        <PortfolioCatalog onOpen={setSelected} />
      )}
      <Disclaimer />
    </div>
  )
}

function PortfolioCatalog({ onOpen }: { onOpen: (id: string) => void }) {
  const { engine, customerId, bump } = useStore()
  const accounts = engine.managedAccounts(customerId)
  const [target, setTarget] = useState<PackageCode | null>(null)
  const [amount, setAmount] = useState('1000')
  const [error, setError] = useState<string | undefined>()

  const b = engine.balances(customerId)
  const amountMinor = Math.round(Number(amount) * 100)
  const pkg = target ? engine.package(target) : null

  function confirm() {
    if (!target) return
    setError(undefined)
    try {
      engine.allocateToPackage(customerId, target, amountMinor)
      setTarget(null)
      bump()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <>
      <div className="stat-grid">
        <Stat label="Available cash" value={fmt(b.availableMinor)} sub="ready to allocate" />
        <Stat label="Portfolios" value={String(accounts.length)} sub="one per package" />
      </div>

      <Card
        title="Apex Managed packages"
        subtitle="Choose one or more professionally managed strategies — you decide how much goes where"
      >
        <div className="pkg-grid">
          {PACKAGES.map((p) => {
            const owned = accounts.find((a) => a.packageId === p.id)
            const ownedValue = owned ? engine.portfolioValue(owned.id, customerId).totalMinor : 0
            return (
              <div className="pkg-card" key={p.id}>
                <header>
                  <span className="pkg-code">{p.code}</span>
                  <div>
                    <b>{p.name}</b>
                    <span className="muted small">
                      {p.riskLevel} · {p.horizon}
                    </span>
                  </div>
                </header>
                <p className="muted small">{p.description}</p>
                <div className="pkg-facts">
                  <span>
                    Minimum <b>{fmtMinor(p.minimumMinor)}</b>
                  </span>
                  <span>
                    Fee{' '}
                    <b>{p.feeBpsAnnual != null ? `${(p.feeBpsAnnual / 100).toFixed(2)}% / yr` : p.feeNote}</b>
                  </span>
                </div>
                <Donut
                  size={120}
                  thickness={16}
                  items={p.targetAlloc.map((t) => ({
                    name: securityById(t.securityId).name,
                    value: t.weightPct,
                    color: ASSET_COLORS[securityById(t.securityId).assetClass],
                  }))}
                />
                {owned && (
                  <p className="small">
                    Your allocation: <b>{fmt(ownedValue)}</b>
                  </p>
                )}
                <Button
                  variant="gold"
                  onClick={() => {
                    setError(undefined)
                    setAmount(String(Math.max(1, Math.round(p.minimumMinor / 100))))
                    setTarget(p.id)
                  }}
                >
                  {owned ? 'Add capital' : `Allocate from ${fmtMinor(p.minimumMinor)}`}
                </Button>
              </div>
            )
          })}
        </div>
      </Card>

      <Card title="Your portfolios" subtitle="Each allocation is an individual managed account">
        {accounts.length === 0 && <p className="muted">No allocations yet.</p>}
        {accounts.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Package</th>
                <th className="right">Value</th>
                <th className="right">Unrealized P/L</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => {
                const v = engine.portfolioValue(a.id, customerId)
                return (
                  <tr key={a.id}>
                    <td>
                      <b>{packageById(a.packageId).name}</b>
                    </td>
                    <td className="right">{fmt(v.totalMinor)}</td>
                    <td className={cls('right', v.unrealizedMinor >= 0 ? 'pos' : 'neg')}>
                      {fmt(v.unrealizedMinor)}
                    </td>
                    <td className="right">
                      <Button variant="ghost" onClick={() => onOpen(a.id)}>
                        View portfolio
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>

      <Modal
        open={!!target}
        title={pkg ? `Allocate to ${pkg.name}` : ''}
        confirmLabel="Confirm allocation"
        onCancel={() => setTarget(null)}
        onConfirm={confirm}
      >
        <p>
          Minimum for this package: <b>{pkg ? fmtMinor(pkg.minimumMinor) : ''}</b>. Available
          cash: <b>{fmt(b.availableMinor)}</b>.
        </p>
        <Field label="Amount (USD)">
          <input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <ErrorText>{error}</ErrorText>
      </Modal>
    </>
  )
}

function PortfolioDetail({
  managedAccountId,
  onBack,
}: {
  managedAccountId: string
  onBack: () => void
}) {
  const { engine, customerId, bump } = useStore()
  const acct = engine.managedAccount(managedAccountId, customerId)
  const pkg = packageById(acct.packageId)
  const v = engine.portfolioValue(managedAccountId, customerId)
  const history = engine.performance(managedAccountId, customerId)

  const [redeemAmount, setRedeemAmount] = useState('')
  const [error, setError] = useState<string | undefined>()
  const redeemMinor = Math.round(Number(redeemAmount) * 100)

  function redeem() {
    setError(undefined)
    try {
      engine.redeemFromManaged(customerId, managedAccountId, redeemMinor)
      setRedeemAmount('')
      bump()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const rows = acct.lots.map((lot) => {
    const def = securityById(lot.securityId)
    const value = scaledValueClient(lot.unitsMicro, engine.priceCents(lot.securityId))
    return { lot, def, value }
  })
  const donutItems = [
    ...rows.map((r) => ({
      name: r.def.name,
      value: r.value,
      color: ASSET_COLORS[r.def.assetClass],
    })),
    ...(v.cashMinor > 0
      ? [{ name: 'Portfolio cash', value: v.cashMinor, color: '#8B95A5' }]
      : []),
  ]

  return (
    <>
      <div className="detail-head">
        <Button variant="ghost" onClick={onBack}>
          ← All portfolios
        </Button>
        <h2>{pkg.name}</h2>
        <span className="muted">
          {pkg.riskLevel} · {pkg.horizon} · fee {pkg.feeBpsAnnual != null ? `${(pkg.feeBpsAnnual / 100).toFixed(2)}% / yr` : 'custom'}
        </span>
      </div>

      <div className="stat-grid">
        <Stat label="Portfolio value" value={fmt(v.totalMinor)} />
        <Stat label="Cost basis" value={fmt(v.costMinor)} />
        <Stat
          label="Unrealized P/L"
          value={fmt(v.unrealizedMinor)}
          tone={v.unrealizedMinor >= 0 ? 'pos' : 'neg'}
        />
        <Stat
          label="Instantly liquid"
          value={fmt(v.liquidValueMinor)}
          sub="cash + daily-valued holdings"
        />
      </div>

      <div className="grid-2">
        <Card
          title="Holdings"
          subtitle="Daily-valued holdings are instantly redeemable; private sleeves are valued quarterly"
          right={
            <Button variant="ghost" onClick={() => { engine.market.advance(); bump() }}>
              Simulate market tick
            </Button>
          }
        >
          <table className="tbl">
            <thead>
              <tr>
                <th>Security</th>
                <th>Asset class</th>
                <th className="right">Units</th>
                <th className="right">Price</th>
                <th className="right">Value</th>
                <th className="right">Weight</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.lot.securityId}>
                  <td>
                    <b>{r.def.name}</b>
                    {!r.def.liquid && <span className="chip chip-private">private</span>}
                  </td>
                  <td className="muted">{r.def.assetClass.replace('_', ' ')}</td>
                  <td className="right">{(r.lot.unitsMicro / 1e6).toFixed(4)}</td>
                  <td className="right">{fmtMinor(engine.priceCents(r.lot.securityId))}</td>
                  <td className="right">{fmt(r.value)}</td>
                  <td className="right muted">
                    {v.totalMinor ? ((r.value / v.totalMinor) * 100).toFixed(1) : '0.0'}%
                  </td>
                </tr>
              ))}
              {v.cashMinor > 0 && (
                <tr>
                  <td>
                    <b>Portfolio cash</b>
                  </td>
                  <td className="muted">cash</td>
                  <td className="right">—</td>
                  <td className="right">$100.00</td>
                  <td className="right">{fmt(v.cashMinor)}</td>
                  <td className="right muted">
                    {((v.cashMinor / v.totalMinor) * 100).toFixed(1)}%
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>

        <div className="stack">
          <Card title="Performance" subtitle="Simulated 24-month history">
            <LineChart points={history} />
          </Card>
          <Card title="Allocation">
            <Donut items={donutItems} size={140} thickness={20} />
          </Card>
        </div>
      </div>

      <Card
        title="Withdraw from portfolio"
        subtitle="Request a redemption — proceeds settle into Apex Cash"
      >
        <div className="row-form">
          <Field label="Amount (USD)">
            <input
              type="number"
              min="0"
              value={redeemAmount}
              onChange={(e) => setRedeemAmount(e.target.value)}
            />
          </Field>
          <Button onClick={redeem} disabled={redeemMinor <= 0}>
            Request redemption
          </Button>
        </div>
        <ErrorText>{error}</ErrorText>
        <p className="muted small">
          Up to <b>{fmt(v.liquidValueMinor)}</b> can be redeemed instantly. Holdings marked
          “private” have longer redemption periods in a real fund structure.
        </p>
      </Card>
    </>
  )
}

function scaledValueClient(unitsMicro: number, priceCents: number): number {
  return Math.round((unitsMicro * priceCents) / 1e6)
}

export { fmtMinor }
