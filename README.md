# Apex One — All-in-One Investing (Prototype)

One account, three pillars, modeled on the products discussed:

- **Endowment Fund** (Ivy Invest-style): one fund across 8 asset classes incl. private markets, $1,000 minimum
- **Brokerage & Retirement** (Fidelity-style): self-directed stocks/ETFs, IRAs, 401(k) rollovers
- **Forex** (tastyfx-style): spot FX with leverage (capped 30:1), live simulated prices

> Prototype: all data is mocked client-side. No real money, orders, or KYC.
> See [docs/SPEC.md](docs/SPEC.md) for the full product spec, architecture, and regulatory notes.

## Run it

```bash
cd app
npm install
npm run dev      # http://localhost:5173
```

Production build: `npm run build` (outputs to `app/dist`).

## Structure

```
docs/SPEC.md        product spec & architecture
app/
  src/
    App.jsx         shell + routing
    store.jsx       state (Context + reducer, localStorage persistence)
    data.js         seeded mock market data
    utils.js        formatting, FX pip math
    components/ui.jsx  cards, stats, donut/line charts, modal, tabs
    pages/          Dashboard, Fund, Trade (stocks+FX), Retirement, Transfers
```
