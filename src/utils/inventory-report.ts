import type { InventoryLot, Product } from "../types";
import { addMoney, multiplyMoney, torontoDate } from "./format";

export type InventoryReportKind =
  "stock" | "reorder" | "aging" | "purchases" | "suppliers";
export const inventoryReportNames: Record<InventoryReportKind, string> = {
  stock: "Stock and valuation",
  reorder: "Reorder planning",
  aging: "Inventory aging",
  purchases: "Purchase history",
  suppliers: "Supplier summary",
};
export type InventoryReport = {
  title: string;
  headers: string[];
  rows: (string | number)[][];
  note: string;
};
const amount = (value: number) => value.toFixed(2);
const dayKey = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : torontoDate(new Date(value));
export const inventoryAge = (purchasedAt: string, today: string) =>
  Math.max(
    0,
    Math.floor(
      (Date.parse(`${today}T00:00:00Z`) -
        Date.parse(`${dayKey(purchasedAt)}T00:00:00Z`)) /
        86400000,
    ),
  );

export function buildInventoryReport(
  kind: InventoryReportKind,
  products: Product[],
  inventory: InventoryLot[],
  financials: boolean,
  from = "",
  to = "",
  today = torontoDate(),
): InventoryReport {
  const productMap = new Map(products.map((p) => [p.id, p]));
  const lots = inventory.filter(
    (lot) =>
      lot.active &&
      !lot.deletedAt &&
      !lot.qboPurchaseId &&
      productMap.has(lot.productId),
  );
  const receipts = lots.filter(
    (lot) =>
      (!from || dayKey(lot.purchasedAt) >= from) &&
      (!to || dayKey(lot.purchasedAt) <= to),
  );
  const title = inventoryReportNames[kind];
  if (kind === "stock" || kind === "reorder") {
    const selected =
      kind === "reorder"
        ? products.filter((p) => p.stock < p.reorderPoint || p.stock <= 0)
        : products;
    return {
      title,
      headers: [
        "Product",
        "SKU",
        "Category",
        "Units on hand",
        "Reorder point",
        "Stock status",
        "Units to reorder",
        ...(financials
          ? [
              "Average remaining unit cost (CAD)",
              "Stock value (CAD)",
              "Estimated reorder cost (CAD)",
            ]
          : []),
      ],
      rows: selected.map((p) => {
        const shortage = Math.max(0, p.reorderPoint - p.stock);
        return [
          p.name,
          p.sku,
          p.category,
          p.stock,
          p.reorderPoint,
          p.stock <= 0
            ? "Out of stock"
            : p.stock < p.reorderPoint
              ? "Low stock"
              : "Healthy",
          shortage,
          ...(financials
            ? [
                amount(p.fifoCost),
                amount(multiplyMoney(p.stock, p.fifoCost)),
                amount(multiplyMoney(shortage, p.fifoCost)),
              ]
            : []),
        ];
      }),
      note: "Current stock snapshot. Reorder quantities bring stock up to the configured reorder point. Costs use the weighted average of remaining FIFO lots; estimates for products without stock are unavailable (shown as 0.00). Supplier and lot filters select products; stock totals include all remaining lots for those products.",
    };
  }
  if (kind === "aging")
    return {
      title,
      headers: [
        "Product",
        "SKU",
        "Lot ID",
        "Supplier",
        "Purchase date",
        "Age (days)",
        "Age band",
        "Remaining units",
        ...(financials ? ["Unit cost (CAD)", "Remaining value (CAD)"] : []),
      ],
      rows: lots
        .filter((lot) => lot.remainingQuantity > 0)
        .sort((a, b) => a.purchasedAt.localeCompare(b.purchasedAt))
        .map((lot) => {
          const p = productMap.get(lot.productId)!;
          const age = inventoryAge(lot.purchasedAt, today);
          return [
            p.name,
            p.sku,
            lot.id,
            lot.supplier,
            dayKey(lot.purchasedAt),
            age,
            age <= 30
              ? "0–30 days"
              : age <= 60
                ? "31–60 days"
                : age <= 90
                  ? "61–90 days"
                  : "91+ days",
            lot.remainingQuantity,
            ...(financials
              ? [
                  amount(lot.unitCost),
                  amount(multiplyMoney(lot.unitCost, lot.remainingQuantity)),
                ]
              : []),
          ];
        }),
      note: "Remaining units in matching purchase lots, oldest first. Age is measured in calendar days as of the report date; this is purchase age, not an expiry assessment.",
    };
  if (kind === "purchases")
    return {
      title,
      headers: [
        "Product",
        "SKU",
        "Lot ID",
        "Supplier",
        "Purchase date",
        "Purchased units",
        "Allocated units",
        "Remaining units",
        ...(financials
          ? ["Unit cost (CAD)", "Purchase value (CAD)", "Remaining value (CAD)"]
          : []),
      ],
      rows: receipts
        .slice()
        .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt))
        .map((lot) => {
          const p = productMap.get(lot.productId)!;
          return [
            p.name,
            p.sku,
            lot.id,
            lot.supplier,
            dayKey(lot.purchasedAt),
            lot.originalQuantity,
            lot.originalQuantity - lot.remainingQuantity,
            lot.remainingQuantity,
            ...(financials
              ? [
                  amount(lot.unitCost),
                  amount(multiplyMoney(lot.unitCost, lot.originalQuantity)),
                  amount(multiplyMoney(lot.unitCost, lot.remainingQuantity)),
                ]
              : []),
          ];
        }),
      note: "Receipts within the selected purchase dates. Allocated and remaining quantities reflect current balances, rather than balances at the end of that period. Inactive, deleted and QuickBooks purchase lots are excluded.",
    };
  const suppliers = new Map<string, InventoryLot[]>();
  receipts.forEach((lot) => {
    const key = lot.supplier || "Unspecified";
    suppliers.set(key, [...(suppliers.get(key) || []), lot]);
  });
  return {
    title,
    headers: [
      "Supplier",
      "Purchase lots",
      "Distinct products",
      "Purchased units",
      "Remaining units",
      ...(financials ? ["Purchase value (CAD)", "Remaining value (CAD)"] : []),
    ],
    rows: [...suppliers]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([supplier, group]) => [
        supplier,
        group.length,
        new Set(group.map((lot) => lot.productId)).size,
        group.reduce((sum, lot) => sum + lot.originalQuantity, 0),
        group.reduce((sum, lot) => sum + lot.remainingQuantity, 0),
        ...(financials
          ? [
              amount(
                addMoney(
                  ...group.map((lot) =>
                    multiplyMoney(lot.unitCost, lot.originalQuantity),
                  ),
                ),
              ),
              amount(
                addMoney(
                  ...group.map((lot) =>
                    multiplyMoney(lot.unitCost, lot.remainingQuantity),
                  ),
                ),
              ),
            ]
          : []),
      ]),
    note: "Supplier totals for receipts within the selected purchase dates. Remaining quantities and values are current balances of those receipts.",
  };
}

