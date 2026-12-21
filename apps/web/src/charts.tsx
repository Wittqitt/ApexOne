import React from 'react'

export interface LinePoint {
  t: string
  v: number
}

export function LineChart({ points, height = 200 }: { points: LinePoint[]; height?: number }) {
  const w = 640
  const pad = { l: 8, r: 8, t: 10, b: 20 }
  if (!points || points.length < 2) return null
  const vals = points.map((p) => p.v)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const span = max - min || 1
  const x = (i: number) => pad.l + (i / (points.length - 1)) * (w - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - min) / span) * (height - pad.t - pad.b)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  const area = `${path} L${x(points.length - 1).toFixed(1)},${height - pad.b} L${x(0).toFixed(1)},${height - pad.b} Z`
  const up = vals[vals.length - 1] >= vals[0]
  const stroke = up ? '#157F3D' : '#B3261E'
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="linechart" preserveAspectRatio="none">
      <path d={area} fill={stroke} opacity="0.08" />
      <path d={path} fill="none" stroke={stroke} strokeWidth="2" />
      <text x={pad.l} y={height - 4} className="axis-label">
        {points[0].t}
      </text>
      <text x={w - pad.r} y={height - 4} textAnchor="end" className="axis-label">
        {points[points.length - 1].t}
      </text>
    </svg>
  )
}

export interface DonutItem {
  name: string
  value: number
  color: string
}

export function Donut({
  items,
  size = 170,
  thickness = 24,
  centerBig,
  centerSmall,
}: {
  items: DonutItem[]
  size?: number
  thickness?: number
  centerBig?: string
  centerSmall?: string
}) {
  const total = items.reduce((s, i) => s + i.value, 0) || 1
  const r = (size - thickness) / 2
  const c = 2 * Math.PI * r
  let offset = 0
  return (
    <div className="donut-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {items.map((it) => {
            const dash = (it.value / total) * c
            const el = (
              <circle
                key={it.name}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={it.color}
                strokeWidth={thickness}
                strokeDasharray={`${dash} ${c - dash}`}
                strokeDashoffset={-offset}
              />
            )
            offset += dash
            return el
          })}
        </g>
        {centerBig && (
          <text x="50%" y="48%" textAnchor="middle" className="donut-center-big">
            {centerBig}
          </text>
        )}
        {centerSmall && (
          <text x="50%" y="61%" textAnchor="middle" className="donut-center-small">
            {centerSmall}
          </text>
        )}
      </svg>
      <ul className="legend">
        {items.map((it) => (
          <li key={it.name}>
            <span className="dot" style={{ background: it.color }} />
            <span className="legend-name">{it.name}</span>
            <span className="muted">{((it.value / total) * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
