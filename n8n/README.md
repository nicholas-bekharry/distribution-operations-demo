# QuickBooks Online → Supabase synchronization

This kit uses QuickBooks as the source of truth and Supabase as the application read model. It handles creates, updates, inactive list records, deleted invoices, deduplicated webhook deliveries, missed webhook reconciliation, and FIFO reversal/reallocation.

## Prerequisites

1. Apply every file in `supabase/migrations` in timestamp order, including `20260807000000_quickbooks_sync.sql`.
2. In n8n create a **QuickBooks Online OAuth2** credential with the Accounting scope.
3. In n8n create a Supabase/server credential using the project URL and **secret/service-role key**. Never use that key in the browser app.
4. Record the QuickBooks company/realm ID.
5. In the Intuit app create a webhook endpoint and subscribe to Customer, Item, and Invoice create/update/delete events. Subscribe to Purchase only if QuickBooks is actually your purchase-lot source.
6. For self-hosted n8n set `INTUIT_WEBHOOK_VERIFIER_TOKEN` and allow the built-in `crypto` module for the Code node. Restart n8n after changing environment variables.

Reusable REST configuration for Supabase RPC calls:

```text
Method: POST
URL: https://PROJECT_REF.supabase.co/rest/v1/rpc/FUNCTION_NAME
Headers:
  apikey: SUPABASE_SECRET_KEY
  Authorization: Bearer SUPABASE_SECRET_KEY
  Content-Type: application/json
```

## Workflow 0 — initial import

Run once, in this exact order. If QuickBooks does not contain reliable purchase-lot data, use the manual-inventory cutover described below and skip the QuickBooks Purchases branch:

```text
Customers → Products → Manual opening inventory → Invoices from cutover date onward
```

For each entity, use QuickBooks **Get Many**, enable **Return All**, normalize using the matching file in `n8n/code`, and call:

| Entity | Code file | Supabase RPC | JSON body |
| --- | --- | --- | --- |
| Customer | `normalize-customer.js` | `sync_quickbooks_customer` | `{{ { p_data: $json } }}` |
| Item | `normalize-product.js` | `sync_quickbooks_product` | `{{ { p_data: $json } }}` |
| Purchase | `normalize-purchase.js` | `sync_quickbooks_purchase_lot` | `{{ { p_data: $json } }}` |
| Invoice | `normalize-invoice.js` | `sync_quickbooks_invoice` | `{{ { p_data: $json } }}` |

Use **Loop Over Items** with batch size 1 for invoices. Inventory lots must exist before invoices so FIFO stock can be allocated. Re-running the import is safe because invoice RPCs reverse their previous allocation before rebuilding it.

Product descriptions are populated from QuickBooks `Item.Description`, falling back to `Item.PurchaseDesc`. If both are empty, the application displays “No description provided.”

### Manual inventory cutover when QuickBooks has no purchase lots

Choose a cutover timestamp, for example the start of a business day. Immediately before that timestamp, take the actual remaining stock quantity and defensible unit cost for every product. In the application, use **Inventory → Add inventory purchase** to create one opening FIFO lot per product:

```text
Supplier: Opening balance
Product: matching QuickBooks product
Quantity: actual units on hand at cutover
Cost per unit: verified inventory cost
Purchase date: cutover date
```

If you know that current stock consists of multiple cost layers, enter each layer separately from oldest to newest instead of using one blended opening lot.

Invoices may be imported before inventory lots exist. They are saved immediately with any unavailable FIFO quantity left unallocated. When a dated lot is later added or edited, Supabase automatically rebuilds FIFO for that product in chronological order. A lot is only eligible for invoices on or after its purchase date, so an opening lot dated at cutover will not be consumed by older historical invoices. Profitability before cutover remains incomplete unless historical purchase costs are entered.

After cutover, record every new inventory receipt in this application. It is safe if an invoice arrives first: adding the missing lot later automatically backfills its FIFO allocation, provided the lot's purchase date is on or before the invoice date. Manual lots have no `qbo_purchase_id` and remain application-owned; QuickBooks synchronization does not overwrite them.

## Workflow 1 — webhook intake

```text
Webhook POST /quickbooks-events
→ Verify signature
→ Respond to Webhook (200)
→ Normalize webhook
→ Supabase upsert quickbooks_sync_events
```

Webhook settings:

```text
Method: POST
Path: quickbooks-events
Response mode: Using Respond to Webhook node
Raw body: enabled/binary property data
```

Use `verify-webhook.js`, then `normalize-webhook.js`. Respond immediately after verification and before database processing. In the Supabase node target `quickbooks_sync_events`, map all normalized fields, and use `event_id` as the conflict key. If the n8n Supabase node has no upsert operation, POST to:

```text
https://PROJECT_REF.supabase.co/rest/v1/quickbooks_sync_events?on_conflict=event_id
Prefer: resolution=merge-duplicates,return=minimal
```

Body: `{{ [$json] }}`. Intuit expects HTTP 200 within three seconds, so this workflow must remain short.

## Workflow 2 — serialized queue processor

Set this workflow so overlapping executions cannot run concurrently.

