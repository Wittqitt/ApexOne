# Apex One — Competitor Gap Analysis

**Scope:** Features that exist today at Ivy Invest, Fidelity Investments, and IG Group (tastyfx) that do **not** yet exist in the Apex One prototype.

**Apex One today (prototype baseline):** unified ledger, Apex Cash with deposit holds and withdrawal workflow, five managed packages with individual portfolios, AEF pooled fund, quarterly distribution engine (declare → record → ex-div → payable), recurring contributions, avg-daily-balance AUM fees, membership plans, wealth goals/profiles, brokerage (market orders, T+1, watchlist, P/L), retirement (Traditional/Roth/SEP, contribution limits, direct + indirect rollovers), FX (4 USD-quoted pairs, 50:1/20:1 margin, SL/TP, stop-outs), Apex Control admin console, annual statements + CSV export.

---

## 1. Ivy Invest — what they have that Apex One lacks

Ivy Invest is an SEC-registered adviser (dba of Buena Capital Advisors) offering a single closed-end **interval fund** (the Institutional Investment Strategy Fund) that packages endowment-style public and private markets investing for retail investors.

| Ivy Invest capability | Apex One status | Notes |
|---|---|---|
| **Real pooled fund legal structure** — 1940 Act interval fund with board of trustees, prospectus, fair-value procedures | Missing | AEF is simulated; no legal vehicle, board, or offering docs |
| **Private markets exposure** — private equity, venture capital, private credit, real estate, special situations via institutional managers (Carlyle, Blue Owl, Hamilton Lane, Golub) | Missing | Apex packages reference private-market exposure conceptually but hold only public securities in the simulator |
| **Share classes** — Founder (0.75%, higher minimum) vs Investor (1.00%, $1,000 minimum) | Partial | Apex has five packages with fixed fees; no per-fund share classes |
| **Quarterly repurchase windows with caps** — liquidity gated to quarterly windows, up to 5% of outstanding shares, not guaranteed | Missing | Apex redemptions are instant; no liquidity gates or repurchase limits |
| **Multi-year lockup alternative messaging / illiquidity positioning** | Missing | Apex has no liquidity terms model per investment |
| **Retirement funding of the fund** — Traditional/Roth/Inherited IRA + 401(k)/403(b) rollovers into the fund, $3/yr IRA fee | Partial | Apex has IRAs but AEF cannot be held inside a retirement account |
| **Inherited IRA and custodial account types** | Missing | Apex supports Traditional/Roth/SEP only |
| **Advisor channel** — dedicated advisor portal, household/firm-level views, daily position files into advisor reporting systems | Missing | Apex Control is internal ops only; no advisor/broker-of-record model |
| **Trust and entity accounts** | Missing | Individual customers only |
| **Unitary fee transparency + underlying fund fee disclosure** | Partial | Apex discloses its own fee; no look-through to underlying fund expenses |
| **1099-DIV simple tax reporting from a fund holding private assets (no K-1s)** | Partial | Apex annual statements approximate this, but there are no real tax docs |
| **Interval-fund liquidity risk disclosures** (repurchases not guaranteed) | Missing | No disclosure framework in product |

## 2. Fidelity — what they have that Apex One lacks

Fidelity is a full-service broker, custodian, and asset manager (~$15T AUA). The gaps below are grouped by domain.

### Cash management & banking
| Fidelity capability | Apex One status |
|---|---|
| Cash Management Account with **debit card, check writing, Bill Pay, direct deposit, mobile check deposit** | Missing — Apex Cash is internal only; no spending rails |
| **FDIC-insured deposit sweep** across program banks + money market sweep (SPAXX) | Missing — cash earns nothing and has no sweep |
| **Unlimited global ATM fee reimbursement**, no foreign transaction fees | Missing |
| **Zelle-style transfers, wire initiation, external bank linking/verification** (micro-deposits/instant verification) | Missing — deposits are simulated |
| **Overdraft protection** transfers | Missing |
| Interest-bearing uninvested cash options | Missing |

### Brokerage & trading
| Fidelity capability | Apex One status |
|---|---|
| **Order types**: limit, stop, stop-limit, trailing stop, OTO/OCO/bracket orders | Missing — Apex brokerage is market-order only |
| **Extended-hours trading** (pre-market/after-hours) | Missing |
| **Fractional shares** ($1 minimums, Stocks by the Slice) | Partial — engine supports fractional units but no $-based ticket |
| **Options, fixed income/CD/bond ladder trading, 10,000+ mutual funds, international markets (25)** | Missing — 11 simulated securities |
| **Crypto trading** (bitcoin, ethereum) | Missing |
| **Active Trader Pro** desktop platform, multi-screen trade tickets, depth tools | Missing |
| **Stock screener, analyst ratings, third-party research (Reuters, Morningstar), news feed** | Missing — no research layer |
| **Price/volume alerts with push notifications** | Missing |
| **Recurring investments** (auto-buy dollar-cost averaging into specific securities) | Partial — recurring contributions land in cash, no auto-allocation to securities |

### Retirement & planning
| Fidelity capability | Apex One status |
|---|---|
| **529 college savings, HSA, workplace 401(k)/403(b)/457 recordkeeping** | Missing |
| **RMD (required minimum distribution) tracking and automation** | Missing |
| **Retirement Analysis with Monte Carlo probability of success** (Planning & Guidance Center) | Partial — goals have simple projections, no probabilistic modeling |
| **Estate/legacy, health-care cost, insurance, tax planning modules** | Missing |
| **Securities-based lending / margin loans, credit card** | Missing |
| **Managed portfolios (Fidelity Go, discretionary managed accounts with human advisors)** | Partial — Apex Managed simulates this |
| **Beneficiary designation, TOD registration, transfer-on-death workflows** | Missing |

