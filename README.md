 # Distribution Operations Demo

> A role-aware operations platform for sales visibility, inventory control, profitability reporting, and QuickBooks Online synchronization.

Distribution Operations Demo turns day-to-day business data into one operational workspace. The application combines a React dashboard with a Supabase data layer and n8n integration workflows, giving administrators, sales staff, and warehouse teams the views and controls relevant to their work.

## Why this project is interesting

This is more than a CRUD dashboard. It demonstrates how to design a business system around clear ownership boundaries and financial correctness:

- QuickBooks Online is the source of truth for customers, products, and invoices.
- The application owns dated inventory purchase lots and calculates stock using FIFO.
- Invoice changes reverse and rebuild FIFO allocations transactionally.
- Webhooks provide fast updates, while scheduled CDC reconciliation catches missed events.
- Permissions are enforced in the UI and database through Supabase Auth, profiles, and role-aware queries.

## Product capabilities

### Operations and reporting

- Executive dashboard with revenue, cost, profit, trend charts, fiscal-year filtering, and customer/product/status filters.
- Inventory overview with stock health, reorder points, FIFO unit cost, inventory value, purchase history, and CSV export.
- Orders report downloads in CSV and standalone HTML, with status, customer, product, date, and search filters. HTML reports include a Save as PDF button; administrators can also download a freight-only report for orders with recorded freight costs.
- Inventory receiving and editing flows with schema-validated forms and automatic FIFO recalculation.
- Profitability analysis with sales, cost, margin, and allocation detail.
- Quote calculator for pricing decisions.
- Customer directory, customer detail views, internal notes, and order history.
- Calendar for user-owned operational events and reminders.
- Product catalog and settings, including configurable fiscal-year start.

### Security and user experience

- Supabase email authentication and session-aware application loading.
- Three business roles: Administrator, Sales, and Warehouse.
- Permission-aware navigation and financial-data visibility.
- Protected routes with role-specific landing pages.
- Responsive layouts, accessible labels, loading states, empty states, and error states.
- CSV exports protect against spreadsheet formula injection by escaping dangerous leading characters.

## Architecture

```text
React 19 + TypeScript
        │
        ├── TanStack Router       Route protection and navigation
        ├── TanStack Query        Cached server state and mutations
        ├── React Hook Form + Zod Validated operational workflows
        ├── Recharts              Dashboard and profitability visualizations
        │
        ▼
Supabase
  ├── Auth + role profiles
  ├── PostgreSQL schema and migrations
  ├── Row-level security policies
  └── RPCs for FIFO, inventory, sync, and fiscal-year operations
        ▲
        │
n8n + QuickBooks Online
  ├── Initial import: Customers → Products → Invoices
  ├── Verified webhook intake
  ├── Serialized event queue processor
  └── CDC reconciliation and error monitoring
```

## Tech stack

| Area | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite |
| Routing | TanStack Router |
| Server state | TanStack Query |
| Forms and validation | React Hook Form, Zod |
| Visualization | Recharts |
| Icons and styling | Lucide React, custom CSS |
| Backend | Supabase Auth, PostgreSQL, Row-Level Security, RPCs |
| Integrations | QuickBooks Online, n8n webhooks/CDC workflows |
| Deployment | Netlify configuration included |

## Getting started

### Prerequisites

- Node.js 20+ recommended
- A Supabase project
- QuickBooks Online and n8n only if synchronization is required

### Install and run

```bash
npm install
cp .env.example .env
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env`. Apply every file in `supabase/migrations` in timestamp order before the first login.

Never expose a Supabase secret/service-role key through `VITE_*` variables or the browser. The service-role key belongs only in the n8n server-side credential.

Production-style validation is available with:

```bash
npm run build
npm run lint
npm run preview
```

## QuickBooks and n8n integration

The integration playbook is in [`n8n/README.md`](n8n/README.md). It covers credentials, webhook verification, initial imports, event queue processing, CDC reconciliation, retries, audit queries, and production checks.

The synchronization model is:

1. Import customers, products, and invoices in dependency order.
2. Receive QuickBooks create/update/delete notifications through a signature-verified webhook.
3. A serialized queue processor fetches the latest entity and applies the matching Supabase RPC.
4. CDC runs periodically to recover from missed or delayed webhooks.
5. Inventory receipts remain application-owned so FIFO costing is predictable and auditable.

## Roles and access model

| Role | Primary access |
| --- | --- |
| Administrator | Dashboard, sales, customers, inventory, profitability, quote calculator, settings, and financial detail |
| Sales | Customers, orders, products, calendar, and sales-facing inventory information |
| Warehouse | Inventory receiving and stock operations, plus calendar |

Supabase Auth identifies the user, the `profiles` table assigns the role, and the app uses role-aware queries and route guards to shape the experience. Database policies and RPC boundaries provide the server-side enforcement layer.

## Data and accounting decisions

The most important domain rule is that inventory is not inferred from QuickBooks quantity fields. The application maintains dated purchase lots, then allocates invoice line items oldest-first. This supports reproducible cost-of-goods calculations, historical purchase-price visibility, safe edits and deletes with allocation rebuilds, and profitability reporting that can explain where costs came from.

QuickBooks `QtyOnHand`, Purchase, and Bill records are intentionally not used as the application inventory ledger. See the integration documentation for the full source-of-truth policy.

## Project structure

```text
src/                 React application, pages, hooks, types, and utilities
n8n/code/             Webhook and entity normalizers
n8n/README.md         Integration and production runbook
supabase/migrations/  Ordered PostgreSQL schema and RPC migrations
public/               Static assets and Netlify redirects
```

## Deployment notes

The repository includes `netlify.toml` and `public/_redirects` for SPA hosting. Configure the two `VITE_*` variables in the deployment environment, apply Supabase migrations before the first login, and keep n8n credentials separate from frontend deployment secrets.

## License and project status

This repository is an application project for the Distribution Operations Demo operations workflow. Add the organization’s preferred license and contribution policy before publishing it as an open-source package.
