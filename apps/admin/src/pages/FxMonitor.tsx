import { useStore } from '../store.js'
import { Card, Table, Button, Stat, fmt, cls } from '../ui.js'

export default function FxMonitor() {
  const { engine, bump } = useStore()
  const customers = engine.allCustomers()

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
        title="Risk desk controls"
        subtitle="Progress simulated time, evaluate stop-loss / take-profit orders and enforce stop-outs on margin calls"
        right={
          <div className="btn-row">
            <Button variant="ghost" onClick={() => act(() => engine.advanceDay())}>Advance 1 day</Button>
          </div>
        }
      >
        <p className="muted small">
          Margin call threshold {`<` }100% blocks new positions; stop-out closes the largest losing
          position while margin level stays {`<` }50% (largest-loser-first, negative-balance protected).
        </p>
      </Card>
      {customers.map((c) => {
        const v = engine.fxValuation(c.id)
        const positions = engine.fxPositions(c.id)
        const alerts = engine.fxRiskAlerts(c.id)
        const level = v.marginLevelPct
        return (
          <Card key={c.id} title={`FX account — ${c.name}`} subtitle={`Customer ${c.id}`}>
            <div className="stat-grid">
              <Stat label="Cash" value={fmt(v.cashMinor)} />
              <Stat label="Margin used" value={fmt(v.marginUsedMinor)} />
              <Stat label="Unrealized P/L" value={fmt(v.unrealizedMinor)} tone={v.unrealizedMinor >= 0 ? 'good' : 'bad'} />
              <Stat label="Equity" value={fmt(v.equityMinor)} />
              <Stat label="Margin level" value={level == null ? '—' : `${level.toFixed(0)}%`} tone={level == null ? undefined : level < 50 ? 'bad' : level < 150 ? 'warn' : 'good'} />
            </div>
            {alerts.length > 0 && (
              <div className={cls(alerts.some((a) => a.level === 'critical') ? 'banner-bad' : 'banner-warn')}>
                {alerts.map((a) => a.message).join(' · ')}
              </div>
            )}
            <div className="btn-row">
              <Button variant="danger" onClick={() => act(() => engine.enforceFxStopOut(c.id))}>
                Enforce stop-out
              </Button>
            </div>
            {positions.length > 0 && (
              <Table head={['Pair', 'Side', 'Notional', 'Entry', 'Current', 'Unrealized', 'SL', 'TP', 'Action']}>
                {positions.map((p) => (
                  <tr key={p.id}>
                    <td>{p.pairName}</td>
                    <td>{p.side}</td>
                    <td className="right">{fmt(Math.round((p.unitsMicro * p.currentPriceMilli) / 1e7))}</td>
                    <td>{(p.entryPriceMilli / 1000).toFixed(4)}</td>
                    <td>{(p.currentPriceMilli / 1000).toFixed(4)}</td>
                    <td className={'right ' + (p.unrealizedMinor >= 0 ? 'pos' : 'neg')}>{fmt(p.unrealizedMinor)}</td>
                    <td>{p.stopLossMilli == null ? '—' : (p.stopLossMilli / 1000).toFixed(4)}</td>
                    <td>{p.takeProfitMilli == null ? '—' : (p.takeProfitMilli / 1000).toFixed(4)}</td>
                    <td>
                      <Button
                        variant="danger"
                        onClick={() => {
                          try {
                            engine.closeFxPosition(c.id, p.id)
                          } catch (e) {
                            window.alert(e instanceof Error ? e.message : 'Close failed')
                          }
                          bump()
                        }}
                      >
                        Close
                      </Button>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        )
      })}
    </div>
  )
}
