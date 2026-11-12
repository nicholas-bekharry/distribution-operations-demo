import type { Order, OrderItem } from "../types";

export const REVENUE_REPORTING_START = "2026-08-17";

export const roundMoney = (value: number) => {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Math.sign(value) * Number.EPSILON) * 100) / 100;
};
export const addMoney = (...values: number[]) =>
  values.reduce(
    (cents, value) => cents + Math.round(roundMoney(value) * 100),
    0,
  ) / 100;
export const multiplyMoney = (value: number, quantity: number) =>
  roundMoney(value * quantity);
export const money = (n: number, decimals = 2) =>
  new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(roundMoney(n));
export const date = (d: string, long = false) => {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  const value = dateOnly
    ? new Date(
        Number(dateOnly[1]),
        Number(dateOnly[2]) - 1,
        Number(dateOnly[3]),
      )
    : new Date(d);
  return new Intl.DateTimeFormat(
    "en-CA",
    long
      ? {
          timeZone: "America/Toronto",
          year: "numeric",
          month: "long",
          day: "numeric",
        }
      : {
          timeZone: "America/Toronto",
          month: "short",
          day: "numeric",
          year: "numeric",
        },
  ).format(value);
};
export const torontoDate = (value = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
};
export const isTodayOrLater = (value: string, today = torontoDate()) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value >= today;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime()) && torontoDate(parsed) >= today;
};
export const cn = (...classes: (string | false | null | undefined)[]) =>
  classes.filter(Boolean).join(" ");
export const itemTotals = (item: OrderItem) => {
  const quantity = item.quantity;
  const revenue = multiplyMoney(item.unitPrice, quantity);
  const cost = addMoney(
    ...item.fifo.map((lot) => multiplyMoney(lot.unitCost, lot.quantity)),
    ...(item.dropship
      ? [multiplyMoney(item.dropship.unitCost, item.dropship.quantity)]
      : []),
  );
  return { quantity, revenue, cost, profit: roundMoney(revenue - cost) };
};
export const orderTotals = (order: Order) => {
  const items = order.items.map(itemTotals);
  const revenue = addMoney(...items.map((item) => item.revenue));
  const productCost = addMoney(...items.map((item) => item.cost));
  const cost = addMoney(productCost, order.freightCost ?? 0);
  const grossProfit = roundMoney(revenue - productCost);
  const profit = roundMoney(revenue - cost);
  return {
    revenue,
    cost,
    grossProfit,
    grossMargin: revenue ? (grossProfit / revenue) * 100 : 0,
    profit,
    margin: revenue ? (profit / revenue) * 100 : 0,
  };
};
