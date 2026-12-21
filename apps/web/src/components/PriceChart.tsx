import React, { useEffect, useRef } from 'react'
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  ColorType,
  type UTCTimestamp,
  type IChartApi,
} from 'lightweight-charts'

export interface ChartCandle {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume?: number
}

const UP = '#1a7f4b'
const DOWN = '#c0392b'

export function PriceChart({ candles, height = 300, label }: { candles: ChartCandle[]; height?: number; label: string }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || candles.length === 0) return
    const chart: IChartApi = createChart(el, {
      width: el.clientWidth,
      height,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: '#5d6b82', fontSize: 11 },
      grid: {
        vertLines: { color: 'rgba(93, 107, 130, 0.14)' },
        horzLines: { color: 'rgba(93, 107, 130, 0.14)' },
      },
      rightPriceScale: { borderColor: '#e3e7ee' },
      timeScale: { borderColor: '#e3e7ee', timeVisible: false },
      crosshair: { mode: 1 },
    })
    const series = chart.addSeries(CandlestickSeries, {
      upColor: UP,
      downColor: DOWN,
      wickUpColor: UP,
      wickDownColor: DOWN,
      borderVisible: false,
    })
    series.setData(
      candles.map((c) => ({ time: c.time as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close })),
    )
    if (candles.some((c) => typeof c.volume === 'number' && c.volume > 0)) {
      const volume = chart.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'volume' })
      chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })
      volume.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume ?? 0,
          color: c.close >= c.open ? 'rgba(26, 127, 75, 0.4)' : 'rgba(192, 57, 43, 0.4)',
        })),
      )
    }
    chart.timeScale().fitContent()
    const observer = new ResizeObserver(() => chart.applyOptions({ width: el.clientWidth }))
    observer.observe(el)
    return () => {
      observer.disconnect()
      chart.remove()
    }
  }, [candles, height])

  if (candles.length === 0) {
    return <p className="muted small">No chart data available.</p>
  }
  return <div ref={ref} className="price-chart" style={{ height }} role="img" aria-label={label} />
}
