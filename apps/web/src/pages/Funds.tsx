import React, { useState } from 'react'
import { FUNDS, fundById } from '@apex/config'
import { useStore } from '../store.js'
import { Card, Button, Stat, Field, ErrorText, Disclaimer, fmt, cls } from '../ui.js'

export default function Funds() {
  const { engine, customerId, bump } = useStore()
  const fund = fundById('aef')
  const position = engine.fundPosition(customerId, fund.id)
  const value = engine.fundValue(customerId, fund.id)
  const available = engine.balances(customerId).availableMinor
  const liquidity = engine.fundLiquidity()

  const [subAmount, setSubAmount] = useState('1000')
  const [redAmount, setRedAmount] = useState('500')
  const [error, setError] = useState<string | undefined>()

  const subMinor = Math.round(Number(subAmount) * 100)
  const redMinor = Math.round(Number(redAmount) * 100)

  function subscribe() {
    setError(undefined)
    try {
      engine.subscribeToFund(customerId, subMinor)
      bump()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  function redeem() {
    setError(undefined)
    try {
      engine.redeemFromFund(customerId, redMinor)
      bump()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="page">
      <div className="stat-grid">
        <Stat label="Your AEF position" value={fmt(value)} sub={position ? `${(position.unitsMicro / 1e6).toFixed(4)} units` : 'no investment yet'} />
        <Stat label="Fund NAV" value={`$${fund.nav.toFixed(2)}`} sub={`valued ${fund.valuationFrequency}`} />
        <Stat label="Available cash" value={fmt(available)} />
      </div>

      <Card
        title="Liquidity window"
        subtitle="AEF repurchases run like an interval fund — periodic windows with a capacity cap"
      >
        <div className="stat-grid">
          <Stat
            label="Window status"
            value={liquidity.windowOpen ? 'OPEN' : 'CLOSED'}
            tone={liquidity.windowOpen ? 'pos' : undefined}
            sub={liquidity.windowOpen ? `closes in ${liquidity.closesInSteps} day${liquidity.closesInSteps === 1 ? '' : 's'}` : `reopens in ${liquidity.nextWindowInSteps} day${liquidity.nextWindowInSteps === 1 ? '' : 's'}`}
          />
          <Stat
            label="Repurchase capacity"
            value={liquidity.capacityMinor == null ? 'No cap' : fmt(liquidity.capacityMinor)}
            sub={`cap ${liquidity.capPct}% of fund · redeemed this window ${fmt(liquidity.redeemedThisWindowMinor)}`}
          />
          <Stat label="Fund units outstanding" value={(liquidity.outstandingUnitsMicro / 1e6).toFixed(2)} sub="all investors, simulated" />
        </div>
        <p className="muted small">
          Subscriptions are accepted any day. Redemptions are only processed while a repurchase
          window is open, and total redemptions per window are capped at {liquidity.capPct}% of the
          fund's outstanding value — the same mechanics Ivy Invest and other interval funds use
          for quarterly repurchase offers. When capacity is exhausted, requests fail until the
          next window.
        </p>
      </Card>

      <div className="grid-2">
        <Card title={fund.name} subtitle={`Optional pooled product · inception ${fund.inception}`}>
          <p className="muted">{fund.strategy}</p>
          <p className="muted small">
            AEF is optional: your managed portfolios hold direct securities in your own
            account, while an AEF investment represents units of a pooled fund that owns its
            own underlying investments.
          </p>
          <p className="muted small">
            Minimum subscription: <b>{fmt(fund.minimumMinor)}</b>. Quarterly distributions and
            additional specialized funds arrive in Milestone 2 (V2 of the roadmap).
          </p>
        </Card>

        <Card title="Subscribe / redeem">
          <Field label="Subscription amount (USD)">
            <input type="number" min="0" value={subAmount} onChange={(e) => setSubAmount(e.target.value)} />
          </Field>
          <Button onClick={subscribe} disabled={subMinor <= 0}>
            Subscribe {fmt(subMinor)}
          </Button>
          <hr className="rule" />
          <Field label="Redemption amount (USD)">
            <input type="number" min="0" value={redAmount} onChange={(e) => setRedAmount(e.target.value)} />
          </Field>
          <Button variant="ghost" onClick={redeem} disabled={redMinor <= 0 || !position || !liquidity.windowOpen}>
            Redeem {fmt(redMinor)}
          </Button>
          {!liquidity.windowOpen && (
            <p className="muted small">
              The repurchase window is closed — redemptions open in {liquidity.nextWindowInSteps}{' '}
              day{liquidity.nextWindowInSteps === 1 ? '' : 's'}.
            </p>
          )}
          <ErrorText>{error}</ErrorText>
          {position && position.unitsMicro > 0 && (
            <p className="muted small">
              Position: {(position.unitsMicro / 1e6).toFixed(4)} units · cost {fmt(position.costMinor)}{' '}
              · value {fmt(value)} ·{' '}
              <span className={cls(value - position.costMinor >= 0 ? 'pos' : 'neg')}>
                {fmt(value - position.costMinor)}
              </span>
            </p>
          )}
        </Card>
      </div>
      <Disclaimer />
    </div>
  )
}

export { FUNDS }
