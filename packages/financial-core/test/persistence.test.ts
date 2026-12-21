import { describe, expect, it } from 'vitest'
import { ApexEngine, createDemoEngine } from '../src/engine.js'

describe('snapshot persistence', () => {
  it('round-trips a full demo engine through JSON without loss', () => {
    const { engine, customerId } = createDemoEngine()
    const before = {
      balances: engine.balances(customerId),
      overview: engine.overview(customerId),
      price: engine.priceCents('useq'),
      fx: engine.fxValuation(customerId),
      distributions: engine.listDistributions(customerId).length,
      fees: engine.listFees(customerId).length,
      net: engine.ledger.totalNet(),
    }
    const restored = ApexEngine.fromState(JSON.parse(JSON.stringify(engine.exportState())))
    const after = {
      balances: restored.balances(customerId),
      overview: restored.overview(customerId),
      price: restored.priceCents('useq'),
      fx: restored.fxValuation(customerId),
      distributions: restored.listDistributions(customerId).length,
      fees: restored.listFees(customerId).length,
      net: restored.ledger.totalNet(),
    }
    expect(after).toEqual(before)
    expect(after.net).toBe(0)
  })

  it('preserves market time, idempotency and continues simulating after load', () => {
    const { engine, customerId } = createDemoEngine()
    const state = JSON.parse(JSON.stringify(engine.exportState()))
    const restored = ApexEngine.fromState(state)
    expect(restored.market.currentStep()).toBe(engine.market.currentStep())
    expect(restored.priceCents('useq')).toBe(engine.priceCents('useq'))
    const dep = restored.deposit(customerId, 100_000, { method: 'ach', idempotencyKey: 'post-load-dep' })
    restored.confirmDeposit(dep.id)
    const dup = restored.deposit(customerId, 100_000, { method: 'ach', idempotencyKey: 'post-load-dep' })
    expect(dup.id).toBe(dep.id)
    const summary = restored.runMonth(customerId)
    expect(summary.days).toBe(30)
    expect(restored.ledger.totalNet()).toBe(0)
  })

  it('rejects unknown snapshot versions', () => {
    expect(() => ApexEngine.fromState({ version: 99 } as never)).toThrowError(/snapshot version/)
  })
})

describe('annual summaries', () => {
  it('groups deposits, distributions, fees and retirement flows by year', () => {
    const { engine, customerId } = createDemoEngine()
    const [current] = engine.annualSummaries(customerId)
    expect(current).toBeDefined()
    expect(current.depositsMinor).toBeGreaterThan(0)
    expect(current.distributionsNetMinor).toBeGreaterThan(0)
    expect(current.feesMinor).toBeGreaterThan(0)
    expect(current.retirementContributionsMinor).toBe(50_000)
    expect(current.contributionsMinor).toBeGreaterThan(0)
    expect(engine.annualSummaries(customerId).every((s) => s.withdrawalsMinor >= 0)).toBe(true)
  })
})
