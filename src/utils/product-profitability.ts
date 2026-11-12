import type { Order, OrderItem, Product } from "../types";
import { addMoney, itemTotals, roundMoney, torontoDate } from "./format";

export type ProfitabilityPeriod = "reporting" | "90" | "ytd" | "all" | "custom";
export type DateWindow = { from: string; to: string };
export const orderDay = (value: string) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "" : torontoDate(parsed);
};
export const shiftDay = (day: string, offset: number) => {
  const value = new Date(`${day}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
};
export function profitabilityWindow(
  period: ProfitabilityPeriod,
  today: string,
  reportingStart: string,
  custom: DateWindow,
): DateWindow {
  return {
    from:
      period === "reporting"
        ? reportingStart
        : period === "90"
          ? shiftDay(today, -89)
          : period === "ytd"
            ? `${today.slice(0, 4)}-01-01`
            : period === "custom"
              ? custom.from
              : "",
    to: period === "custom" ? custom.to : today,
  };
}
export function previousWindow(window: DateWindow): DateWindow | null {
  if (!window.from || !window.to || window.from > window.to) return null;
  const days =
    Math.round((Date.parse(window.to) - Date.parse(window.from)) / 86400000) +
    1;
  return { from: shiftDay(window.from, -days), to: shiftDay(window.from, -1) };
}
export const pendingQuantity = (item: OrderItem) => {
  const allocated =
    item.fifo.reduce((sum, lot) => sum + lot.quantity, 0) +
    (item.dropship?.quantity ?? 0);
  return Math.max(0, Math.round((item.quantity - allocated) * 1e8) / 1e8);
};
export type ProductTransaction = {
  order: Order;
  item: OrderItem;
  pending: number;
  revenue: number;
  cost: number;
  profit: number;
};
export type ProductPerformance = {
  product: Product;
  units: number;
  revenue: number;
  cost: number;
  profit: number;
  margin: number | null;
  pending: number;
  transactions: ProductTransaction[];
};
export function buildProductPerformance(
  products: Product[],
  orders: Order[],
  window: DateWindow,
): ProductPerformance[] {
  const rows = new Map<string, ProductPerformance>();
  const makeRow = (product: Product): ProductPerformance => ({
    product,
    units: 0,
    revenue: 0,
    cost: 0,
    profit: 0,
    margin: null,
    pending: 0,
    transactions: [],
  });
  products.forEach((product) => rows.set(product.id, makeRow(product)));
  for (const order of orders) {
    const day = orderDay(order.date);
    if (!day || (window.from && day < window.from) || day > window.to) continue;
    for (const item of order.items) {
      let row = rows.get(item.productId);
      if (!row) {
        row = makeRow({
          id: item.productId,
          name: "Archived or unavailable product",
          sku: item.productId,
          description: "Included to retain historical sales",
          category: "",
          stock: 0,
          reorderPoint: 0,
          fifoCost: 0,
        });
        rows.set(item.productId, row);
      }
      const totals = itemTotals(item);
      const pending = pendingQuantity(item);
      row.units += totals.quantity;
      row.revenue = addMoney(row.revenue, totals.revenue);
      row.cost = addMoney(row.cost, totals.cost);
      row.pending += pending;
      row.transactions.push({ order, item, pending, ...totals });
    }
  }
  return [...rows.values()].map((row) => ({
    ...row,
    profit: roundMoney(row.revenue - row.cost),
    margin:
      row.revenue !== 0 ? ((row.revenue - row.cost) / row.revenue) * 100 : null,
  }));
}
export function summarizePerformance(rows: ProductPerformance[]) {
  const revenue = addMoney(...rows.map((row) => row.revenue));
  const cost = addMoney(...rows.map((row) => row.cost));
  return {
    revenue,
    cost,
    profit: roundMoney(revenue - cost),
    margin: revenue !== 0 ? ((revenue - cost) / revenue) * 100 : null,
    pending: rows.reduce((sum, row) => sum + row.pending, 0),
  };
}
export function marginChange(
  current: ProductPerformance,
  previous?: ProductPerformance,
) {
  return previous &&
    current.pending === 0 &&
    previous.pending === 0 &&
    current.margin !== null &&
    previous.margin !== null
    ? current.margin - previous.margin
    : null;
}
export function profitContribution(profit: number, rows: ProductPerformance[]) {
  const positiveProfit = addMoney(
    ...rows.map((row) => Math.max(0, row.profit)),
  );
  const maxMagnitude = Math.max(0, ...rows.map((row) => Math.abs(row.profit)));
  return {
    share:
      profit > 0 && positiveProfit > 0 ? (profit / positiveProfit) * 100 : null,
    width: maxMagnitude > 0 ? (Math.abs(profit) / maxMagnitude) * 100 : 0,
  };
}
