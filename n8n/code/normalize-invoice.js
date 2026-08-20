// Code node: Run Once for Each Item. Output is passed as p_data to sync_quickbooks_invoice.
const invoice = $json.Invoice ?? $json;
const id = String(invoice.Id);
const balance = Number(invoice.Balance || 0);
const torontoDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Toronto",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());
const status =
  balance === 0
    ? "Paid"
    : invoice.DueDate && invoice.DueDate < torontoDate
      ? "Overdue"
      : "Pending";
if (!invoice.CustomerRef?.value)
  throw new Error(`Invoice ${id} has no customer reference`);
const line_items = (invoice.Line || [])
  .filter(
    (line) =>
      line.DetailType === "SalesItemLineDetail" &&
      line.SalesItemLineDetail?.ItemRef?.value &&
      Number(line.SalesItemLineDetail.Qty || 0) > 0,
  )
  .map((line, index) => {
    const d = line.SalesItemLineDetail;
    const quantity = Math.round(Number(d.Qty));
    return {
      id: `qbo:invoice:${id}:line:${line.Id || index + 1}`,
      product_id: `qbo:item:${d.ItemRef.value}`,
      quantity,
      unit_price: Number(
        d.UnitPrice ?? (quantity ? Number(line.Amount || 0) / quantity : 0),
      ),
    };
  });
return {
  json: {
    id: `qbo:invoice:${id}`,
    number: String(invoice.DocNumber || `QBO-INV-${id}`),
    customer_id: `qbo:customer:${invoice.CustomerRef.value}`,
    // TxnDate is a calendar date without a timezone. Store it at noon UTC so
    // Toronto formatting cannot shift it to the preceding calendar day.
    ordered_at: invoice.TxnDate
      ? `${invoice.TxnDate}T12:00:00.000Z`
      : new Date(invoice.MetaData?.CreateTime || Date.now()).toISOString(),
    status,
    line_items,
    qbo_updated_at: invoice.MetaData?.LastUpdatedTime || null,
    qbo_sync_token: String(invoice.SyncToken || ""),
  },
};
