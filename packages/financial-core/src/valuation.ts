import type { Minor } from '@apex/types'
import { scaledValue } from './money.js'

export interface PricedLot {
  securityId: string
  unitsMicro: number
  costMinor: Minor
}

export function lotValueMinor(lot: PricedLot, priceCents: number): Minor {
  return scaledValue(lot.unitsMicro, priceCents)
}

export function syntheticHistory(
  seed: number,
  endValueMinor: Minor,
  points = 24,
): { t: string; v: Minor }[] {
  let s = seed >>> 0
  const rnd = () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
  const out: { t: string; v: Minor }[] = []
  let v = endValueMinor
  const now = new Date()
  for (let i = 0; i < points; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - (points - 1 - i), 1)
    out.push({ t: d.toISOString().slice(0, 7), v: Math.round(v) })
    v = v / (1 + (rnd() - 0.45) * 0.02)
  }
  return out
}
