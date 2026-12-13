import React from 'react'
import { useStore } from '../store.js'
import { Card, Button, Disclaimer } from '../ui.js'

export default function Settings() {
  const { engine, customerId, reset } = useStore()
  const customer = engine.customer(customerId)

  return (
    <div className="page">
      <Card title="Profile" subtitle="Simulated account — registration and KYC arrive in V7">
        <table className="tbl kv-table">
          <tbody>
            <tr>
              <td>Name</td>
              <td>
                <b>{customer.name}</b>
              </td>
            </tr>
            <tr>
              <td>Email</td>
              <td>{customer.email}</td>
            </tr>
            <tr>
              <td>Jurisdiction</td>
              <td>{customer.jurisdiction}</td>
            </tr>
            <tr>
              <td>Customer ID</td>
              <td className="muted">{customer.id}</td>
            </tr>
          </tbody>
        </table>
      </Card>

      <Card title="Demo data">
        <p className="muted">
          The financial core runs entirely in memory for the prototype. Resetting reseeds the
          demo customer, balances, allocations and market history.
        </p>
        <Button variant="danger" onClick={reset}>
          Reset demo account
        </Button>
      </Card>
      <Disclaimer />
    </div>
  )
}
