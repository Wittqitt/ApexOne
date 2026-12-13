import { describe, expect, it } from 'vitest'
import { ApexEngine, ApexError, createDemoEngine } from '../src/engine.js'

function codeOf(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    if (e instanceof ApexError) return e.code
    throw e
  }
  throw new Error('expected ApexError')
}

function setup(incomePackageAmount = 1_000_000) {
  const engine = new ApexEngine(11)
  const c = engine.registerCustomer('Quarter Tester', 'quarter@example.com')
  const dep = engine.deposit(c.id, 3_000_000, { method: 'ach' })
  engine.confirmDeposit(dep.id)
  engine.allocateToPackage(c.id, 'income', incomePackageAmount)
  return { engine, c }
}

describe('Scenario G: income and distributions', () => {
  it('accrues income over a simulated quarter and pays it to Apex Cash', () => {
    const { engine, c } = setup()
    const before = engine.balances(c.id).availableMinor
    engine.market.advance(90)
    const declared = engine.declareDistributions(c.id)
    expect(declared.length).toBe(1)
    const d = declared[0]
    expect(d.status).toBe('declared')
    expect(d.payableStep).toBeGreaterThan(d.declarationStep)
    engine.market.advance(3)
    const settled = engine.settleDistributions(c.id)
    expect(settled).toHaveLength(1)
    expect(settled[0].status).toBe('paid')
    expect(d.method).toBe('cash')
    expect(d.withheldMinor).toBe(0)
    expect(d.netMinor).toBe(d.grossMinor - d.withheldMinor)
    expect(d.grossMinor).toBeGreaterThan(0)
    expect(engine.balances(c.id).availableMinor).toBe(before + d.netMinor)
    expect(engine.managedAccounts(c.id)[0].incomeAccruedMinor).toBe(0)
  })

  it('reinvests distributions into the portfolio when preferred', () => {
    const { engine, c } = setup()
    const acct = engine.managedAccounts(c.id)[0]
    engine.setDistributionPreference(c.id, acct.id, 'reinvest')
    const cashBefore = engine.balances(c.id).availableMinor
    engine.market.advance(90)
    const valueBefore = engine.portfolioValue(acct.id, c.id).positionsValueMinor
    const declared = engine.declareDistributions(c.id)
    expect(declared[0].method).toBe('reinvest')
    expect(engine.balances(c.id).availableMinor).toBe(cashBefore)
    engine.market.advance(3)
    engine.settleDistributions(c.id)
    expect(engine.portfolioValue(acct.id, c.id).positionsValueMinor).toBeGreaterThan(valueBefore)
    expect(engine.ledger.totalNet()).toBe(0)
  })

  it('does not double-pay when nothing has accrued', () => {
    const { engine, c } = setup()
    expect(engine.declareDistributions(c.id)).toHaveLength(0)
    engine.market.advance(90)
    expect(engine.declareDistributions(c.id).length).toBe(1)
    expect(engine.declareDistributions(c.id)).toHaveLength(0)
  })

  it('rejects preference changes on accounts the customer does not own', () => {
    const { engine, c } = setup()
    const other = engine.registerCustomer('Other', 'other@example.com')
    const acct = engine.managedAccounts(c.id)[0]
    expect(codeOf(() => engine.setDistributionPreference(other.id, acct.id, 'reinvest'))).toBe('NOT_OWNER')
  })
})

