import { useState } from 'react'
import { useStore } from '../store.js'
import { Card, Table, Button, Chip, fmt } from '../ui.js'

export default function Transactions() {
  const { engine, bump } = useStore()
  const customers = engine.allCustomers()
  const ops = engine.allOps()
  const [filter, setFilter] = useState('all')
  const shown = filter === 'all' ? ops : ops.filter((o) => o.kind === filter)
  const kinds = ['all', ...new Set(ops.map((o) => o.kind))]
  const name = (id: string) => customers.find((c) => c.id === id)?.name ?? id

  const act = (fn: () => void) => {
    try {
      fn()
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'Operation failed')
    }
    bump()
  }

  return (
    <div className="page">
      <Card
        title="Deposit & withdrawal monitor"
        subtitle="Confirm pending operations after simulated settlement. Confirmations post to the ledger."
        right={
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        }
      >
        <Table head={['ID', 'Customer', 'Kind', 'Amount', 'Method / destination', 'Status', 'Action']}>
          {shown.map((o) => (
            <tr key={o.id}>
              <td className="small muted">{o.id}</td>
              <td>{name(o.customerId)}</td>
              <td><Chip kind={o.kind} /></td>
              <td className="right">{fmt(o.amountMinor)}</td>
              <td className="small muted">
                {'method' in o ? o.method : 'destination' in o ? o.destination : '—'}
              </td>
              <td>{o.status}</td>
              <td>
                {o.status === 'pending' && o.kind === 'deposit' && (
                  <Button variant="primary" onClick={() => act(() => engine.confirmDeposit(o.id))}>Confirm</Button>
                )}
                {o.status === 'processing' && o.kind === 'withdrawal' && (
                  <Button variant="primary" onClick={() => act(() => engine.confirmWithdrawal(o.id))}>Complete</Button>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  )
}
