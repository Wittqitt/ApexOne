import React from 'react'

export function fmt(m: number): string {
  const sign = m < 0 ? '-' : ''
  const abs = Math.abs(Math.round(m))
  return `${sign}$${Math.floor(abs / 100).toLocaleString('en-US')}.${String(abs % 100).padStart(2, '0')}`
}

export function cls(...xs: (string | false | undefined)[]): string {
  return xs.filter(Boolean).join(' ')
}

export function Card({
  title,
  subtitle,
  right,
  children,
  className,
}: {
  title?: string
  subtitle?: string
  right?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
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

export function Button({
  children,
  onClick,
  variant = 'default',
  disabled,
  type = 'button',
}: {
  children: React.ReactNode
  onClick?: () => void
  variant?: 'default' | 'primary' | 'gold' | 'ghost' | 'danger'
  disabled?: boolean
  type?: 'button' | 'submit'
}) {
  return (
    <button type={type} className={cls('btn', variant !== 'default' && variant)} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' | 'warn' }) {
  return (
    <div className={cls('stat', tone && `stat-${tone}`)}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  )
}

export function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <table className="tbl">
      <thead>
        <tr>{head.map((h) => <th key={h}>{h}</th>)}</tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

export function Chip({ kind }: { kind: string }) {
  return <span className={`chip chip-${kind}`}>{kind}</span>
}

export function ErrorText({ children }: { children?: React.ReactNode }) {
  if (!children) return null
  return <p className="error-text">{children}</p>
}
