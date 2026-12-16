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
  variant = 'primary',
  disabled,
  type = 'button',
}: {
  children: React.ReactNode
  onClick?: () => void
  variant?: 'primary' | 'gold' | 'ghost' | 'danger'
  disabled?: boolean
  type?: 'button' | 'submit'
}) {
  return (
    <button type={type} className={cls('btn', variant)} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}

export function Stat({
  label,
  value,
  sub,
  tone,
}: {
  label: string
  value: string
  sub?: string
  tone?: 'pos' | 'neg'
}) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className={cls('stat-value', tone)}>{value}</span>
      {sub && <span className="muted small">{sub}</span>}
    </div>
  )
}

export function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}

export function ErrorText({ children }: { children?: React.ReactNode }) {
  if (!children) return null
  return <p className="error">{children}</p>
}

export function Modal({
  open,
  title,
  children,
  onCancel,
  onConfirm,
  confirmLabel = 'Confirm',
}: {
  open: boolean
  title: string
  children: React.ReactNode
  onCancel: () => void
  onConfirm: () => void
  confirmLabel?: string
}) {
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

export function Chip({ kind }: { kind: string }) {
  return <span className={`chip chip-${kind}`}>{kind}</span>
}

export function Disclaimer() {
  return (
    <p className="disclaimer">
      Simulated prototype — no real money, orders, custody or advice. V0 of the Apex One
      roadmap; see documentation/product for the full specification.
    </p>
  )
}
