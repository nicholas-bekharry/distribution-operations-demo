# Distribution Operations Demo

A full-stack operations platform for a cable distribution business, bringing sales, inventory, customer records, and profitability into one role-aware workspace.

Built with **React 19, TypeScript, Supabase, PostgreSQL, and n8n**, the project connects accounting data from QuickBooks Online with an application-owned inventory ledger. Its core engineering challenges are traceable inventory costing, reliable synchronization, and workflows tailored to administrators, sales staff, and warehouse teams.

## The problem

An invoice tells a business what it sold, but understanding profit also requires knowing which inventory supplied the order and what that inventory cost. Sales and warehouse teams need different views of the same records, while accounting changes need to reach the application without corrupting stock history.

This application addresses those needs with dated inventory lots, first-in, first-out (FIFO) allocation, role-based access, and a synchronization pipeline that combines webhooks with scheduled reconciliation.

## Features

| Area                   | Capabilities                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| Business reporting     | Revenue, cost, profit, and trend charts with fiscal-year and customer, product, and status filters              |
| Inventory operations   | Stock levels, reorder points, purchase history, batch receiving, purchase edits, and FIFO valuation             |
| Profitability analysis | Product performance, period comparisons, allocation details, supplier-direct costs, and missing-cost indicators |
| Customer management    | Customer directory, individual profiles, internal notes, and order history                                      |
| Sales tools            | Quote calculator, order builder, cable SKU generator, and price-per-meter conversion                            |
| Reports                | CSV and printable HTML order reports, inventory exports, and administrator freight reports                      |
| Search                 | Global customer, product, and order search; fuzzy inventory matching; optional voice input and spoken results   |
| Team workflows         | Administrator, Sales, and Warehouse roles, protected routes, and a calendar for personal events                 |

## Engineering highlights

### Traceable inventory costing

Inventory is recorded as dated purchase lots. Sales consume eligible lots oldest-first, retaining the quantity and unit cost of each allocation so reported costs can be traced to their source.

The database rebuilds FIFO allocations when relevant invoices or inventory receipts change. Product-level transaction locks and row locks coordinate reconciliation. A backdated receipt can supply an earlier sale, while inventory purchased after a sale is excluded from that sale's allocations.

QuickBooks owns customer records, product metadata, and invoices. The application owns inventory quantities and FIFO costs; QuickBooks `QtyOnHand`, Purchase, and Bill records do not drive the stock ledger.

### Recoverable accounting synchronization

The repository includes PostgreSQL sync functions, n8n normalizer scripts, and a workflow setup guide for:

- Signature-verified QuickBooks webhook intake.
- An event queue with deduplication, serialized processing, and bounded retries.
- Fetching the latest entity before applying changes.
- Scheduled change data capture (CDC) to recover missed notifications.
- Audit records and integrity queries for investigating sync failures.

Workflow configuration and operational details are documented in the [integration runbook](n8n/README.md).

### Role-aware application design

Supabase Auth identifies users, and a profile assigns their business role. Route guards, navigation, and permission-aware queries tailor the interface; PostgreSQL row-level security and RPC permission checks enforce database access.

| Role          | Main workflows                                                                                |
| ------------- | --------------------------------------------------------------------------------------------- |
| Administrator | Business dashboard, financial analysis, inventory management, sales tools, and administration |
| Sales         | Customers, orders, products, quotes, and inventory visibility                                 |
| Warehouse     | Stock lookup, inventory receiving, and purchase management                                    |

All three roles have calendar access.

### Domain-specific search

Inventory search handles typos, reordered words, accents, and cable terminology. For example, `18 GA 1 PAIR` and `18 AWG 2C` resolve to equivalent gauge and conductor specifications. Gauge, conductor count, FT rating, and recognized colors must match exactly; search does not silently relax those constraints.

Optional voice search uses browser speech recognition and speech synthesis. Typed search remains available when recognition is unsupported. Voice input requires microphone permission and HTTPS in production, and the browser may process audio through its speech service. The application does not store recordings.

## Architecture

```text
React + TypeScript SPA
  ├── TanStack Router         Navigation and protected routes
  ├── TanStack Query          Server-state caching and mutations
  ├── React Hook Form + Zod   Form validation
  └── Recharts               Reporting visualizations
              │
              ▼
Supabase
  ├── Auth and user profiles
  ├── PostgreSQL and row-level security
  └── RPCs for inventory, FIFO, and synchronization
              ▲
              │
n8n workflows ↔ QuickBooks Online
  ├── Initial customer → product → invoice import
  ├── Verified webhooks → event queue → sync RPCs
  └── Scheduled CDC reconciliation
```

The frontend uses Vite, custom CSS, and Lucide icons. Netlify configuration is included for SPA deployment.

## Run locally

### Prerequisites

- Node.js **20.19+ or 22.12+**, compatible with the installed Vite version.
- npm and a Supabase project.
- QuickBooks Online and n8n credentials if you want to configure accounting synchronization.

### Setup

1. Install dependencies and create a local environment file:

   ```bash
   npm install
   cp .env.example .env
   ```

2. Set the Supabase values in `.env`:

   ```dotenv
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```

   Use the publishable key in the frontend. Keep Supabase secret/service-role keys in server-side credentials only.

3. Apply all SQL files in [`supabase/migrations`](supabase/migrations) to your Supabase database in filename timestamp order.

4. Create an email/password user through Supabase Auth. The database trigger creates a profile with the `warehouse` role. To explore the administrator views, assign that user the `admin` role in `public.profiles` through the Supabase dashboard.

5. Start the development server and sign in:

   ```bash
   npm run dev
   ```

The app requires a configured Supabase backend and an authenticated account; it does not include a seeded demo mode. To populate accounting records, follow the [QuickBooks initial import guide](n8n/README.md#workflow-0--initial-import), then enter inventory receipts in the application.

### Development commands

| Command                        | Purpose                                  |
| ------------------------------ | ---------------------------------------- |
| `npm run dev`                  | Start the Vite development server        |
| `npm run build`                | Type-check and create a production build |
| `npm run lint`                 | Run ESLint                               |
| `npm run preview`              | Serve the production build locally       |
| `node --test tests/*.test.mjs` | Run the existing Node.js test suite      |

Tests cover calendar date handling, customer directory behavior, product profitability, global search, and voice-search behavior.

## Repository guide

```text
src/
  auth.tsx              Authentication, roles, and permissions
  App.tsx               Routes and access guards
  components/           Shared UI, calendar, search, and reports
    customers/          Customer notes and purchased-product detail
    inventory/          Purchase editing and price-history dialogs
    orders/             Shared orders table and freight form
  hooks/                Data access and voice-search lifecycle
  pages/                One route-level module per business workflow
  types/                Application and database types
  utils/                Search, reporting, formatting, and calculations
supabase/migrations/    Database schema, policies, and business logic
n8n/code/               Webhook verification and entity normalizers
n8n/README.md           Integration setup and operations runbook
tests/                  Node.js regression tests
netlify.toml            Build configuration and SPA routing
```

Routes in `App.tsx` import their page modules directly. For example,
`dashboard.tsx`, `customers.tsx`, `customer-detail.tsx`, `orders.tsx`, and
`order-detail.tsx` contain their respective screens. Inventory receiving,
product browsing, quote calculation, and settings likewise have dedicated page
modules. Components reused across screens, such as `OrdersTable`, live in the
corresponding feature directory under `components/`.

For deployment, configure the same two frontend environment variables in Netlify and apply the database migrations to the target Supabase project. QuickBooks credentials and n8n workflows are configured separately from the frontend deployment.
