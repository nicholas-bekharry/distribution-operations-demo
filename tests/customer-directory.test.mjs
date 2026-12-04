import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

// Compile the actual TypeScript modules without requiring a browser or database.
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
const directoryUrl = moduleUrl(
  (await compile("../src/utils/customer-directory.ts")).replace(
    /(['"])\.\/format\1/g,
    JSON.stringify(formatUrl),
  ),
);
const {
  buildCustomerDirectory,
  defaultDirectoryFilters,
  restoreDirectoryFilters,
} = await import(directoryUrl);
const customer = (id, name, extra = {}) => ({
  id,
  name,
  location: "Toronto",
  email: "",
  phone: "",
  since: "2020-01-01",
  ...extra,
});
const customers = [
  customer("a", "Alpha", {
    email: "sales@example.invalid",
    phone: "+1 (416) 555-0123",
  }),
  customer("b", "Beta", { location: "Ottawa" }),
  customer("c", "Charlie"),
];
const order = (id, customerId, date, price, freightCost = null) => ({
  id,
  customerId,
  date,
  freightCost,
  status: "Paid",
  items: [
    {
      quantity: 1,
      unitPrice: price,
      fifo: [{ quantity: 1, unitCost: 10 }],
      dropship: null,
    },
  ],
});
const orders = [
  order("1", "a", "2026-01-01", 100, 5),
  order("2", "a", "2026-11-04", 200),
  order("3", "b", "2026-07-01", 50),
];
const build = (filters = {}, inputOrders = orders) =>
  buildCustomerDirectory(
    customers,
    inputOrders,
    { ...defaultDirectoryFilters, ...filters },
    "2026-11-04",
  );

test("searches all contact fields, trims input, and normalizes phone punctuation", () => {
  for (const query of [
    " ALPHA ",
    "sales@example",
    "4165550123",
    "(416) 555-0123",
  ])
    assert.deepEqual(
      build({ query }).map((row) => row.id),
      ["a"],
    );
  assert.deepEqual(
    build({ query: "ottawa" }).map((row) => row.id),
    ["b"],
  );
  assert.equal(build({ query: "missing" }).length, 0);
});
test("aggregates order counts, revenue, and profit including freight", () => {
  const alpha = build()[0];
  assert.equal(alpha.count, 2);
  assert.equal(alpha.revenue, 300);
  assert.equal(alpha.profit, 275);
  assert.equal(alpha.latest, "2026-11-04");
  assert.equal(build()[2].revenue, 0);
});
test("date range is inclusive and does not change lifetime activity", () => {
  const alpha = build({ from: "2026-01-01", to: "2026-01-01" })[0];
  assert.equal(alpha.count, 1);
  assert.equal(alpha.revenue, 100);
  assert.equal(alpha.latest, "2026-11-04");
  assert.equal(alpha.lifetimeCount, 2);
  assert.deepEqual(
    build({ from: "2026-11-01", activity: "none" }).map((row) => row.id),
    ["c"],
  );
});
test("uses Toronto calendar dates for timestamped orders", () => {
  const rows = build({ from: "2026-11-03", to: "2026-11-03" }, [
    order("4", "a", "2026-11-04T02:00:00Z", 100),
  ]);
  assert.equal(rows[0].count, 1);
  assert.equal(rows[0].latest, "2026-11-03");
});
test("quiet purchasing filter excludes never ordered customers and the 90 day boundary", () => {
  assert.deepEqual(
    build({ activity: "quiet" }).map((row) => row.id),
    ["b"],
  );
  assert.equal(
    build({ activity: "quiet" }, [order("4", "a", "2026-08-06", 100)]).length,
    0,
  );
  assert.deepEqual(
    build({ activity: "quiet" }, [order("4", "a", "2026-08-05", 100)]).map(
      (row) => row.id,
    ),
    ["a"],
  );
});
test("combines location and search filters and sorts descending metrics", () => {
  assert.equal(build({ location: "Ottawa", query: "alpha" }).length, 0);
  const betaLeads = [
    ...orders,
    order("4", "b", "2026-11-05", 500),
    order("5", "b", "2026-11-06", 500),
  ];
  for (const sort of ["revenue", "orders", "profit", "latest"])
    assert.deepEqual(
      build({ sort }, betaLeads).map((row) => row.id),
      ["b", "a", "c"],
    );
  assert.deepEqual(
    build({ sort: "name" }, betaLeads).map((row) => row.id),
    ["a", "b", "c"],
  );
});
test("restores supported settings and rejects malformed pagination and enums", () => {
  assert.deepEqual(restoreDirectoryFilters(null), defaultDirectoryFilters);
  const settings = restoreDirectoryFilters({
    query: "abc",
    page: -1,
    pageSize: 999,
    sort: "invalid",
    activity: "invalid",
    view: "cards",
    from: "bad",
  });
  assert.equal(settings.query, "abc");
  assert.equal(settings.page, 1);
  assert.equal(settings.pageSize, 25);
  assert.equal(settings.sort, "name");
  assert.equal(settings.activity, "all");
  assert.equal(settings.view, "cards");
  assert.equal(settings.from, "");
});
