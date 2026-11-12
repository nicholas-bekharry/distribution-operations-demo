import type { Customer, Order } from "../types";
import { addMoney, torontoDate } from "./format";

export type FreightCoverage = "all" | "recorded" | "missing";
export const freightCoverageLabels: Record<FreightCoverage, string> = {
  all: "All matching orders",
  recorded: "Recorded freight only",
  missing: "Missing freight only",
};
export const freightReportNote =
  "CAD · Grouped and filtered by order date (America/Toronto), not carrier invoice or payment date. Recorded freight is the saved order amount; its tax treatment is not tracked. Order payment status does not indicate carrier payment. Missing amounts are excluded from totals; recorded zero amounts are included. Carrier, invoice reference, taxes, and payment reconciliation require supporting documents.";
export const freightOrderDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : torontoDate(new Date(value));

export function buildFreightReport(
  orders: Order[],
  customers: Customer[],
  coverage: FreightCoverage = "all",
) {
  const names = new Map(
    customers.map((customer) => [customer.id, customer.name]),
  );
  const selected = orders
    .filter(
      (order) =>
        coverage === "all" ||
        (coverage === "recorded"
          ? order.freightCost !== null
          : order.freightCost === null),
    )
    .toSorted(
      (a, b) =>
        freightOrderDate(a.date).localeCompare(freightOrderDate(b.date)) ||
        a.number.localeCompare(b.number) ||
        a.id.localeCompare(b.id),
    );
  const summarize = (group: Order[]) => ({
    orders: group.length,
    recorded: group.filter((order) => order.freightCost !== null).length,
    missing: group.filter((order) => order.freightCost === null).length,
    total: group.reduce(
      (sum, order) => addMoney(sum, order.freightCost ?? 0),
      0,
    ),
  });
  const groupBy = (key: (order: Order) => string) => {
    const groups = new Map<string, Order[]>();
    for (const order of selected) {
      const id = key(order);
      const group = groups.get(id);
      if (group) group.push(order);
      else groups.set(id, [order]);
    }
    return [...groups].map(([id, group]) => ({ id, ...summarize(group) }));
  };
  const monthly = groupBy((order) => freightOrderDate(order.date).slice(0, 7));
  const byCustomer = groupBy((order) => order.customerId)
    .map((group) => ({
      ...group,
      name: names.get(group.id) || "Unknown customer",
    }))
    .toSorted(
      (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    );
  const headers = [
    "Order",
    "Order ID",
    "Customer",
    "Customer ID",
    "Order date",
    "Order month",
    "Order payment status",
    "Freight status",
    "Freight cost (CAD)",
    "Currency",
  ];
  const rows = selected.map((order) => [
    order.number,
    order.id,
    names.get(order.customerId) || "Unknown customer",
    order.customerId,
    freightOrderDate(order.date),
    freightOrderDate(order.date).slice(0, 7),
    order.status,
    order.freightCost === null ? "Missing" : "Recorded",
    order.freightCost === null ? "" : order.freightCost.toFixed(2),
    "CAD",
  ]);
  return {
    selected,
    headers,
    rows,
    monthly,
    byCustomer,
    ...summarize(selected),
  };
}
