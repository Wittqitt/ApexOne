import { describe, expect, it } from 'vitest'
import { createDemoEngine } from '../src/engine.js'

describe('Apex Control admin surface', () => {
  const { engine, customerId } = createDemoEngine()

  it('lists every customer and managed account across the platform', () => {
    expect(engine.allCustomers()).toHaveLength(1)
    expect(engine.allCustomers()[0]!.id).toBe(customerId)
    const accounts = engine.allManagedAccounts()
    expect(accounts.length).toBeGreaterThanOrEqual(4)
    expect(accounts.every((a) => a.ownerId === customerId)).toBe(true)
  })

  it('exposes all cash operations newest-first', () => {
    const ops = engine.allOps()
    expect(ops.length).toBeGreaterThan(5)
    for (let i = 1; i < ops.length; i++) {
      expect(ops[i - 1]!.createdAt).toBeGreaterThanOrEqual(ops[i]!.createdAt)
    }
  })

  it('reconciles every ledger account and journal entry to zero', () => {
    const accounts = engine.ledgerAccounts()
    expect(accounts.length).toBeGreaterThan(10)
    const positive = accounts.filter((a) => a.accountId.startsWith('cash:available'))
    expect(positive.length).toBeGreaterThan(0)
    expect(engine.ledger.totalNet()).toBe(0)
    for (const e of engine.journalEntries(500)) {
      const sum = e.lines.reduce((s, l) => s + l.amountMinor, 0)
      expect(sum).toBe(0)
    }
  })
})
