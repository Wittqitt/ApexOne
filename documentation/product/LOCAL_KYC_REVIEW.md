# Local signup and KYC review

The web Vite server is the local prototype's shared state service. The admin Vite server proxies `/api/state` to it, so the apps can synchronize even when opened on different ports. The web server streams state changes to both apps; new signup applications and KYC decisions should appear without a manual refresh.

1. Stop any previously running Apex web and admin dev servers so the updated Vite configuration loads.
2. Start the customer app with `npm run dev` (port 5173).
3. Start the admin app with `npm run dev:admin` (port 5174).
4. Open the customer app at `http://localhost:5173/` and Apex Control at either `http://localhost:5174/admin/` or `http://localhost:5173/admin/`.

The admin screen shows a warning when the shared API is offline. The customer app must be running for admin changes to reach the browser store. State is held in the web Vite process and mirrored to browser storage for this demo; restarting both apps restores from the customer app's browser storage when available.

This is a same-browser prototype workflow. It does not synchronize across devices or users and does not replace a server-backed customer database, authenticated admin access or a real KYC provider.
