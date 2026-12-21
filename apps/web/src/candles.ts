import type { ApexEngine } from '@apex/financial-core'
import type { ChartCandle } from './components/PriceChart.js'

const STEP_BASE_SECONDS = 1704067200

function barFromSamples(samples: number[], volume: number, step: number): ChartCandle {
  const open = samples[0]
  const close = samples[samples.length - 1]
  return {
    time: STEP_BASE_SECONDS + step * 86400,
    open,
    high: Math.max(...samples),
    low: Math.min(...samples),
    close,
    volume,
  }
}

export function simulatorSecurityCandles(engine: ApexEngine, securityId: string, count = 120): ChartCandle[] {
  const step = engine.marketStep()
  const start = Math.max(0, step - count + 1)
  const out: ChartCandle[] = []
  for (let s = start; s <= step; s++) {
    const rel = s - step
    const samples = [0, 0.25, 0.5, 0.75, 1].map((f) => engine.priceCentsAt(securityId, rel + f - 1) / 100)
    const jitter = Math.abs(Math.sin(s * 12.9898 + securityId.length * 7.13))
    out.push(barFromSamples(samples, Math.round(400_000 + 500_000 * jitter), s))
  }
  return out
}

export function simulatorPairCandles(engine: ApexEngine, pairId: string, count = 120): ChartCandle[] {
  const step = engine.marketStep()
  const start = Math.max(0, step - count + 1)
  const out: ChartCandle[] = []
  for (let s = start; s <= step; s++) {
    const rel = s - step
    const samples = [0, 0.25, 0.5, 0.75, 1].map((f) => engine.fxPriceAt(pairId, rel + f - 1))
    const jitter = Math.abs(Math.sin(s * 4.898 + pairId.length * 3.71))
    out.push(barFromSamples(samples, Math.round(50_000 + 90_000 * jitter), s))
  }
  return out
}
