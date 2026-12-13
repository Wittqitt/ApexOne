import { useStore } from '../store.js'
import { Card, Table, Button, Chip, fmt } from '../ui.js'

export default function Managed() {
  const { engine, bump } = useStore()
  const customers = engine.allCustomers()
  const accounts = engine.allManagedAccounts()
  const name = (id: string) => customers.find((c) => c.id === id)?.name ?? id

  return (
    <div className="page">
      <Card
        title="Distribution declaration"
        subtitle="Declares distributions for every eligible managed account of a customer"
      >
        <Table head={['Customer', 'Accrued income', 'Action']}>
          {customers.map((c) => (
            <tr key={c.id}>
              <td>{c.name}</td>
              <td className="right">{fmt(engine.overview(c.id).incomeAccruedMinor)}</td>
              <td>
                <Button
                  variant="gold"
                  onClick={() => {
                    engine.declareDistributions(c.id)
                    bump()
                  }}
                >
                  Declare
                </Button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Managed account administration" subtitle="Every individual managed portfolio on the platform">
        <Table head={['Account', 'Customer', 'Package', 'Value', 'Unrealized', 'Income accrued', 'Preference']}>
          {accounts.map((a) => {
            const v = engine.portfolioValue(a.id, a.ownerId)
            return (
              <tr key={a.id}>
                <td className="small muted">{a.id}</td>
                <td>{name(a.ownerId)}</td>
                <td><Chip kind={a.packageId} /></td>
                <td className="right">{fmt(v.totalMinor)}</td>
                <td className={'right ' + (v.unrealizedMinor >= 0 ? 'pos' : 'neg')}>{fmt(v.unrealizedMinor)}</td>
                <td className="right">{fmt(a.incomeAccruedMinor)}</td>
                <td>{a.distributionPreference}</td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Card title="Fee history" subtitle="All management fee records across customers">
        <Table head={['Customer', 'Package', 'Value', 'Rate', 'Fee', 'Status']}>
          {customers.flatMap((c) =>
            engine.listFees(c.id).map((f) => (
              <tr key={f.id}>
                <td>{name(f.customerId)}</td>
                <td><Chip kind={f.packageId} /></td>
                <td className="right">{fmt(f.valueMinor)}</td>
                <td>{(f.feeBpsAnnual / 100).toFixed(2)}%</td>
                <td className="right">{fmt(f.amountMinor)}</td>
                <td>{f.status === 'billed' ? 'billed' : 'skipped — insufficient funds'}</td>
              </tr>
            )),
          )}
        </Table>
      </Card>
      <Card title="Distribution history" subtitle="All declared and paid distributions">
        <Table head={['Customer', 'Package', 'Gross', 'Net', 'Method', 'Status']}>
          {customers.flatMap((c) =>
            engine.listDistributions(c.id).map((d) => (
              <tr key={d.id}>
                <td>{name(d.customerId)}</td>
                <td><Chip kind={d.packageId} /></td>
                <td className="right">{fmt(d.grossMinor)}</td>
                <td className="right">{fmt(d.netMinor)}</td>
                <td>{d.method}</td>
                <td>{d.status}</td>
              </tr>
            )),
          )}
        </Table>
      </Card>
    </div>
  )
}
