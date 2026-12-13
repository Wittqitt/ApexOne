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

describe('Scenario A — deposit and cash allocation', () => {
  it('deposits, settles, then allocates to a package', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('A', 'a@x.com')

    const dep = e.deposit(c.id, 1_000_000, { method: 'ach' })
    expect(dep.status).toBe('pending')
    expect(e.balances(c.id).availableMinor).toBe(0)
    expect(e.balances(c.id).pendingInMinor).toBe(1_000_000)

    e.confirmDeposit(dep.id)
    expect(e.balances(c.id).availableMinor).toBe(1_000_000)

    const alloc = e.allocateToPackage(c.id, 'balanced', 200_000)
    expect(e.balances(c.id).availableMinor).toBe(800_000)
    const accounts = e.managedAccounts(c.id)
    expect(accounts).toHaveLength(1)
    expect(accounts[0].packageId).toBe('balanced')
    expect(alloc.managedAccountId).toBe(accounts[0].id)
    expect(e.activity(c.id).length).toBeGreaterThan(0)
  })
})

describe('Scenario B — multiple investment packages', () => {
  it('maintains one individual portfolio per package', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('B', 'b@x.com')
    const dep = e.deposit(c.id, 2_000_000)
    e.confirmDeposit(dep.id)

    e.allocateToPackage(c.id, 'preserve', 100_000)
    e.allocateToPackage(c.id, 'balanced', 200_000)
    e.allocateToPackage(c.id, 'growth', 250_000)
    e.allocateToPackage(c.id, 'income', 500_000)

    const accounts = e.managedAccounts(c.id)
    expect(accounts).toHaveLength(4)
    expect(new Set(accounts.map((a) => a.packageId)).size).toBe(4)
    expect(e.balances(c.id).availableMinor).toBe(950_000)
    const total = e.overview(c.id).totalMinor
    expect(Math.abs(total - 2_000_000)).toBeLessThanOrEqual(10)
  })
})

describe('Scenario C — cash withdrawal', () => {
  it('reserves, then completes a withdrawal', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('C', 'c@x.com')
    e.confirmDeposit(e.deposit(c.id, 300_000).id)

    const w = e.requestWithdrawal(c.id, 100_000)
    expect(w.status).toBe('processing')
    expect(e.balances(c.id).availableMinor).toBe(200_000)
    expect(e.balances(c.id).reservedMinor).toBe(100_000)

    e.confirmWithdrawal(w.id)
    const b = e.balances(c.id)
    expect(b.availableMinor).toBe(200_000)
    expect(b.reservedMinor).toBe(0)
  })

  it('rejects withdrawals above available cash', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('C2', 'c2@x.com')
    e.confirmDeposit(e.deposit(c.id, 100_000).id)
    expect(codeOf(() => e.requestWithdrawal(c.id, 200_000))).toBe('INSUFFICIENT_FUNDS')
  })
})

describe('Scenario D — investment withdrawal (redemption)', () => {
  it('liquidates and settles proceeds into Apex Cash', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('D', 'd@x.com')
    e.confirmDeposit(e.deposit(c.id, 500_000).id)
    const acct = e.allocateToPackage(c.id, 'balanced', 200_000)

    const redemption = e.redeemFromManaged(c.id, acct.managedAccountId, 50_000)
    expect(Math.abs(redemption.proceedsMinor - 50_000)).toBeLessThanOrEqual(10)
    expect(e.balances(c.id).availableMinor).toBe(300_000 + redemption.proceedsMinor)

    const valuation = e.portfolioValue(acct.managedAccountId, c.id)
    expect(valuation.totalMinor).toBeLessThan(200_000)
  })

  it('enforces liquidity rules on private holdings', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('D2', 'd2@x.com')
    e.confirmDeposit(e.deposit(c.id, 300_000).id)
    const acct = e.allocateToPackage(c.id, 'growth', 250_000)
    const valuation = e.portfolioValue(acct.managedAccountId, c.id)
    expect(valuation.liquidValueMinor).toBeLessThan(valuation.totalMinor)
    expect(codeOf(() => e.redeemFromManaged(c.id, acct.managedAccountId, valuation.totalMinor))).toBe(
      'INSUFFICIENT_LIQUIDITY',
    )
  })
})

describe('Scenario F — portfolio valuation', () => {
  it('marks to market while keeping cash separate', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('F', 'f@x.com')
    e.confirmDeposit(e.deposit(c.id, 300_000).id)
    const acct = e.allocateToPackage(c.id, 'growth', 250_000)

    const before = e.portfolioValue(acct.managedAccountId, c.id)
    for (let i = 0; i < 5; i++) e.market.advance()
    const after = e.portfolioValue(acct.managedAccountId, c.id)

    expect(after.positionsValueMinor).not.toBe(before.positionsValueMinor)
    expect(after.unrealizedMinor).toBe(after.positionsValueMinor - after.costMinor)
    expect(after.cashMinor).toBe(before.cashMinor)
  })
})

