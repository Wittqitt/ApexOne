import { useStore } from '../store.js'
import { Card, Table, fmt } from '../ui.js'

export default function Customers() {
  const { engine } = useStore()
  const customers = engine.allCustomers()

  return (
    <div className="page">
      <Card title="Customer administration" subtitle="Consolidated positions across every Apex One division">
        <Table head={['Customer', 'Email', 'Jurisdiction', 'Apex Cash', 'Managed', 'Brokerage', 'Retirement', 'FX equity', 'Total', 'Membership']}>
          {customers.map((c) => {
            const o = engine.overview(c.id)
            return (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td className="small muted">{c.email}</td>
                <td>{c.jurisdiction}</td>
                <td className="right">{fmt(o.cash.availableMinor)}</td>
                <td className="right">{fmt(o.managed.reduce((s, m) => s + m.valueMinor, 0))}</td>
                <td className="right">{fmt(o.brokerageValueMinor)}</td>
                <td className="right">{fmt(o.retirementValueMinor)}</td>
                <td className="right">{fmt(o.fxEquityMinor)}</td>
                <td className="right"><b>{fmt(o.totalMinor)}</b></td>
                <td>{engine.membershipPlan(c.id)}</td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Card title="Contribution plans" subtitle="Recurring instructions across customers">
        <Table head={['Customer', 'Amount', 'Frequency', 'Status', 'Next run (step)']}>
          {customers.flatMap((c) =>
            engine.contributionPlans(c.id).map((p) => (
              <tr key={p.id}>
                <td>{c.name}</td>
                <td className="right">{fmt(p.amountMinor)}</td>
                <td>{p.frequency}</td>
                <td>{p.status}</td>
                <td>{p.nextRunStep}</td>
              </tr>
            )),
          )}
        </Table>
      </Card>
    </div>
  )
}
