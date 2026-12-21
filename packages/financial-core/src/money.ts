import type { Minor } from '@apex/types'

export function toMinor(dollars: number): Minor {
  return Math.round(dollars * 100)
}

export function fromMinor(m: Minor): number {
  return m / 100
}

export function assertInt(n: number, label: string): void {
  if (!Number.isInteger(n)) {
    throw new Error(`${label} must be an integer number of minor units, got ${n}`)
  }
}

export function fmtMinor(m: Minor): string {
  const sign = m < 0 ? '-' : ''
  const abs = Math.abs(Math.round(m))
  const dollars = Math.floor(abs / 100)
  const cents = String(abs % 100).padStart(2, '0')
  return `${sign}$${dollars.toLocaleString('en-US')}.${cents}`
}

export function scaledValue(unitsMicro: number, unitPriceCents: number): Minor {
  return Math.round((unitsMicro * unitPriceCents) / 1_000_000)
}
