// Code node: Run Once for Each Item. Output is passed as p_data to sync_quickbooks_invoice.
const invoice = $json.Invoice ?? $json;
const id = String(invoice.Id);
const balance = Number(invoice.Balance || 0);
const today = new Date().toISOString().slice(0, 10);
const status =
  balance === 0
    ? "Paid"
    : invoice.DueDate && invoice.DueDate < today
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
    ordered_at: new Date(
      invoice.TxnDate || invoice.MetaData?.CreateTime || Date.now(),
    ).toISOString(),
    status,
    line_items,
    qbo_updated_at: invoice.MetaData?.LastUpdatedTime || null,
    qbo_sync_token: String(invoice.SyncToken || ""),
  },
};
