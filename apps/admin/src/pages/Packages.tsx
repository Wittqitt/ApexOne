import { useStore } from '../store.js'
import { Card, Table, fmt } from '../ui.js'

export default function Packages() {
  const { engine } = useStore()
  const pkgs = engine.packages()

  return (
    <div className="page">
      <Card title="Investment package configuration" subtitle="Configuration-driven strategy definitions (read-only)">
        <Table head={['Code', 'Name', 'Risk', 'Minimum', 'Annual fee', 'Target allocation']}>
          {pkgs.map((p) => (
            <tr key={p.id}>
              <td>{p.id}</td>
              <td>{p.name}</td>
              <td>{p.riskLevel}</td>
              <td className="right">{fmt(p.minimumMinor)}</td>
              <td className="right">{p.feeBpsAnnual == null ? 'Custom' : `${(p.feeBpsAnnual / 100).toFixed(2)}%`}</td>
              <td className="small muted">
                {p.targetAlloc.map((t) => `${t.securityId} ${t.weightPct}%`).join(' · ')}
              </td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Securities & simulated prices" subtitle="Deterministic market simulator; liquid flags govern brokerage eligibility">
        <Table head={['ID', 'Name', 'Asset class', 'Price', 'Liquid', 'Yield (bps/yr)']}>
          {engine.tradableSecurities().map((s) => (
            <tr key={s.id}>
              <td>{s.id}</td>
              <td>{s.name}</td>
              <td>{s.assetClass}</td>
              <td className="right">{(engine.priceCents(s.id) / 100).toFixed(2)}</td>
              <td>{s.liquid ? 'yes' : 'no'}</td>
              <td className="right">{s.yieldBps}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  )
}
