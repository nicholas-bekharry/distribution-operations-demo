// Code node: Run Once for Each Item.
const p = $json.Item ?? $json;
return {
  json: {
    id: `qbo:item:${p.Id}`,
    name: p.Name || p.FullyQualifiedName || `QuickBooks Item ${p.Id}`,
    description: String(p.Description || p.PurchaseDesc || "").trim(),
    sku: String(p.Sku || `QBO-${p.Id}`).trim(),
    category: p.Type || "Uncategorized",
    quantity_on_hand: Number(p.QtyOnHand || 0),
    reorder_point: Math.max(0, Math.round(Number(p.ReorderPoint || 0))),
    average_price: Number(p.UnitPrice || 0),
    active: p.Active !== false,
    deleted_at: p.Active === false ? new Date().toISOString() : null,
    qbo_updated_at: p.MetaData?.LastUpdatedTime || null,
    qbo_sync_token: String(p.SyncToken || ""),
  },
};
