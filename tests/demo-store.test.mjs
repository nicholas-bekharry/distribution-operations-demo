import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
const url = (source) =>
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const compile = async (path) =>
  ts.transpileModule(await readFile(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2023,
    },
  }).outputText;
const source = await compile("../src/demo/store.ts");
const {
  seedDemo,
  reconcileDemo,
  readDemo,
  editDemo,
  resetDemo,
  addDemoReceipts,
  DEMO_STORAGE_KEY,
} = await import(url(source));
const { orderTotals } = await import(
  url(await compile("../src/utils/format.ts"))
);
const anchor = new Date("2026-12-04T17:00:00Z");
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
  removeItem: (key) => store.delete(key),
};
globalThis.sessionStorage = { removeItem: (key) => store.delete(key) };
test("fictional scenario costs a two-lot sale and reconciles inventory", () => {
  const state = seedDemo(anchor),
    order = state.orders[0];
  assert.deepEqual(
    order.items[0].fifo.map((lot) => [lot.quantity, lot.unitCost]),
    [
      [100, 10],
      [20, 12],
    ],
  );
  assert.deepEqual(orderTotals(order), {
    revenue: 2400,
    cost: 1290,
    grossProfit: 1160,
    grossMargin: (1160 / 2400) * 100,
    profit: 1110,
    margin: (1110 / 2400) * 100,
  });
  assert.equal(state.products[0].stock, 20);
  assert.equal(state.products[0].fifoCost, 12);
  assert.equal(
    state.products.filter((p) => p.stock < p.reorderPoint).length,
    3,
  );
  for (const lot of state.inventory) {
    const used = state.orders
      .flatMap((o) => o.items)
      .flatMap((i) => i.fifo)
      .filter((f) => f.lotId === lot.id)
      .reduce((n, f) => n + f.quantity, 0);
    assert.equal(used + lot.remainingQuantity, lot.originalQuantity);
  }
});
test("receipt changes recost sales; late receipts never allocate to earlier sales", () => {
  const state = seedDemo(anchor);
  state.inventory[0].unitCost = 11;
  reconcileDemo(state);
  assert.equal(orderTotals(state.orders[0]).cost, 1390);
  state.inventory[0].purchasedAt = "2026-12-04";
  reconcileDemo(state);
  assert.equal(
    state.orders[0].items[0].fifo.reduce((n, f) => n + f.quantity, 0),
    100,
  );
  assert.equal(state.orders[0].items[0].fifo[0].lotId, "lot-b");
});
test("supplier-direct allocation releases FIFO units without double costing", () => {
  const state = seedDemo(anchor);
  state.orders[0].items[0].dropship = {
    quantity: 20,
    unitCost: 8,
    supplier: "Demo Supplier",
    fulfilledAt: state.orders[0].date.slice(0, 10),
  };
  reconcileDemo(state);
  assert.equal(
    state.orders[0].items[0].fifo.reduce((n, f) => n + f.quantity, 0),
    100,
  );
  assert.equal(state.products[0].stock, 40);
  assert.equal(orderTotals(state.orders[0]).cost, 1210);
});
test("local changes persist, reads are detached, reset restores the scenario", async () => {
  resetDemo();
  editDemo((next) => {
    next.orders[0].freightCost = 123;
    next.notes.push({ id: "test", body: "Local only" });
  });
  assert.equal(
    JSON.parse(store.get(DEMO_STORAGE_KEY)).orders[0].freightCost,
    123,
  );
  const copy = readDemo();
  copy.orders[0].freightCost = 999;
  assert.equal(readDemo().orders[0].freightCost, 123);
  // A fresh module models a browser reload reading persisted storage.
  const reloaded = await import(url(source + "\n// fresh reload"));
  assert.equal(reloaded.readDemo().orders[0].freightCost, 123);
  resetDemo();
  assert.equal(readDemo().orders[0].freightCost, 50);
  assert.equal(store.has(DEMO_STORAGE_KEY), false);
});
test("multi-line receiving is atomic and role checked", () => {
  resetDemo();
  const before = readDemo();
  const receipt = {
    supplier: "Demo Supplier",
    purchaseDate: "2026-12-04",
    productId: "p1",
    quantity: 10,
    cost: 7,
  };
  assert.throws(() => addDemoReceipts([receipt], "sales"), /role/);
  assert.throws(
    () => addDemoReceipts([receipt, { ...receipt, quantity: -1 }], "admin"),
    /Invalid/,
  );
  assert.deepEqual(readDemo(), before);
  addDemoReceipts([receipt], "warehouse");
  assert.equal(readDemo().inventory.length, before.inventory.length + 1);
});
test("failed browser persistence does not partially publish changes", () => {
  resetDemo();
  const before = readDemo();
  const save = localStorage.setItem;
  localStorage.setItem = () => {
    throw new Error("Storage full");
  };
  assert.throws(
    () =>
      editDemo((next) => {
        next.orders[0].freightCost = 999;
      }),
    /Storage full/,
  );
  localStorage.setItem = save;
  assert.deepEqual(readDemo(), before);
});
