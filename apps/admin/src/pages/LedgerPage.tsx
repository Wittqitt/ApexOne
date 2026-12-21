import { useStore } from '../store.js'
import { Card, Table, fmt } from '../ui.js'

export default function LedgerPage() {
  const { engine } = useStore()
  const accounts = engine.ledgerAccounts()
  const net = engine.ledger.totalNet()

  return (
    <div className="page">
      <div className={net === 0 ? 'banner-ok' : 'banner-bad'}>
        {net === 0
          ? `Reconciliation OK — total debits equal total credits across ${engine.ledger.allEntries().length} journal entries.`
          : `Reconciliation FAILURE — ledger net is ${fmt(net)}.`}
      </div>
      <Card title="Ledger account balances" subtitle="Every financial account touched by the journal, sorted by account id">
        <Table head={['Account', 'Balance']}>
          {accounts.map((a) => (
            <tr key={a.accountId}>
              <td className="small muted">{a.accountId}</td>
              <td className={'right ' + (a.balanceMinor < 0 ? 'neg' : '')}>{fmt(a.balanceMinor)}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  )
}
