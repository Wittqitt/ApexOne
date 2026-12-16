import { useState } from 'react'
import { useStore } from '../store.js'
import { Card, Table, fmt } from '../ui.js'

export default function Audit() {
  const { engine } = useStore()
  const entries = engine.journalEntries(300)
  const [selected, setSelected] = useState<string | null>(null)
  const entry = entries.find((e) => e.id === selected)

  return (
    <div className="page">
      <Card title="Journal audit log" subtitle="Immutable postings; reversals reference the entry they undo. Select a row for detail.">
        <Table head={['ID', 'Description', 'Status', 'Idempotency key', 'Reversal of', 'Amount check']}>
          {entries.map((e) => {
            const sum = e.lines.reduce((s, l) => s + l.amountMinor, 0)
            return (
              <tr key={e.id} onClick={() => setSelected(e.id === selected ? null : e.id)} style={{ cursor: 'pointer' }}>
                <td className="small muted">{e.id}</td>
                <td>{e.description}</td>
                <td>{e.status}</td>
                <td className="small muted">{e.idempotencyKey ?? '—'}</td>
                <td className="small muted">{e.reversalOf ?? '—'}</td>
                <td className={'right ' + (sum === 0 ? 'pos' : 'neg')}>{sum === 0 ? 'balanced' : fmt(sum)}</td>
              </tr>
            )
          })}
        </Table>
      </Card>
      {entry && (
        <Card title={`Journal detail — ${entry.id}`} subtitle={entry.description}>
          <Table head={['Account', 'Amount']}>
            {entry.lines.map((l, i) => (
              <tr key={i}>
                <td className="small muted">{l.accountId}</td>
                <td className="right">{fmt(l.amountMinor)}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </div>
  )
}
