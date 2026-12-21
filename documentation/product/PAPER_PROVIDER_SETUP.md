# Paper provider connections

Apex's provider adapter submits requests to provider-managed practice environments. The integration never switches to the providers' live order hosts.

## Configure credentials

Copy `apps/web/.env.example` to `apps/web/.env.local` for Vite development. Keep that file out of source control. Configure credentials in the server's secret store for deployments; do not use `VITE_` environment variables or paste secrets into the browser.

Provider variables:

- Alpaca Paper: `ALPACA_PAPER_API_KEY`, `ALPACA_PAPER_API_SECRET`
- Bybit Demo: `BYBIT_DEMO_API_KEY`, `BYBIT_DEMO_API_SECRET`
- OANDA Practice: `OANDA_PRACTICE_TOKEN`, `OANDA_PRACTICE_ACCOUNT_ID`

After credentials are configured, set `APEX_PAPER_ORDERING_ENABLED=true` to enable create and cancel calls. Restart the API process after changing environment variables.

The provider panel reads account state, positions, and provider order history. It polls provider APIs every five seconds and submits order requests to the relevant provider. Provider order IDs and provider-reported statuses are authoritative; an order acknowledgement can precede its fill or terminal status.

## Provider environments

- Alpaca requests use `https://paper-api.alpaca.markets` and require paper account credentials, distinct from live credentials. Alpaca paper accounts use IEX market data entitlements. See [Paper Trading](https://docs.alpaca.markets/us/docs/paper-trading) and [Authentication](https://docs.alpaca.markets/us/docs/authentication).
- Bybit requests use `https://api-demo.bybit.com` and demo-account credentials. Bybit documents demo order creation, cancellation, history, and execution endpoints; demo order history is retained for seven days. Public market data continues to use Bybit's public market endpoints. See [Demo Trading Service](https://bybit-exchange.github.io/docs/v5/demo).
- OANDA requests use `https://api-fxpractice.oanda.com` with a practice token and account ID. See [OANDA Development Guide](https://developer.oanda.com/rest-live-v20/development-guide/) and [Order Endpoints](https://developer.oanda.com/rest-live-v20/order-ep/).

## Current account scope

Each configured provider currently uses one server-configured provider account. Its account balance, positions, and orders are provider account data, not per-Apex-customer accounts. Keep these panels restricted to an internal test deployment until Apex has authenticated user sessions and a provider account or subaccount mapped to each customer. The application still needs durable, tenant-scoped storage to maintain its own customer order and transaction audit history after a provider's retention period.

These APIs do not make Apex a live broker or bank. They exercise provider order workflows against paper, demo, and practice accounts only.
