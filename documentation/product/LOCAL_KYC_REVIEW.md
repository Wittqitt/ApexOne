# Local signup and KYC review

The web Vite server is the local prototype's shared state service. The admin Vite server proxies `/api/state` to it, so the apps can synchronize even when opened on different ports. The web server streams state changes to both apps; new signup applications and KYC decisions should appear without a manual refresh.

1. Stop any previously running Apex web and admin dev servers so the updated Vite configuration loads.
2. Start the customer app with `npm run dev` (port 5173).
3. Start the admin app with `npm run dev:admin` (port 5174).
4. Open the customer app at `http://localhost:5173/` and Apex Control at either `http://localhost:5174/admin/` or `http://localhost:5173/admin/`.

The admin screen shows a warning when the shared API is offline. The customer app must be running for admin changes to reach the browser store. State is held in the web Vite process and mirrored to browser storage for this demo; restarting both apps restores from the customer app's browser storage when available.

This is a same-browser prototype workflow. It does not synchronize across devices or users and does not replace a server-backed customer database, authenticated admin access or a real KYC provider.

## Sign-in paths

The Home page sign-in card offers two paths:

1. **Practice sign-in (default, no setup).** Email + password against the local prototype engine. The seeded demo account is `avery@example.com` / `demo1234`; any application you approve in Apex Control can sign in here too (6-digit code field appears only if two-factor is enabled on the account, and in simulation any 6 digits are accepted).
2. **Secure sign-in (`Continue with secure sign-in`).** Redirects to `/api/auth/login`, a real OpenID Connect service. Without configuration it returns `502 {"error":"request_failed","message":"Authentication service is unavailable"}` — that JSON in the browser means the identity stack is not set up, not that the app is broken.

To enable the secure path, set all of the following in the server environment (see `apps/web/.env.example`):

- `DATABASE_URL` — PostgreSQL, then run migrations: `npm run db:migrate -w apps/web`.
- `ISSUER_BASE_URL` (or `OIDC_ISSUER_URL`), `CLIENT_ID` (or `OIDC_CLIENT_ID`), `CLIENT_SECRET` (or `OIDC_CLIENT_SECRET`) — any OpenID Connect provider works, for example a free Auth0 tenant. The callback URL to register is `<origin>/api/auth/callback`.
- `APP_ORIGIN` (or `BASE_URL`) — the app origin, e.g. `http://localhost:5173`; must be HTTPS in production.

The session handler also persists sessions, users and roles in that database, so the secure path stays unavailable until both the database and the identity provider are configured. This split is intentional: the prototype remains usable locally while the production-grade identity stack is being connected.

### Troubleshooting the secure path

When `/api/auth/login` returns `502 {"error":"request_failed"}`, the **dev terminal prints the real cause** in a `[auth] ... failed during <stage>` line (secrets redacted). The most common causes:

- **Hosted Postgres (Neon/Supabase) requires TLS.** Set `DB_SSL=true` or append `?sslmode=require` to `DATABASE_URL`. Without TLS the connection fails at the first query.
- **Migrations missing.** The schema (`apex` tables) must exist: run `npm run db:migrate -w apps/web` once after creating the database.
- **Wrong Auth0 application type or callback.** Use a *Regular Web Application*; register the callback exactly as `http://localhost:5173/api/auth/callback`; set `ISSUER_BASE_URL` to `https://<tenant>.us.auth0.com/` (with `https://`).
- **`APP_ORIGIN` must be the bare origin** (`http://localhost:5173`) with no path, query, or trailing page.
- **Restart after every env change**, and remember a failed OIDC discovery is cached until restart. If the sign-in worked before you changed settings, restart the dev server first.
- **Errors at the callback stage** (`failed during request handling` on `/api/auth/callback` with `OAUTH_RESPONSE_BODY_ERROR`) mean the identity provider rejected the token exchange. The log line includes `oauth=<error>: <description>`. Typical Auth0 causes: wrong **client secret** (`invalid_client`), an **SPA** application type instead of *Regular Web Application* (`unauthorized_client`), or a callback URL that is not registered exactly as `http://localhost:5173/api/auth/callback`. Repeated `Authentication request expired or was already used` lines are follow-on retries of an already-consumed transaction — start a fresh sign-in from the Home page instead of reusing the old URL.
