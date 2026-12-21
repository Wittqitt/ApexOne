# Apex One

**An all-in-one investment, trading and wealth-management platform.**

> Apex One helps people build, manage and grow wealth through professionally managed
> investment portfolios, self-directed investing, active trading and intelligent
> financial management — all from one account.

## v2 monorepo (current)

Modular platform per the product specification (`documentation/product/APEX_ONE_SPEC.md`):

```text
packages/
  types/             shared domain types
  config/            package definitions, securities, funds, jurisdictions
  financial-core/    ledger, cash engine, managed accounts, funds, market sim
apps/
  web/               customer application (React + Vite + TypeScript)
documentation/
  product/           product specification reference
```

### Run

```bash
npm install
npm run test        # financial core test suite (Vitest)
npm run typecheck   # strict TypeScript across the monorepo
npm run dev         # customer app at http://localhost:5173
npm run build       # production build of apps/web
```

### Milestone 1 — Apex Financial Hub + Apex Managed

Implemented and tested:

- **Double-entry ledger** — integer minor units, immutable posted entries, reversals,
  idempotency keys; the single source of truth for all balances.
- **Apex Cash** — deposits with pending → settled lifecycle, withdrawals with
  reserve → complete, available/pending/reserved states, failed-operation reversals.
- **Apex Managed** — five config-driven packages (Preserve, Balanced, Growth, Income,
  Institutional) with minimums and fee schedules; one individual managed portfolio per
  customer per package; mandate execution into holdings; mark-to-market valuation with
  daily vs. quarterly (private) sleeves; liquidity-aware redemption into Apex Cash.
- **Funds** — optional Apex Endowment Fund subscription/redemption, kept separate from
  managed accounts.
- **Customer app** — Overview, Apex Cash, Managed Portfolios, Funds, Activity, Settings;
  stubs for Wealth, Distributions, Brokerage, Forex, Retirement and Reports per roadmap.

Acceptance scenarios from the specification run in
`packages/financial-core/test/scenarios.test.ts`.

## Legacy v1 prototype (reference only)

The original single-fund prototype from the first iteration is kept in `app/` and
`docs/SPEC.md` for reference. It is superseded by the v2 monorepo and will be removed
once the v2 app reaches feature parity.
