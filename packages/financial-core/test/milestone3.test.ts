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

function setup(depositMinor = 3_000_000) {
  const engine = new ApexEngine(17)
  const c = engine.registerCustomer('Broker Tester', 'broker@example.com')
  const dep = engine.deposit(c.id, depositMinor, { method: 'ach' })
  engine.confirmDeposit(dep.id)
  return { engine, c }
}

describe('Apex Brokerage', () => {
  it('funds from Apex Cash via an explicit transfer and keeps balances separate', () => {
    const { engine, c } = setup()
    const cashBefore = engine.balances(c.id).availableMinor
    engine.fundBrokerage(c.id, 250_000)
    expect(engine.balances(c.id).availableMinor).toBe(cashBefore - 250_000)
    expect(engine.brokerageBalance(c.id)).toBe(250_000)
    expect(engine.brokerageValue(c.id).positionsValueMinor).toBe(0)
  })

  it('buys and sells securities inside the brokerage account', () => {
    const { engine, c } = setup()
    engine.fundBrokerage(c.id, 250_000)
    const order = engine.placeBrokerageOrder(c.id, 'buy', 'useq', 100_000)
    expect(order.status).toBe('filled')
    expect(order.unitsMicro).toBeGreaterThan(0)
    expect(engine.brokeragePositions(c.id)).toHaveLength(1)
    const pos = engine.brokeragePositions(c.id)[0]
    expect(pos.securityId).toBe('useq')
    expect(pos.valueMinor).toBeGreaterThan(0)
    const cashAfterBuy = engine.brokerageBalance(c.id)
    const sell = engine.placeBrokerageOrder(c.id, 'sell', 'useq', Math.floor(pos.valueMinor / 2))
    expect(sell.unitsMicro).toBeGreaterThan(0)
    expect(engine.brokerageUnsettledMinor(c.id)).toBeGreaterThan(0)
    expect(engine.brokerageBalance(c.id)).toBe(cashAfterBuy)
    engine.market.advance(1)
    expect(engine.settleBrokerage(c.id)).toBeGreaterThan(0)
    expect(engine.brokerageBalance(c.id)).toBeGreaterThan(150_000)
    expect(engine.ledger.totalNet()).toBe(0)
  })

  it('rejects trades without sufficient brokerage cash or position', () => {
    const { engine, c } = setup()
    expect(codeOf(() => engine.placeBrokerageOrder(c.id, 'buy', 'useq', 100_000))).toBe('INSUFFICIENT_FUNDS')
    engine.fundBrokerage(c.id, 200_000)
    expect(codeOf(() => engine.placeBrokerageOrder(c.id, 'sell', 'useq', 1_000))).toBe('NOT_FOUND')
    engine.placeBrokerageOrder(c.id, 'buy', 'useq', 100_000)
    expect(codeOf(() => engine.placeBrokerageOrder(c.id, 'sell', 'useq', 500_000))).toBe('INSUFFICIENT_FUNDS')
  })

  it('refuses to trade illiquid private sleeves through the brokerage', () => {
    const { engine, c } = setup()
    engine.fundBrokerage(c.id, 500_000)
    expect(codeOf(() => engine.placeBrokerageOrder(c.id, 'buy', 'privcr', 100_000))).toBe('INVALID_STATE')
    expect(codeOf(() => engine.placeBrokerageOrder(c.id, 'buy', 'vcsleeve', 100_000))).toBe('INVALID_STATE')
  })

  it('returns the original order for duplicate idempotency keys', () => {
    const { engine, c } = setup()
    engine.fundBrokerage(c.id, 300_000)
    const first = engine.placeBrokerageOrder(c.id, 'buy', 'useq', 100_000, { idempotencyKey: 'ord-1' })
    const second = engine.placeBrokerageOrder(c.id, 'buy', 'useq', 100_000, { idempotencyKey: 'ord-1' })
    expect(second.id).toBe(first.id)
    expect(engine.brokerageOrders(c.id)).toHaveLength(1)
  })

  it('withdraws brokerage cash back to Apex Cash', () => {
    const { engine, c } = setup()
    engine.fundBrokerage(c.id, 250_000)
    const cashBefore = engine.balances(c.id).availableMinor
    engine.withdrawBrokerage(c.id, 100_000)
    expect(engine.balances(c.id).availableMinor).toBe(cashBefore + 100_000)
    expect(engine.brokerageBalance(c.id)).toBe(150_000)
    expect(codeOf(() => engine.withdrawBrokerage(c.id, 10_000_000))).toBe('INSUFFICIENT_FUNDS')
  })

  it('manages the watchlist', () => {
    const { engine, c } = setup()
    expect(engine.watchlist(c.id)).toEqual([])
    engine.addToWatchlist(c.id, 'useq')
    engine.addToWatchlist(c.id, 'divg')
    expect(engine.watchlist(c.id)).toEqual(['useq', 'divg'])
    engine.addToWatchlist(c.id, 'useq')
    expect(engine.watchlist(c.id)).toHaveLength(2)
    engine.removeFromWatchlist(c.id, 'useq')
    expect(engine.watchlist(c.id)).toEqual(['divg'])
    expect(codeOf(() => engine.addToWatchlist(c.id, 'nope'))).toBe('NOT_FOUND')
  })
})

