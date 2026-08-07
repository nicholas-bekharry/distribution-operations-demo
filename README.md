# Enterprise Management

React/Vite dashboard backed exclusively by Supabase Postgres.

## Connect a Supabase project

1. Create a Supabase project.
2. Apply the SQL files in `supabase/migrations` in timestamp order.
3. Copy `.env.example` to `.env` and fill in the values from **Project Settings → API**:

   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```

4. Restart the development server:

   ```bash
   npm install
   npm run dev
   ```

5. Create each user in **Authentication → Users**. New users receive the `warehouse` role by default. Bootstrap the first administrator in the SQL editor, using their email address:

   ```sql
   update public.profiles
   set role = 'admin', updated_at = now()
   where id = (select id from auth.users where email = 'admin@example.invalid');
   ```

The app now requires a Supabase Auth session. Roles are read from `public.profiles`, and RLS enforces the same access rules in Postgres. Administrators may assign `admin`, `sales`, or `warehouse` using the Supabase Table Editor or an audited server-side workflow. The checked-in `supabase/config.toml` also supports a local Supabase CLI workflow (`supabase start`, then `supabase db reset`).

## Intuit production legal URLs

The EULA and Privacy Policy are public and do not require an application login. After deploying the app on its permanent HTTPS domain, enter these URLs in **Intuit Developer → Production → App Details**:

```text
EULA:           https://YOUR_APP_DOMAIN/eula
Privacy Policy: https://YOUR_APP_DOMAIN/privacy
```

Before submission, verify both URLs in a private browser window and confirm that `admin@example.invalid` is a monitored support/privacy mailbox. Netlify SPA rewrites are included in `netlify.toml` and `public/_redirects`, so direct visits to these paths load the application. The documents are operational templates and should be reviewed by qualified counsel for the company’s actual practices, service providers, retention schedule, address, and supported jurisdictions before production use.

## Sync QuickBooks Online through n8n

The recommended data path is **QuickBooks Online → n8n → Supabase → this app**. QuickBooks remains the accounting system of record; the browser app should never receive QuickBooks credentials or a Supabase service-role key.

In this installation, inventory purchases/FIFO lots may be entered manually when QuickBooks lacks reliable purchase-lot details. Invoices can sync first; adding or editing a dated lot later automatically rebuilds FIFO for eligible invoices. Use a documented opening-balance cutover date so older invoices do not consume current opening inventory.

For the production-ready queue, webhook, CDC, deletion, and FIFO workflow, follow the complete [`n8n/README.md`](n8n/README.md). Ready-to-paste Code node scripts are in [`n8n/code`](n8n/code).

### 1. Create the credentials

1. In the [Intuit Developer dashboard](https://developer.intuit.com/), create an app with the **Accounting** scope. Start with an Intuit sandbox company.
2. In n8n, create a **QuickBooks Online OAuth2** credential. Copy the OAuth Redirect URL shown by n8n into the Intuit app's **Keys & OAuth → Redirect URIs**, then enter the Intuit Client ID and Client Secret in n8n. Choose Sandbox while testing and Production only after the Intuit app is ready for production. See the [n8n QuickBooks credential guide](https://docs.n8n.io/integrations/builtin/credentials/quickbooks/).
3. Create a Supabase credential in n8n using the project URL and the project's **secret/service-role key**. This key is appropriate in the server-side n8n credential store and bypasses RLS; never put it in this Vite app or commit it. The app itself must continue using only `VITE_SUPABASE_PUBLISHABLE_KEY`.

### 2. Build the initial-import workflow

Create one workflow with a **Manual Trigger** for the first import and a **Schedule Trigger** for ongoing reconciliation. Run the branches in this order because invoices reference customers and products:

1. **Customers:** `QuickBooks Online — Customer — Get Many` → `Edit Fields (Set)` → Supabase upsert into `customers`.
2. **Products:** `QuickBooks Online — Item — Get Many` → `Filter` to inventory/product items → `Edit Fields (Set)` → Supabase upsert into `products`.
3. **Inventory purchases:** `QuickBooks Online — Purchase — Get Many` → `Split Out` purchase lines → map product lines → Supabase upsert into `inventory_lots`.
4. **Invoices:** `QuickBooks Online — Invoice — Get Many` → upsert the invoice into `orders` → `Split Out` its `Line` array → upsert product lines into `order_items`.
5. **FIFO allocation:** after invoice lines are stored, allocate each sold quantity against the oldest `inventory_lots` with a positive `remaining_quantity`, then create `fifo_consumptions` rows and reduce the lots' remaining quantities.

Turn on **Return All** where the QuickBooks node offers it, or paginate until no records remain. Use batches of roughly 100–250 records so one large company does not make the workflow time out. The built-in QuickBooks node supports Customers, Items, Invoices, Purchases, and other common entities; use an **HTTP Request** node with the existing QuickBooks credential if an operation or query option is unavailable in the node.

### 3. Use stable IDs and these field mappings

Prefix every QuickBooks ID with the company/realm ID. This avoids collisions if the n8n instance later connects another QuickBooks company. In the expressions below, `REALM_ID` means the connected QuickBooks company ID.

| QuickBooks source  | Supabase destination | Suggested mapping                                                                                                                                                                                                                           |
| ------------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer           | `customers`          | `id = qbo:REALM_ID:customer:Id`, `name = DisplayName`, `email = PrimaryEmailAddr.Address`, `phone = PrimaryPhone.FreeFormNumber`, `location = BillAddr.City + ', ' + BillAddr.CountrySubDivisionCode`, `since = MetaData.CreateTime` date   |
| Item               | `products`           | `id = qbo:REALM_ID:item:Id`, `name = Name`, `sku = Sku` (fall back to `QBO-Id`), `category = Type`, `reorder_point = ReorderPoint`, `average_price = UnitPrice`                                                                             |
| Purchase line      | `inventory_lots`     | `id = qbo:REALM_ID:purchase:PurchaseId:LineId`, `product_id` from `ItemRef.value`, `purchased_at = TxnDate`, both quantities initially equal the purchased quantity, `unit_cost = UnitPrice` or `Amount / Qty`, `supplier = EntityRef.name` |
| Invoice            | `orders`             | `id = qbo:REALM_ID:invoice:Id`, `number = DocNumber`, `customer_id` from `CustomerRef.value`, `ordered_at = TxnDate`, status from the rule below                                                                                            |
| Invoice sales line | `order_items`        | `id = qbo:REALM_ID:invoice:InvoiceId:line:LineId`, `order_id` from the invoice ID, `product_id` from `SalesItemLineDetail.ItemRef.value`, `quantity = Qty`, `unit_price = UnitPrice`                                                        |

Normalize missing QuickBooks values before writing: the schema requires customer email, product SKU, and product category. Use deterministic placeholders such as `qbo-customer-{{ $json.Id }}@invalid.local`, `QBO-{{ $json.Id }}`, and `Uncategorized` rather than random values, so later runs update the same row.

Set order status with an n8n expression or Code node:

```js
const today = new Date().toISOString().slice(0, 10);
return Number($json.Balance) === 0
  ? "Paid"
  : $json.DueDate && $json.DueDate < today
    ? "Overdue"
    : "Pending";
