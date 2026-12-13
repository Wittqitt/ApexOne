# Product Spec & Architecture — "Apex One"

**An all-in-one investing platform** combining three pillars in a single account:

| Pillar | Inspired by | What it offers |
|---|---|---|
| **Endowment Fund** | Ivy Invest | One professionally managed fund across 8 asset classes (public + private markets), $1,000 minimum, endowment-style allocation |
| **Brokerage & Retirement** | Fidelity | Self-directed trading (stocks, ETFs), IRAs (Traditional/Roth/SEP), 401(k) rollovers, HSA, cash management |
| **Forex Trading** | tastyfx | Spot FX with leverage, 80+ pairs, demo mode, risk tooling |

> This is a **prototype**. All data is mocked. No real money, no real orders, no broker/dealer functionality.

---

## 1. Vision

One account, one login, one balance — three ways to put money to work. Users choose
their strategy mix (patient endowment allocation, hands-on self-directed trading, or
active FX trading) and move money between pillars instantly, with a single unified
net-worth view.

**Target users**
- Long-term wealth builders who want institutional-style diversification without $1M minimums.
- DIY investors who want stocks/ETFs/retirement accounts in the same place.
- Active traders who want leveraged FX alongside their long-term portfolio.

## 2. Feature set (prototype scope)

### 2.1 Unified Dashboard
- Total net worth across all pillars + cash.
- Consolidated allocation donut (stocks, bonds, privates, real assets, FX margin, cash).
- Performance chart (portfolio value over time, mock history).
- Recent activity feed (unified across all pillars).

### 2.2 Endowment Fund ("Apex Endowment Fund — AEF")
- One share = exposure to 8 asset classes: public equities, fixed income, private equity,
  venture capital, private credit, real estate, infrastructure, special situations.
- Target allocation table with drift vs. target.
- Invest / redeem flows with $1,000 minimum check.
- Fund facts: NAV, inception, strategy notes, estimated illiquidity profile.
- Projected growth calculator (contribution + return assumptions).

### 2.3 Brokerage & Retirement
- Mock market data for a watchlist of stocks/ETFs.
- Buy / sell ticket with cost preview; positions with P/L.
- Retirement accounts: IRA (Traditional/Roth/SEP) with 401(k) rollover flow (mocked).
- Cash management: deposit / withdraw, sweep to pillars.

### 2.4 Forex
- 10 major/minor pairs with simulated streaming prices (random walk).
- Trade ticket: buy/sell, size in units, leverage selector (cap 30:1 in-app, tighter than
  the 50:1 US retail cap — deliberately conservative).
- Open FX positions with unrealized P/L in pips and dollars; close position.
- Pip-value calculator and margin requirement display.

### 2.5 Cross-pillar
- Single cash balance; internal transfers are instant and free.
- Trade confirmation modals with risk disclosures.

## 3. Screens

1. **Dashboard** — net worth, allocation, performance, activity.
2. **Endowment Fund** — fund overview, allocation, invest/redeem, calculator.
3. **Invest & Trade** — tabs: Stocks (watchlist + ticket + positions) and Forex (pairs + ticket + positions).
4. **Retirement** — accounts list, open IRA, 401(k) rollover wizard (mock).
5. **Transfers & Cash** — move money between cash and pillars.
6. **App shell** — sidebar nav, header with account value and cash.

## 4. Architecture

```
Browser (React SPA)
├── app shell / routing (custom lightweight router, no react-router dep)
├── store (React Context + reducer, persisted to localStorage)
├── market sim (setInterval random-walk price engine)
├── domain modules
│   ├── fund.js      – NAV, allocations, invest/redeem rules
│   ├── brokerage.js – orders, positions, P/L
│   ├── forex.js     – lots, leverage, margin, pips
│   └── cash.js      – unified balance, transfers
└── mock data (seeded prices, holdings, activity)
```

**Stack**: Vite + React 18, plain CSS (design tokens via CSS custom properties),
zero runtime dependencies beyond React. Charts are hand-rolled SVG (no chart lib) to
keep the prototype dependency-light.

**Data model (client state)**
```ts
state = {
  cash: number,
  fund: { shares, invested, navHistory[] },
  positions: StockPosition[],      // brokerage
  fxPositions: FxPosition[],       // forex
  retirement: RetirementAccount[],
  activity: ActivityEvent[],
}
```

**Why a single SPA, no backend?** Prototype stage: fastest iteration, zero infra.
The real product (below) needs a proper backend.

## 5. Production architecture (beyond prototype)

- **Backend**: API gateway + services (users/KYC, orders, fund admin, market data).
- **Brokerage**: partner with an introducing broker / clearing firm (e.g., a clearing
  network) rather than self-clearing; orders route via FIX.
- **Fund**: the endowment product would be a registered fund ('40 Act) or a private
  fund with a fund administrator, transfer agent, and independent board — mirroring the
  Ivy Invest / IISF model.
- **FX**: register as RFED with the CFTC / NFA member (the tastyfx model), or introduce
  clients to a registered FX dealer.
- **Market data**: licensed feeds (exchange agreements) with a real-time pricing service.
- **Frontend**: React Native or native iOS/Android shells sharing a TS core; this web
  SPA becomes the web app.

## 6. Regulatory & compliance considerations (US)

This is the hard part of "Fidelity + Ivy + tastyfx in one app" — each pillar has its own regime:

1. **Broker-dealer** for securities (stocks/ETFs): SEC + FINRA registration (or introduce
   to a licensed BD). Retail orders subject to best-execution, Reg BI.
2. **Investment adviser (RIA)** if offering managed/allocation services on the brokerage
   side; the fund itself would need its own registration/exempt status under the '40 Act.
3. **Retail foreign exchange dealer (RFED)** + NFA membership for leveraged FX;
   CFTC leverage caps (50:1 majors), required risk disclosures.
4. **Retirement accounts**: IRA trustee/custodian arrangements; 401(k) rollover handling;
   fiduciary rules when advising on rollovers.
5. **Private-market exposure**: if fund-of-funds vehicle, investor accreditation rules for
   the underlying funds may apply — a registered interval/tender-offer fund structure
   (the Ivy approach) is what makes $1,000 minimums possible for non-accredited investors.
6. **Cross-cutting**: KYC/AML + sanctions screening, OFAC, account protection (SIPC for
   securities; FX has no SIPC — disclose), cybersecurity (Reg S-P), advertising rules
   (SEC marketing rule), and heavy risk disclosures (leveraged FX can lose more than
   deposits in some jurisdictions; US retail is capped and debit-balance protected).

**Prototype note**: the app displays mock data only and includes disclaimer text on every
trade action.

## 7. Roadmap

- **v0 (this prototype)**: unified dashboard, fund invest/redeem, mock brokerage, FX sim.
- **v1**: real auth + KYC vendor, paper-trading API, charts lib, persistence backend.
- **v2**: introduce-to-broker integrations, live fund subscription docs, mobile shells.
- **v3**: advisory layer (goal-based allocation across pillars), tax reporting.

## 8. Non-goals (prototype)

- No real orders, money movement, or KYC.
- No crypto, options, futures, or CFDs (US retail constraints mirrored deliberately).
- No multi-currency cash (single USD cash balance).
