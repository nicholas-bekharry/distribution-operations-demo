// Code node: Run Once for All Items. Produces one inventory lot per QuickBooks purchase line.
return $input.all().flatMap((input) => {
const purchase = input.json.Purchase ?? input.json;
const purchaseId=String(purchase.Id);
return (purchase.Line || []).filter((line) => line.DetailType === 'ItemBasedExpenseLineDetail' && line.ItemBasedExpenseLineDetail?.ItemRef?.value && Number(line.ItemBasedExpenseLineDetail.Qty || 0)>0).map((line,index) => {
  const d=line.ItemBasedExpenseLineDetail; const quantity=Math.round(Number(d.Qty));
  return { json: {
    id:`qbo:purchase:${purchaseId}:line:${line.Id || index+1}`,
    qbo_purchase_id:`qbo:purchase:${purchaseId}`, product_id:`qbo:item:${d.ItemRef.value}`,
    purchased_at:purchase.TxnDate, original_quantity:quantity,
    unit_cost:Number(d.UnitPrice ?? (quantity ? Number(line.Amount || 0)/quantity : 0)),
    supplier:purchase.EntityRef?.name || 'QuickBooks supplier',
    qbo_updated_at:purchase.MetaData?.LastUpdatedTime || null, qbo_sync_token:String(purchase.SyncToken || ''),
  }};
});
});