```text
Schedule Trigger (every minute)
→ Claim Event RPC
→ If an event was returned
→ Switch entity_type
→ Switch operation
→ Fetch latest QuickBooks entity or run deletion RPC
→ Normalize
→ Sync RPC
→ Finish Event RPC
```

### Claim one event

```text
POST /rest/v1/rpc/claim_quickbooks_sync_event
Body: {}
```

If the response array is empty, stop. Otherwise retain `id` as `event_row_id` for completion.

### Create/update branches

Configure four Switch branches. Each QuickBooks **Get** node uses `{{ $json.quickbooks_id }}` as its entity ID:

| `entity_type` | QuickBooks resource | Normalize | RPC |
| --- | --- | --- | --- |
| `customer` | Customer / Get | `normalize-customer.js` | `sync_quickbooks_customer` |
| `item` | Item / Get | `normalize-product.js` | `sync_quickbooks_product` |
| `purchase` | Purchase / Get | `normalize-purchase.js` | Optional only when QuickBooks contains reliable purchase lines; otherwise do not subscribe/process this entity |
| `invoice` | Invoice / Get | `normalize-invoice.js` | `sync_quickbooks_invoice` |

If a Get call returns QuickBooks error 610/Object Not Found, route it to the corresponding deletion branch rather than retrying forever.

### Delete/inactive branches

```text
invoice deleted:
POST /rpc/delete_quickbooks_invoice
Body: {{ { p_order_id: 'qbo:invoice:' + $json.quickbooks_id } }}

purchase deleted:
POST /rpc/delete_quickbooks_purchase
Body: {{ { p_purchase_id: 'qbo:purchase:' + $json.quickbooks_id } }}
```

Customers and Items are normally made inactive rather than hard-deleted. Fetch the entity and send it through its normal sync RPC; `Active: false` becomes `active: false`. If a deleted notification has no fetchable record, update its row by deterministic ID to `active=false, deleted_at=now()` using the service role.

### Complete the event

```text
POST /rpc/finish_quickbooks_sync_event
Body: {{ { p_id: $('Claim Event').item.json.id, p_error: null } }}
```

On failure call the same RPC with `p_error` set to the error message. Events are claimable up to five attempts. Configure the workflow Error Workflow to a separate handler that records the failure and sends an alert.

## Workflow 3 — CDC reconciliation

Run every 15 minutes and once daily with a larger overlap. This catches missed or delayed webhooks.

```text
Schedule Trigger
→ Read quickbooks_sync_state row `cdc`
→ Set changedSince = last_successful_at minus 5 minutes
→ QuickBooks CDC HTTP request
→ Normalize CDC
→ Upsert queue events by event_id
→ Update cursor only after every queue insert succeeds
```

Request:

```text
GET https://quickbooks.api.intuit.com/v3/company/REALM_ID/cdc
Query:
  entities=Customer,Item,Invoice
  changedSince={{ $json.changedSince }}
Authentication: predefined QuickBooks credential
```

Use the sandbox hostname during development. Add the realm ID to the CDC response with an Edit Fields node, then use `normalize-cdc.js`. Initialize the cursor once:

```sql
insert into public.quickbooks_sync_state(entity_type,last_successful_at)
values ('cdc', now() - interval '1 day')
on conflict(entity_type) do nothing;
```

After all CDC events are queued, update `last_successful_at` to the response's `time` value. Never advance it on partial failure. CDC supports only a 30-day look-back and at most 1,000 returned objects, so do not leave this workflow disabled for long periods.

## Workflow 4 — error alerts and nightly integrity

Create an **Error Trigger** workflow that sends the workflow name, execution URL, entity type, QuickBooks ID, and error to a monitored email/Slack channel.

Nightly, query and alert on:

```sql
select * from public.quickbooks_sync_events where status='failed' order by event_time;
select * from public.quickbooks_sync_audit where action='insufficient_fifo_stock' order by created_at desc;
select * from public.inventory_lots where remaining_quantity<0 or remaining_quantity>original_quantity;
select oi.id from public.order_items oi left join public.products p on p.id=oi.product_id where p.id is null;
```

## Editing rules and source-of-truth decisions

- QuickBooks owns customers, products, and invoices. The next sync overwrites edits to those source fields.
- The application owns internal notes, user roles, and all manually created inventory lots without a `qbo_purchase_id`.
- Customer and Item removal is soft (`active=false`) to preserve historical foreign keys.
- Invoice replacement/deletion reverses old FIFO allocations transactionally.
- A deleted QuickBooks purchase is marked inactive and creates an audit warning. Reprocess affected invoices chronologically before accepting profitability as final.

## Production checklist

- [ ] All migrations applied
- [ ] Initial import completes in dependency order
- [ ] Second initial-import run creates no duplicates
- [ ] Webhook signature rejection tested
- [ ] Create/update/delete tested in an Intuit sandbox
- [ ] Queue processor concurrency limited to one
- [ ] CDC cursor advances only after success
- [ ] Error workflow sends a real alert
- [ ] Secret/service-role key exists only in n8n
- [ ] Production and sandbox credentials/webhooks are configured separately
