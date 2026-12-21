# Apex One market data setup

The brokerage market board uses Finnhub's US stock quote endpoint for initial snapshots and its WebSocket for live trade updates. The browser requests only the Apex One route; the server keeps the Finnhub credential and returns prices as integer USD cents. The provider key must never use a `VITE_` prefix or be included in the frontend bundle.

## Local development

1. Create a Finnhub account and API key.
2. Copy `apps/web/.env.example` to `apps/web/.env.local` and set `FINNHUB_API_KEY`.
3. Start the web workspace with `npm run dev`.

The market board loads an initial quote over REST for each supported symbol, then receives trade updates through server-sent events backed by one Finnhub WebSocket connection. Each row reports its own provider result, so a bad symbol or temporary provider failure does not hide other quotes.

## Production server

Build the frontend with `npm run build`, set `FINNHUB_API_KEY` in the server's secret environment, then run `npm run start -w apps/web`. The Node server serves the built app and handles `/api/marketdata/:symbol` and `/api/marketdata/stream` on the same origin. The deployment must keep this server-side route reachable; a static-only deployment does not provide live quotes.

The quote endpoint exposes only the symbols configured in Apex One and applies a per-client request limit. Provider failures return a safe error message, and the UI labels simulated values separately from provider quotes.

Run one market data server process per Finnhub API key. Finnhub permits one WebSocket connection per key; horizontal scaling needs a shared quote-ingest service and fan-out layer instead of one stream per app instance.

## Prototype boundaries

- Finnhub documents real-time US stock trade streaming and limits each API key to one WebSocket connection. Coverage and exchange entitlements depend on the provider account. Review the [Finnhub API documentation](https://finnhub.io/docs/api) and obtain the required exchange data rights before redistributing quotes to customers.
- Quotes are display-only. Brokerage orders, holdings, managed portfolio values and performance still use the deterministic simulator. No order is submitted and no account is valued from these quotes.
- Market data access does not create custody, brokerage execution, investment-advisory, or production authentication capabilities. The current sign-in and financial state remain a local prototype.
