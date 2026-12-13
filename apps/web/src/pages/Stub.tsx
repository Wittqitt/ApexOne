import React from 'react'
import { Card, Disclaimer } from '../ui.js'

export default function Stub({
  title,
  version,
  items,
}: {
  title: string
  version: string
  items: string[]
}) {
  return (
    <div className="page">
      <Card title={title} subtitle={`Planned for ${version} of the Apex One roadmap`}>
        <p className="muted">
          This division is defined in the product specification and is scheduled after the
          financial foundation (Milestone 1) and investment income engine (Milestone 2).
        </p>
        <ul className="bullets">
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </Card>
      <Disclaimer />
    </div>
  )
}
