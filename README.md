# Distribution Operations Demo

A portfolio application for a fictional distributor: customer and order history, dated inventory receipts, FIFO costing, profitability, reporting, and role-specific workflows. All seeded business data is fictional. The default application runs entirely in the visitor’s browser without accounts, credentials, or external services.

**[Try the live demo](https://distribution-operations-demo.vercel.app/)**

## Tech stack

| Area | Technologies | Purpose |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Vite | Application UI, type checking, development server, and production builds |
| Routing and data | TanStack Router, TanStack Query | Navigation, protected routes, server-state caching, and mutations |
| Forms and validation | React Hook Form, Zod | Form state and input validation |
| Reporting and interface | Recharts, Lucide React, custom CSS | Charts, icons, and application styling |
| Browser demo | Typed local store, localStorage | Fictional records, chronological FIFO simulation, and persistent local edits |
| Backend | Supabase Auth, PostgreSQL, Supabase JavaScript client | Authentication, user profiles, persistent business data, row-level security, and database RPCs |
| Accounting integration | n8n, QuickBooks Online | Initial imports, verified webhooks, queued synchronization, and scheduled CDC reconciliation |
| Quality checks | Node.js test runner, ESLint, TypeScript | Regression tests, linting, and static type checks |
| Live demo hosting | Vercel | Hosting for the browser-based portfolio demo |

The browser demo runs locally without backend or accounting services. Supabase, PostgreSQL, n8n, and QuickBooks form the backend and integration stack described above for the Oncor Cable software; this repository retains that implementation for optional backend setup.

## Business outcomes

This demo showcases workflows similar to those in a project I built for **Oncor Cable Inc.** The outcomes below describe the operational value these workflows are designed to support; the demo uses fictional data and does not report measured client results.

- **Clearer margin decisions:** Trace sales to dated inventory costs and account for freight and supplier-direct purchases to see which orders and products contribute to profit.
- **More informed purchasing:** View available stock, remaining inventory value, and low-stock indicators to prioritize replenishment and understand cash tied up in inventory.
- **Less manual reconciliation:** Recalculate affected FIFO allocations when receipts change and flag missing costs so incomplete records can be resolved before relying on profitability reports.
- **Faster customer service:** Bring customer order history, purchased products, notes, and stock lookup into one workflow to help sales answer questions and prepare repeat orders.
- **More consistent quoting:** Use quote calculations, price-per-meter conversion, and order-builder exports to support repeatable pricing and order preparation.
- **Shared operational visibility:** Give administrators, sales, and warehouse staff focused views of the same records, with downloadable reports to support reviews and handoffs.

## How the Oncor Cable software works

The software I built for **Oncor Cable Inc.** brings sales, inventory, customer records, and profitability into one authenticated workspace. It uses React 19 and TypeScript for the frontend, Supabase Auth and PostgreSQL for identity and business data, and n8n workflows to connect QuickBooks Online with an application-owned inventory ledger.

1. **Accounting records come from QuickBooks.** QuickBooks owns customer records, product metadata, and invoices. An initial import loads customers, then products, then invoices. The application maintains inventory quantities and FIFO costs independently; QuickBooks `QtyOnHand`, Purchase, and Bill records do not drive its stock ledger.
2. **Receiving creates dated inventory lots.** Staff record inventory receipts with quantities and unit costs. When an invoice is synchronized, the database allocates eligible stock oldest-first, retaining the quantity and cost taken from each lot. This makes an order's product cost traceable to the inventory that supplied it.
3. **Changes trigger cost reconciliation.** Relevant invoice or receipt changes rebuild FIFO allocations. A backdated receipt can supply an earlier sale, while a receipt dated after that sale cannot. Product-level transaction locks and row locks coordinate updates so concurrent changes do not corrupt allocations.
4. **Synchronization handles missed and repeated events.** Signature-verified QuickBooks webhooks feed an event queue with deduplication, serialized processing, and bounded retries. The workflows fetch the latest entity before applying changes. Scheduled change data capture (CDC) recovers missed notifications, while audit records and integrity queries support investigation of synchronization failures.
5. **Each team gets a focused workspace.** Supabase Auth identifies users and their profiles assign Administrator, Sales, or Warehouse roles. Administrators review costs and profitability, sales staff use customer and order history, and warehouse staff manage receiving and stock lookup. All three roles have calendar access. Route guards and permission-aware queries tailor the interface; PostgreSQL row-level security and RPC permission checks enforce database access.

Cable search supports typos, reordered words, accents, and equivalent terminology such as `18 GA 1 PAIR` and `18 AWG 2C`. Gauge, conductor count, FT rating, and recognized colors remain exact constraints so a loose text match does not substitute a different cable specification. Optional voice search uses browser speech services with microphone permission; the application does not store recordings.

The live portfolio demo illustrates these workflows using fictional records and browser storage. The Oncor Cable system requires an authenticated account and a configured backend. For the integration design retained in this repository, see the [n8n runbook](n8n/README.md); for backend configuration, see [optional backend setup](docs/backend-setup.md).

## Screenshots

Actual captures of the browser demo using fictional business data.

### Dashboard

Revenue, costs, and gross profit across the selected reporting period.

![Administrator dashboard showing fictional revenue, cost, and profit metrics and a performance chart](docs/screenshots/dashboard.png)

### Inventory

Available stock, remaining FIFO costs, low-stock indicators, and inventory reports.

![Inventory showing fictional products, stock levels, FIFO costs, and report controls](docs/screenshots/inventory.png)

### Product profitability

Sales, recorded product costs, profit percentages, and period comparisons.

![Product profitability report showing fictional product sales, costs, profits, and margins](docs/screenshots/profitability.png)

### FIFO order detail

The expanded cost breakdown traces a sale across dated inventory lots, with freight included in net profit.

![Order DEMO-1001 showing its two-lot FIFO allocation, freight, and profitability](docs/screenshots/fifo-order.png)

## Run the demo

Use Node.js 22.12+ and npm:

```sh
npm ci
npm run dev
```

No `.env` file is needed. Open the local URL printed by Vite. The default `VITE_APP_MODE=demo` also applies whenever the mode is unset or differs from `supabase`. The build creates no Supabase client in demo mode, even if backend variables happen to be present.

Use the banner to switch between **Administrator**, **Sales**, and **Warehouse**. Switching roles clears query caches; the same fictional business state remains. This is a UI simulation, not authentication or authorization. All fictional data is inspectable in the browser.

- Administrator: dashboard, product profitability, customer history, freight and supplier-direct costs, inventory, reports, quotes, and settings.
- Sales: customer and order history, products, stock visibility, customer notes, and calendar. Financial cost/profit views and inventory mutations are restricted in the UI.
- Warehouse: stock lookup, receiving and receipt management, and calendar. Receipt costs are available for receiving; customer and sales views are restricted.

Edits persist under `distribution-operations-demo:v1` in local storage on this origin. They do not update another visitor’s data. **Reset demo** removes saved business state, quote drafts, and reminder dismissals, then reloads a fresh scenario. Theme and customer-filter preferences remain. Browsers that block storage can read the scenario, but cannot persist edits.

## Guided scenario

Seed dates are relative to the day the scenario starts. Receipt dates precede their sales. Resetting creates dates relative to the current day so reports remain useful.

1. Open **Orders → DEMO-1001** as Administrator. A 120-unit cable sale at $20 consumes 100 units at $10 and 20 at $12: revenue **$2,400**, product cost **$1,240**, gross profit **$1,160**. Freight of $50 gives net profit **$1,110**.
2. The later cable order consumes another 60 units at $12. Inventory therefore shows **20 cable units** remaining at $12; cable, connectors, and brackets are below their reorder points. Initial inventory totals **90 units**, valued at **$1,440**.
3. In Inventory, edit an earlier receipt’s unit cost and inspect the affected order and profitability reports. A new receipt dated after a sale cannot cover that sale; a backdated receipt may recost it. Deleting a receipt can leave costs missing, which profitability flags.
4. In an order, change freight or add a supplier-direct allocation. FIFO reconciliation releases the corresponding warehouse units and avoids double counting product costs.
5. Receive inventory as Warehouse, review customer order history and add a note as Sales, then return to Administrator. Reload to verify persistence. Use Reset demo to restore the scenario.
6. Download inventory CSV/printable reports, order reports, freight reports, or a profitability spreadsheet. These are generated locally from fictional records.

All five initial orders total **$6,670 revenue**, **$3,610 product cost**, and **$140 freight**: gross profit **$3,060**, net profit **$2,920**. Product profitability excludes freight; order net profit includes it. Default date filters can show a smaller period.

## Architecture and engineering

```text
React 19 + TypeScript + Vite
  TanStack Router / Query, React Hook Form + Zod, Recharts
       |
       +-- default demo: typed local store → chronological FIFO → localStorage
       |
       +-- explicit optional backend: Supabase Auth → PostgreSQL / RLS / RPCs
                                                    ↑
                                         optional n8n ↔ QuickBooks
```

`src/hooks/use-data.ts` retains the real queries and mutations and selects local operations only in demo mode. `src/auth.tsx` retains real authentication and profile-based roles. The demo never creates a fake authenticated Supabase user. `src/demo/` contains mode selection, fictional fixtures, persistence, and FIFO simulation.

The existing SQL migrations retain transaction locks, FIFO reconciliation, soft deletion, inventory purchase validation, role checks, row-level policies, accounting event deduplication, and audit trails. Generic n8n normalizers and webhook verification remain under `n8n/`. Database migrations and integration behavior are preserved as engineering material; see [optional backend setup](docs/backend-setup.md) and the [n8n runbook](n8n/README.md).

The application also retains fuzzy cable search, customer directory filters, fiscal reporting, calendar/reminders, SKU suggestions, price-per-meter conversion, quote calculator, and order builder. Quotes and order-builder drafts support calculation/export; they do not create accounting invoices. Customer/product metadata and seeded order headers are read-only in the demo.

## Simulation boundaries

The browser simulates chronological FIFO, receipt edits/deletion, supplier-direct allocations, freight, notes, calendar events, and fiscal settings. It does not implement PostgreSQL transactions, multiuser concurrency, row locks, RLS enforcement, synchronization queues, audit-table writes, or durable server storage. SQL remains the authoritative implementation for real installations. The demo applies role checks to mutations for UI fidelity, but visitors control the local data and role selector.

The USD/CAD rate is a labeled fixed sample (1.3600), never a live quote. Remote fonts are omitted. Voice search is disabled in demo mode because browser speech services can transmit audio; its implementation and tests remain for optional backend use. Typed/fuzzy search works locally. Demo mode never invokes Supabase, QuickBooks, n8n, or the live exchange-rate API.

The public-facing privacy/about routes describe the simulation. A real operator must supply its own legal/privacy terms before collecting real data.

## Validation

```sh
npm test
npm run lint
npm run build
npm run preview
npm audit
```

Tests cover calendar dates, customer directory behavior, product profitability, search, voice lifecycle, and demo FIFO reconciliation/persistence/reset. Browser validation and its scope are recorded in [verification notes](docs/verification.md). Local checks do not prove a configured backend’s policies or integrations work; those require an isolated backend environment.

## History and publication

The original 25 development commits remain as individual commits, with original author/committer identities, dates, and messages. Imported history was rewritten to replace company identity, logos, historical sample contacts, and company-specific legal text. Hashes changed; the portfolio implementation is committed afterward. Only the reviewed `main` branch is intended for publication. Source checkpoint refs and remote-tracking refs were not imported.

Local environment files, credentials, tool directories, dependencies, build output, and database dumps are excluded. `.env.example` contains placeholders only. Frontend `VITE_*` variables are public build inputs: never place a service-role key or integration secret in them.

There is currently **no license**, by the repository owner’s choice. This README does not grant reuse rights or assert rights to publish third-party material. Keep the GitHub repository private until its owner explicitly authorizes public visibility.
