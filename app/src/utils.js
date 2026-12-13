export const fmtUSD = (n, opts = {}) =>
  n == null || isNaN(n)
    ? '—'
    : n.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: opts.cents === false ? 0 : 2,
      })

export const fmtNum = (n, d = 2) => (n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: d }))

export const fmtPct = (n) => (n == null ? '—' : `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`)

export const cls = (...xs) => xs.filter(Boolean).join(' ')

export function pnlColor(n) {
  if (n > 0) return 'pos'
  if (n < 0) return 'neg'
  return 'flat'
}

// pip value in USD for 1 pip move on `units` of a pair quoted like XXX/USD
// (prototype simplification: pairs quoted USD/XXX use inverted value)
export function pipValueUSD(pair, units) {
  const [base, quote] = pair.symbol.split('/')
  if (quote === 'USD') return pair.pip * units
  return (pair.pip / pair.price) * units
}

export function fxPnl(pair, pos, price) {
  const dir = pos.side === 'buy' ? 1 : -1
  const pips = ((price - pos.open) / pos.pip) * dir
  const usd = pips * pipValueUSD(pair, pos.units)
  return { pips, usd }
}
