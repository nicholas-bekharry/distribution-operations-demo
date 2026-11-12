import type { Customer, Order, Product } from "../types";
import { fuzzySearchScore } from "./fuzzy-search";

export type SearchResult = {
  id: string;
  kind: "customer" | "product" | "order";
  label: string;
  detail: string;
  spoken: string;
};

export function searchRecords(
  query: string,
  customers: Customer[],
  products: Product[],
  orders: Order[],
  salesAccess: boolean,
): SearchResult[] {
  let term = query.trim().replace(/[?.!]+$/, "");
  let scope: SearchResult["kind"] | undefined;
  const stock = term.match(
    /^(?:check\s+stock\s+(?:for|of)|(?:how much|how many)\s+(.+?)\s+(?:do we have|are available))\s*(.*)$/i,
  );
  if (stock) {
    scope = "product";
    term = stock[1] || stock[2];
  } else {
    const command = term.match(
      /^(?:(?:find|search(?: for)?|look up|show(?: me)?)\s+)?(customers?|products?|inventory|orders?|stock(?: for| of)?)\s+(.+)$/i,
    );
    if (command) {
      scope = /^customer/i.test(command[1])
        ? "customer"
        : /^order/i.test(command[1])
          ? "order"
          : "product";
      term = command[2];
      if (scope === "product")
        term = term.replace(
          /^(?:(?:by\s+)?description(?:\s+(?:for|of))?[:\s]+|(?:for|of)\s+)/i,
          "",
        );
    } else {
      term = term.replace(/^(?:find|search for|look up|show me)\s+/i, "");
    }
  }
  const normalized = term.trim().toLowerCase();
  if (!normalized) return [];
  const matches = (...fields: string[]) =>
    fields.some((field) => field.toLowerCase().includes(normalized));
  const results: SearchResult[] = [];
  if (salesAccess && (!scope || scope === "customer")) {
    for (const customer of customers) {
      if (
        matches(
          customer.name,
          customer.location,
          customer.email,
          customer.phone,
        )
      )
        results.push({
          id: customer.id,
          kind: "customer",
          label: customer.name,
          detail: `Customer${customer.location ? ` · ${customer.location}` : ""}`,
          spoken: `${customer.name}${customer.location ? `, ${customer.location}` : ""}.`,
        });
    }
  }
  if (!scope || scope === "product") {
    const productMatches: { result: SearchResult; score: number }[] = [];
    for (const product of products) {
      const score = fuzzySearchScore(term, [
        product.name,
        product.sku,
        product.description,
      ]);
      if (score !== null)
        productMatches.push({
          score,
          result: {
            id: product.id,
            kind: "product",
            label: product.name,
            detail: `Product · ${product.sku} · Stock: ${product.stock.toLocaleString("en-CA")}`,
            spoken: `${product.name}, SKU ${product.sku}, has ${product.stock.toLocaleString("en-CA")} units available.`,
          },
        });
    }
    results.push(
      ...productMatches
        .sort((a, b) => a.score - b.score)
        .map(({ result }) => result),
    );
  }
  if (salesAccess && (!scope || scope === "order")) {
    const names = new Map(
      customers.map((customer) => [customer.id, customer.name]),
    );
    for (const order of orders) {
      const name = names.get(order.customerId) || "";
      if (matches(order.number, name))
        results.push({
          id: order.id,
          kind: "order",
          label: `Order ${order.number}`,
          detail: `Order${name ? ` · ${name}` : ""} · ${order.status}`,
          spoken: `Order ${order.number}${name ? ` for ${name}` : ""}. Status: ${order.status}.`,
        });
    }
  }
  return results;
}

export function summarizeResults(results: SearchResult[]): string {
  if (!results.length)
    return "No matching records found. Try a customer name, product name, SKU, or order number.";
  if (results.length === 1) return `One match found. ${results[0].spoken}`;
  return `${results.length} matches found. ${results
    .slice(0, 3)
    .map((result, index) => `${index + 1}. ${result.spoken}`)
    .join(
      " ",
    )}${results.length > 3 ? " More results are available on screen." : ""}`;
}
