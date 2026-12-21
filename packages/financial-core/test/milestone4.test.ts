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
  const engine = new ApexEngine(23)
  const c = engine.registerCustomer('FX Tester', 'fx@example.com')
  const dep = engine.deposit(c.id, depositMinor, { method: 'ach' })
  engine.confirmDeposit(dep.id)
  return { engine, c }
}

describe('Apex FX funding and leverage', () => {
  it('funds the FX account by explicit transfer only', () => {
    const { engine, c } = setup()
    const before = engine.balances(c.id).availableMinor
    engine.fundFx(c.id, 100_000)
    expect(engine.balances(c.id).availableMinor).toBe(before - 100_000)
    expect(engine.fxBalance(c.id)).toBe(100_000)
    expect(codeOf(() => engine.withdrawFx(c.id, 500_000))).toBe('INSUFFICIENT_FUNDS')
  })

  it('applies jurisdiction leverage limits: 50:1 major, 20:1 minor', () => {
    const { engine, c } = setup()
    engine.fundFx(c.id, 50_000)
    const major = engine.openFxPosition(c.id, 'eurusd', 'long', 100_000)
    expect(major.marginMinor).toBe(2_000)
    const minor = engine.openFxPosition(c.id, 'nzdusd', 'long', 100_000)
    expect(minor.marginMinor).toBe(5_000)
  })

  it('rejects unknown pairs, bad sides and unaffordable margin', () => {
    const { engine, c } = setup()
    engine.fundFx(c.id, 10_000)
    expect(codeOf(() => engine.openFxPosition(c.id, 'usdjpy', 'long', 100_000))).toBe('NOT_FOUND')
    expect(codeOf(() => engine.openFxPosition(c.id, 'eurusd', 'sideways' as never, 100_000))).toBe('INVALID_AMOUNT')
    expect(codeOf(() => engine.openFxPosition(c.id, 'eurusd', 'long', 100_000_000))).toBe('INSUFFICIENT_FUNDS')
    expect(codeOf(() => engine.openFxPosition(c.id, 'eurusd', 'long', 0))).toBe('INVALID_AMOUNT')
  })
})

describe('FX positions and P/L', () => {
  it('tracks unrealized P/L consistent with the price formula', () => {
    const { engine, c } = setup()
    engine.fundFx(c.id, 50_000)
    const pos = engine.openFxPosition(c.id, 'eurusd', 'long', 100_000)
    engine.market.advance(5)
    const view = engine.fxPositions(c.id)[0]
    const expected = Math.round(((view.currentPriceMilli - view.entryPriceMilli) * view.unitsMicro) / 1e9)
    expect(view.unrealizedMinor).toBe(expected)
    expect(pos.unitsMicro).toBeGreaterThan(0)
  })

  it('settles long and short positions with margin release and realized P/L', () => {
    const { engine, c } = setup()
    engine.fundFx(c.id, 100_000)
    const long = engine.openFxPosition(c.id, 'eurusd', 'long', 100_000)
    const short = engine.openFxPosition(c.id, 'gbpusd', 'short', 100_000)
    expect(engine.fxValuation(c.id).marginUsedMinor).toBe(long.marginMinor + short.marginMinor)
    engine.market.advance(5)
    const cashBefore = engine.fxBalance(c.id)
    const closedLong = engine.closeFxPosition(c.id, long.id)
    expect(engine.fxBalance(c.id)).toBe(cashBefore + long.marginMinor + closedLong.realizedMinor)
    const closedShort = engine.closeFxPosition(c.id, short.id)
    const longGain = closedLong.realizedMinor
    const shortGain = closedShort.realizedMinor
    expect(engine.fxTrades(c.id).filter((t) => t.kind === 'fx-close')).toHaveLength(2)
    expect(longGain).not.toBe(shortGain)
    expect(engine.ledger.totalNet()).toBe(0)
  })

  it('keeps FX losses inside the FX account, away from managed portfolios', () => {
    const { engine, c } = setup()
    engine.fundFx(c.id, 20_000)
    const managedValueBefore = engine.overview(c.id).managed.reduce((s, m) => s + m.valueMinor, 0)
    const pos = engine.openFxPosition(c.id, 'eurusd', 'short', 500_000)
    const closed = engine.closeFxPosition(c.id, pos.id)
    expect(engine.fxBalance(c.id)).toBe(20_000 + closed.realizedMinor)
    const managedValueAfter = engine.overview(c.id).managed.reduce((s, m) => s + m.valueMinor, 0)
    expect(managedValueAfter).toBe(managedValueBefore)
  })

  it('reports equity, free margin and margin level', () => {
    const { engine, c } = setup()
    engine.fundFx(c.id, 50_000)
    expect(engine.fxValuation(c.id).marginLevelPct).toBeNull()
    engine.openFxPosition(c.id, 'eurusd', 'long', 100_000)
    const v = engine.fxValuation(c.id)
    expect(v.equityMinor).toBe(v.cashMinor + v.marginUsedMinor + v.unrealizedMinor)
    expect(v.freeMarginMinor).toBe(v.cashMinor + v.unrealizedMinor)
    expect(v.marginLevelPct).toBeGreaterThan(100)
  })
})

