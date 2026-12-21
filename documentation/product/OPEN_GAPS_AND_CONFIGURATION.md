# Apex One — Open gaps and configuration inventory

**Reviewed:** 2026-12-17  
**Scope:** Current repository and local configuration only. No provider connection or order was attempted. No product/UI code was changed during this review; this document is the requested addition.

## Current status

The repository contains a working prototype plus provider adapter code. It is not currently connected to the selected provider accounts. The Bybit market screen's four-pair menu is a local hard-coded product decision, not an exchange limit.

| Area | Current state | Missing before customer-facing use |
|---|---|---|
| Bybit public crypto feed | The screen requests public candles and opens a public market WebSocket for tickers, trades, candles, and a 50-level order book. | Exchange instrument discovery, pagination/search, broader quote/settlement currencies, durable feed monitoring, and entitlements/redistribution review. |
| Crypto coverage | Four hard-coded USDT pairs: BTC, ETH, SOL, XRP. | Dynamic Bybit instrument catalogue, status/eligibility filtering, search, pagination, and supported instrument metadata (tick size, quantity step, min/max order size, price/quantity precision). |
| Crypto chart | Custom SVG candlesticks with five fixed intervals (1m, 5m, 15m, 1h, 1d) and volume. | TradingView Advanced Charts access/licensing or a selected chart library; indicators, drawings, chart interactions, more intervals, saved layouts, and chart/datafeed QA. |
| Bybit Demo orders | Adapter code uses the Bybit Demo API host and can submit/cancel basic market/limit orders; UI polls provider order history and positions. | Demo credentials, enabled order flag, provider private order stream, idempotent client requests, amend/advanced order types, provider error/retry handling, and durable Apex-side audit records. |
| Alpaca Paper | Adapter code and Brokerage panel exist; instruments are limited to seven locally configured stocks/ETFs. | Paper credentials, account connection verification, provider asset discovery, Alpaca market-data feed integration, streaming trade updates, richer order types, and persistent order/fill audit. |
| OANDA Practice (superseded) | Adapter code retained, but the FX page now uses the IBKR paper panel for practice execution and OpenRates for reference rates. | OANDA remains available only if the FX execution provider decision reverts; otherwise remove the adapter. |
| IBKR Paper | Adapter code and FX panel branch exist; requests target a locally running Client Portal gateway (`IBKR_GATEWAY_URL`). | Gateway must be installed, running, and authenticated; self-signed cert handling via `IBKR_ALLOW_SELF_SIGNED`; contract-ID resolution, session-expiry handling, and per-customer account mapping. |
| FX reference rates | OpenRates (ECB daily reference rates, keyless) proxied through `/api/fxrates/*` with a one-hour cache; display and conversion only. | Streaming/real-time FX quotes for trading decisions remain a provider-adapter concern (Phase B/C per LIVE_TRADING_ARCHITECTURE). |
| Provider fill sync | `GET /api/trading/fills` normalizes Alpaca/Bybit/IBKR/OANDA executions; the Brokerage page imports them into the Apex ledger via `engine.importExternalFill` (idempotent per provider execution id, T+1 sell settlement). | Server-side scheduled sync, reconciliation against provider statements, partial-fill handling, and automatic symbol mapping coverage beyond configured securities. |
| Provider credentials | Checked process environment and `apps/web/.env.local`: Finnhub, Alpaca Paper, Bybit Demo, and OANDA Practice credentials are all absent. `APEX_PAPER_ORDERING_ENABLED` is false. | Add credentials to a server secret store; never put secrets in a `VITE_` variable, browser storage, source control, or chat. Then verify each account and paper-only permissions. |
| Provider account scope | One server-configured account per provider is shared by the application. | Authenticated customer sessions and a provider account/subaccount mapping per customer, or a documented single internal test account restricted to staff. |
| Apex customer portfolio | Provider balances/positions appear in provider panels. Provider fills do not post into each customer's `ApexEngine` cash, holdings, activity, or statement. | A server-side fill processor that maps provider executions to a tenant-scoped Apex portfolio and posts balanced, auditable ledger events exactly once. |
| Order history | UI polls providers every five seconds; provider responses are shown directly. | Apex-owned immutable order/fill/transaction journal, idempotency keys, reconciliation, retention policy, and reliable handling of partial fills, rejects, cancels, and retries. Bybit Demo order-history retention is limited, so provider history alone is not a durable Apex record. |
| Authentication and authorization | Sign-in and customer state are client/prototype state. Provider API routes have no server-backed Apex user authorization. | Server sessions, roles, CSRF/origin protections, per-customer authorization, secret/account isolation, audit logging, rate limits, and admin controls before exposing provider APIs beyond an internal environment. |
| State persistence | `shared-state.mjs` keeps snapshots in process memory; browser local/session storage is also used. The production `server.mjs` does not mount the shared-state route. | Durable transactional database, migrations, backups, tenant isolation, concurrency control, and mounting the same authenticated API in production. |
| Daily/monthly operations | Admin manually advances one day or runs a 30-day month. The shared market clock now advances once per `runMonthForAll()` batch. No recurring worker runs automatically. | Persistent scheduler, market/business calendars and time zones, idempotent jobs, missed-run recovery, monitoring/alerts, and separate daily settlement/financing jobs from monthly billing/contribution jobs. |
| Equity market data | Finnhub snapshot/stream adapter exists, but no Finnhub key is configured. Existing local brokerage valuations and legacy local orders do not use the live quote stream. | Provider credentials/entitlements, Alpaca-vs-Finnhub source decision, quote-to-valuation integration, stale-data rules, and market-session handling. |
| FX valuation and local ticket | The legacy Forex ticket still uses deterministic `MarketSimulator` prices and local fills. The separate OANDA panel uses the provider account and does not replace that local engine flow. | One authoritative execution/valuation path, currency conversions, bid/ask execution, margin/risk updates from provider events, financing, and clear account separation. |
| Banking and KYC | Onboarding/KYC screens are prototype flows; no identity verification, bank rails, custody, settlement partner, or real customer account opening is connected. | Approved KYC/AML provider, sanctions screening, payment/custody partner, consent and data-retention design, reconciliation, operational review, and jurisdiction-specific legal/compliance design. |
| Modern Web Guidance | **Not integrated in this Codex session.** It is absent from the available skills/tools. The ChatGPT plugin directory search did not find it. The Codex config has no GoogleChrome marketplace entry and no local `modern-web-guidance` skill/cache was found. | Install `GoogleChrome/modern-web-guidance` in the user's Codex environment, then restart/reload the Codex session and confirm the skill/tools appear before applying it to UI work. |

