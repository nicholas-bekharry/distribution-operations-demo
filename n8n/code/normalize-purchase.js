// Code node: Run Once for All Items. Produces one price-history/FIFO row per
// item line from either a paid Expense (QuickBooks API entity: Purchase) or an
// unpaid vendor Bill.
return $input.all().flatMap((input) => {
  const wrapper = input.json;
  const transaction =
    wrapper.Purchase ?? wrapper.Expense ?? wrapper.Bill ?? wrapper;
  // n8n may emit a named wrapper or the entity fields directly. APAccountRef is
  // a Bill field and lets the flat form retain a stable qbo:bill:* identity.
  const sourceType =
    wrapper.Bill || transaction.APAccountRef ? "bill" : "purchase";
  const transactionId = String(transaction.Id || "");

  if (!transactionId) throw new Error(`QuickBooks ${sourceType} is missing Id`);

  return (transaction.Line || [])
    .filter((line) => {
      const detail = line.ItemBasedExpenseLineDetail;
      return (
        line.DetailType === "ItemBasedExpenseLineDetail" &&
        detail?.ItemRef?.value &&
        Number(detail.Qty || 0) > 0
      );
    })
    .map((line, index) => {
      const detail = line.ItemBasedExpenseLineDetail;
      const quantity = Math.round(Number(detail.Qty));
      const unitCost = Number(
        detail.UnitPrice ??
          (quantity ? Number(line.Amount || 0) / quantity : 0),
      );

      if (!Number.isFinite(unitCost) || unitCost < 0) {
        throw new Error(
          `QuickBooks ${sourceType} ${transactionId}, line ${line.Id || index + 1} has an invalid unit cost`,
        );
      }

      const sourceId = `qbo:${sourceType}:${transactionId}`;
      return {
        json: {
          id: `${sourceId}:line:${line.Id || index + 1}`,
          qbo_purchase_id: sourceId,
          product_id: `qbo:item:${detail.ItemRef.value}`,
          purchased_at: transaction.TxnDate,
          original_quantity: quantity,
          unit_cost: unitCost,
          supplier:
            transaction.VendorRef?.name ||
            transaction.EntityRef?.name ||
            "QuickBooks supplier",
          qbo_updated_at: transaction.MetaData?.LastUpdatedTime || null,
          qbo_sync_token: String(transaction.SyncToken || ""),
        },
      };
    });
});
