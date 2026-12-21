# Apex One — Live Trading Architecture

**Status:** Approved plan. Phase A is in active development; Phases B–C are sequenced, not scheduled.

## 1. Principle

Apex One never becomes a broker. Every real trading platform is an interface over a licensed
clearing broker that holds customer accounts, money, and positions. Apex One's job is the
interface, the customer relationship, the managed portfolios, and the ledger — execution and
custody are delegated to regulated partners through APIs.

The architecture is built so that moving from paper trading (free, today) to live customer
trading (later, commercial agreements) is a **configuration change, not a rewrite**.

## 2. Reference model per division

| Apex One division | Interface reference | Data (free, today) | Execution (free, today — paper/demo) | Live upgrade path |
|---|---|---|---|---|
| Brokerage (stocks, ETFs) | TradingView-style chart UI | Finnhub (integrated) / Alpaca IEX | Alpaca Paper | Alpaca Broker API (white-label; custody, clearing, KYC rails included) |
| Options | same | Alpaca indicative (free) | Alpaca Paper | Alpaca Broker API |
| Crypto | Bybit-style market screen | Bybit public market feed (integrated) | Bybit Demo / Alpaca Crypto | Alpaca Crypto or direct exchange |
| Futures | TradingView-style | IBKR delayed (free) | IBKR Paper ($1M virtual) | IBKR introducing broker |
| Bonds | managed-first | IBKR | IBKR Paper | IBKR introducing broker |
| FX | TradingView-style (own build) | **OpenRates (ECB daily reference)** + broker pricing | IBKR Paper FX (replaces OANDA) | IBKR or FX prime |

Notes:
- **OpenRates** (`api.openrates.io`, free, no key) serves **daily ECB reference rates only** —
  statement FX conversion, valuation display, currency conversion UI. It is not a pricing or
  execution feed: one mid-market rate per day, no streaming, no bid/ask, no orders.
- **TradingView has no public trading API.** Its Charting Library (free, license-by-application)
  gives the trading experience; the Datafeed spec defines how *we* feed it prices; execution
  always flows through our own backend. Broker REST API access is a licensed-broker partnership
  and is out of scope.
- **IBKR's trading API is free for all clients** and is the only single free API covering stocks,
  options, futures, FX, and bonds. Its paper account mirrors the live API.

## 3. Execution adapter layer

One internal contract; one adapter per provider; the application depends only on the contract.

```
Apex One UI  →  Apex backend (/api/trading/*)  →  ExecutionAdapter  →  Alpaca | IBKR | Bybit | simulator
```

### Adapter contract (normalized shapes)

```ts
interface ExecutionAdapter {
  id: 'alpaca' | 'ibkr' | 'bybit' | 'simulator'
  mode: 'paper' | 'live'
  configured(): boolean
  account(): Promise<AdapterAccount>        // balances, status
  positions(): Promise<AdapterPosition[]>   // symbol, qty, avg price, market value
  orders(): Promise<AdapterOrder[]>         // provider order history
  submit(order: AdapterOrderRequest): Promise<AdapterOrder>
  cancel(orderId: string): Promise<void>
}
```

Rules:
- Provider order IDs and provider-reported statuses are authoritative inside the adapter.
- Adapter output is normalized before it reaches Apex UI or the Apex ledger.
- Paper and live hosts differ only by base URL + credentials. Switching is config.
- The simulator adapter keeps the deterministic engine usable with zero credentials.

### Fill ingestion (Apex ledger is the customer's book of record)

Provider fills do not silently mutate customer state. A sync step:

1. Adapter polls provider fills (paper: poll; live: stream/webhook).
2. Each fill is normalized into an `ExternalFill { provider, symbol, side, qty, price, ts, providerOrderId }`.
3. Fills are posted into the customer's ApexEngine ledger through `importExternalFill` —
   idempotent by `(provider, providerOrderId)`, balanced entries, audit-logged.
4. Apex-side order/fill/transaction history is stored in Apex (providers retain history for
   limited periods — Bybit demo: 7 days).

## 4. Phases

### Phase A — Paper-live experience (free, current build target)
- Unified adapter layer with Alpaca, Bybit, IBKR paper adapters + simulator fallback.
- OpenRates reference-rate service for FX display and conversions; OANDA adapter retired.
- FX and Brokerage pages: TradingView-style interface over paper execution + live-ish data.
- Fill sync into the Apex ledger; provider panels read normalized adapter output.
- No customer-facing live money. Practice panels are internal-test scope until Phase C.

### Phase B — Interface depth (free)
- TradingView Lightweight Charts adopted for candles/depth; upgrade path to the licensed
  TradingView Charting Library (apply when UI requirements outgrow Lightweight Charts).
- Chart datafeed adapter so the same chart consumes simulator, paper, or live data.

### Phase C — Real customer trading (commercial, code unchanged)
1. **Alpaca Broker API** partnership → equities, options, crypto with real custody, account
   opening, KYC/AML workflows, ACH funding. Terms negotiated; this is the standard fintech
   launch path (100+ apps run on it).
2. **IBKR introducing broker** → futures, bonds, FX.
3. Market data entitlements for redistribution to customers (bundled with Broker API plans;
   free tiers are personal-use only and must not be redistributed).
4. Only after the above: consider own broker-dealer registration — expensive and not needed
   under this model.

## 5. Compliance guardrails baked into the plan

- No live orders from the app until a signed brokerage relationship and completed KYC/AML exist.
- Secrets (API keys) are server-side only; never `VITE_`-prefixed, never in the browser bundle.
- The demo/prototype is clearly labeled simulated everywhere it is simulated.
- Provider panels are restricted to internal test deployments until per-customer account
  mapping and authenticated sessions exist (Phase C).
- Apex retains its own immutable order/fill/transaction journal; provider history is a mirror,
  never the book of record.