describe('Scenario E: recurring contributions', () => {
  it('processes a monthly plan when the scheduled day arrives', () => {
    const { engine, c } = setup()
    const plan = engine.createContributionPlan(c.id, 30_000, 'monthly')
    expect(plan.status).toBe('active')
    const before = engine.balances(c.id).availableMinor
    engine.runMonth(c.id)
    const after = engine.balances(c.id).availableMinor
    expect(after).toBeGreaterThan(before)
    const events = engine.contributionEvents(c.id)
    expect(events.length).toBe(1)
    expect(events[0].amountMinor).toBe(30_000)
    expect(engine.activity(c.id).some((a) => a.kind === 'contribution')).toBe(true)
  })

  it('supports pause, resume and cancel lifecycle', () => {
    const { engine, c } = setup()
    const plan = engine.createContributionPlan(c.id, 30_000, 'monthly')
    engine.pauseContributionPlan(c.id, plan.id)
    engine.runMonth(c.id)
    expect(engine.contributionEvents(c.id)).toHaveLength(0)
    engine.resumeContributionPlan(c.id, plan.id)
    engine.runMonth(c.id)
    expect(engine.contributionEvents(c.id).length).toBe(1)
    engine.cancelContributionPlan(c.id, plan.id)
    engine.runMonth(c.id)
    expect(engine.contributionEvents(c.id).length).toBe(1)
    expect(engine.contributionPlans(c.id)).toHaveLength(0)
  })

  it('rejects invalid plans and unknown plans', () => {
    const { engine, c } = setup()
    expect(codeOf(() => engine.createContributionPlan(c.id, 0, 'monthly'))).toBe('INVALID_AMOUNT')
    expect(codeOf(() => engine.createContributionPlan(c.id, 5_000, 'daily' as never))).toBe('INVALID_AMOUNT')
    expect(codeOf(() => engine.pauseContributionPlan(c.id, 'cnp_999'))).toBe('NOT_FOUND')
  })
})

describe('Scenario H: management fees', () => {
  it('bills monthly AUM fees from Apex Cash and records fee revenue', () => {
    const { engine, c } = setup()
    engine.runMonth(c.id)
    const fees = engine.listFees(c.id)
    expect(fees.length).toBe(1)
    const fee = fees[0]
    expect(fee.status).toBe('billed')
    expect(fee.feeBpsAnnual).toBe(85)
    const expected = Math.round((fee.valueMinor * 85 * 30) / (10_000 * 365))
    expect(fee.amountMinor).toBe(expected)
    expect(engine.ledger.balance('platform:fee-revenue')).toBe(expected)
    expect(engine.activity(c.id).some((a) => a.kind === 'fee')).toBe(true)
  })

  it('skips billing when available cash cannot cover the fee', () => {
    const engine = new ApexEngine(13)
    const c = engine.registerCustomer('Thin Cash', 'thin@example.com')
    const dep = engine.deposit(c.id, 100_000)
    engine.confirmDeposit(dep.id)
    engine.allocateToPackage(c.id, 'preserve', 100_000)
    engine.runMonth(c.id)
    const fees = engine.listFees(c.id)
    expect(fees.length).toBe(1)
    expect(fees[0].status).toBe('skipped-insufficient-funds')
    expect(fees[0].amountMinor).toBeGreaterThan(0)
    expect(engine.ledger.balance('platform:fee-revenue')).toBe(0)
  })

  it('never bills fees on money sitting in Apex Cash only', () => {
    const { engine, c } = setup()
    const cashOnly = engine.registerCustomer('Cash Only', 'cashonly@example.com')
    const dep = engine.deposit(cashOnly.id, 5_000_000)
    engine.confirmDeposit(dep.id)
    engine.runMonth(cashOnly.id)
    expect(engine.listFees(cashOnly.id)).toHaveLength(0)
    expect(engine.ledger.balance('platform:fee-revenue')).toBe(0)
    expect(c).toBeDefined()
  })
})

describe('Membership', () => {
  it('bills paid plans as simulated events without touching the ledger', () => {
    const { engine, c } = setup()
    engine.subscribeMembership(c.id, 'plus')
    engine.runMonth(c.id)
    const events = engine.billingEvents(c.id)
    expect(events.length).toBe(1)
    expect(events[0].amountMinor).toBe(999)
    expect(events[0].status).toBe('simulated')
    expect(engine.ledger.balance('platform:fee-revenue')).toBe(engine.listFees(c.id).reduce((s, f) => s + (f.status === 'billed' ? f.amountMinor : 0), 0))
  })

  it('does not bill the free tier and cancels back to essential', () => {
    const { engine, c } = setup()
    engine.runMonth(c.id)
    expect(engine.billingEvents(c.id)).toHaveLength(0)
    engine.subscribeMembership(c.id, 'private')
    engine.runMonth(c.id)
    expect(engine.billingEvents(c.id).length).toBe(1)
    engine.cancelMembership(c.id)
    expect(engine.membershipPlan(c.id)).toBe('essential')
    engine.runMonth(c.id)
    expect(engine.billingEvents(c.id).length).toBe(1)
  })

  it('rejects unknown plans', () => {
    const { engine, c } = setup()
    expect(codeOf(() => engine.subscribeMembership(c.id, 'platinum' as never))).toBe('NOT_FOUND')
  })
})

