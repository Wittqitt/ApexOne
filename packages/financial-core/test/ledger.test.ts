import { describe, expect, it } from 'vitest'
import { Ledger, LedgerError } from '../src/ledger.js'

describe('Ledger', () => {
  it('posts balanced entries and computes balances', () => {
    const l = new Ledger()
    const { entry } = l.post({
      description: 'test',
      lines: [
        { accountId: 'a', amountMinor: 1000 },
        { accountId: 'b', amountMinor: -1000 },
      ],
    })
    expect(entry.status).toBe('posted')
    expect(l.balance('a')).toBe(1000)
    expect(l.balance('b')).toBe(-1000)
  })

  it('rejects unbalanced entries', () => {
    const l = new Ledger()
    expect(() =>
      l.post({
        description: 'bad',
        lines: [{ accountId: 'a', amountMinor: 1000 }],
      }),
    ).toThrowError(LedgerError)
    try {
      l.post({ description: 'bad', lines: [{ accountId: 'a', amountMinor: 1 }] })
    } catch (e) {
      expect((e as LedgerError).code).toBe('UNBALANCED')
    }
  })

  it('is idempotent on the same key', () => {
    const l = new Ledger()
    const lines = [
      { accountId: 'a', amountMinor: 500 },
      { accountId: 'b', amountMinor: -500 },
    ]
    const first = l.post({ description: 'x', lines, idempotencyKey: 'k1' })
    const second = l.post({ description: 'x', lines, idempotencyKey: 'k1' })
    expect(first.created).toBe(true)
    expect(second.created).toBe(false)
    expect(second.entry.id).toBe(first.entry.id)
    expect(l.balance('a')).toBe(500)
  })

  it('reverses with a mirrored entry and never mutates original lines', () => {
    const l = new Ledger()
    const lines = [
      { accountId: 'a', amountMinor: 700 },
      { accountId: 'b', amountMinor: -700 },
    ]
    const { entry } = l.post({ description: 'orig', lines })
    const originalLines = [...entry.lines]
    const rev = l.reverse(entry.id, 'customer cancelled')
    expect(rev.created).toBe(true)
    expect(l.balance('a')).toBe(0)
    expect(l.balance('b')).toBe(0)
    expect(entry.status).toBe('reversed')
    expect(entry.lines).toEqual(originalLines)
    expect(rev.entry.reversalOf).toBe(entry.id)
    expect(() => l.reverse(entry.id, 'again')).toThrowError(/already reversed/)
  })

  it('keeps the global ledger balanced across all entries', () => {
    const l = new Ledger()
    l.post({
      description: 'one',
      lines: [
        { accountId: 'a', amountMinor: 333 },
        { accountId: 'b', amountMinor: -333 },
      ],
    })
    l.post({
      description: 'two',
      lines: [
        { accountId: 'a', amountMinor: 12 },
        { accountId: 'c', amountMinor: -12 },
      ],
    })
    expect(l.totalNet()).toBe(0)
  })
})