```

### 4. Make every write an upsert

Do not use plain inserts for scheduled syncs. Re-running the workflow must update existing records without duplicating them.

- If your n8n Supabase node exposes **upsert**, select the table and use `id` as the conflict column.
- Otherwise, use **Get Row(s) → If → Create/Update Row**, matching on `id`.
- For a faster bulk workflow, use an HTTP Request node against `https://PROJECT_REF.supabase.co/rest/v1/TABLE?on_conflict=id` with `POST`, headers `apikey`, `Authorization: Bearer SERVICE_ROLE_KEY`, `Content-Type: application/json`, and `Prefer: resolution=merge-duplicates,return=minimal`.

Process parent tables before child tables. For a changed invoice, delete its old `fifo_consumptions` and `order_items` inside a database transaction or Supabase RPC, then rebuild them; otherwise removed QuickBooks lines can remain in Supabase. Do not expose that destructive RPC to the browser's `anon` role.

### 5. Handle FIFO carefully

The dashboard calculates gross profit from `fifo_consumptions`, not from QuickBooks invoice cost fields. For each invoice line, n8n must:

1. Select matching inventory lots ordered by `purchased_at ASC` where `remaining_quantity > 0`.
2. Consume `min(quantity still needed, lot.remaining_quantity)` from each lot.
3. Insert one `fifo_consumptions` row per consumed lot using that lot's `unit_cost`.
4. Decrease `inventory_lots.remaining_quantity` by the consumed amount.

This should be implemented as a single Postgres function called through Supabase RPC so concurrent workflow runs cannot consume the same stock twice. Until that function exists, run invoice/FIFO processing with n8n workflow concurrency set to one. If QuickBooks does not contain purchase-line quantities and costs for your inventory, import opening inventory lots separately before syncing invoices; otherwise profitability will be incomplete.

### 6. Add incremental sync and monitoring

Use two workflows after the first import:

- **Scheduled reconciliation:** every 15 minutes, request records changed since the last successful run; keep a small overlap window and rely on upserts. Store the last successful timestamp only after every branch succeeds. Run a wider daily reconciliation to catch missed changes.
- **Optional near-real-time webhook:** expose an n8n Webhook URL in the Intuit app and subscribe to Customer, Item, Purchase, and Invoice changes. A QuickBooks webhook is only a change notification, so enqueue the entity ID, acknowledge quickly with HTTP 200, then fetch the full entity in a separate workflow before upserting it. Verify the webhook signature using the Intuit verifier token.

Add an **Error Trigger** workflow that sends a Slack/email alert containing the entity type, QuickBooks ID, execution URL, and error message. Keep failed executions, enable retries with backoff for rate limits, and never advance the sync timestamp on partial failure. Intuit recommends periodic Change Data Capture reconciliation even when webhooks are enabled because events can be missed; webhook endpoints should acknowledge within three seconds and process asynchronously. See [Intuit's webhook guidance](https://developer.intuit.com/app/developer/qbo/docs/develop/webhooks) and [webhook best practices](https://developer.intuit.com/app/developer/qbo/docs/develop/webhooks/best-practices).

### 7. Verify the complete path

1. Import one customer, one inventory item, one purchase, and one invoice from the Intuit sandbox.
2. Confirm their related rows in Supabase Table Editor.
3. Check that every foreign key uses the same prefixed ID format.
4. Confirm inventory lot remaining quantities equal original quantities minus FIFO consumption.
5. Start the app with its publishable-key `.env`, refresh it, and verify the customer, order, inventory, and profitability screens.
6. Run the same n8n workflow again and confirm row counts do not increase.

## Role access

| Capability | Admin | Sales | Warehouse |
| --- | --- | --- | --- |
| Customers and customer notes | Yes | Yes | No |
| Orders and order items | Yes | Yes | No |
| Products and inventory | Yes | Yes | Yes |
| Add inventory purchases | Yes | No | Yes |
| FIFO costs and profitability | Yes | No | No |
| Manage user profiles and roles | Yes | No | No |

## Commands

```bash
npm run dev
npm run build
npm run lint
```
