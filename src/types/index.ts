export type InventoryLot = {
  id: string;
  productId: string;
  purchasedAt: string;
  originalQuantity: number;
  remainingQuantity: number;
  unitCost: number;
  supplier: string;
  qboPurchaseId: string | null;
  active: boolean;
  deletedAt: string | null;
};
export type FIFOConsumption = {
  lotId: string;
  label: string;
  quantity: number;
  unitCost: number;
};
export type Product = {
  id: string;
  name: string;
  description: string;
  sku: string;
  category: string;
  stock: number;
  reorderPoint: number;
  fifoCost: number;
};
export type OrderItem = {
  id: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  fifo: FIFOConsumption[];
  dropship: DropshipAllocation | null;
};
export type DropshipAllocation = {
  supplier: string;
  quantity: number;
  unitCost: number;
  fulfilledAt: string;
};
export type Order = {
  id: string;
  number: string;
  customerId: string;
  date: string;
  status: "Paid" | "Pending" | "Overdue";
  freightCost: number | null;
  items: OrderItem[];
};
export type Customer = {
  id: string;
  name: string;
  location: string;
  email: string;
  phone: string;
  since: string;
};
export type CustomerNote = {
  id: string;
  customerId: string;
  body: string;
  createdAt: string;
  author: string;
};
export type CalendarEvent = {
  id: string;
  title: string;
  kind: "meeting" | "deadline";
  startsAt: string;
  notes: string;
  notifyMinutesBefore: number | null;
};
export type ProfitSummary = {
  revenue: number;
  cost: number;
  profit: number;
  margin: number;
};
