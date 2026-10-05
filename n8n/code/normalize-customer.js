// Code node: Run Once for Each Item.
const c = $json.Customer ?? $json;
const name =
  c.DisplayName ||
  c.FullyQualifiedName ||
  c.CompanyName ||
  [c.GivenName, c.FamilyName].filter(Boolean).join(" ") ||
  `QuickBooks Customer ${c.Id}`;
return {
  json: {
    id: `qbo:customer:${c.Id}`,
    name,
    email: c.PrimaryEmailAddr?.Address || `qbo-customer-${c.Id}@invalid.local`,
    phone: c.PrimaryPhone?.FreeFormNumber || "",
    location: [c.BillAddr?.City, c.BillAddr?.CountrySubDivisionCode]
      .filter(Boolean)
      .join(", "),
    since: (c.MetaData?.CreateTime || new Date().toISOString()).slice(0, 10),
    active: c.Active !== false,
    deleted_at: c.Active === false ? new Date().toISOString() : null,
    qbo_updated_at: c.MetaData?.LastUpdatedTime || null,
    qbo_sync_token: String(c.SyncToken || ""),
  },
};
