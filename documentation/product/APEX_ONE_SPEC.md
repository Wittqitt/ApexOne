# Apex One — Product Specification Reference

> The full narrative product specification was authored by the founder and is the
> canonical guide for this platform. This document condenses it into the working
> reference used by the codebase. Where this document and the founder's narrative
> differ, the narrative wins.

## Product definition

A comprehensive wealth-management platform, not a collection of investment products:

> Apex One helps people build, manage and grow wealth through professionally managed
> investment portfolios, self-directed investing, active trading and intelligent
> financial management — all from one account.

Five principles:

1. **Personal ownership** — customers build their own individual portfolios; money is never automatically pooled into one shared fund.
2. **Flexible allocation** — capital is distributed across managed packages at the customer's discretion.
3. **Accessible cash** — uninvested money stays in Apex Cash and remains withdrawable without liquidating portfolios.
4. **Professional management** — Apex manages each selected strategy within its agreed mandate.
5. **Unified wealth management** — investments, trading, retirement, cash, goals and wealth information in one account.

## Financial model

- **Apex Cash** is the central cash account. Deposits land here first; the customer decides what to allocate. Customers are never required to invest their full balance.
- Cash states are distinct: **available**, **pending**, **reserved**, **unsettled**. Total account value ≠ withdrawable cash.
- **Individual managed accounts**: each customer gets their own portfolio per package with individual holdings, quantities, cost basis, tax lots, income, fees and records. Assets are held via custodians in production.
- **Pooled funds are optional** (e.g. Apex Endowment Fund). Fund unit ownership ≠ direct ownership of underlying assets. Fund engines stay separate from the managed-account engine.

## Money-movement event taxonomy (must never be collapsed)

Deposit · Withdrawal · Internal transfer · Investment allocation · Purchase · Redemption · Distribution · Reinvestment · Fee deduction.

## Apex Managed — five packages (config-driven strategies, not necessarily separate funds)

| # | Package | Minimum | Fee (illustrative) | Orientation |
|---|---|---:|---|---|
| 01 | Apex Preserve | $1,000 | 0.75% | Capital preservation, high-quality fixed income, liquid, low private exposure |
| 02 | Apex Balanced | $1,000 | 0.85% | Balanced income + growth: equities, bonds, moderate alternatives |
| 03 | Apex Growth | $2,500 | 0.90% | Long-term appreciation: high equity, private equity / venture where eligible |
| 04 | Apex Income | $5,000 | 0.85% | Recurring income: dividends, fixed income, private credit, income real estate; quarterly distributions where earnings permit |
| 05 | Apex Institutional | $25,000 | Custom | Advanced: higher thresholds, broader eligible opportunities, customizable mandates |

- Minimums apply to the **package allocation**, never to the whole Apex Cash balance.
- Customers may use **multiple packages simultaneously**; each holds its own individual portfolio.
- Each package definition (config, not hardcoded): objectives, target allocation, permitted instruments, risk limits, minimum, horizon, liquidity, rebalancing rules, cash reserves, distribution policy, fee schedule, eligibility.

## Investment income & distributions

- Income types: dividends, interest, rental income, private credit income, fund distributions. Capital appreciation ≠ distributable cash. No guaranteed quarterly returns, ever.
- Distribution preference per portfolio: **cash to Apex Cash** or **reinvest**.
- Processing pipeline: income recorded → expenses/reserves/deductions → distributable determination → declaration → entitlement → preference applied → payment/reinvestment → ledger update → statement.
- Ledger distinguishes: income earned, declared, payable, paid, reinvested, tax withheld, return of capital.

## Apex Cash

- Deposit lifecycle: Initiated → Pending → Processing → Completed / Failed / Reversed. Deposits are not available cash until settlement confirms.
- Withdrawals: validate available → reserve → process → settle; support history, limits, security checks, reconciliation.
- **Investment withdrawals ≠ cash withdrawals**: redemptions go through liquidity rules, possible settlement periods and restrictions.
- Recurring contributions: weekly/monthly/quarterly/custom; pause, resume, cancel, history.

