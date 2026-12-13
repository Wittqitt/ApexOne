import { useStore } from '../store.js'
import { Card, Stat, Table, Button, fmt, cls } from '../ui.js'

export default function Dashboard({ go }: { go: (r: string) => void }) {
  const { engine, bump } = useStore()
  const customers = engine.allCustomers()
  const ops = engine.allOps()
  const pending = ops.filter((o) => o.status === 'pending' || o.status === 'processing')
  const net = engine.ledger.totalNet()
  const entries = engine.ledger.allEntries()
  const fxAlerts = customers.flatMap((c) => engine.fxRiskAlerts(c.id).map((a) => ({ customer: c.name, ...a })))
  const totalWealth = customers.reduce((s, c) => s + engine.overview(c.id).totalMinor, 0)
  const aum = engine.allManagedAccounts().reduce((s, a) => s + engine.portfolioValue(a.id, a.ownerId).totalMinor, 0)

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
      <div className="stat-grid">
        <Stat label="Customers" value={String(customers.length)} />
        <Stat label="Platform wealth" value={fmt(totalWealth)} />
        <Stat label="Managed AUM" value={fmt(aum)} />
        <Stat label="Pending cash ops" value={String(pending.length)} tone={pending.length ? 'warn' : undefined} />
      </div>
      <Card
        title="Operations controls"
        subtitle="Simulation clock and monthly cycle — market progress, fee billing, contributions, stops and settlement runs for every customer"
        right={
          <div className="btn-row">
            <Button variant="ghost" onClick={() => act(() => engine.advanceDay())}>Advance 1 day</Button>
            <Button variant="primary" onClick={() => act(() => engine.runMonthForAll())}>Run simulated month</Button>
          </div>
        }
      >
        <p className="muted small">
          Customer actions (deposits, withdrawals, trades, allocations) arrive here as pending work.
          Use these controls to progress time: daily settlement, FX stops and stop-outs, distribution
          payable dates, rollover expiries and brokerage T+1 settlement, plus the full monthly cycle
          (accruals, fee billing, contributions, membership billing).
        </p>
      </Card>
      <div className={net === 0 ? 'banner-ok' : 'banner-bad'}>
        {net === 0
          ? `Reconciliation OK — ledger balances to zero across ${entries.length} journal entries.`
          : `Reconciliation FAILURE — ledger net is ${fmt(net)}.`}
      </div>
      {fxAlerts.length > 0 && (
        <Card title="FX risk alerts">
          <Table head={['Customer', 'Level', 'Message']}>
            {fxAlerts.map((a, i) => (
              <tr key={i}>
                <td>{a.customer}</td>
                <td><span className={cls('chip', a.level === 'critical' ? 'chip-fee' : 'chip-cash')}>{a.level}</span></td>
                <td>{a.message}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      <Card
        title="Pending cash operations"
        subtitle="Deposits awaiting collection and withdrawals awaiting settlement"
        right={<Button variant="ghost" onClick={() => go('transactions')}>Open monitor</Button>}
      >
        {pending.length === 0 ? (
          <p className="muted">No pending operations.</p>
        ) : (
          <Table head={['ID', 'Customer', 'Kind', 'Amount', 'Status']}>
            {pending.map((o) => (
              <tr key={o.id}>
                <td className="small muted">{o.id}</td>
                <td>{customers.find((c) => c.id === o.customerId)?.name ?? o.customerId}</td>
                <td>{o.kind}</td>
                <td className="right">{fmt(o.amountMinor)}</td>
                <td>{o.status}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="Recent journal entries" subtitle="Latest 8 postings across all accounts" right={<Button variant="ghost" onClick={bump}>Refresh</Button>}>
        <Table head={['ID', 'Description', 'Status']}>
          {engine.journalEntries(8).map((e) => (
            <tr key={e.id}>
              <td className="small muted">{e.id}</td>
              <td>{e.description}</td>
              <td>{e.status}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  )
}
