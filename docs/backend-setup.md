# Optional Supabase backend

The default demo does not need this setup. Use a separate test project with fictional data when evaluating the backend.

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to an ignored `.env.local`, set `VITE_APP_MODE=supabase`, and supply your own `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (the legacy `VITE_SUPABASE_ANON_KEY` is also accepted). Restart Vite or rebuild after changing build-time values. Missing credentials leave the backend build at a configuration notice; it does not silently enter demo mode.
3. Apply every SQL migration in `supabase/migrations/` in filename order to the new project. Review database permissions and migrations before running them. Supabase provides the Auth schema that these migrations reference.
4. Create an email/password user through Supabase Auth. The profile trigger assigns `warehouse`. Use a trusted administrative connection to assign `admin` or `sales` in `public.profiles`. Role switching is absent from backend mode; the profile and database policies determine access.
5. Start Vite and sign in. Backend mode uses the retained Supabase queries/RPCs. It never reads or writes demo business storage. Existing local demo data is not uploaded or migrated.
6. Optionally populate customer/product/invoice records with the [n8n initial import and integration runbook](../n8n/README.md). Without integration data, those directories are empty. Inventory receipts can be entered for existing products. Alternatively populate fictional records through a trusted database connection using the migration-defined schema; the repository does not supply a production data dump.

QuickBooks and n8n are optional synchronization components, not prerequisites for viewing the browser demo. QuickBooks owns backend customer/product/invoice metadata; application-owned manual inventory lots drive stock and FIFO. QuickBooks purchase/bill/quantity-on-hand events do not become manual stock. Supplier-direct quantities and freight are recorded separately.

Keep service-role keys, QuickBooks OAuth credentials, webhook verification tokens, and n8n secrets in server-side credential stores. They must never be in `VITE_*` values, frontend source, exports, or commits. The runbook uses placeholders. Configure credentials, initial imports, webhook validation, retries and scheduled reconciliation separately; no real workflow credentials or exported customer database are included.

Backend mode retains browser voice APIs and the Bank of Canada exchange-rate request. Browser recognition may use an off-device service and requires microphone consent. Restrict access and provide deployment-specific legal/privacy notices before real use. SQL policies and integration RPCs need validation against your test project; the portfolio conversion does not claim live-backend verification.