## Divisions

- **Apex Managed** — packages, individual portfolios, optional funds, allocations, rebalancing, income, distributions.
- **Apex Brokerage** — self-directed stocks/ETFs, separate from managed portfolios; retirement accounts (Traditional/Roth/SEP IRA, rollovers) with real trustee/custodian structures. Never auto-fund from Apex Cash without authorization.
- **Apex FX** — own account structure, equity, margin, positions; never exposed to managed packages; jurisdiction-specific leverage limits (never one hardcoded universal limit).
- **Apex Wealth** — financial profile, goals, projections, contribution planning, financial intelligence (AI explains; never auto-executes).
- Unified account + central ledger: one identity, one dashboard; separated legal/financial account structures preserved.

## Ledger & accounting requirements

- Double-entry; Total Debits = Total Credits; immutable posted entries; reversals only (no edits).
- Unique transaction IDs, idempotency keys, multi-currency readiness, explicit rounding, pending/posted states, failed states, reconciliation, audit history.
- **No floating point as authoritative**: integer minor units (cents) or decimal library. Distinguish available cash, reserved, unsettled, equity, NAV, buying power, margin, withdrawable — never interchangeable.

## Regulatory posture (US first, partner-led)

- Partner-led launch: advisory function/partner, brokerage + clearing partner, custody/banking partners, fund sponsor/administration, retirement custodians, registered FX provider, KYC/AML providers.
- AUM-fee + optional membership revenue (Essential free / Plus $9.99 / Private $29.99 illustrative). Membership must never restrict legally required customer rights. Cash in Apex Cash incurs no management fee.
- Prototype must not imply real custody, execution, or authorization.

## V0 scope & acceptance

Simulated only: customer/account, Apex Cash (deposit/withdraw/allocate, pending states), five packages, individual portfolios, AEF subscription/redemption, income/distribution simulation (M2), contributions/fees (M3), brokerage (V4), FX (V5), retirement, wealth, Apex Control (V6).

Critical test scenarios (see `packages/financial-core/test/scenarios.test.ts`): deposit + allocation, multi-package, cash withdrawal, investment withdrawal with liquidity rules, recurring contributions (M3), portfolio valuation, income/distributions (M2), fees (M3), fund investment, brokerage/FX integrity, and financial integrity: duplicate prevention, idempotency, insufficient funds, failed deposits/withdrawals, pending settlement, reversals, decimal precision, ownership enforcement, reconciliation.

## Roadmap

| Version | Focus |
|---|---|
| V0 — Foundation | Shell, auth simulation, Apex Cash, ledger, seed data |
| V1 — Managed Wealth | Five packages, individual portfolios, valuation, performance, redemption |
| V2 — Investment Income | Distribution engine, AEF simulation |
| V3 — Financial Management | Recurring contributions, AUM fees, membership, goals, projections |
| V4 — Brokerage | Stocks/ETFs, orders, positions, retirement simulation |
| V5 — Forex | FX markets, margin, P/L, risk management |
| V6 — Apex Control | Admin app: operations, reconciliation, audit, reports |
| V7 — Production | KYC, custodians, banking, brokerage, provider integrations |

**Milestone 1 (current): Apex Financial Hub + Apex Managed** — register, deposit, retain cash, allocate across packages, view holdings/performance, request cash or investment withdrawals.

## Design direction

Serious financial institution: deep navy primary, white/off-white surfaces, muted gold accent, neutral greys; green/red only for meaningful movement. The customer must immediately answer: how much do I have, how much is available, how is the rest invested?

## Outstanding production decisions

Custody, advisory entity, banking, broker-dealer/clearing, AEF legal structure, fund administration, FX provider, retirement providers, market data, KYC/AML, payment rails, final pricing, final mandates, distribution eligibility, liquidity terms, insurance/protection, initial state availability.