describe('Scenario I — optional fund investment (AEF)', () => {
  it('subscribes separately from managed portfolios', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('I', 'i@x.com')
    e.confirmDeposit(e.deposit(c.id, 500_000).id)

    const sub = e.subscribeToFund(c.id, 100_000)
    expect(sub.status).toBe('settled')
    expect(e.balances(c.id).availableMinor).toBe(400_000)
    expect(e.fundPosition(c.id)!.unitsMicro).toBeGreaterThan(0)
    expect(e.fundValue(c.id)).toBe(100_000)

    const accounts = e.managedAccounts(c.id)
    expect(accounts).toHaveLength(0)

    e.subscribeToFund(c.id, 100_000)
    expect(e.fundValue(c.id)).toBe(200_000)

    expect(codeOf(() => e.redeemFromFund(c.id, 100_000))).toBe('INSUFFICIENT_LIQUIDITY')
    e.redeemFromFund(c.id, 10_000)
    expect(e.fundValue(c.id)).toBe(190_000)
    expect(e.balances(c.id).availableMinor).toBe(310_000)
  })

  it('enforces the fund minimum', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('I2', 'i2@x.com')
    e.confirmDeposit(e.deposit(c.id, 500_000).id)
    expect(codeOf(() => e.subscribeToFund(c.id, 50_000))).toBe('BELOW_MINIMUM')
  })
})

describe('Scenario K — financial integrity', () => {
  it('prevents duplicate deposits via idempotency keys', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('K1', 'k1@x.com')
    const first = e.deposit(c.id, 250_000, { idempotencyKey: 'client-req-1' })
    e.confirmDeposit(first.id)
    const duplicate = e.deposit(c.id, 250_000, { idempotencyKey: 'client-req-1' })
    expect(duplicate.id).toBe(first.id)
    expect(e.balances(c.id).availableMinor).toBe(250_000)
  })

  it('rejects insufficient cash and below-minimum allocations', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('K2', 'k2@x.com')
    e.confirmDeposit(e.deposit(c.id, 300_000).id)
    expect(codeOf(() => e.allocateToPackage(c.id, 'growth', 400_000))).toBe('INSUFFICIENT_FUNDS')
    expect(codeOf(() => e.allocateToPackage(c.id, 'growth', 100_000))).toBe('BELOW_MINIMUM')
    expect(codeOf(() => e.allocateToPackage(c.id, 'preserve', 500))).toBe('BELOW_MINIMUM')
  })

  it('handles failed deposits with full reversal', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('K3', 'k3@x.com')
    const dep = e.deposit(c.id, 400_000, { simulateFailure: true })
    expect(dep.status).toBe('failed')
    const b = e.balances(c.id)
    expect(b.availableMinor).toBe(0)
    expect(b.pendingInMinor).toBe(0)
    expect(e.ledger.balance(`cash:pending-in:${e.cashAccountId(c.id)}`)).toBe(0)
  })

  it('handles failed withdrawals by releasing the reservation', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('K4', 'k4@x.com')
    e.confirmDeposit(e.deposit(c.id, 300_000).id)
    const w = e.requestWithdrawal(c.id, 100_000, { simulateFailure: true })
    expect(w.status).toBe('failed')
    const b = e.balances(c.id)
    expect(b.availableMinor).toBe(300_000)
    expect(b.reservedMinor).toBe(0)
  })

  it('enforces managed account ownership', () => {
    const e = new ApexEngine()
    const owner = e.registerCustomer('Owner', 'o@x.com')
    const intruder = e.registerCustomer('Intruder', 'i@x.com')
    e.confirmDeposit(e.deposit(owner.id, 200_000).id)
    const acct = e.allocateToPackage(owner.id, 'preserve', 100_000)
    expect(codeOf(() => e.redeemFromManaged(intruder.id, acct.managedAccountId, 10_000))).toBe('NOT_OWNER')
    expect(codeOf(() => e.portfolioValue(acct.managedAccountId, intruder.id))).toBe('NOT_OWNER')
  })

  it('stays precise and balanced with odd amounts', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('K5', 'k5@x.com')
    e.confirmDeposit(e.deposit(c.id, 1_000_000).id)
    e.allocateToPackage(c.id, 'growth', 333_333)
    e.allocateToPackage(c.id, 'balanced', 111_111)

    expect(e.ledger.totalNet()).toBe(0)

    const overview = e.overview(c.id)
    for (const m of overview.managed) {
      const valuation = e.portfolioValue(m.managedAccountId, c.id)
      expect(valuation.unrealizedMinor).toBe(valuation.positionsValueMinor - valuation.costMinor)
    }
    expect(overview.totalMinor).toBe(1_000_000)
  })

  it('reconciles ledger balances with derived cash states', () => {
    const e = new ApexEngine()
    const c = e.registerCustomer('K6', 'k6@x.com')
    e.confirmDeposit(e.deposit(c.id, 900_000).id)
    e.allocateToPackage(c.id, 'balanced', 200_000)
    const w = e.requestWithdrawal(c.id, 50_000)
    e.confirmWithdrawal(w.id)
    e.subscribeToFund(c.id, 100_000)

    const b = e.balances(c.id)
    const cashId = e.cashAccountId(c.id)
    expect(b.availableMinor).toBe(e.ledger.balance(`cash:available:${cashId}`))
    expect(b.reservedMinor).toBe(e.ledger.balance(`cash:reserved:${cashId}`))
    expect(e.ledger.totalNet()).toBe(0)
  })
})
