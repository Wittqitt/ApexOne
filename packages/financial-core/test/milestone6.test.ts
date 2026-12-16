import { describe, expect, it } from 'vitest'
import { ApexEngine, ApexError } from '../src/engine.js'

function codeOf(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    if (e instanceof ApexError) return e.code
    throw e
  }
  throw new Error('expected ApexError')
}

function setup(seed = 29, depositMinor = 3_000_000) {
  const engine = new ApexEngine(seed)
  const c = engine.registerCustomer('M6 Tester', 'm6@example.com')
  const dep = engine.deposit(c.id, depositMinor, { method: 'ach' })
  engine.confirmDeposit(dep.id)
  return { engine, c }
}

describe('Milestone 6: FX stop-out and margin call', () => {
  it('blocks new trades below the 100% margin call level', () => {
    const { engine, c } = setup()
    engine.fundFx(c.id, 500_000)
    engine.openFxPosition(c.id, 'eurusd', 'short', 25_000_000)
    let steps = 0
    while ((engine.fxValuation(c.id).marginLevelPct ?? 999) >= 100 && steps < 2000) {
      engine.advanceMarket(1)
      steps++
    }
    expect(engine.fxValuation(c.id).marginLevelPct!).toBeLessThan(100)
    expect(codeOf(() => engine.openFxPosition(c.id, 'eurusd', 'short', 100_000))).toBe('INVALID_STATE')
    expect(engine.ledger.totalNet()).toBe(0)
  })

  it('force-closes the largest loser at the 50% stop-out floor', () => {
    const { engine, c } = setup()
    engine.fundFx(c.id, 500_000)
    engine.openFxPosition(c.id, 'eurusd', 'short', 25_000_000)
    let steps = 0
    while ((engine.fxValuation(c.id).marginLevelPct ?? 999) >= 50 && steps < 4000) {
      engine.advanceMarket(1)
      steps++
    }
    expect(engine.fxValuation(c.id).marginLevelPct!).toBeLessThan(50)
    const closed = engine.enforceFxStopOut(c.id)
    expect(closed.length).toBeGreaterThan(0)
    expect(closed.every((t) => t.forced === true))
    const level = engine.fxValuation(c.id).marginLevelPct
    expect(level == null || level >= 50).toBe(true)
    expect(engine.fxPositions(c.id)).toHaveLength(0)
    expect(engine.ledger.totalNet()).toBe(0)
  })
})

describe('Milestone 6: distribution date chain', () => {
  it('declares with dates, pays on the payable date, and never pays twice', () => {
    const { engine, c } = setup()
    engine.allocateToPackage(c.id, 'income', 1_000_000)
    engine.advanceMarket(90)
    const before = engine.balances(c.id).availableMinor
    const declared = engine.declareDistributions(c.id)
    expect(declared).toHaveLength(1)
    const d = declared[0]
    expect(d.status).toBe('declared')
    expect(d.declarationStep).toBeLessThan(d.payableStep)
    expect(d.recordStep).toBeGreaterThan(d.declarationStep)
    expect(engine.balances(c.id).availableMinor).toBe(before)
    engine.advanceMarket(3)
    const settled = engine.settleDistributions(c.id)
    expect(settled).toHaveLength(1)
    expect(settled[0].status).toBe('paid')
    expect(settled[0].settledEntryId).toBeTruthy()
    expect(engine.balances(c.id).availableMinor).toBe(before + d.netMinor)
    expect(engine.settleDistributions(c.id)).toHaveLength(0)
    expect(engine.ledger.totalNet()).toBe(0)
  })

  it('reinvests on settlement and shows pending amounts in the overview', () => {
    const { engine, c } = setup()
    engine.allocateToPackage(c.id, 'income', 1_000_000)
    const acct = engine.managedAccounts(c.id)[0]
    engine.setDistributionPreference(c.id, acct.id, 'reinvest')
    engine.advanceMarket(90)
    engine.declareDistributions(c.id)
    expect(engine.overview(c.id).distributionsPendingMinor).toBeGreaterThan(0)
    const valueBefore = engine.portfolioValue(acct.id, c.id).positionsValueMinor
    engine.advanceMarket(3)
    engine.settleDistributions(c.id)
    expect(engine.portfolioValue(acct.id, c.id).positionsValueMinor).toBeGreaterThan(valueBefore)
    expect(engine.overview(c.id).distributionsPendingMinor).toBe(0)
    expect(engine.ledger.totalNet()).toBe(0)
  })
})

