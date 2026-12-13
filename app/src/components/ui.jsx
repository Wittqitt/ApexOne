import React, { useState } from 'react'
import { cls } from '../utils.js'

export function Card({ title, subtitle, right, children, className }) {
  return (
    <section className={cls('card', className)}>
      {(title || right) && (
        <header className="card-head">
          <div>
            {title && <h3>{title}</h3>}
            {subtitle && <p className="muted small">{subtitle}</p>}
          </div>
          {right}
        </header>
      )}
      {children}
    </section>
  )
}

export function Button({ children, onClick, variant = 'primary', disabled, type = 'button', className }) {
  return (
    <button type={type} className={cls('btn', variant, className)} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}

export function Stat({ label, value, sub, tone }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className={cls('stat-value', tone)}>{value}</span>
      {sub && <span className="muted small">{sub}</span>}
    </div>
  )
}

export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={active === t.id}
          className={cls('tab', active === t.id && 'active')}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function Donut({ items, size = 180, thickness = 26, center }) {
  const total = items.reduce((s, i) => s + i.value, 0) || 1
  const r = (size - thickness) / 2
  const c = 2 * Math.PI * r
  let offset = 0
  return (
    <div className="donut-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {items.map((it) => {
            const frac = it.value / total
            const dash = frac * c
            const el = (
              <circle
                key={it.name}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={it.color || '#334155'}
                strokeWidth={thickness}
                strokeDasharray={`${dash} ${c - dash}`}
                strokeDashoffset={-offset}
              />
            )
            offset += dash
            return el
          })}
        </g>
        {center && (
          <text x="50%" y="47%" textAnchor="middle" className="donut-center-big">
            {center.big}
          </text>
        )}
        {center && (
          <text x="50%" y="60%" textAnchor="middle" className="donut-center-small">
            {center.small}
          </text>
        )}
      </svg>
      <ul className="legend">
        {items.map((it) => (
          <li key={it.name}>
            <span className="dot" style={{ background: it.color || '#334155' }} />
            <span className="legend-name">{it.name}</span>
            <span className="muted">{((it.value / total) * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function LineChart({ points, height = 220 }) {
  const w = 640
  const h = height
  const pad = { l: 8, r: 8, t: 10, b: 20 }
  if (!points || points.length < 2) return null
  const vals = points.map((p) => p.v)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const span = max - min || 1
  const x = (i) => pad.l + (i / (points.length - 1)) * (w - pad.l - pad.r)
  const y = (v) => pad.t + (1 - (v - min) / span) * (h - pad.t - pad.b)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  const area = `${path} L${x(points.length - 1).toFixed(1)},${h - pad.b} L${x(0).toFixed(1)},${h - pad.b} Z`
  const up = vals[vals.length - 1] >= vals[0]
  const stroke = up ? '#10b981' : '#ef4444'
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="linechart" preserveAspectRatio="none">
      <path d={area} fill={stroke} opacity="0.08" />
      <path d={path} fill="none" stroke={stroke} strokeWidth="2" />
      <text x={pad.l} y={h - 4} className="axis-label">
        {points[0].t}
      </text>
      <text x={w - pad.r} y={h - 4} textAnchor="end" className="axis-label">
        {points[points.length - 1].t}
      </text>
    </svg>
  )
}

export function Confirm({ open, title, children, onCancel, onConfirm, confirmLabel = 'Confirm' }) {
  const [_, noop] = useState(null)
  if (!open) return null
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <div className="modal-body">{children}</div>
        <div className="modal-actions">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  )
}

export function Disclaimer() {
  return (
    <p className="disclaimer">
      Prototype — simulated data only. Not investment advice, not an offer to buy or sell
      securities. Leveraged FX involves substantial risk of loss.
    </p>
  )
}
