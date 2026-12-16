import type { AssetClass, PackageCode, RiskLevel } from '@apex/types'

export interface CurrencyPairDef {
  id: string
  name: string
  base: string
  quote: string
  price: number
  vol: number
  drift: number
  major: boolean
  pipDecimalPlaces: number
}

export const CURRENCY_PAIRS: CurrencyPairDef[] = [
  { id: 'eurusd', name: 'EUR/USD', base: 'EUR', quote: 'USD', price: 1.085, vol: 0.0035, drift: 0.0002, major: true, pipDecimalPlaces: 4 },
  { id: 'gbpusd', name: 'GBP/USD', base: 'GBP', quote: 'USD', price: 1.27, vol: 0.004, drift: 0.0002, major: true, pipDecimalPlaces: 4 },
  { id: 'audusd', name: 'AUD/USD', base: 'AUD', quote: 'USD', price: 0.655, vol: 0.005, drift: 0.0001, major: true, pipDecimalPlaces: 4 },
  { id: 'nzdusd', name: 'NZD/USD', base: 'NZD', quote: 'USD', price: 0.602, vol: 0.0055, drift: 0.0001, major: false, pipDecimalPlaces: 4 },
]

export function pairById(id: string): CurrencyPairDef {
  const p = CURRENCY_PAIRS.find((p) => p.id === id)
  if (!p) throw new Error(`unknown currency pair: ${id}`)
  return p
}

export interface SecurityDef {
  id: string
  name: string
  assetClass: AssetClass
  price: number
  vol: number
  drift: number
  liquid: boolean
  valuationFrequency: 'daily' | 'quarterly'
  yieldBps: number
  /** Tradable instrument family. Omitted on legacy portfolio sleeves. */
  instrumentType?: 'stock' | 'etf' | 'bond' | 'future' | 'option' | 'sleeve'
  symbol?: string
  exchange?: string
}

