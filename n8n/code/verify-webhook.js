// Code node: Run Once for All Items.
// Supports both QuickBooks nested webhooks and newer CloudEvents webhooks.

const payload = $("Webhook").first().json.body;
const output = [];

// Current CloudEvents array format.
if (Array.isArray(payload)) {
  for (const event of payload) {
    const parts = String(event.type || "")
      .toLowerCase()
      .split(".");

    if (!event.id || !event.intuitentityid) {
      throw new Error(`Invalid CloudEvent payload: ${JSON.stringify(event)}`);
    }

    output.push({
      json: {
        event_id: String(event.id),
        realm_id: String(event.intuitaccountid),
        entity_type: parts[1],
        quickbooks_id: String(event.intuitentityid),
        operation: parts[2],
        event_time: event.time,
        status: "pending",
        payload: event,
      },
    });
  }

  return output;
}

// Nested QuickBooks data-change format.
const notifications = payload?.eventNotifications;

if (!Array.isArray(notifications)) {
  throw new Error(
    `Unsupported Intuit webhook payload: ${JSON.stringify(payload)}`,
  );
}

for (const notification of notifications) {
  const realmId = String(notification.realmId || "");
  const entities = notification.dataChangeEvent?.entities;

  if (!realmId) {
    throw new Error(
      `Webhook notification is missing realmId: ${JSON.stringify(notification)}`,
    );
  }

  if (!Array.isArray(entities)) {
    continue;
  }

  for (const entity of entities) {
    const entityType = String(entity.name || "").toLowerCase();
    const operation = String(entity.operation || "").toLowerCase();
    const quickbooksId = String(entity.id || "");
    const eventTime = entity.lastUpdated || new Date().toISOString();

    if (!entityType || !quickbooksId || !operation) {
      throw new Error(
        `Invalid QuickBooks entity notification: ${JSON.stringify(entity)}`,
      );
    }

    // Nested notifications do not provide a unique event ID.
    // This deterministic value also deduplicates repeated delivery.
    const eventId = [
      "webhook",
      realmId,
      entityType,
      quickbooksId,
      operation,
      eventTime,
    ].join(":");

    output.push({
      json: {
        event_id: eventId,
        realm_id: realmId,
        entity_type: entityType,
        quickbooks_id: quickbooksId,
        operation,
        event_time: eventTime,
        status: "pending",
        payload: {
          realmId,
          entity,
        },
      },
    });
  }
}

return output;