## Why the crypto list has only four pairs

`apps/web/src/pages/Crypto.tsx` declares a local `SYMBOLS` array containing BTCUSDT, ETHUSDT, SOLUSDT, and XRPUSDT. `apps/web/paper-providers.mjs` repeats the same four-symbol allowlist for the order, position, and history routes. Adding a symbol to one list alone is insufficient: the market feed, order validation, market constraints, order history, and position display must all use the same instrument catalogue.

The missing implementation is a server-side Bybit instrument catalogue using the provider's instrument metadata endpoint, with pagination and filters for trading status and the chosen product categories. Apex must then load/display the supported symbols dynamically and validate every order against the provider's current tick size, quantity step, minimum notional/quantity, and status. A list of several hundred instruments should be searchable and paginated/virtualized rather than rendered as one huge dropdown.

## Modern Web Guidance integration check

The official Chrome guidance says Modern Web Guidance is installed as an agent skill/CLI plugin, not as a normal ChatGPT UI plugin. The official Codex install instructions are:

```text
codex plugin marketplace add GoogleChrome/modern-web-guidance
codex plugin add modern-web-guidance@googlechrome
```

The plugin-management directory did not return an exact match, and the Codex configuration check found no marketplace entry or skill cache. The `codex plugin marketplace list` command could not complete in this shell because the CLI could not resolve `CODEX_HOME`; that does not change the independent config/skill checks above. So it is **not currently integrated/usable in this session**, despite being an available upstream project. See [Chrome for Developers: Modern Web Guidance](https://developer.chrome.com/docs/modern-web-guidance) and the [GoogleChrome repository](https://github.com/GoogleChrome/modern-web-guidance).

## Recommended order of completion

1. **Secure the foundation:** install/reload Modern Web Guidance; replace prototype sign-in and in-memory state with authenticated, persistent, tenant-scoped server services. Keep provider order APIs restricted to internal testing until this is done.
2. **Configure and verify paper providers:** add Alpaca Paper, Bybit Demo, and OANDA Practice secrets server-side; connect each account and verify account metadata without submitting orders.
3. **Expand instruments from provider metadata:** dynamic Bybit catalogue/search first, then Alpaca assets and OANDA account instruments; retain per-provider constraints and unavailable status.
4. **Complete real provider lifecycle processing:** order idempotency, provider event streams, status reconciliation, partial-fill posting, cancel/replace, position updates, and an Apex-owned audit/history ledger.
5. **Build the market terminal UX:** apply the installed guidance, select/acquire a chart library, implement historical/live datafeed behavior, and add timeframe, indicator, drawing, watchlist, depth, and responsive interaction QA.
6. **Automate operations:** add persistent daily settlement/risk/financing work and monthly billing/contribution jobs with calendar-aware timing and recovery.
7. **Connect regulated banking/KYC capabilities:** only after selecting providers, supported jurisdictions, account model, and operating/compliance requirements.

## References in this repo

- Provider environment setup: [PAPER_PROVIDER_SETUP.md](PAPER_PROVIDER_SETUP.md)
- Market data configuration: [MARKET_DATA_SETUP.md](MARKET_DATA_SETUP.md)
- Local KYC review boundary: [LOCAL_KYC_REVIEW.md](LOCAL_KYC_REVIEW.md)
- Core provider adapter: `apps/web/paper-providers.mjs`
- Crypto instrument menu: `apps/web/src/pages/Crypto.tsx`
- Shared local state: `apps/web/shared-state.mjs`
- Financial clock and monthly processing: `packages/financial-core/src/engine.ts`
