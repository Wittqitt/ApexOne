import { CURRENCY_PAIRS, SECURITIES, pairById, securityById } from '@apex/config'

export class MarketSimulator {
  private step = 0

  constructor(private seed = 7) {}

  advance(count = 1): void {
    if (!Number.isInteger(count) || count < 1) throw new Error('advance count must be a positive integer')
    this.step += count
  }

  currentStep(): number {
    return this.step
  }

  private gauss(index: number, step: number): number {
    let t = (this.seed + index * 7919 + step * 104729) >>> 0
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    const u = ((r ^ (r >>> 14)) >>> 0) / 4294967296
    return (u + u - 1) * 1.732
  }

  price(securityId: string, stepOffset = 0): number {
    const def = securityById(securityId)
    const index = SECURITIES.findIndex((s) => s.id === securityId)
    const step = this.step + stepOffset
    if (def.vol === 0) return def.price
    return def.price * Math.exp((def.drift - (def.vol * def.vol) / 2) * step + def.vol * this.gauss(index, step))
  }

  priceCents(securityId: string): number {
    return Math.round(this.price(securityId) * 100)
  }

  fxPrice(pairId: string, stepOffset = 0): number {
    const def = pairById(pairId)
    const index = SECURITIES.length + CURRENCY_PAIRS.findIndex((p) => p.id === pairId)
    const step = this.step + stepOffset
    if (def.vol === 0) return def.price
    return def.price * Math.exp((def.drift - (def.vol * def.vol) / 2) * step + def.vol * this.gauss(index, step))
  }

  fxPriceMilli(pairId: string): number {
    return Math.round(this.fxPrice(pairId) * 1000)
  }

  exportState(): { seed: number; step: number } {
    return { seed: this.seed, step: this.step }
  }

  loadState(state: { seed: number; step: number }): void {
    this.seed = state.seed
    this.step = state.step
  }
}