describe('Apex Wealth', () => {
  it('stores and updates the financial profile', () => {
    const { engine, c } = setup()
    const p = engine.getProfile(c.id)
    expect(p.riskTolerance).toBe('Moderate')
    engine.updateProfile(c.id, { monthlyIncomeMinor: 800_000, monthlyExpensesMinor: 450_000, riskTolerance: 'Growth' })
    expect(engine.getProfile(c.id).riskTolerance).toBe('Growth')
    expect(engine.getProfile(c.id).monthlyIncomeMinor).toBe(800_000)
  })

  it('tracks goal progress and projections', () => {
    const { engine, c } = setup()
    const goal = engine.createGoal(c.id, 'Build $50,000 portfolio', 5_000_000, 36)
    const views = engine.goals(c.id)
    expect(views.length).toBe(1)
    const view = views[0]
    expect(view.currentMinor).toBeGreaterThan(0)
    expect(view.progressPct).toBeGreaterThanOrEqual(0)
    expect(view.progressPct).toBeLessThanOrEqual(100)
    expect(view.requiredMonthlyMinor).toBeGreaterThan(0)
    expect(engine.ledger.totalNet()).toBe(0)
    expect(goal.name).toBe('Build $50,000 portfolio')
  })

  it('reports zero required contribution once the goal is reached', () => {
    const { engine, c } = setup()
    engine.createGoal(c.id, 'Modest goal', 100_000, 12)
    const view = engine.goals(c.id)[0]
    expect(view.requiredMonthlyMinor).toBe(0)
    expect(view.progressPct).toBe(100)
  })

  it('supports goal update and delete with ownership checks', () => {
    const { engine, c } = setup()
    const goal = engine.createGoal(c.id, 'House', 10_000_000, 60)
    engine.updateGoal(c.id, goal.id, { targetMinor: 12_000_000 })
    expect(engine.goals(c.id)[0].targetMinor).toBe(12_000_000)
    const other = engine.registerCustomer('No Goals', 'nogoals@example.com')
    expect(codeOf(() => engine.deleteGoal(other.id, goal.id))).toBe('NOT_FOUND')
    engine.deleteGoal(c.id, goal.id)
    expect(engine.goals(c.id)).toHaveLength(0)
  })

  it('produces insights from real account state', () => {
    const { engine, c } = setup()
    engine.runMonth(c.id)
    const list = engine.insights(c.id)
    expect(list.length).toBeGreaterThan(0)
    expect(list.some((i) => i.title === 'Income run-rate')).toBe(true)
    expect(list.some((i) => i.title === 'Management fees')).toBe(true)
    expect(list.some((i) => i.title === 'Allocation concentration')).toBe(true)
  })
})

describe('Demo seed', () => {
  it('ships with distribution, fee and contribution history so every page has data', () => {
    const { engine, customerId } = createDemoEngine()
    expect(engine.listDistributions(customerId).length).toBeGreaterThanOrEqual(4)
    expect(engine.listFees(customerId).length).toBeGreaterThanOrEqual(4)
    expect(engine.contributionPlans(customerId)).toHaveLength(1)
    expect(engine.overview(customerId).incomeAccruedMinor).toBeGreaterThan(0)
    expect(engine.ledger.totalNet()).toBe(0)
    const income = engine.listDistributions(customerId).find((d) => d.packageId === 'income')
    expect(income?.method).toBe('reinvest')
  })
})

describe('Ledger integrity across Milestone 2 flows', () => {
  it('keeps the ledger balanced through months, distributions and contributions', () => {
    const { engine, customerId } = createDemoEngine(21)
    engine.subscribeMembership(customerId, 'private')
    engine.createContributionPlan(customerId, 50_000, 'weekly')
    for (let i = 0; i < 4; i++) {
      engine.runMonth(customerId)
      engine.declareDistributions(customerId)
    }
    expect(engine.ledger.totalNet()).toBe(0)
    const ov = engine.overview(customerId)
    expect(ov.incomeAccruedMinor).toBeGreaterThanOrEqual(0)
    expect(ov.totalMinor).toBeGreaterThan(0)
  })
})