describe('Milestone 6: average daily balance fees', () => {
  it('charges mid-month capital only for the days it was held', () => {
    const { engine, c } = setup(29, 12_000_000)
    engine.allocateToPackage(c.id, 'preserve', 1_000_000)
    engine.advanceMarket(29)
    engine.allocateToPackage(c.id, 'preserve', 9_000_000)
    engine.runMonth(c.id)
    const fees = engine.listFees(c.id)
    expect(fees).toHaveLength(1)
    expect(fees[0].amountMinor).toBeGreaterThan(2_000)
    expect(fees[0].amountMinor).toBeLessThan(9_000)
    engine.runMonth(c.id)
    const fees2 = engine.listFees(c.id)
    expect(fees2).toHaveLength(2)
    expect(fees2[1].amountMinor).toBeGreaterThan(4_500)
    expect(fees2[1].amountMinor).toBeLessThan(8_000)
    expect(engine.ledger.totalNet()).toBe(0)
  })
})

describe('Milestone 6: deposit collection holds', () => {
  it('makes ach-pull funds tradeable but not withdrawable until the hold expires', () => {
    const { engine, c } = setup()
    const dep = engine.deposit(c.id, 1_000_000, { method: 'ach-pull' })
    engine.confirmDeposit(dep.id)
    expect(dep.holdDays).toBe(3)
    expect(engine.balances(c.id).availableMinor).toBe(4_000_000)
    expect(engine.balances(c.id).withdrawableMinor).toBe(3_000_000)
    expect(codeOf(() => engine.requestWithdrawal(c.id, 3_500_000))).toBe('INSUFFICIENT_FUNDS')
    engine.advanceMarket(3)
    expect(engine.balances(c.id).withdrawableMinor).toBe(4_000_000)
    const wdr = engine.requestWithdrawal(c.id, 500_000)
    expect(wdr.expectedArrivalStep).toBe(wdr.requestedStep + 2)
    expect(engine.ledger.totalNet()).toBe(0)
  })
})

describe('Milestone 6: brokerage T+1 settlement', () => {
  it('holds sale proceeds in unsettled until T+1 and settles via runMonth', () => {
    const { engine, c } = setup()
    engine.fundBrokerage(c.id, 250_000)
    engine.placeBrokerageOrder(c.id, 'buy', 'useq', 100_000)
    const pos = engine.brokeragePositions(c.id)[0]
    engine.placeBrokerageOrder(c.id, 'sell', 'useq', Math.floor(pos.valueMinor / 2))
    const unsettled = engine.brokerageUnsettledMinor(c.id)
    expect(unsettled).toBeGreaterThan(0)
    expect(engine.brokerageValue(c.id).totalMinor).toBeGreaterThan(150_000)
    engine.runMonth(c.id)
    expect(engine.brokerageUnsettledMinor(c.id)).toBe(0)
    expect(engine.brokerageBalance(c.id)).toBeGreaterThanOrEqual(unsettled)
    expect(engine.ledger.totalNet()).toBe(0)
  })
})

describe('Milestone 6: indirect IRA rollover rules', () => {
  it('completes a 60-day indirect rollover and enforces one per 12 months', () => {
    const { engine, c } = setup()
    const roth = engine.openRetirementAccount(c.id, 'roth')
    const op = engine.requestIndirectRollover(c.id, roth.id, 200_000)
    expect(op.status).toBe('pending')
    expect(op.deadlineStep).toBe(op.requestedStep + 60)
    expect(codeOf(() => engine.requestIndirectRollover(c.id, roth.id, 100_000))).toBe('INVALID_STATE')
    const done = engine.confirmIndirectRollover(op.id)
    expect(done.status).toBe('completed')
    expect(engine.retirementValue(roth.id, c.id).cashMinor).toBe(200_000)
    expect(codeOf(() => engine.requestIndirectRollover(c.id, roth.id, 100_000))).toBe('INVALID_STATE')
    expect(engine.ledger.totalNet()).toBe(0)
  })

  it('expires rollovers that miss the 60-day window', () => {
    const { engine, c } = setup()
    const traditional = engine.openRetirementAccount(c.id, 'traditional')
    const op = engine.requestIndirectRollover(c.id, traditional.id, 150_000)
    engine.advanceMarket(61)
    const expired = engine.expireIndirectRollovers(c.id)
    expect(expired).toHaveLength(1)
    expect(op.status).toBe('expired')
    expect(codeOf(() => engine.confirmIndirectRollover(op.id))).toBe('INVALID_STATE')
    expect(engine.retirementValue(traditional.id, c.id).cashMinor).toBe(0)
    expect(engine.ledger.totalNet()).toBe(0)
  })
})
