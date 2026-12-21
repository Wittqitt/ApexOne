# Paper provider connections

Apex's provider adapter submits requests to provider-managed practice environments. The integration never switches to the providers' live order hosts.

## Configure credentials

Copy `apps/web/.env.example` to `apps/web/.env.local` for Vite development. Keep that file out of source control. Configure credentials in the server's secret store for deployments; do not use `VITE_` environment variables or paste secrets into the browser.

Provider variables:

- Alpaca Paper: `ALPACA_PAPER_API_KEY`, `ALPACA_PAPER_API_SECRET`
- Bybit Demo: `BYBIT_DEMO_API_KEY`, `BYBIT_DEMO_API_SECRET`
- IBKR Paper (Client Portal gateway): `IBKR_GATEWAY_URL`, `IBKR_ACCOUNT_ID`, optional `IBKR_ALLOW_SELF_SIGNED=true`
- OANDA Practice (retired from the FX page; adapter retained): `OANDA_PRACTICE_TOKEN`, `OANDA_PRACTICE_ACCOUNT_ID`

After credentials are configured, set `APEX_PAPER_ORDERING_ENABLED=true` to enable create and cancel calls. Restart the API process after changing environment variables.

The provider panel reads account state, positions, and provider order history. It polls provider APIs every five seconds and submits order requests to the relevant provider. Provider order IDs and provider-reported statuses are authoritative; an order acknowledgement can precede its fill or terminal status.

## Provider environments

- Alpaca requests use `https://paper-api.alpaca.markets` and require paper account credentials, distinct from live credentials. Alpaca paper accounts use IEX market data entitlements. See [Paper Trading](https://docs.alpaca.markets/us/docs/paper-trading) and [Authentication](https://docs.alpaca.markets/us/docs/authentication).
- Bybit requests use `https://api-demo.bybit.com` and demo-account credentials. Bybit documents demo order creation, cancellation, history, and execution endpoints; demo order history is retained for seven days. Public market data continues to use Bybit's public market endpoints. See [Demo Trading Service](https://bybit-exchange.github.io/docs/v5/demo).
- OANDA requests use `https://api-fxpractice.oanda.com` with a practice token and account ID. See [OANDA Development Guide](https://developer.oanda.com/rest-live-v20/development-guide/) and [Order Endpoints](https://developer.oanda.com/rest-live-v20/order-ep/).
- IBKR Paper requests go to a locally running Client Portal gateway (for example `IBKR_GATEWAY_URL=https://localhost:5000`) that must be started and authenticated from IBKR's Client Portal before Apex can reach it. The gateway presents a self-signed certificate; set `IBKR_ALLOW_SELF_SIGNED=true` to accept it in development. Orders resolve symbols to contract IDs through the gateway's security-definition search before submission. See [IBKR Client Portal Web API](https://interactivebrokers.github.io/cpwebapi/).

## IBKR gateway notes

- The Client Portal gateway is a desktop service, not a cloud API: it must run on the machine hosting the API process, and its session expires roughly daily and requires re-authentication through the gateway's own UI.
- Apex never sends IBKR credentials; the gateway holds the authenticated session and Apex only calls gateway REST endpoints.

## FX reference rates (OpenRates)

FX display and conversion rates are served from OpenRates (`https://api.openrates.io`), which publishes ECB daily reference rates and requires no API key. The `/api/fxrates/status|latest|convert|history` endpoints proxy it with a one-hour cache and input validation. These rates are for display and conversion only: they are not tradable prices and carry no streaming or execution capability. FX order routing stays on the provider adapters (Alpaca, Bybit, IBKR paper).

## Provider fill sync

`GET /api/trading/fills?provider=alpaca|bybit|ibkr|oanda` returns the provider's recent executions normalized to `{ executionId, providerOrderId, symbol, side, qty, price, ts }`. The Brokerage page syncs this list and imports fills into the Apex ledger through `engine.importExternalFill`, which is idempotent per `provider:executionId`, maps provider symbols to Apex securities, and settles sells T+1. Imported fills reflect the provider account's executions; they do not move provider funds.

## Current account scope

Each configured provider currently uses one server-configured provider account. Its account balance, positions, and orders are provider account data, not per-Apex-customer accounts. Keep these panels restricted to an internal test deployment until Apex has authenticated user sessions and a provider account or subaccount mapped to each customer. The application still needs durable, tenant-scoped storage to maintain its own customer order and transaction audit history after a provider's retention period.

These APIs do not make Apex a live broker or bank. They exercise provider order workflows against paper, demo, and practice accounts only.