describe('Retirement', () => {
  it('opens one account per type and reuses it', () => {
    const { engine, c } = setup()
    const traditional = engine.openRetirementAccount(c.id, 'traditional')
    const roth = engine.openRetirementAccount(c.id, 'roth')
    expect(traditional.id).not.toBe(roth.id)
    expect(engine.openRetirementAccount(c.id, 'roth').id).toBe(roth.id)
    expect(engine.retirementAccounts(c.id)).toHaveLength(2)
    expect(codeOf(() => engine.openRetirementAccount(c.id, '401k' as never))).toBe('INVALID_AMOUNT')
  })

  it('takes contributions from Apex Cash and records them', () => {
    const { engine, c } = setup()
    const roth = engine.openRetirementAccount(c.id, 'roth')
    const cashBefore = engine.balances(c.id).availableMinor
    engine.contributeRetirement(c.id, roth.id, 50_000)
    expect(engine.balances(c.id).availableMinor).toBe(cashBefore - 50_000)
    expect(engine.retirementValue(roth.id, c.id).cashMinor).toBe(50_000)
    expect(engine.retirementContributions(c.id)).toHaveLength(1)
    expect(codeOf(() => engine.contributeRetirement(c.id, roth.id, 700_000))).toBe('INVALID_AMOUNT')
    const e2 = new ApexEngine(17)
    const c2 = e2.registerCustomer('Small Saver', 'small@example.com')
    const dep2 = e2.deposit(c2.id, 100_000, { method: 'ach' })
    e2.confirmDeposit(dep2.id)
    const roth2 = e2.openRetirementAccount(c2.id, 'roth')
    expect(codeOf(() => e2.contributeRetirement(c2.id, roth2.id, 600_000))).toBe('INSUFFICIENT_FUNDS')
  })

  it('demonstrates the rollover funding source', () => {
    const { engine, c } = setup()
    const traditional = engine.openRetirementAccount(c.id, 'traditional')
    const rollover = engine.contributeRetirement(c.id, traditional.id, 120_000, 'rollover')
    expect(rollover.source).toBe('rollover')
    expect(engine.activity(c.id).some((a) => a.description.includes('rollover'))).toBe(true)
  })

  it('invests retirement cash into a model portfolio', () => {
    const { engine, c } = setup()
    const roth = engine.openRetirementAccount(c.id, 'roth')
    engine.contributeRetirement(c.id, roth.id, 200_000)
    const { investedMinor } = engine.investRetirement(c.id, roth.id, null, 'balanced')
    expect(investedMinor).toBeGreaterThan(150_000)
    const value = engine.retirementValue(roth.id, c.id)
    expect(value.positionsValueMinor).toBeGreaterThan(0)
    expect(value.cashMinor).toBeLessThan(50_000)
    expect(value.totalMinor).toBeGreaterThan(150_000)
    expect(codeOf(() => engine.investRetirement(c.id, roth.id, 10_000_000))).toBe('INSUFFICIENT_FUNDS')
    expect(engine.ledger.totalNet()).toBe(0)
  })

  it('enforces ownership on retirement accounts', () => {
    const { engine, c } = setup()
    const roth = engine.openRetirementAccount(c.id, 'roth')
    const other = engine.registerCustomer('Other', 'other@example.com')
    expect(codeOf(() => engine.retirementValue(roth.id, other.id))).toBe('NOT_OWNER')
    expect(codeOf(() => engine.contributeRetirement(other.id, roth.id, 1_000))).toBe('NOT_OWNER')
  })
})

describe('Unified overview with brokerage and retirement', () => {
  it('includes brokerage and retirement value in total wealth', () => {
    const { engine, c } = setup()
    engine.fundBrokerage(c.id, 100_000)
    const roth = engine.openRetirementAccount(c.id, 'roth')
    engine.contributeRetirement(c.id, roth.id, 50_000)
    const ov = engine.overview(c.id)
    expect(ov.brokerageValueMinor).toBe(100_000)
    expect(ov.retirementValueMinor).toBe(50_000)
    expect(ov.totalMinor).toBe(3_000_000)
    expect(ov.cash.availableMinor).toBe(3_000_000 - 150_000)
  })

  it('keeps brokerage and retirement activity in the unified feed', () => {
    const { engine, c } = setup()
    engine.fundBrokerage(c.id, 100_000)
    engine.placeBrokerageOrder(c.id, 'buy', 'useq', 50_000)
    const roth = engine.openRetirementAccount(c.id, 'roth')
    engine.contributeRetirement(c.id, roth.id, 50_000)
    const kinds = engine.activity(c.id).map((a) => a.kind)
    expect(kinds).toContain('brokerage')
    expect(kinds).toContain('retirement')
  })
})

describe('Ledger integrity with brokerage and retirement flows', () => {
  it('stays balanced across the full Milestone 3 surface', () => {
    const { engine, customerId } = createDemoEngine()
    engine.fundBrokerage(customerId, 50_000)
    engine.placeBrokerageOrder(customerId, 'buy', 'divg', 30_000)
    const traditional = engine.openRetirementAccount(customerId, 'traditional')
    engine.contributeRetirement(customerId, traditional.id, 25_000)
    engine.investRetirement(customerId, traditional.id, null, 'growth')
    expect(engine.ledger.totalNet()).toBe(0)
    const ov = engine.overview(customerId)
    expect(ov.brokerageValueMinor).toBeGreaterThan(0)
    expect(ov.retirementValueMinor).toBeGreaterThan(0)
  })
})
