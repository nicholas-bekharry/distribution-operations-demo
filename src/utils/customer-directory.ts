import type { Customer, Order } from "../types";
import { addMoney, orderTotals, torontoDate } from "./format";

export type DirectoryFilters = {
  query: string;
  location: string;
  activity: "all" | "none" | "quiet";
  sort: "name" | "latest" | "revenue" | "orders" | "profit";
  from: string;
  to: string;
  view: "table" | "cards";
  page: number;
  pageSize: number;
};
export const defaultDirectoryFilters: DirectoryFilters = {
  query: "",
  location: "",
  activity: "all",
  sort: "name",
  from: "",
  to: "",
  view: "table",
  page: 1,
  pageSize: 25,
};
export function restoreDirectoryFilters(value: unknown): DirectoryFilters {
  const result = { ...defaultDirectoryFilters };
  if (!value || typeof value !== "object") return result;
  const saved = value as Record<string, unknown>;
  for (const key of ["query", "location"] as const) {
    if (typeof saved[key] === "string") result[key] = saved[key];
  }
  for (const key of ["from", "to"] as const) {
    if (
      typeof saved[key] === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(saved[key])
    )
      result[key] = saved[key];
  }
  if (saved.activity === "none" || saved.activity === "quiet")
    result.activity = saved.activity;
  if (
    ["name", "latest", "revenue", "orders", "profit"].includes(
      String(saved.sort),
    )
  )
    result.sort = saved.sort as DirectoryFilters["sort"];
  if (saved.view === "cards") result.view = "cards";
  if (Number.isSafeInteger(saved.page) && Number(saved.page) > 0)
    result.page = Number(saved.page);
  if ([10, 25, 50, 100].includes(Number(saved.pageSize)))
    result.pageSize = Number(saved.pageSize);
  return result;
}

export function buildCustomerDirectory(
  customers: Customer[],
  orders: Order[],
  filters: DirectoryFilters,
  today = torontoDate(),
) {
  const summaries = new Map<
    string,
    {
      count: number;
      lifetimeCount: number;
      latest: string;
      revenue: number;
      profit: number;
    }
  >();
  for (const order of orders) {
    const summary = summaries.get(order.customerId) ?? {
      count: 0,
      lifetimeCount: 0,
      latest: "",
      revenue: 0,
      profit: 0,
    };
    const day = /^\d{4}-\d{2}-\d{2}$/.test(order.date)
      ? order.date
      : torontoDate(new Date(order.date));
    summary.lifetimeCount++;
    if (day > summary.latest) summary.latest = day;
    if (
      (!filters.from || day >= filters.from) &&
      (!filters.to || day <= filters.to)
    ) {
      const totals = orderTotals(order);
      summary.count++;
      summary.revenue = addMoney(summary.revenue, totals.revenue);
      summary.profit = addMoney(summary.profit, totals.profit);
    }
    summaries.set(order.customerId, summary);
  }
  const cutoff = new Date(`${today}T12:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - 90);
  const quietBefore = cutoff.toISOString().slice(0, 10);
  const query = filters.query.trim().toLowerCase();
  const phoneQuery = query.replace(/\D/g, "");
  return customers
    .map((customer) => ({
      ...customer,
      ...(summaries.get(customer.id) ?? {
        count: 0,
        lifetimeCount: 0,
        latest: "",
        revenue: 0,
        profit: 0,
      }),
    }))
    .filter(
      (customer) =>
        (!query ||
          [
            customer.name,
            customer.location,
            customer.email,
            customer.phone,
          ].some((value) => value.toLowerCase().includes(query)) ||
          (phoneQuery.length > 0 &&
            /^[\d\s()+.-]+$/.test(query) &&
            customer.phone.replace(/\D/g, "").includes(phoneQuery))) &&
        (!filters.location || customer.location === filters.location) &&
        (filters.activity !== "none" || customer.lifetimeCount === 0) &&
        (filters.activity !== "quiet" ||
          (customer.latest !== "" && customer.latest < quietBefore)),
    )
    .sort((a, b) => {
      const comparison =
        filters.sort === "latest"
          ? b.latest.localeCompare(a.latest)
          : filters.sort === "revenue"
            ? b.revenue - a.revenue
            : filters.sort === "profit"
              ? b.profit - a.profit
              : filters.sort === "orders"
                ? b.count - a.count
                : 0;
      return (
        comparison || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
      );
    });
}
