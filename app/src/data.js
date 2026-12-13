// Seeded mock market data for the prototype. Nothing here is real market data.

export const STOCKS = [
  { symbol: 'VOO', name: 'Vanguard S&P 500 ETF', price: 512.4, type: 'ETF' },
  { symbol: 'QQQ', name: 'Invesco QQQ Trust', price: 478.15, type: 'ETF' },
  { symbol: 'VXUS', name: 'Vanguard Total Intl Stock', price: 61.22, type: 'ETF' },
  { symbol: 'BND', name: 'Vanguard Total Bond Market', price: 73.05, type: 'ETF' },
  { symbol: 'AAPL', name: 'Apple Inc.', price: 228.6, type: 'Stock' },
  { symbol: 'MSFT', name: 'Microsoft Corp.', price: 415.3, type: 'Stock' },
  { symbol: 'NVDA', name: 'NVIDIA Corp.', price: 121.85, type: 'Stock' },
  { symbol: 'JPM', name: 'JPMorgan Chase & Co.', price: 212.4, type: 'Stock' },
]

export const FX_PAIRS = [
  { symbol: 'EUR/USD', price: 1.0842, pip: 0.0001, major: true },
  { symbol: 'GBP/USD', price: 1.2716, pip: 0.0001, major: true },
  { symbol: 'USD/JPY', price: 154.32, pip: 0.01, major: true },
  { symbol: 'USD/CHF', price: 0.9012, pip: 0.0001, major: true },
  { symbol: 'AUD/USD', price: 0.6591, pip: 0.0001, major: true },
  { symbol: 'NZD/USD', price: 0.5988, pip: 0.0001, major: true },
  { symbol: 'USD/CAD', price: 1.3704, pip: 0.0001, major: true },
  { symbol: 'EUR/GBP', price: 0.8527, pip: 0.0001, major: false },
  { symbol: 'USD/MXN', price: 17.842, pip: 0.0001, major: false },
  { symbol: 'USD/SGD', price: 1.3452, pip: 0.0001, major: false },
]

export const FX_MAX_LEVERAGE = 30 // deliberately tighter than the 50:1 US retail cap

export const FUND = {
  name: 'Apex Endowment Fund (AEF)',
  nav: 24.86,
  inception: 'Mar 2024',
  minimum: 1000,
  strategy:
    'Endowment-style allocation across public and private markets, modeled on university' +
    ' endowment portfolios. Long horizon (5+ years). Private sleeves valued quarterly.',
  allocations: [
    { name: 'Public Equities', target: 30, color: '#2563eb' },
    { name: 'Fixed Income', target: 15, color: '#0ea5e9' },
    { name: 'Private Equity', target: 15, color: '#7c3aed' },
    { name: 'Venture Capital', target: 8, color: '#a855f7' },
    { name: 'Private Credit', target: 10, color: '#ec4899' },
    { name: 'Real Estate', target: 9, color: '#f59e0b' },
    { name: 'Infrastructure', target: 7, color: '#10b981' },
    { name: 'Special Situations', target: 6, color: '#64748b' },
  ],
}

export const SEED_STOCK_POSITIONS = [
  { symbol: 'VOO', shares: 12, cost: 498.2 },
  { symbol: 'AAPL', shares: 20, cost: 201.4 },
]

export const RETIREMENT_ACCOUNTS = [
  {
    id: 'ira-roth',
    kind: 'Roth IRA',
    provider: 'Apex One',
    value: 18450.32,
    note: 'Grown tax-free',
  },
  {
    id: 'ira-trad',
    kind: 'Traditional IRA',
    provider: 'Apex One',
    value: 9210.0,
    note: 'Rollover eligible',
  },
]

// 60 months of mock history for the whole portfolio
export function seedHistory(startValue, months = 60) {
  const pts = []
  let v = startValue
  let seed = 42
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  for (let i = months; i >= 0; i--) {
    const date = new Date()
    date.setMonth(date.getMonth() - i)
    pts.push({
      t: date.toISOString().slice(0, 7),
      v: Math.round(v),
    })
    v = v * (1 + (rand() - 0.42) * 0.035)
  }
  return pts
}
