// Code node: Run Once for All Items. Input is the parsed Intuit webhook body.
const body = $input.first().json.body ?? $input.first().json;
const events = Array.isArray(body) ? body : [];
const syncedEntities = new Set(["customer", "item", "invoice"]);

return events.flatMap((event) => {
  const parts = String(event.type || "")
    .toLowerCase()
    .split(".");
  if (!syncedEntities.has(parts[1])) return [];
  return [
    {
      json: {
        event_id: event.id,
        realm_id: String(event.intuitaccountid),
        entity_type: parts[1],
        quickbooks_id: String(event.intuitentityid),
        operation: parts[2],
        event_time: event.time,
        status: "pending",
        payload: event,
      },
    },
  ];
});