export const SECURITIES: SecurityDef[] = [
  // Tradable demo instruments. Prices are deterministic simulation inputs, not quotes.
  { id: 'aapl', name: 'Apple Inc.', symbol: 'AAPL', exchange: 'NASDAQ', instrumentType: 'stock', assetClass: 'us_equity', price: 213.07, vol: 0.018, drift: 0.0004, liquid: true, valuationFrequency: 'daily', yieldBps: 50 },
  { id: 'msft', name: 'Microsoft Corp.', symbol: 'MSFT', exchange: 'NASDAQ', instrumentType: 'stock', assetClass: 'us_equity', price: 448.12, vol: 0.016, drift: 0.0004, liquid: true, valuationFrequency: 'daily', yieldBps: 70 },
  { id: 'nvda', name: 'NVIDIA Corp.', symbol: 'NVDA', exchange: 'NASDAQ', instrumentType: 'stock', assetClass: 'us_equity', price: 142.44, vol: 0.03, drift: 0.0006, liquid: true, valuationFrequency: 'daily', yieldBps: 0 },
  { id: 'spy', name: 'SPDR S&P 500 ETF', symbol: 'SPY', exchange: 'NYSE Arca', instrumentType: 'etf', assetClass: 'us_equity', price: 598.25, vol: 0.012, drift: 0.0003, liquid: true, valuationFrequency: 'daily', yieldBps: 120 },
  { id: 'qqq', name: 'Invesco QQQ ETF', symbol: 'QQQ', exchange: 'NASDAQ', instrumentType: 'etf', assetClass: 'us_equity', price: 520.18, vol: 0.016, drift: 0.0004, liquid: true, valuationFrequency: 'daily', yieldBps: 60 },
  { id: 'ief', name: 'iShares 7-10 Year Treasury Bond ETF', symbol: 'IEF', exchange: 'NASDAQ', instrumentType: 'etf', assetClass: 'govt_bonds', price: 94.63, vol: 0.005, drift: 0.0001, liquid: true, valuationFrequency: 'daily', yieldBps: 400 },
  { id: 'tlt', name: 'iShares 20+ Year Treasury Bond ETF', symbol: 'TLT', exchange: 'NASDAQ', instrumentType: 'etf', assetClass: 'govt_bonds', price: 88.15, vol: 0.011, drift: 0.0001, liquid: true, valuationFrequency: 'daily', yieldBps: 430 },
  { id: 'es_demo', name: 'E-mini S&P 500 Future (demo)', symbol: 'ES', exchange: 'CME', instrumentType: 'future', assetClass: 'us_equity', price: 6025, vol: 0.014, drift: 0.0002, liquid: false, valuationFrequency: 'daily', yieldBps: 0 },
  { id: 'gov10y', name: 'US Treasury 10Y Bond', symbol: 'UST10Y', instrumentType: 'bond', assetClass: 'govt_bonds', price: 100.25, vol: 0.004, drift: 0.0004, liquid: true, valuationFrequency: 'daily', yieldBps: 450 },
  { id: 'igcorp', name: 'IG Corporate Bond ETF', assetClass: 'corp_bonds', price: 105.4, vol: 0.006, drift: 0.0005, liquid: true, valuationFrequency: 'daily', yieldBps: 500 },
  { id: 'useq', name: 'US Total Market ETF', assetClass: 'us_equity', price: 252.1, vol: 0.012, drift: 0.006, liquid: true, valuationFrequency: 'daily', yieldBps: 150 },
  { id: 'intl', name: 'International Developed ETF', assetClass: 'intl_equity', price: 71.85, vol: 0.013, drift: 0.005, liquid: true, valuationFrequency: 'daily', yieldBps: 200 },
  { id: 'divg', name: 'Dividend Leaders ETF', assetClass: 'dividend_equity', price: 48.6, vol: 0.01, drift: 0.004, liquid: true, valuationFrequency: 'daily', yieldBps: 320 },
  { id: 'reit', name: 'Diversified REIT ETF', assetClass: 'real_estate', price: 89.3, vol: 0.014, drift: 0.004, liquid: true, valuationFrequency: 'daily', yieldBps: 450 },
  { id: 'privcr', name: 'Private Credit Sleeve', assetClass: 'private_credit', price: 100.0, vol: 0.005, drift: 0.005, liquid: false, valuationFrequency: 'quarterly', yieldBps: 850 },
  { id: 'priveq', name: 'Private Equity Sleeve', assetClass: 'private_equity', price: 100.0, vol: 0.018, drift: 0.008, liquid: false, valuationFrequency: 'quarterly', yieldBps: 0 },
  { id: 'vcsleeve', name: 'Venture Capital Sleeve', assetClass: 'venture_capital', price: 100.0, vol: 0.025, drift: 0.01, liquid: false, valuationFrequency: 'quarterly', yieldBps: 0 },
  { id: 'infra', name: 'Infrastructure Sleeve', assetClass: 'infrastructure', price: 100.0, vol: 0.01, drift: 0.005, liquid: false, valuationFrequency: 'quarterly', yieldBps: 380 },
  { id: 'casheq', name: 'Cash & Equivalents', assetClass: 'cash', price: 100.0, vol: 0, drift: 0, liquid: true, valuationFrequency: 'daily', yieldBps: 450 },
]

export function securityById(id: string): SecurityDef {
  const s = SECURITIES.find((s) => s.id === id)
  if (!s) throw new Error(`unknown security: ${id}`)
  return s
}

export interface TargetAlloc {
  securityId: string
  weightPct: number
}

export interface PackageDefinition {
  id: PackageCode
  name: string
  code: string
  minimumMinor: number
  feeBpsAnnual: number | null
  feeNote?: string
  riskLevel: RiskLevel
  horizon: string
  description: string
  targetAlloc: TargetAlloc[]
}

