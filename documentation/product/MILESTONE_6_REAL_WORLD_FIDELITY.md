# Milestone 6 — Real-World Fidelity Corrections (V5.5)

Status: implemented (all seven corrections shipped with regression tests in
`packages/financial-core/test/milestone6.test.ts`).

Origin: a real-life research pass comparing every Apex One money-movement flow against
how Fidelity, Wealthfront, Betterment, tastyfx/IG and the IRS actually operate. The
findings below were logged as the Milestone 6 backlog before Milestone 5 (Apex Control)
was allowed to proceed.

## Finding 1 — FX stop-out auto-liquidation (highest priority)

Real practice (tastyfx/IG, ESMA/FCA/US rules):

- Margin level = equity / used margin × 100. Apex One's formula already matches.
- Margin call below 100%: no new trades allowed.
- Auto-close (stop-out): brokers force-close positions at 75% margin level (50% on
  tastyfx Prime); the ESMA/FCA regulatory floor is 50%. Positions are closed largest
  loser first until the level is restored.
- Negative balance protection: a retail client can never lose more than deposited.

Gap in Apex One: `fxRiskAlerts` warned at <150% and <50% but nothing enforced anything.
A customer could silently go bankrupt.

Correction: stop-out at 50% margin level closes the largest losing position first and
repeats until the level is restored; forced closures are recorded as trades. New FX
positions are rejected while the margin level is below 100%.

## Finding 2 — Distribution date chain

Real practice (US mutual funds):

- Four-date chain: declaration date → record date → ex-dividend date → payable date.
- NAV drops by the per-share distribution on the ex-date; buyers on/after that date are
  not entitled.
- Reinvest-vs-cash is a per-account election (Apex One already matches this).
- Distributions are taxable either way (1099-DIV) and may include return of capital.

Gap: Apex One accrued income continuously and paid it in one shot with no dates and no
declared/paid states.

Correction: declaring a distribution now creates a record with simulated declaration,
record, ex and payable dates (declare +0d, ex +1d, payable +3d) and a `declared` status;
`runMonth` (or explicit settlement) moves eligible records to `paid` and only then does
the money move through the ledger.

## Finding 3 — Fee billing on average daily balance

Real practice (Wealthfront/Betterment, 0.25% annual):

- Fees are computed on average daily balance, billed monthly in arrears. Betterment's
  formula: sum of end-of-day balance × that day's fee rate, for each day in the period.
- Wealthfront example: $100,000 average balance → $20.55/month.

Gap: Apex One billed `value × feeBpsAnnual / 12` on end-of-period value, so a deposit
made on the last day of a month paid a full month of fees.

Correction: each managed account now accumulates a balance-days basis
(`feeBasisValueDaysMinor`) as the portfolio is valued across time steps; the monthly
bill is `basis / days × rate / 12` — an average daily balance.

## Finding 4 — Deposit method holds (trade-vs-withdraw availability)

Real practice (Fidelity):

- ACH pull / checks: 2–6 business day collection hold; you can often trade with up to
  $25,000 on day of deposit, but cannot withdraw.
- ACH push from your bank and direct deposits: no hold.
- Bank wires: available almost instantly.
- Fidelity separates "available to trade" from "available to withdraw".

Gap: Apex One confirmed deposits instantly and every confirmed dollar was withdrawable.

Correction: each deposit now carries a hold period by method (ach-pull 3 simulated days,
check 4, ach-push/wire/direct 0). Confirmed funds are tradeable immediately but
`withdrawableCash()` nets out unexpired holds; withdrawals are validated against the
withdrawable figure and the Cash page shows both balances.

## Finding 5 — Brokerage T+1 settlement

Real practice: US equities settle T+1; sale proceeds are not withdrawable until
settlement, and trading with unsettled funds risks a good-faith violation.

Gap: brokerage sells credited cash instantly.

Correction: sale proceeds now post to a `brokerage:unsettled` balance and settle after
one simulated day (processed by `runMonth` and by an explicit `settleBrokerage` call);
only settled cash is withdrawable from the brokerage account.

## Finding 6 — IRA contribution limits and rollover rules

Real practice (IRS):

- Annual contribution limit across a customer's IRAs (2025: $7,000, or $8,000 aged 50+).
- Indirect rollovers must be redeposited within 60 days or they become taxable (plus a
  10% early-distribution penalty under 59½); only one indirect IRA-to-IRA rollover per
  12 months across all IRAs (IRC §408(d)(3)(B)).
- Direct (trustee-to-trustee) rollovers have no limit and no withholding.
- Early withdrawals before 59½ carry a 10% penalty; RMDs begin at 73.

Gap: Apex One had unlimited contributions and an unconditional rollover source.

Correction: contribution-type deposits into IRAs are validated against a configured
annual limit (rollovers exempt); indirect rollovers are simulated as a request that must
be confirmed within 60 simulated days, with a one-per-12-months guard across all of the
customer's IRAs.

## Finding 7 — Withdrawal expected arrival

Real practice: outbound ACH leaves the broker within ~1 business day and arrives at the
bank in 1–3 business days; cutoffs and weekends push processing to the next business day.

Correction: withdrawal records now carry an expected-arrival step
(`request step + 2 simulated days`) surfaced in the Cash page and Apex Control.

## Out of scope (deferred to V7 production preparation)

- Tax documents (1099-DIV, 1099-R, 5498) and backup withholding.
- Limit orders, partial fills and order queues.
- Cross-currency FX pairs and JPY pip conventions.
- Real custody, KYC/AML, payment rails and provider integrations.
