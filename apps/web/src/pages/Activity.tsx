import React from 'react'
import { useStore } from '../store.js'
import { Card, Chip, Disclaimer, fmt, cls } from '../ui.js'

export default function Activity() {
  const { engine, customerId } = useStore()
  const rows = engine.activity(customerId)

  return (
    <div className="page">
      <Card title="Unified activity" subtitle="Every financial event across Apex Cash, managed portfolios and funds">
        {rows.length === 0 && <p className="muted">No activity yet.</p>}
        {rows.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Description</th>
                <th className="right">Apex Cash impact</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="muted">
                    {new Date(r.ts).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td>
                    <Chip kind={r.kind} />
                  </td>
                  <td>{r.description}</td>
                  <td className={cls('right', r.cashDeltaMinor > 0 ? 'pos' : r.cashDeltaMinor < 0 ? 'neg' : 'muted')}>
                    {r.cashDeltaMinor !== 0 ? fmt(r.cashDeltaMinor) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <Disclaimer />
    </div>
  )
}