export const PACKAGES: PackageDefinition[] = [
  {
    id: 'preserve',
    name: 'Apex Preserve',
    code: '01',
    minimumMinor: 100_000,
    feeBpsAnnual: 75,
    riskLevel: 'Conservative',
    horizon: '3–5 years',
    description:
      'Capital preservation with relatively lower volatility: high-quality fixed income, liquid investments and conservative equity exposure.',
    targetAlloc: [
      { securityId: 'gov10y', weightPct: 35 },
      { securityId: 'igcorp', weightPct: 30 },
      { securityId: 'useq', weightPct: 10 },
      { securityId: 'reit', weightPct: 5 },
      { securityId: 'casheq', weightPct: 20 },
    ],
  },
  {
    id: 'balanced',
    name: 'Apex Balanced',
    code: '02',
    minimumMinor: 100_000,
    feeBpsAnnual: 85,
    riskLevel: 'Moderate',
    horizon: '5–7 years',
    description:
      'Balanced income and growth: diversified public equities, government and corporate bonds, and moderate alternative exposure.',
    targetAlloc: [
      { securityId: 'useq', weightPct: 30 },
      { securityId: 'intl', weightPct: 15 },
      { securityId: 'igcorp', weightPct: 20 },
      { securityId: 'gov10y', weightPct: 15 },
      { securityId: 'reit', weightPct: 10 },
      { securityId: 'privcr', weightPct: 5 },
      { securityId: 'casheq', weightPct: 5 },
    ],
  },
  {
    id: 'growth',
    name: 'Apex Growth',
    code: '03',
    minimumMinor: 250_000,
    feeBpsAnnual: 90,
    riskLevel: 'Growth',
    horizon: '7–10 years',
    description:
      'Long-term capital appreciation: higher equity allocation, growth-oriented ETFs and select private equity and venture exposure.',
    targetAlloc: [
      { securityId: 'useq', weightPct: 35 },
      { securityId: 'intl', weightPct: 20 },
      { securityId: 'priveq', weightPct: 15 },
      { securityId: 'vcsleeve', weightPct: 8 },
      { securityId: 'igcorp', weightPct: 7 },
      { securityId: 'reit', weightPct: 5 },
      { securityId: 'privcr', weightPct: 5 },
      { securityId: 'casheq', weightPct: 5 },
    ],
  },
  {
    id: 'income',
    name: 'Apex Income',
    code: '04',
    minimumMinor: 500_000,
    feeBpsAnnual: 85,
    riskLevel: 'Income',
    horizon: '4–7 years',
    description:
      'Recurring income orientation: dividend-paying equities, fixed income, private credit and income-producing real estate. Quarterly distributions where earnings permit.',
    targetAlloc: [
      { securityId: 'divg', weightPct: 30 },
      { securityId: 'gov10y', weightPct: 25 },
      { securityId: 'igcorp', weightPct: 15 },
      { securityId: 'privcr', weightPct: 15 },
      { securityId: 'reit', weightPct: 10 },
      { securityId: 'casheq', weightPct: 5 },
    ],
  },
  {
    id: 'institutional',
    name: 'Apex Institutional',
    code: '05',
    minimumMinor: 2_500_000,
    feeBpsAnnual: null,
    feeNote: 'Custom — negotiated per mandate',
    riskLevel: 'Advanced',
    horizon: '10+ years',
    description:
      'Advanced strategy for higher-capital investors: broader eligible opportunities, deeper private-market exposure and customizable mandates.',
    targetAlloc: [
      { securityId: 'useq', weightPct: 25 },
      { securityId: 'intl', weightPct: 15 },
      { securityId: 'priveq', weightPct: 20 },
      { securityId: 'vcsleeve', weightPct: 10 },
      { securityId: 'privcr', weightPct: 15 },
      { securityId: 'infra', weightPct: 10 },
      { securityId: 'gov10y', weightPct: 5 },
    ],
  },
]

