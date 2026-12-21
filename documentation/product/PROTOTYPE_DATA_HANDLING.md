# Apex One prototype data handling

This browser prototype is not an account onboarding or identity-verification service. Use fictional sample values only. It does not provide server-side authentication, encrypted customer storage, a KMS, retention jobs or account deletion workflows.

| Data | Classification | Prototype location | Retention / handling |
|---|---|---|---|
| Customer name and email | Identifier | `localStorage` key `apex-shared-state-v1` | Remains in the browser until reset or browser storage is cleared; use fictional values. |
| Password verifier | Authentication | Credential map in the same local state snapshot | Weak local demo verifier only; never reuse a real password. Server-side password hashing and recovery are not implemented. |
| Annual income estimate, employment, experience, risk tolerance and objectives | Financial | Application profile in the same local state snapshot | Remains until reset or browser storage is cleared; use fictional values. |
| Agreement identifiers and acceptance timestamps | Identifier / account record | Application state in the same local snapshot | Demo records only; no legal agreements are issued. |
| Date of birth and residential address | Identifier | Not collected in the current signup flow | Legacy values are blanked when saved state is restored. |
| SSN or other government ID number, document image | Government identifier | Not collected | The document-type selector is demo metadata only; no KYC verification occurs. |
| Session customer ID | Authentication | `sessionStorage` key `apex-web-session-v1` | Cleared when the browser tab session ends or the user signs out. |
| Finnhub API key | Secret | Server environment variable `FINNHUB_API_KEY` | Never sent to the browser. Configure and rotate it through the server's secret manager or local ignored `.env.local` file. |

The customer and financial state is mirrored in browser storage and synchronized through the local development API. When `DATABASE_URL` is configured, the API also persists every state revision to PostgreSQL (`apex.engine_snapshots`, migration `0002_engine_snapshots.sql`) and restores the latest snapshot on startup, so restarting the dev server or clearing browser storage no longer loses the workspace. Without a database it degrades to the previous in-memory behavior. The API itself remains unauthenticated and is only suitable for fictional demo data on a local developer machine. A production release needs a server-backed identity and account service, encrypted storage with managed keys, access controls, audit history, a retention/deletion process and a shared customer database for the web and operations apps.

What lives where once secure sign-in is configured:

| Data | Storage | Durable? |
|---|---|---|
| Identity provider accounts, users, sessions, roles, audit events | PostgreSQL (`apex.users`, `apex.auth_sessions`, `apex.audit_events`, …) | Yes |
| Customer/financial workspace state (accounts, positions, orders, applications, notifications) | Browser `localStorage` + dev-server API with write-through to `apex.engine_snapshots` | Yes, when `DATABASE_URL` is set |
| Provider credentials | Server environment only | Yes |

Secure sign-in and the prototype workspace are linked by email: a verified identity-provider session selects (or provisions) the matching customer record in the workspace state. Signing in with a different provider email creates a separate account; the previous account remains in the same state snapshot and is reachable from that email's practice sign-in.
