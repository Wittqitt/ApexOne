import { describe, expect, it } from 'vitest'
import { ApexEngine, createDemoEngine } from '../src/engine.js'

function codeOf(fn: () => unknown): string {
  try {
    fn()
    return ''
  } catch (e) {
    return (e as { code?: string }).code ?? ''
  }
}

describe('Milestone 8: external provider fills', () => {
  it('imports a buy fill at the provider price and maps symbol to security', () => {
    const { engine, customerId } = createDemoEngine()
    engine.fundBrokerage(customerId, 100_000)
    const before = engine.brokerageBalance(customerId)
    const order = engine.importExternalFill(customerId, {
      provider: 'alpaca',
      executionId: 'exec-1',
      symbol: 'AAPL',
      side: 'buy',
      qty: 2,
      price: 213.07,
    })
    expect(order.status).toBe('filled')
    expect(order.unitsMicro).toBe(2_000_000)
    expect(order.amountMinor).toBe(42_614)
    expect(engine.brokerageBalance(customerId)).toBe(before - 42_614)
    const aapl = engine.brokeragePositions(customerId).find((p) => p.securityId === 'aapl')
    expect(aapl?.unitsMicro).toBe(2_000_000)
  })

  it('is idempotent by provider execution id', () => {
    const { engine, customerId } = createDemoEngine()
    engine.fundBrokerage(customerId, 100_000)
    const fill = { provider: 'ibkr', executionId: 'X1', symbol: 'MSFT', side: 'buy' as const, qty: 1, price: 448.12 }
    const first = engine.importExternalFill(customerId, fill)
    const again = engine.importExternalFill(customerId, fill)
    expect(again.id).toBe(first.id)
    expect(engine.brokerageOrders(customerId).filter((o) => o.idempotencyKey === 'ext:ibkr:X1')).toHaveLength(1)
  })

  it('imports a sell fill with T+1 settlement and rejects oversells', () => {
    const { engine, customerId } = createDemoEngine()
    engine.fundBrokerage(customerId, 200_000)
    engine.importExternalFill(customerId, { provider: 'alpaca', executionId: 'B1', symbol: 'NVDA', side: 'buy', qty: 10, price: 142.44 })
    const sell = engine.importExternalFill(customerId, { provider: 'alpaca', executionId: 'S1', symbol: 'NVDA', side: 'sell', qty: 4, price: 150 })
    expect(sell.side).toBe('sell')
    expect(sell.unitsMicro).toBe(4_000_000)
    expect(engine.brokerageValue(customerId).unsettledMinor).toBe(60_000)
    expect(codeOf(() => engine.importExternalFill(customerId, { provider: 'alpaca', executionId: 'S2', symbol: 'NVDA', side: 'sell', qty: 100, price: 150 }))).toBe('INSUFFICIENT_FUNDS')
  })

  it('validates fill data and unknown symbols', () => {
    const { engine, customerId } = createDemoEngine()
    engine.fundBrokerage(customerId, 100_000)
    expect(codeOf(() => engine.importExternalFill(customerId, { provider: 'alpaca', executionId: 'E', symbol: 'AAPL', side: 'buy', qty: 0, price: 100 }))).toBe('INVALID_AMOUNT')
    expect(codeOf(() => engine.importExternalFill(customerId, { provider: 'alpaca', executionId: 'E', symbol: 'AAPL', side: 'buy', qty: 1, price: -5 }))).toBe('INVALID_AMOUNT')
    expect(codeOf(() => engine.importExternalFill(customerId, { provider: 'alpaca', executionId: 'E', symbol: 'BOGUS', side: 'buy', qty: 1, price: 10 }))).toBe('NOT_FOUND')
    expect(codeOf(() => engine.importExternalFill(customerId, { provider: '', executionId: 'E', symbol: 'AAPL', side: 'buy', qty: 1, price: 10 }))).toBe('INVALID_AMOUNT')
  })

  it('persists imported fills through the state round-trip', () => {
    const { engine, customerId } = createDemoEngine()
    engine.fundBrokerage(customerId, 200_000)
    engine.importExternalFill(customerId, { provider: 'bybit', executionId: 'Z9', symbol: 'SPY', side: 'buy', qty: 3, price: 598.25 })
    const restored = ApexEngine.fromState(engine.exportState())
    const again = restored.importExternalFill(customerId, { provider: 'bybit', executionId: 'Z9', symbol: 'SPY', side: 'buy', qty: 3, price: 598.25 })
    expect(again.idempotencyKey).toBe('ext:bybit:Z9')
    expect(restored.brokerageOrders(customerId).filter((o) => o.securityId === 'spy')).toHaveLength(1)
  })
})
