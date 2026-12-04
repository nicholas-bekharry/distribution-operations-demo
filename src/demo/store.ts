import type {
  CalendarEvent,
  Customer,
  CustomerNote,
  InventoryLot,
  Order,
  Product,
} from "../types";
import type { UserRole } from "../auth";

export const DEMO_STORAGE_KEY = "distribution-operations-demo:v1";
export type DemoState = {
  version: 1;
  customers: Customer[];
  products: Product[];
  inventory: InventoryLot[];
  orders: Order[];
  notes: CustomerNote[];
  events: CalendarEvent[];
  fiscalYearStart: string;
};
const day = (anchor: Date, offset: number) => {
  const value = new Date(anchor);
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
};
export function seedDemo(anchor = new Date()): DemoState {
  const inventory: InventoryLot[] = [
    ["lot-a", "p1", -60, 100, 10, "Demo Supply Partners"],
    ["lot-b", "p1", -40, 100, 12, "Demo Supply Partners"],
    ["lot-c", "p2", -60, 50, 20, "Demo Trade Supply"],
    ["lot-d", "p3", -40, 200, 2.5, "Demo Trade Supply"],
    ["lot-e", "p4", -20, 30, 45, "Demo Supply Partners"],
  ].map(([id, productId, offset, quantity, unitCost, supplier]) => ({
    id: String(id),
    productId: String(productId),
    purchasedAt: day(anchor, Number(offset)),
    originalQuantity: Number(quantity),
    remainingQuantity: Number(quantity),
    unitCost: Number(unitCost),
    supplier: String(supplier),
    qboPurchaseId: null,
    active: true,
    deletedAt: null,
  }));
  const products: Product[] = [
    ["p1", "Control Cable 18/4 Shielded", "CC-184S", "Cable", 30],
    ["p2", "Industrial Connector", "IC-200", "Connectors", 15],
    ["p3", "Cable Support Bracket", "CS-100", "Hardware", 50],
    ["p4", "Distribution Enclosure", "DE-400", "Enclosures", 10],
  ].map(([id, name, sku, category, reorderPoint]) => ({
    id: String(id),
    name: String(name),
    sku: String(sku),
    category: String(category),
    description:
      "Fictional demonstration product; quantities are individual units.",
    reorderPoint: Number(reorderPoint),
    stock: 0,
    fifoCost: 0,
  }));
  const customers: Customer[] = [
    "Demo Electrical",
    "Demo Facilities",
    "Demo Mechanical",
  ].map((name, i) => ({
    id: `c${i + 1}`,
    name,
    location: ["Toronto, Ontario", "Hamilton, Ontario", "Ottawa, Ontario"][i],
    email: `orders${i + 1}@example.invalid`,
    phone: `(416) 555-010${i}`,
    since: day(anchor, -180 - i * 30),
  }));
  const sale = (
    id: string,
    offset: number,
    productId: string,
    quantity: number,
    unitPrice: number,
    customerId: string,
    status: Order["status"],
    freightCost: number,
  ): Order => ({
    id,
    number: `DEMO-${id.slice(1)}`,
    customerId,
    date: `${day(anchor, offset)}T12:00:00Z`,
    status,
    freightCost,
    items: [
      {
        id: `${id}-item`,
        productId,
        quantity,
        unitPrice,
        fifo: [],
        dropship: null,
      },
    ],
  });
  const state: DemoState = {
    version: 1,
    customers,
    products,
    inventory,
    orders: [
      sale("o1001", -35, "p1", 120, 20, "c1", "Paid", 50),
      sale("o1002", -15, "p2", 40, 35, "c2", "Overdue", 25),
      sale("o1003", -2, "p3", 160, 5, "c3", "Paid", 20),
      sale("o1004", -1, "p1", 60, 22, "c1", "Pending", 30),
      sale("o1005", 0, "p4", 10, 75, "c2", "Pending", 15),
    ],
    notes: [
      {
        id: "note-1",
        customerId: "c1",
        body: "Fictional account: recurring control cable purchases. Review the two-lot FIFO allocation on DEMO-1001.",
        author: "Demo Administrator",
        createdAt: `${day(anchor, -1)}T12:00:00Z`,
      },
    ],
    events: [
      {
        id: "event-1",
        title: "Simulated stock review",
        kind: "meeting",
        startsAt: `${day(anchor, 1)}T15:00:00Z`,
        notes: "Review low-stock cable, connectors, and brackets.",
        notifyMinutesBefore: 30,
      },
    ],
    fiscalYearStart: day(anchor, -90),
  };
  reconcileDemo(state);
  return state;
}

