import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const compile = async (file) =>
  ts.transpileModule(await readFile(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2023,
    },
  }).outputText;
const moduleUrl = (source) =>
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const formatUrl = moduleUrl(await compile("../src/utils/format.ts"));
const reportUrl = moduleUrl(
  (await compile("../src/utils/product-profitability.ts")).replace(
    /(['"])\.\/format\1/g,
    JSON.stringify(formatUrl),
  ),
);
const {
  profitabilityWindow,
  previousWindow,
  buildProductPerformance,
  pendingQuantity,
  marginChange,
  summarizePerformance,
  profitContribution,
} = await import(reportUrl);
const product = (id) => ({
  id,
  name: id,
  description: "",
  sku: id,
  stock: 0,
  reorderPoint: 0,
  fifoCost: 0,
  category: "",
});
const item = (extra = {}) => ({
  id: "item",
  productId: "a",
  quantity: 10,
  unitPrice: 20,
  fifo: [{ lotId: "lot", label: "Lot 1", quantity: 6, unitCost: 5 }],
  dropship: {
    quantity: 4,
    unitCost: 8,
    supplier: "Supplier",
    fulfilledAt: "2026-11-01",
  },
  ...extra,
});
const order = (date, items = [item()], extra = {}) => ({
  id: "order",
  number: "INV-1",
  customerId: "customer",
  date,
  status: "Pending",
  freightCost: 50,
  items,
  ...extra,
});
const window = { from: "2026-11-01", to: "2026-11-04" };
const build = (orders, products = [product("a"), product("b")]) =>
  buildProductPerformance(products, orders, window);

test("last 90 days includes exactly 90 dates, and the previous period is adjacent", () => {
  const current = profitabilityWindow("90", "2026-11-04", "2026-08-17", window);
  assert.deepEqual(current, { from: "2026-08-07", to: "2026-11-04" });
  assert.deepEqual(previousWindow(current), {
    from: "2026-05-09",
    to: "2026-08-06",
  });
});
test("supports reporting, YTD, custom and all-time date windows", () => {
  assert.deepEqual(
    profitabilityWindow("reporting", "2026-11-04", "2026-08-17", window),
    { from: "2026-08-17", to: "2026-11-04" },
  );
  assert.deepEqual(profitabilityWindow("ytd", "2026-11-04", "", window), {
    from: "2026-01-01",
    to: "2026-11-04",
  });
  assert.deepEqual(
    profitabilityWindow("custom", "2026-11-04", "", window),
    window,
  );
  const all = profitabilityWindow("all", "2026-11-04", "", window);
  assert.equal(all.from, "");
  assert.equal(previousWindow(all), null);
  assert.equal(previousWindow({ from: "2026-11-05", to: "2026-11-04" }), null);
});
test("previous periods handle leap days and year boundaries with equal inclusive duration", () => {
  assert.deepEqual(previousWindow({ from: "2024-03-01", to: "2024-03-02" }), {
    from: "2024-02-28",
    to: "2024-02-29",
  });
  assert.deepEqual(previousWindow({ from: "2026-01-01", to: "2026-01-01" }), {
    from: "2025-12-31",
    to: "2025-12-31",
  });
});
test("includes both date boundaries, uses Toronto dates and excludes future and invalid dates", () => {
  const rows = build([
    order("2026-11-01"),
    order("2026-11-05T02:00:00Z"),
    order("2026-11-05"),
    order("2026-10-31"),
    order("invalid"),
  ]);
  assert.equal(rows[0].transactions.length, 2);
  assert.equal(rows[0].revenue, 400);
});
test("combines FIFO and supplier-direct costs, includes unpaid sales and excludes freight", () => {
  const [row] = build([order("2026-11-01")]);
  assert.equal(row.units, 10);
  assert.equal(row.revenue, 200);
  assert.equal(row.cost, 62);
  assert.equal(row.profit, 138);
  assert.equal(row.margin, 69);
  assert.equal(row.pending, 0);
  assert.equal(row.transactions[0].order.freightCost, 50);
});
test("flags missing allocations while retaining recorded cost and transaction detail", () => {
  const [row] = build([order("2026-11-01", [item({ dropship: null })])]);
  assert.equal(row.pending, 4);
  assert.equal(row.cost, 30);
  assert.equal(row.profit, 170);
  assert.equal(row.transactions[0].pending, 4);
  assert.equal(row.transactions[0].item.fifo[0].lotId, "lot");
  assert.equal(marginChange(row, row), null);
});
test("fractional quantities do not create phantom missing costs and zero-cost lots are complete", () => {
  assert.equal(
    pendingQuantity(
      item({
        quantity: 0.3,
        fifo: [
          { quantity: 0.1, unitCost: 0 },
          { quantity: 0.2, unitCost: 0 },
        ],
        dropship: null,
      }),
    ),
    0,
  );
  assert.equal(
    pendingQuantity(
      item({ fifo: [{ quantity: 10, unitCost: 0 }], dropship: null }),
    ),
    0,
  );
});
test("keeps no-sales margins undefined and retains sales for unavailable product metadata", () => {
  const rows = build([order("2026-11-01", [item({ productId: "archived" })])]);
  assert.equal(rows.find((row) => row.product.id === "b").margin, null);
  assert.equal(rows.find((row) => row.product.id === "archived").revenue, 200);
  assert.equal(summarizePerformance(rows).revenue, 200);
});
test("summary margin is weighted by revenue and comparison requires costed sales in both periods", () => {
  const rows = build([
    order("2026-11-01", [
      item(),
      item({
        id: "second",
        productId: "b",
        quantity: 1,
        unitPrice: 100,
        fifo: [{ quantity: 1, unitCost: 90 }],
        dropship: null,
      }),
    ]),
  ]);
  const total = summarizePerformance(rows);
  assert.equal(total.profit, 148);
  assert.equal(total.margin, (148 / 300) * 100);
  assert.equal(marginChange(rows[0], rows[1]), 59);
  assert.equal(marginChange(rows[0], build([])[0]), null);
});
test("contribution uses positive profits, scales losses by magnitude and is independent of sort", () => {
  const rows = [{ profit: 100 }, { profit: 50 }, { profit: -200 }];
  const contribution = profitContribution(100, rows);
  assert.equal(contribution.share, (100 / 150) * 100);
  assert.equal(contribution.width, 50);
  assert.deepEqual(profitContribution(100, [...rows].reverse()), contribution);
  assert.deepEqual(profitContribution(-200, rows), { share: null, width: 100 });
  assert.deepEqual(profitContribution(0, [{ profit: 0 }]), {
    share: null,
    width: 0,
  });
});
