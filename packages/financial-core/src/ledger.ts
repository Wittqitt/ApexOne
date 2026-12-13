import type { Minor } from '@apex/types'

export interface JournalLine {
  accountId: string
  amountMinor: Minor
}

export interface JournalEntry {
  id: string
  ts: number
  description: string
  lines: readonly JournalLine[]
  status: 'posted' | 'reversed'
  idempotencyKey?: string
  reversalOf?: string
}

export class LedgerError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

export class Ledger {
  private entries = new Map<string, JournalEntry>()
  private byKey = new Map<string, string>()
  private byAccount = new Map<string, Set<string>>()
  private seq = 1

  newId(prefix: string): string {
    return `${prefix}_${this.seq++}`
  }

  post(input: {
    description: string
    lines: JournalLine[]
    idempotencyKey?: string
    ts?: number
  }): { entry: JournalEntry; created: boolean } {
    if (input.idempotencyKey) {
      const existingId = this.byKey.get(input.idempotencyKey)
      if (existingId) {
        return { entry: this.entries.get(existingId)!, created: false }
      }
    }
    if (!input.lines.length) {
      throw new LedgerError('EMPTY_ENTRY', 'journal entry requires at least one line')
    }
    const sum = input.lines.reduce((s, l) => s + l.amountMinor, 0)
    if (sum !== 0) {
      throw new LedgerError('UNBALANCED', `journal entry does not balance (net ${sum})`)
    }
    const entry: JournalEntry = {
      id: this.newId('je'),
      ts: input.ts ?? Date.now(),
      description: input.description,
      lines: input.lines,
      status: 'posted',
      ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
    }
    this.entries.set(entry.id, entry)
    if (input.idempotencyKey) this.byKey.set(input.idempotencyKey, entry.id)
    for (const line of input.lines) {
      let set = this.byAccount.get(line.accountId)
      if (!set) {
        set = new Set()
        this.byAccount.set(line.accountId, set)
      }
      set.add(entry.id)
    }
    return { entry, created: true }
  }

  reverse(
    entryId: string,
    reason: string,
    idempotencyKey?: string,
  ): { entry: JournalEntry; created: boolean } {
    const original = this.entries.get(entryId)
    if (!original) throw new LedgerError('NOT_FOUND', `entry ${entryId} not found`)
    if (original.status === 'reversed') {
      throw new LedgerError('ALREADY_REVERSED', `entry ${entryId} is already reversed`)
    }
    const lines = original.lines.map((l) => ({
      accountId: l.accountId,
      amountMinor: -l.amountMinor as Minor,
    }))
    const res = this.post({
      description: `Reversal of ${entryId}: ${reason}`,
      lines,
      idempotencyKey,
    })
    if (res.created) {
      original.status = 'reversed'
      ;(res.entry as JournalEntry).reversalOf = entryId
    }
    return res
  }

  entry(id: string): JournalEntry | undefined {
    return this.entries.get(id)
  }

  balance(accountId: string): Minor {
    let sum = 0
    const ids = this.byAccount.get(accountId)
    if (!ids) return 0
    for (const id of ids) {
      for (const line of this.entries.get(id)!.lines) {
        if (line.accountId === accountId) sum += line.amountMinor
      }
    }
    return sum
  }

  entriesFor(accountId: string): JournalEntry[] {
    const ids = this.byAccount.get(accountId) ?? new Set<string>()
    return [...ids]
      .map((id) => this.entries.get(id)!)
      .sort((a, b) => a.ts - b.ts)
  }

  allEntries(): JournalEntry[] {
    return [...this.entries.values()]
  }

  accountBalances(): { accountId: string; balanceMinor: Minor }[] {
    return [...this.byAccount.keys()]
      .map((accountId) => ({ accountId, balanceMinor: this.balance(accountId) }))
      .sort((a, b) => a.accountId.localeCompare(b.accountId))
  }

  totalNet(): Minor {
    let sum = 0
    for (const e of this.entries.values()) {
      for (const l of e.lines) sum += l.amountMinor
    }
    return sum
  }

  exportState(): { seq: number; entries: JournalEntry[] } {
    return { seq: this.seq, entries: [...this.entries.values()] }
  }

  loadState(state: { seq: number; entries: JournalEntry[] }): void {
    this.entries.clear()
    this.byKey.clear()
    this.byAccount.clear()
    this.seq = state.seq
    for (const e of state.entries) {
      this.entries.set(e.id, e)
      if (e.idempotencyKey) this.byKey.set(e.idempotencyKey, e.id)
      for (const line of e.lines) {
        let set = this.byAccount.get(line.accountId)
        if (!set) {
          set = new Set()
          this.byAccount.set(line.accountId, set)
        }
        set.add(e.id)
      }
    }
  }
}