const escapeHtml = (value: string | number) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function buildInventoryReportHtml(
  report: InventoryReport,
  scope: string,
  today = torontoDate(),
) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(report.title)}</title><style>
  body{font:14px Arial,sans-serif;color:#172036;margin:32px}h1{color:#263d63}p{line-height:1.5}table{width:100%;border-collapse:collapse;font-size:11px}th,td{text-align:left;padding:9px;border-bottom:1px solid #ddd}th{background:#e9eef5}tr:nth-child(even){background:#f8fafc}button{padding:10px 16px;cursor:pointer}thead{display:table-header-group}@page{size:A4 landscape;margin:12mm}@media print{button{display:none}body{margin:0}tr{break-inside:avoid}}
  </style></head><body><button onclick="window.print()">Print / Save as PDF</button><h1>${escapeHtml(report.title)}</h1><p>Prepared ${escapeHtml(today)} · ${report.rows.length} rows · Amounts in CAD</p><p>${escapeHtml(scope)}</p><p>${escapeHtml(report.note)}</p><table><thead><tr>${report.headers.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${report.rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></body></html>`;
}
export function downloadInventoryHtml(
  report: InventoryReport,
  scope: string,
  filename: string,
) {
  const url = URL.createObjectURL(
    new Blob([buildInventoryReportHtml(report, scope)], {
      type: "text/html;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
