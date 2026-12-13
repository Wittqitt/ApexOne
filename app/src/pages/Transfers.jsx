import React, { useState } from 'react'
import { useStore } from '../store.jsx'
import { FUND } from '../data.js'
import { Card, Button, Confirm, Disclaimer, Stat } from '../components/ui.jsx'
import { fmtUSD } from '../utils.js'

export default function Transfers() {
  const { state, dispatch } = useStore()
  const [amount, setAmount] = useState('500')
  const [confirm, setConfirm] = useState(null) // null | 'deposit' | 'withdraw'
  const amt = Number(amount) || 0
  const fundValue = state.fund.shares * FUND.nav

  const tiles = [
    { id: 'deposit', label: 'Deposit from bank', desc: 'Link an external bank (ACH, simulated)' },
    { id: 'withdraw', label: 'Withdraw to bank', desc: `Available: ${fmtUSD(state.cash)}` },
  ]

  function submit() {
    if (confirm === 'deposit') dispatch({ type: 'DEPOSIT', amount: amt })
    if (confirm === 'withdraw') dispatch({ type: 'WITHDRAW', amount: amt })
    setConfirm(null)
  }

  return (
    <div className="page">
      <div className="stat-grid">
        <Stat label="Unified cash balance" value={fmtUSD(state.cash)} sub="sweeps across all pillars" />
        <Stat label="Endowment Fund" value={fmtUSD(fundValue)} />
        <Stat label="Brokerage & retirement" value={fmtUSD(state.retirement.reduce((s, a) => s + a.value, 0))} />
      </div>

      <div className="grid-2">
        <Card title="Move money">
          <label className="field">
            <span>Amount (USD)</span>
            <input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <div className="quick-row">
            {[500, 1000, 5000].map((q) => (
              <Button key={q} variant="ghost" onClick={() => setAmount(String(q))}>
                ${q.toLocaleString()}
              </Button>
            ))}
          </div>
          <div className="quick-row">
            {tiles.map((t) => (
              <Button key={t.id} onClick={() => setConfirm(t.id)}>
                {t.label}
              </Button>
            ))}
          </div>
          <p className="muted small">
            In production: bank linking via a payments aggregator (e.g., Plaid-style), ACH
            settlement T+1–T+3, and OFAC screening.
          </p>
        </Card>

        <Card title="How the pillars work together">
          <ul className="bullets">
            <li>
              <b>One cash balance</b> funds every pillar — endowment fund, brokerage, FX margin,
              and IRA contributions.
            </li>
            <li>
              <b>Patient money</b> goes to the endowment fund (5+ year horizon, private markets).
            </li>
            <li>
              <b>Flexible money</b> stays in brokerage (stocks/ETFs, sell any trading day).
            </li>
            <li>
              <b>Trading money</b> posts as FX margin; closing a position releases it back to
              cash plus/minus P/L.
            </li>
          </ul>
        </Card>
      </div>

      <Confirm
        open={!!confirm}
        title={confirm === 'deposit' ? 'Confirm deposit' : 'Confirm withdrawal'}
        confirmLabel={confirm === 'deposit' ? 'Deposit' : 'Withdraw'}
        onCancel={() => setConfirm(null)}
        onConfirm={submit}
      >
        <p>
          Simulated {confirm} of <b>{fmtUSD(amt)}</b> {confirm === 'deposit' ? 'from' : 'to'} your
          linked bank.
        </p>
      </Confirm>
      <Disclaimer />
    </div>
  )
}