describe('FX stops and risk controls', () => {
  it('closes positions when price crosses the stop-loss or take-profit', () => {
    const { engine, c } = setup()
    engine.fundFx(c.id, 50_000)
    const current = engine.fxPriceMilli('eurusd')
    const pos = engine.openFxPosition(c.id, 'eurusd', 'long', 100_000)
    engine.setFxStops(c.id, pos.id, { stopLossPrice: (current + 500) / 1000 })
    const closed = engine.evaluateFxStops(c.id)
    expect(closed).toHaveLength(1)
    expect(engine.fxPositions(c.id)).toHaveLength(0)
  })

  it('leaves healthy positions untouched and supports clearing stops', () => {
    const { engine, c } = setup()
    engine.fundFx(c.id, 50_000)
    const pos = engine.openFxPosition(c.id, 'eurusd', 'long', 100_000)
    expect(engine.evaluateFxStops(c.id)).toHaveLength(0)
    engine.setFxStops(c.id, pos.id, { takeProfitPrice: 5 })
    engine.setFxStops(c.id, pos.id, { stopLossPrice: null, takeProfitPrice: null })
    expect(engine.fxPositions(c.id)[0].stopLossMilli).toBeNull()
    expect(engine.fxPositions(c.id)[0].takeProfitMilli).toBeNull()
  })

  it('flags margin call territory when equity thins against used margin', () => {
    const { engine, c } = setup()
    engine.fundFx(c.id, 3_000)
    engine.openFxPosition(c.id, 'eurusd', 'long', 150_000)
    const v = engine.fxValuation(c.id)
    if (v.marginLevelPct != null && v.marginLevelPct < 150) {
      expect(engine.fxRiskAlerts(c.id).length).toBeGreaterThan(0)
    } else {
      expect(engine.fxRiskAlerts(c.id)).toHaveLength(0)
    }
  })
})

describe('FX integration with the unified platform', () => {
  it('includes FX equity in total wealth and classifies activity', () => {
    const { engine, c } = setup()
    engine.fundFx(c.id, 50_000)
    engine.openFxPosition(c.id, 'eurusd', 'long', 100_000)
    const ov = engine.overview(c.id)
    expect(ov.fxEquityMinor).toBe(50_000)
    expect(engine.activity(c.id).some((a) => a.kind === 'fx')).toBe(true)
  })

  it('evaluates stops inside runMonth', () => {
    const { engine, c } = setup()
    engine.fundFx(c.id, 50_000)
    const pos = engine.openFxPosition(c.id, 'eurusd', 'long', 100_000)
    engine.setFxStops(c.id, pos.id, { takeProfitPrice: 0.0001 })
    const summary = engine.runMonth(c.id)
    expect(summary.fxStopsClosed).toBe(1)
    expect(engine.fxPositions(c.id)).toHaveLength(0)
  })

  it('keeps the ledger balanced through heavy FX churn', () => {
    const { engine, customerId } = createDemoEngine()
    engine.fundFx(customerId, 20_000)
    const p1 = engine.openFxPosition(customerId, 'gbpusd', 'short', 80_000)
    engine.closeFxPosition(customerId, p1.id)
    const p2 = engine.openFxPosition(customerId, 'audusd', 'long', 60_000, { takeProfitPrice: 99 })
    engine.runMonth(customerId)
    expect(engine.ledger.totalNet()).toBe(0)
    expect(engine.fxPositions(customerId).length).toBeLessThanOrEqual(2)
    expect(p2).toBeDefined()
  })
})
