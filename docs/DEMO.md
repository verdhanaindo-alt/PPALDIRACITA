# Marketplace simulation

Use Node 22.13+ or 24. Run `node backend/server.cjs` and open the server on port 3000. Serving the HTML alone does not provide accounts or transactions. Use synthetic data only. Public test accounts are admin, finance and seller with password demo1234. Anyone with these credentials can operate the shared demo. Never reuse real credentials.

The storefront calls /simulation. Its SQLite file defaults to backend/simulation.sqlite and can be selected with SIMULATION_DB. Use one process with a persistent volume to retain records through redeploys. Existing browser catalogs are not automatically uploaded. Admin can import CSV/JSON. Sessions last one day in the current tab and end on server restart. Sign back in to see saved records. Use Perbarui to fetch changes from another account.

1. Register using Become a Seller. Submit a generated synthetic KYC reference. Central Admin approves in Seller. Refresh the member dashboard to access Seller Centre.
2. Admin manages customers, warehouses, catalog prices and stock. Each SKU has one warehouse. Sellers select existing products. Admin creates orders from a shop or checks out the storefront cart after choosing a customer and shop. The server snapshots both prices. Orders have no timer.
3. Finance verifies payment into escrow. Finance can fully refund before shipment. Seller processing consumes stock and wallet capital together. Use a simulated Finance top-up if needed. Admin confirms receipt, Finance approves the journal and Admin releases the sale amount to Wallet.
4. Finance records synthetic loans as wallet credits and records external repayments separately. Withdrawal costs zero. Only the first withdrawal requires at least Rp1,000,000. Any outstanding principal blocks withdrawal. Accounting shows debit and credit per entry with a ledger filter. No real funds move.
5. Seller login and successful seller actions restart the inactivity clock. Hourly checks and subsequent requests record each missed 30/60/90 day threshold once per inactivity period. These are review flags without automatic sanctions.

These assumptions cover the supplied requirements. Blueprint V2 is absent. The independent MySQL APIs under /api do not share the demo database.

## Repeatable checks

- Install root dependencies, then run `npm run typecheck` and `npm test`.
- Install Python Playwright and Chromium. Run `python tests/market_e2e.py`. This launches an isolated temporary server. External HTTPS including Tawk.to is blocked during the test.
- Use the MySQL 8 workflow in .github/workflows/database.yml on an empty disposable database only. It rolls migrations back.

## Seller top-ups

Seller Centre → Isi Saldo requests simulated funds. One outstanding request is allowed per seller. Central Admin → Top-up approves or declines each request once. Direct credit is a separate operation through Seller → Tambah Saldo or Wallet → Pilih seller. It does not close a pending request. Use only one method per intended credit. Approved and direct credits appear in Accounting. Seller Centre → Tarik Dana uses the existing withdrawal rules.

## Synthetic payout accounts and chat

Seller → Rekening & E-Wallet saves one generated demo identifier per provider per seller. No bank number, phone number or real account name is required. Existing simulations without a destination still support the original withdrawal flow. Once an account is saved, the seller must select an owned destination. The journal records the provider and synthetic reference.

Isi Saldo opens the existing Tawk.to widget, or its hosted chat page if the widget is unavailable. No account information is prefilled or sent by this action. The separate synthetic approval form remains available on Top-up. Never send money or real banking information through chat.

## Central Admin workspace

Central Admin combines operations, warehouse and inventory, customer and seller management, order support tickets, payment verification, refunds, loan recording, external loan repayment, journal review and settlement for the synthetic demo. Admin and Finance may each approve a journal or release a settlement. The backend requires separate actors for these two actions. Seller catalog selection, capital expenditure on shipping, withdrawal and synthetic payout accounts remain scoped to the seller. Settings controls display density and reports transaction safeguards. Audit displays order milestones. The dashboard uses actual simulated orders by Jakarta calendar day. No MySQL privileges are changed.

## Imported workbook data

The demo initializes the two sanitized JSON fixtures once per SQLite database and preserves existing SKU and seller-code records. The 120 products share the default central warehouse. Original seed items remain available. Catalog and Seller each include an IMPORT_EXCEL source filter. Prices, stock and weights come from the workbook. See CATALOG_MEDIA.md for photo credits.

Only seller code, shop name, account status, verification status and source are copied from SELLERS. No customer rows, personal contacts, bank details, national identifiers or passwords are included. Imported records have no login credentials or shop assignments. Active verified stores appear in seller lists. Pending reviews need admin approval, and inactive stores are excluded from order and finance actions. The demo fixtures are restored after ephemeral storage resets. Later changes still need persistent storage to survive a Render restart.

## Sign in as an imported demo seller

In Central Admin → Seller, select **Buat kode masuk** on an active verified imported store. Open the login link in a separate tab. Enter the SELL code as username and the generated pass as password. A pass expires after 15 minutes, one successful use, replacement or server restart. The administrator can generate another pass for the next login. A new pass does not close a session already in progress.

This is public test access. Anyone with the shared demo administrator credentials can issue a pass. Do not use these credentials or this mechanism for real seller accounts. No codes are sent to store owners. A seller chooses products on Catalog before Admin can assign orders to that store. Filter Seller by source and verification to see imported accounts.

## Simulation backup and recovery

On the free Render service SQLite is ephemeral. This feature provides recovery, not continuous database persistence. It applies only to the synthetic simulation and does not include MySQL, static assets or external chat records.

Configure SIMULATION_BACKUP_KEY once with 32 cryptographically random bytes encoded as 64 hex characters. Preserve this secret in a private password manager outside the service. Never commit it. Replacing or losing the key makes old files unreadable. Missing keys disable the backup UI. Invalid keys stop startup.

In Central Admin → Settings, download a .mpbackup file before redeployment. While an administrator tab stays signed in, the browser also attempts to save an encrypted copy locally on admin page refreshes and every minute for changed databases. Storage quota, private browsing, background tab throttling, network failure and server restarts can interrupt this. Browser copies are device and origin specific. Keep a separate downloaded file.

After a reset, sign in to admin before any business activity or registration. Open Settings, select a downloaded file or inspect the browser copy, check counts and time, then confirm restoration. All sessions and unused seller passes end. Sign in again. The server only accepts authenticated AES-256-GCM archives under the original key, and only on a fresh, unchanged database. Its SQLite transaction restores the state and ledger together. Existing orders and journal rows cannot be overwritten. Maximum uncompressed snapshot size is 16 MiB. A shared demo admin can restore a valid archive on a fresh instance. This is unsuitable for real personal or financial records.

Run python tests/backup_e2e.py with Playwright and Chromium for a two-server recovery drill.