### Platform & trust
| Fidelity capability | Apex One status |
|---|---|
| **Mobile app** (iOS/Android) with biometrics, virtual assistant, 24/7 support | Missing — web only |
| **2FA / voice biometrics / device management** security center | Missing — no authentication at all in prototype |
| **Full View** account aggregation (external accounts, credit cards, loans, mortgages in one dashboard) | Partial — wealth profile is manual entry |
| **Tax forms center (1099-B/DIV/INT, 5498), cost-basis lot selection (FIFO/specific-lot)** | Partial — statements only; no tax-lot accounting (spec lists tax_lots as production entity) |
| **Document vault, statements archive, confirmations per trade** | Partial — CSV export only |
| **Cash sweep interest on idle cash; automatic investment of sweep** | Missing |

## 3. IG Group / tastyfx — what they have that Apex One lacks

tastyfx (US brand of IG Group, LSE: IGG) is the largest US retail forex broker. Apex FX already mirrors its core mechanics (50:1/20:1 leverage, margin level, stop-outs largest-loser-first, negative balance protection). The gaps are in trading tooling and market coverage.

| tastyfx capability | Apex One status | Notes |
|---|---|---|
| **Limit and stop entry orders** (pending orders: buy limit, sell limit, buy stop, sell stop) | Missing — Apex opens positions at market only | |
| **Trailing stop-loss** | Missing — Apex SL/TP are static | |
| **Guaranteed stops** (premium; US offering excluded, but IG offers internationally) | Missing | |
| **Order time-in-force**: GTC / good-til-date expiry | Missing | |
| **Drag-to-modify SL/TP on charts**; edit or add stops to open positions after entry | Missing — Apex sets SL/TP only at entry | |
| **Price alerts** (level, pips moved, % change) + **technical-condition alerts** (RSI overbought etc.) + **economic calendar alerts**, via push/email/platform | Missing | |
| **Advanced charting**: 37+ indicators, drawing tools, multiple timeframes, chart trade execution, saved templates | Missing — hand-rolled SVG sparklines only | |
| **Client sentiment data** (% long vs short across 300k+ clients) | Missing — could be simulated cheaply | |
| **Trading signals from third parties** (Autochartist-style pattern recognition, Reuters news, newsletters) | Missing | |
| **Multiple platforms**: proprietary web, MT4, MT5, TradingView, ProRealTime | Missing | |
| **~80+ currency pairs incl. crosses, plus indices/commodities/shares CFDs (international)** | Missing — Apex has 4 USD-quoted majors/minors only | Documented deferral in M6 doc |
| **Overnight swap/financing rates** (tom-next, triple swap Wednesday) | Missing — no cost of carry on positions | |
| **Volume-based active-trader rebates / cash rewards program** | Missing | |
| **Trade analytics** (win rate, average win/loss, performance analytics) | Missing — Apex shows per-position P/L only | |
| **24-hour weekday phone/chat support, 24/5 trading** | Missing | |

## 4. Cross-cutting gaps all three share (and Apex One lacks)

1. **Authentication & identity** — no login, registration, 2FA, or session security in the prototype (V0 scope listed simulated auth; not yet built).
2. **KYC/AML onboarding flow** — account opening with identity verification, suitability, account approval states.
3. **Real-time notifications** — email/push for every reviewed action (deposit settled, withdrawal completed, distribution paid, margin call, stop executed).
4. **Statements archive per period** — monthly account statements as documents (Apex has annual summaries only).
5. **Tax documents** — 1099-DIV/B/INT generation, cost-basis lot tracking, realized-gains reporting.
6. **Customer support layer** — secure messaging, ticketing, phone.
7. **Disclosures library** — prospectuses, fee schedules, Form CRS, risk disclosures, agreement acceptance with timestamps.

## 5. Prioritized build order for Apex One (prototype-relevant first)

| Priority | Item | Why |
|---|---|---|
| 1 | Simulated login/registration + 2FA toggle | Every competitor has identity; V0 scope included it |
| 2 | Brokerage limit orders + trailing stops + order expiry | Fidelity parity baseline; engine already has order records |
| 3 | FX pending entry orders (limit/stop), trailing stops, position editing | tastyfx core; stops already exist so this is incremental |
| 4 | Price alerts + in-app notification center (incl. admin-action results) | Fidelity + tastyfx both; also completes the "admin reviews" loop with customer-facing feedback |
| 5 | Interest-bearing Apex Cash (sweep simulation) | Fidelity CMA parity; makes idle cash realistic |
| 6 | Monthly statements as archived documents + tax-form stand-ins (1099-DIV style) | Builds on V7 annual summaries |
| 7 | Cost-basis lots + realized-gain reporting | Spec already defines tax_lots entity |
| 8 | Client sentiment + economic calendar (simulated) on FX page | Cheap differentiators borrowed from tastyfx |
| 9 | Retirement: RMD tracking, inherited IRA type, beneficiary fields | Fidelity retirement parity |
| 10 | AEF liquidity terms (quarterly repurchase windows, caps) | Ivy Invest parity; needed before any real fund structure |
| 11 | 529/HSA/education account types | Fidelity breadth; later |
| 12 | Advisor portal (household views, position files) | Ivy advisor channel; post-MVP |

---

*Research sources: ivyinvest.co (platform, fund, how-it-works, advisors pages), SEC EDGAR filings for Buena Capital Advisors/IISF (prospectus, fact sheets), fidelity.com (mobile app, cash management, bill pay, financial planning pages), tastyfx.com and third-party reviews (ForexBrokers.com, FXEmpire, invezz, Benzinga). Compiled as part of the Apex One planning record.*