export function packageById(id: PackageCode): PackageDefinition {
  const p = PACKAGES.find((p) => p.id === id)
  if (!p) throw new Error(`unknown package: ${id}`)
  return p
}

export interface FundDefinition {
  id: string
  name: string
  nav: number
  minimumMinor: number
  strategy: string
  inception: string
  valuationFrequency: 'quarterly'
}

export const FUNDS: FundDefinition[] = [
  {
    id: 'aef',
    name: 'Apex Endowment Fund (AEF)',
    nav: 24.86,
    minimumMinor: 100_000,
    inception: 'Mar 2024',
    valuationFrequency: 'quarterly',
    strategy:
      'Optional pooled endowment-style fund across public and private markets. Private sleeves are valued quarterly; the fund is separate from individual managed portfolios.',
  },
]

export function fundById(id: string): FundDefinition {
  const f = FUNDS.find((f) => f.id === id)
  if (!f) throw new Error(`unknown fund: ${id}`)
  return f
}

export const DISTRIBUTION_SCHEDULE = 'quarterly'

export interface MembershipPlanDef {
  id: 'essential' | 'plus' | 'private'
  name: string
  priceMinor: number
  features: string[]
}

export const MEMBERSHIP_PLANS: MembershipPlanDef[] = [
  {
    id: 'essential',
    name: 'Apex Essential',
    priceMinor: 0,
    features: ['Core account access', 'Standard reporting', 'Full withdrawal rights'],
  },
  {
    id: 'plus',
    name: 'Apex Plus',
    priceMinor: 999,
    features: ['Advanced analytics', 'Additional insights', 'Enhanced tools'],
  },
  {
    id: 'private',
    name: 'Apex Private',
    priceMinor: 2999,
    features: ['Premium reporting', 'Advanced wealth tools', 'Eligible priority services'],
  },
]

export interface JurisdictionDef {
  code: string
  name: string
  fxMaxLeverageMajor: number
  fxMaxLeverageMinor: number
}

export const JURISDICTIONS: JurisdictionDef[] = [
  { code: 'US', name: 'United States', fxMaxLeverageMajor: 50, fxMaxLeverageMinor: 20 },
]

export const ASSET_COLORS: Record<AssetClass, string> = {
  govt_bonds: '#3B6EA5',
  corp_bonds: '#5B8BC0',
  us_equity: '#0B1F3A',
  intl_equity: '#2F855A',
  dividend_equity: '#157F3D',
  real_estate: '#C9A227',
  private_credit: '#7C5CBF',
  private_equity: '#9F7AEA',
  venture_capital: '#B375C9',
  infrastructure: '#8A6D3B',
  cash: '#8B95A5',
}

export const DEPOSIT_HOLD_DAYS: Record<string, number> = {
  ach: 0,
  'ach-push': 0,
  wire: 0,
  direct: 0,
  'ach-pull': 3,
  check: 4,
}

export const FX_RISK_LIMITS = {
  marginCallPct: 100,
  stopOutPct: 50,
} as const

export const RETIREMENT_RULES = {
  contributionLimitMinor: 700_000,
  catchUpContributionLimitMinor: 800_000,
  indirectRolloverDays: 60,
  indirectRolloverGapDays: 365,
} as const

export const WITHDRAWAL_ARRIVAL_DAYS = 2

export const CASH_SWEEP = {
  apyBps: 200,
} as const

export const FUND_LIQUIDITY = {
  windowCycleSteps: 90,
  windowOpenSteps: 5,
  repurchaseCapPct: 5,
} as const

export const RMD_DIVISORS: Record<number, number> = {
  72: 27.4,
  73: 26.5,
  74: 25.5,
  75: 24.6,
  76: 23.7,
  77: 22.9,
  78: 22.0,
  79: 21.1,
  80: 20.2,
}
export const RMD_DEFAULT_DIVISOR = 27.4
export const RMD_AGE = 73
