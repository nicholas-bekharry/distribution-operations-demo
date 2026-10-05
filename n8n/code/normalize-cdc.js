// Code node: Run Once for All Items. Converts a CDC response into queue records.
const input = $input.first().json;
const body = input.body ?? input;
const root = typeof body === "string" ? JSON.parse(body) : body;
const responses = root.CDCResponse?.[0]?.QueryResponse || [];
const realmId = String(
  root.realm_id || input.realm_id || "SET_REALM_ID_IN_PREVIOUS_NODE",
);
// Inventory is application-owned. Never enqueue QuickBooks Purchase or Bill
// changes, even if those entities are accidentally added to the CDC request.
const syncedEntities = new Set(["customer", "item", "invoice"]);
const events = [];
for (const response of responses)
  for (const [entity, values] of Object.entries(response)) {
    if (!Array.isArray(values) || !syncedEntities.has(entity.toLowerCase()))
      continue;
    for (const value of values) {
      const time =
        value.MetaData?.LastUpdatedTime ||
        root.time ||
        new Date().toISOString();
      events.push({
        event_id: `cdc:${entity.toLowerCase()}:${value.Id}:${time}`,
        realm_id: realmId,
        entity_type: entity.toLowerCase(),
        quickbooks_id: String(value.Id),
        operation: value.status === "Deleted" ? "deleted" : "updated",
        event_time: time,
        status: "pending",
        payload: value,
      });
    }
  }
// Always emit one item so the following IF node can take either branch.
return [
  { json: { event_count: events.length, events, cursor_time: root.time } },
];