// Simulates chronological SQL reconciliation, including receipts dated after a sale.
export function reconcileDemo(state: DemoState) {
  for (const lot of state.inventory)
    lot.remainingQuantity =
      lot.active && !lot.qboPurchaseId ? lot.originalQuantity : 0;
  const sales = state.orders
    .flatMap((order) => order.items.map((item) => ({ order, item })))
    .sort(
      (a, b) =>
        a.order.date.localeCompare(b.order.date) ||
        a.item.id.localeCompare(b.item.id),
    );
  for (const { order, item } of sales) {
    item.fifo = [];
    let needed = item.quantity - (item.dropship?.quantity ?? 0);
    const lots = state.inventory
      .filter(
        (lot) =>
          lot.productId === item.productId &&
          lot.active &&
          !lot.qboPurchaseId &&
          lot.purchasedAt <= order.date.slice(0, 10),
      )
      .sort(
        (a, b) =>
          a.purchasedAt.localeCompare(b.purchasedAt) ||
          a.id.localeCompare(b.id),
      );
    for (const lot of lots) {
      if (needed <= 0) break;
      const quantity = Math.min(needed, lot.remainingQuantity);
      if (!quantity) continue;
      item.fifo.push({
        lotId: lot.id,
        label: `FIFO · ${lot.purchasedAt}`,
        quantity,
        unitCost: lot.unitCost,
      });
      lot.remainingQuantity -= quantity;
      needed -= quantity;
    }
  }
  for (const product of state.products) {
    const lots = state.inventory.filter(
      (lot) => lot.productId === product.id && lot.active && !lot.qboPurchaseId,
    );
    product.stock = lots.reduce((sum, lot) => sum + lot.remainingQuantity, 0);
    product.fifoCost = product.stock
      ? lots.reduce(
          (sum, lot) => sum + lot.remainingQuantity * lot.unitCost,
          0,
        ) / product.stock
      : 0;
  }
}
function load(): DemoState {
  try {
    const value = JSON.parse(localStorage.getItem(DEMO_STORAGE_KEY) || "null");
    if (
      value?.version === 1 &&
      [
        value.customers,
        value.products,
        value.inventory,
        value.orders,
        value.notes,
        value.events,
      ].every(Array.isArray)
    ) {
      reconcileDemo(value);
      return value;
    }
  } catch {
    /* Missing or invalid browser storage starts a fresh simulation. */
  }
  return seedDemo();
}
let state: DemoState | undefined;
export const readDemo = () => structuredClone((state ??= load()));
export function editDemo(change: (next: DemoState) => void) {
  const next = readDemo();
  change(next);
  reconcileDemo(next);
  // Persist before publishing so a failed write never partially changes state.
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
  state = next;
}
export function resetDemo() {
  localStorage.removeItem(DEMO_STORAGE_KEY);
  sessionStorage.removeItem("order-builder-draft");
  sessionStorage.removeItem("order-builder-draft:anonymous");
  sessionStorage.removeItem("order-builder-draft:anonymous:freight");
  sessionStorage.removeItem("dismissed-calendar-reminders");
  state = seedDemo();
}
export function assertDemoRole(role: UserRole, allowed: UserRole[]) {
  if (!allowed.includes(role))
    throw new Error("This simulated role cannot perform that operation");
}
export type Receipt = {
  supplier: string;
  purchaseDate: string;
  productId: string;
  quantity: number;
  cost: number;
};
export function addDemoReceipts(
  receipts: Receipt[],
  role: UserRole,
  updateId?: string,
) {
  assertDemoRole(role, ["admin", "warehouse"]);
  editDemo((next) => {
    for (const receipt of receipts) {
      if (
        !next.products.some((product) => product.id === receipt.productId) ||
        receipt.supplier.trim().length < 2 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(receipt.purchaseDate) ||
        !Number.isFinite(Date.parse(receipt.purchaseDate)) ||
        !Number.isInteger(receipt.quantity) ||
        receipt.quantity <= 0 ||
        !Number.isFinite(receipt.cost) ||
        receipt.cost <= 0
      )
        throw new Error("Invalid simulated receipt");
      const lot = updateId
        ? next.inventory.find((entry) => entry.id === updateId && entry.active)
        : undefined;
      if (updateId && !lot) throw new Error("Receipt not found");
      const values: InventoryLot = {
        id: updateId ?? crypto.randomUUID(),
        productId: receipt.productId,
        supplier: receipt.supplier.trim(),
        purchasedAt: receipt.purchaseDate,
        originalQuantity: receipt.quantity,
        remainingQuantity: receipt.quantity,
        unitCost: receipt.cost,
        active: true,
        qboPurchaseId: null,
        deletedAt: null,
      };
      if (lot) Object.assign(lot, values);
      else next.inventory.push(values);
    }
  });
}
