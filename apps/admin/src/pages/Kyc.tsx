import { useState } from 'react'
import { useStore } from '../store.js'
import { Card, Button, Table, ErrorText, fmt } from '../ui.js'

export default function Kyc() {
  const { engine, bump } = useStore()
  const applications = engine.listApplications()
  const [error, setError] = useState('')
  const [reasons, setReasons] = useState<Record<string, string>>({})

  function act(customerId: string, fn: () => void) {
    try {
      setError('')
      fn()
      bump()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const activeCount = engine.allCustomers().filter((c) => c.status === 'active').length

  return (
    <div className="page">
      <Card title="KYC review queue" subtitle={`${applications.length} application(s) pending · ${activeCount} active customer(s)`}>
        <ErrorText>{error}</ErrorText>
        {applications.length === 0 ? (
          <p className="muted">
            New applications submitted in the customer app appear here for review. Approving opens
            the account and seeds the financial profile; declining requires a reason, which is sent
            to the applicant as a notification.
          </p>
        ) : (
          <Table head={['Applicant', 'Email', 'DOB', 'Citizenship', 'Employment', 'Income', 'Experience', 'Risk', 'ID', 'Decision']}>
            {applications.map((app) => (
              <tr key={app.customer.id}>
                <td>{app.customer.name}</td>
                <td className="small muted">{app.customer.email}</td>
                <td>{app.profile.dateOfBirth || '—'}</td>
                <td>{app.profile.citizenship}</td>
                <td>{app.profile.employmentStatus || '—'}</td>
                <td className="right">{fmt(app.profile.annualIncomeMinor)}</td>
                <td>{app.profile.investmentExperience}</td>
                <td>{app.profile.riskTolerance}</td>
                <td className="small muted">{app.profile.documentType || '—'} · ••{app.profile.ssnLast4}</td>
                <td>
                  <div className="btn-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                    <Button onClick={() => act(app.customer.id, () => engine.approveApplication(app.customer.id))}>
                      Approve
                    </Button>
                    <Button
                      variant="danger"
                      disabled={!(reasons[app.customer.id] ?? '').trim()}
                      onClick={() =>
                        act(app.customer.id, () =>
                          engine.rejectApplication(app.customer.id, reasons[app.customer.id].trim()),
                        )
                      }
                    >
                      Decline
                    </Button>
                  </div>
                  <input
                    style={{ marginTop: 6, width: '100%' }}
                    placeholder="Decline reason"
                    value={reasons[app.customer.id] ?? ''}
                    onChange={(e) => setReasons({ ...reasons, [app.customer.id]: e.target.value })}
                  />
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="Customer account status" subtitle="Every registered customer and their current KYC state">
        <Table head={['Customer', 'Email', 'Status', 'Rejection reason', 'Opened']}>
          {engine.allCustomers().map((c) => (
            <tr key={c.id}>
              <td>{c.name}</td>
              <td className="small muted">{c.email}</td>
              <td>{c.status}</td>
              <td className="small muted">{c.rejectionReason ?? '—'}</td>
              <td className="small muted">{new Date(c.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  )
}
