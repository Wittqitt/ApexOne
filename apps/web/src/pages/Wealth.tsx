import React, { useState } from 'react'
import type { ContributionFrequency, DistributionMethod } from '@apex/types'
import { useStore } from '../store.js'
import { Card, Button, Stat, Field, ErrorText, Disclaimer, fmt, cls } from '../ui.js'

export default function Wealth() {
  const { engine, customerId, bump } = useStore()
  const [error, setError] = useState('')
  const profile = engine.getProfile(customerId)
  const goals = engine.goals(customerId)
  const plans = engine.contributionPlans(customerId)
  const events = engine.contributionEvents(customerId)
  const insights = engine.insights(customerId)

  const [goalName, setGoalName] = useState('')
  const [goalTarget, setGoalTarget] = useState('')
  const [goalMonths, setGoalMonths] = useState('36')
  const [planAmount, setPlanAmount] = useState('300')
  const [planFreq, setPlanFreq] = useState<ContributionFrequency>('monthly')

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
        <Stat label="Monthly income" value={fmt(profile.monthlyIncomeMinor)} sub="financial profile" />
        <Stat label="Monthly expenses" value={fmt(profile.monthlyExpensesMinor)} sub="financial profile" />
        <Stat label="Contribution plans" value={String(plans.length)} sub="active schedules" />
        <Stat
          label="Goals on track"
          value={`${goals.filter((g) => g.requiredMonthlyMinor === 0).length} / ${goals.length}`}
          sub="wealth goals"
        />
      </div>

      <div className="grid-2">
        <Card title="Financial profile" subtitle="Helps frame suitability — full advisory checks arrive with the real advisory entity">
          <div className="form-grid">
            <Field label="Monthly income ($)">
              <input
                type="number"
                min="0"
                value={profile.monthlyIncomeMinor / 100}
                onChange={(e) => act(() => engine.updateProfile(customerId, { monthlyIncomeMinor: toMinor(e.target.value) || 0 }))}
              />
            </Field>
            <Field label="Monthly expenses ($)">
              <input
                type="number"
                min="0"
                value={profile.monthlyExpensesMinor / 100}
                onChange={(e) => act(() => engine.updateProfile(customerId, { monthlyExpensesMinor: toMinor(e.target.value) || 0 }))}
              />
            </Field>
            <Field label="Risk tolerance">
              <select value={profile.riskTolerance} onChange={(e) => act(() => engine.updateProfile(customerId, { riskTolerance: e.target.value }))}>
                {['Conservative', 'Moderate', 'Growth', 'Advanced'].map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </Field>
            <Field label="Time horizon">
              <select value={profile.horizon} onChange={(e) => act(() => engine.updateProfile(customerId, { horizon: e.target.value }))}>
                {['3–5 years', '5–7 years', '7–10 years', '10+ years'].map((h) => (
                  <option key={h} value={h}>{h}</option>
                ))}
              </select>
            </Field>
            <Field label="Distribution preference">
              <select
                value={profile.distributionPreference}
                onChange={(e) => act(() => engine.updateProfile(customerId, { distributionPreference: e.target.value as DistributionMethod }))}
              >
                <option value="cash">Receive cash in Apex Cash</option>
                <option value="reinvest">Automatically reinvest</option>
              </select>
            </Field>
          </div>
        </Card>

        <Card title="Financial intelligence" subtitle="Explains your position — it never executes trades or changes mandates">
          {insights.length === 0 && <p className="muted">Insights appear as you invest.</p>}
          <ul className="insight-list">
            {insights.map((i) => (
              <li key={i.title} className={cls('insight', `insight-${i.tone}`)}>
                <b>{i.title}</b>
                <span>{i.detail}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Wealth goals" subtitle="Progress against managed portfolios and fund investments">
        <div className="goal-form">
          <Field label="Goal name">
            <input value={goalName} placeholder="Build a $50,000 portfolio" onChange={(e) => setGoalName(e.target.value)} />
          </Field>
          <Field label="Target ($)">
            <input type="number" min="1" value={goalTarget} placeholder="50000" onChange={(e) => setGoalTarget(e.target.value)} />
          </Field>
          <Field label="Months">
            <input type="number" min="1" value={goalMonths} onChange={(e) => setGoalMonths(e.target.value)} />
          </Field>
          <Button
            onClick={() =>
              act(() => {
                const target = toMinor(goalTarget)
                if (!goalName || !target || target <= 0) throw new Error('Enter a goal name and a positive target amount')
                engine.createGoal(customerId, goalName, target, parseInt(goalMonths, 10) || 36)
                setGoalName('')
                setGoalTarget('')
              })
            }
          >
            Add goal
          </Button>
        </div>
        <ErrorText>{error}</ErrorText>
        {goals.length === 0 && <p className="muted">No goals yet — create one to track progress and required monthly contributions.</p>}
        {goals.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Goal</th>
                <th className="right">Target</th>
                <th className="right">Current</th>
                <th>Progress</th>
                <th className="right">Needed / month</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {goals.map((g) => (
                <tr key={g.id}>
                  <td>
                    <b>{g.name}</b>
                    <span className="muted small block">{g.targetMonths} month horizon</span>
                  </td>
                  <td className="right">{fmt(g.targetMinor)}</td>
                  <td className="right">{fmt(g.currentMinor)}</td>
                  <td style={{ minWidth: 140 }}>
                    <div className="progress">
                      <div className={cls('progress-bar', g.progressPct >= 100 && 'done')} style={{ width: `${g.progressPct}%` }} />
                    </div>
                    <span className="muted small">{g.progressPct}%</span>
                  </td>
                  <td className="right">{g.requiredMonthlyMinor > 0 ? fmt(g.requiredMonthlyMinor) : 'On track'}</td>
                  <td className="right">
                    <Button variant="ghost" onClick={() => act(() => engine.deleteGoal(customerId, g.id))}>
                      Remove
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Recurring contributions" subtitle="Automatic deposits into Apex Cash — separate from investment returns">
        <div className="goal-form">
          <Field label="Amount ($)">
            <input type="number" min="1" value={planAmount} onChange={(e) => setPlanAmount(e.target.value)} />
          </Field>
          <Field label="Frequency">
            <select value={planFreq} onChange={(e) => setPlanFreq(e.target.value as ContributionFrequency)}>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
            </select>
          </Field>
          <Button
            onClick={() =>
              act(() => {
                const amount = toMinor(planAmount)
                if (!amount || amount <= 0) throw new Error('Enter a positive contribution amount')
                engine.createContributionPlan(customerId, amount, planFreq)
              })
            }
          >
            Create plan
          </Button>
        </div>
        {plans.length === 0 && <p className="muted">No active contribution plans.</p>}
        {plans.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Plan</th>
                <th className="right">Amount</th>
                <th>Frequency</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id}>
                  <td className="muted">{p.id}</td>
                  <td className="right">{fmt(p.amountMinor)}</td>
                  <td>{p.frequency}</td>
                  <td>
                    <span className={`chip ${p.status === 'active' ? 'chip-paid' : 'chip-other'}`}>{p.status}</span>
                  </td>
                  <td className="right">
                    <div className="btn-row">
                      {p.status === 'active' && (
                        <Button variant="ghost" onClick={() => act(() => engine.pauseContributionPlan(customerId, p.id))}>
                          Pause
                        </Button>
                      )}
                      {p.status === 'paused' && (
                        <Button variant="ghost" onClick={() => act(() => engine.resumeContributionPlan(customerId, p.id))}>
                          Resume
                        </Button>
                      )}
                      <Button variant="ghost" onClick={() => act(() => engine.cancelContributionPlan(customerId, p.id))}>
                        Cancel
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {events.length > 0 && (
          <p className="muted small">
            {events.length} contribution{events.length === 1 ? '' : 's'} processed so far, totalling{' '}
            {fmt(events.reduce((s, e) => s + e.amountMinor, 0))}.
          </p>
        )}
      </Card>
      <Disclaimer />
    </div>
  )
}
