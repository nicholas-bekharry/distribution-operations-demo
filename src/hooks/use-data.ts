import { isDemoMode } from "../demo/mode";
import {
  readDemo,
  editDemo,
  addDemoReceipts,
  assertDemoRole,
} from "../demo/store";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import type {
  CalendarEvent,
  Customer,
  CustomerNote,
  InventoryLot,
  Order,
  Product,
} from "../types";
import { useAuth, type UserRole } from "../auth";

const db = () => {
  if (!supabase) throw new Error("Supabase is not configured");
  return supabase;
};

async function fetchCustomers(): Promise<Customer[]> {
  if (isDemoMode) return readDemo().customers;
  const { data, error } = await db()
    .from("customers")
    .select("*")
    .eq("active", true)
    .order("name");
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    location: row.location,
    email: row.email,
    phone: row.phone,
    since: row.since,
  }));
}

async function fetchProducts(): Promise<Product[]> {
  if (isDemoMode) return readDemo().products;
  const [productResult, lotResult] = await Promise.all([
    db().from("products").select("*").eq("active", true).order("name"),
    db()
      .from("inventory_lots")
      .select("product_id, remaining_quantity, unit_cost")
      .eq("active", true)
      .is("qbo_purchase_id", null)
      .gt("remaining_quantity", 0),
  ]);
  if (productResult.error) throw productResult.error;
  if (lotResult.error) throw lotResult.error;
  return productResult.data.map((row) => {
    const lots = lotResult.data.filter((lot) => lot.product_id === row.id);
    const stock = lots.reduce((sum, lot) => sum + lot.remaining_quantity, 0);
    const value = lots.reduce(
      (sum, lot) => sum + lot.remaining_quantity * lot.unit_cost,
      0,
    );
    const costedUnits = lots.reduce(
      (sum, lot) => sum + lot.remaining_quantity,
      0,
    );
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      sku: row.sku,
      category: row.category,
      stock,
      reorderPoint: row.reorder_point,
      fifoCost: costedUnits ? value / costedUnits : 0,
    };
  });
}

async function fetchInventory(): Promise<InventoryLot[]> {
  if (isDemoMode) return readDemo().inventory;
  const { data, error } = await db()
    .from("inventory_lots")
    .select("*")
    .order("purchased_at");
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    productId: row.product_id,
    purchasedAt: row.purchased_at,
    originalQuantity: row.original_quantity,
    remainingQuantity: row.remaining_quantity,
    unitCost: row.unit_cost,
    supplier: row.supplier,
    qboPurchaseId: row.qbo_purchase_id,
    active: row.active,
    deletedAt: row.deleted_at,
  }));
}

async function fetchOrders(role: UserRole): Promise<Order[]> {
  if (isDemoMode)
    return readDemo()
      .orders.sort((a, b) => b.date.localeCompare(a.date))
      .map((order) => ({
        ...order,
        freightCost: role === "admin" ? order.freightCost : null,
        items: order.items.map((item) => ({
          ...item,
          dropship: role === "admin" ? item.dropship : null,
          fifo:
            role === "admin"
              ? item.fifo
              : [
                  ...item.fifo,
                  ...(item.dropship
                    ? [
                        {
                          lotId: "",
                          label: "Supplier-direct allocated",
                          quantity: item.dropship.quantity,
                          unitCost: 0,
                        },
                      ]
                    : []),
                ].map((lot) => ({ ...lot, lotId: "", unitCost: 0 })),
        })),
      }));
  const [orderResult, itemResult, fifoResult, dropshipResult, freightResult] =
    await Promise.all([
      db()
        .from("orders")
        .select("*")
        .is("deleted_at", null)
        .order("ordered_at", { ascending: false }),
      db().from("order_items").select("*"),
      role === "admin"
        ? db().from("fifo_consumptions").select("*")
        : db().rpc("get_fifo_allocated_quantities"),
      role === "admin"
        ? db().from("order_item_dropships").select("*")
        : Promise.resolve({ data: [], error: null }),
      role === "admin"
        ? db().from("order_freight").select("*")
        : Promise.resolve({ data: [], error: null }),
    ]);
  if (orderResult.error) throw orderResult.error;
  if (itemResult.error) throw itemResult.error;
  if (fifoResult.error) throw fifoResult.error;
  if (dropshipResult.error) throw dropshipResult.error;
  if (freightResult.error) throw freightResult.error;
  return orderResult.data.map((row) => ({
    id: row.id,
    number: row.number,
    customerId: row.customer_id,
    date: row.ordered_at,
    status: row.status,
    freightCost:
      freightResult.data.find((entry) => entry.order_id === row.id)?.cost ??
      null,
    items: itemResult.data
      .filter((item) => item.order_id === row.id)
      .map((item) => ({
        id: item.id,
        productId: item.product_id,
        quantity: item.quantity,
        unitPrice: item.unit_price,
        dropship: dropshipResult.data.find(
          (dropship) => dropship.order_item_id === item.id,
        )
          ? (() => {
              const dropship = dropshipResult.data.find(
                (entry) => entry.order_item_id === item.id,
              )!;
              return {
                supplier: dropship.supplier,
                quantity: dropship.quantity,
                unitCost: dropship.unit_cost,
                fulfilledAt: dropship.fulfilled_at,
              };
            })()
          : null,
        fifo:
          role === "admin"
            ? fifoResult.data
                .filter((lot) => lot.order_item_id === item.id)
                .map((lot) => ({
                  lotId:
                    "inventory_lot_id" in lot
                      ? String(lot.inventory_lot_id)
                      : "",
                  label: "label" in lot ? String(lot.label) : "",
                  quantity: Number(lot.quantity),
                  unitCost: "unit_cost" in lot ? Number(lot.unit_cost) : 0,
                }))
            : fifoResult.data
                .filter((lot) => lot.order_item_id === item.id)
                .map((lot) => ({
                  lotId: "",
                  label: "FIFO allocated",
                  quantity: Number(lot.quantity),
                  unitCost: 0,
                })),
      })),
  }));
}

export const useCustomers = () => {
  const { can } = useAuth();
  return useQuery({
    queryKey: ["customers"],
    queryFn: fetchCustomers,
    enabled: can("view_sales"),
    staleTime: 60_000,
  });
};
export const useOrders = () => {
  const { role, can } = useAuth();
  return useQuery({
    queryKey: ["orders", role],
    queryFn: () => fetchOrders(role),
    enabled: can("view_sales"),
    staleTime: 60_000,
  });
};
export const useProducts = () => {
  const { role } = useAuth();
  return useQuery({
    queryKey: ["products", role],
    queryFn: async () => {
      const products = await fetchProducts();
      return isDemoMode && role !== "admin"
        ? products.map((product) => ({ ...product, fifoCost: 0 }))
        : products;
    },
    staleTime: 60_000,
  });
};
export const useInventory = () => {
  const { role } = useAuth();
  return useQuery({
    queryKey: ["inventory", role],
    queryFn: async () => {
      const lots = await fetchInventory();
      return isDemoMode && role === "sales"
        ? lots.map((lot) => ({ ...lot, unitCost: 0 }))
        : lots;
    },
    staleTime: 60_000,
  });
};

export function useFiscalYearStart() {
  const { user } = useAuth();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["fiscal-year-start", user?.id],
    enabled: isDemoMode || Boolean(user),
    staleTime: 60_000,
    queryFn: async () => {
      if (isDemoMode) return readDemo().fiscalYearStart;

      const { data, error } = await db()
        .from("profiles")
        .select("fiscal_year_start")
        .eq("id", user!.id)
        .single();
      if (error) throw error;
      return data.fiscal_year_start;
    },
  });
  const mutation = useMutation({
    mutationFn: async (value: string) => {
      if (isDemoMode) {
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
          !Number.isFinite(Date.parse(value))
        )
          throw new Error("Invalid fiscal date");
        editDemo((next) => {
          next.fiscalYearStart = value;
        });
        return;
      }

      const { error } = await db().rpc("set_fiscal_year_start", {
        p_start: value,
      });
      if (error) throw error;
    },
    onSuccess: (_data, value) =>
      client.setQueryData(["fiscal-year-start", user?.id], value),
  });
  return {
    ...query,
    save: mutation.mutateAsync,
    isSaving: mutation.isPending,
    saveError: mutation.error,
  };
}

export const useCalendarEvents = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["calendar-events", user?.id],
    enabled: isDemoMode || Boolean(user),
    queryFn: async (): Promise<CalendarEvent[]> => {
      if (isDemoMode) return readDemo().events;

      const { data, error } = await db()
        .from("calendar_events")
        .select("*")
        .order("starts_at");
      if (error) throw error;
      return data.map((row) => ({
        id: row.id,
        title: row.title,
        kind: row.kind,
        startsAt: row.starts_at,
        notes: row.notes,
        notifyMinutesBefore: row.notify_minutes_before,
      }));
    },
  });
};

export function useAddCalendarEvent() {
  const client = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: Omit<CalendarEvent, "id">) => {
      if (isDemoMode) {
        editDemo((next) => {
          next.events.push({ ...input, id: crypto.randomUUID() });
        });
        return;
      }

      if (!user) throw new Error("You must be signed in");
      const { error } = await db().from("calendar_events").insert({
        user_id: user.id,
        title: input.title,
        kind: input.kind,
        starts_at: input.startsAt,
        notes: input.notes,
        notify_minutes_before: input.notifyMinutesBefore,
      });
      if (error) throw error;
    },
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["calendar-events", user?.id] }),
  });
}

export function useDeleteCalendarEvent() {
  const client = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (id: string) => {
      if (isDemoMode) {
        editDemo((next) => {
          next.events = next.events.filter((event) => event.id !== id);
        });
        return;
      }

      const { error } = await db()
        .from("calendar_events")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["calendar-events", user?.id] }),
  });
}

export function useUpdateCalendarEvent() {
  const client = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: CalendarEvent) => {
      if (isDemoMode) {
        editDemo((next) => {
          next.events = next.events.map((event) =>
            event.id === input.id ? input : event,
          );
        });
        return;
      }

      const { error } = await db()
        .from("calendar_events")
        .update({
          title: input.title,
          kind: input.kind,
          starts_at: input.startsAt,
          notes: input.notes,
          notify_minutes_before: input.notifyMinutesBefore,
        })
        .eq("id", input.id);
      if (error) throw error;
    },
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["calendar-events", user?.id] }),
  });
}

export function useAddInventoryLot() {
  const client = useQueryClient();
  const { role } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      supplier: string;
      productId: string;
      quantity: number;
      cost: number;
      purchaseDate: string;
    }) => {
      if (isDemoMode) {
        addDemoReceipts([input], role);
        return input;
      }

      const { error } = await db().rpc("add_inventory_purchase", {
        p_supplier: input.supplier,
        p_product_id: input.productId,
        p_purchased_at: input.purchaseDate,
        p_quantity: input.quantity,
        p_unit_cost: input.cost,
      });
      if (error) throw error;
      return input;
    },
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["inventory"] }),
        client.invalidateQueries({ queryKey: ["products"] }),
        client.invalidateQueries({ queryKey: ["orders"] }),
      ]),
  });
}

export type InventoryPurchaseInput = {
  productId: string;
  quantity: number;
  cost: number;
};

export function useAddInventoryPurchases() {
  const client = useQueryClient();
  const { role } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      supplier: string;
      purchaseDate: string;
      items: InventoryPurchaseInput[];
    }) => {
      if (isDemoMode) {
        addDemoReceipts(
          input.items.map((item) => ({
            ...item,
            supplier: input.supplier,
            purchaseDate: input.purchaseDate,
          })),
          role,
        );
        return input;
      }

      const { error } = await db().rpc("add_inventory_purchases", {
        p_supplier: input.supplier,
        p_purchased_at: input.purchaseDate,
        p_items: input.items.map((item) => ({
          product_id: item.productId,
          quantity: item.quantity,
          unit_cost: item.cost,
        })),
      });
      if (error) throw error;
      return input;
    },
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["inventory"] }),
        client.invalidateQueries({ queryKey: ["products"] }),
        client.invalidateQueries({ queryKey: ["orders"] }),
      ]),
  });
}

export type InventoryPurchaseUpdate = {
  id: string;
  supplier: string;
  productId: string;
  quantity: number;
  cost: number;
  purchaseDate: string;
};

export function useUpdateInventoryLot() {
  const client = useQueryClient();
  const { role } = useAuth();
  return useMutation({
    mutationFn: async (input: InventoryPurchaseUpdate) => {
      if (isDemoMode) {
        addDemoReceipts([input], role, input.id);
        return input;
      }

      const { error } = await db().rpc("update_inventory_purchase", {
        p_lot_id: input.id,
        p_supplier: input.supplier,
        p_product_id: input.productId,
        p_purchased_at: input.purchaseDate,
        p_quantity: input.quantity,
        p_unit_cost: input.cost,
      });
      if (error) throw error;
      return input;
    },
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["inventory"] }),
        client.invalidateQueries({ queryKey: ["products"] }),
        client.invalidateQueries({ queryKey: ["orders"] }),
      ]),
  });
}

export function useDeleteInventoryLot() {
  const client = useQueryClient();
  const { role } = useAuth();
  return useMutation({
    mutationFn: async (id: string) => {
      if (isDemoMode) {
        assertDemoRole(role, ["admin", "warehouse"]);
        editDemo((next) => {
          const lot = next.inventory.find((lot) => lot.id === id);
          if (!lot) throw new Error("Receipt not found");
          lot.active = false;
          lot.deletedAt = new Date().toISOString();
        });
        return id;
      }

      const { error } = await db().rpc("delete_inventory_purchase", {
        p_lot_id: id,
      });
      if (error) throw error;
      return id;
    },
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["inventory"] }),
        client.invalidateQueries({ queryKey: ["products"] }),
        client.invalidateQueries({ queryKey: ["orders"] }),
      ]),
  });
}

export function useSetOrderItemDropship() {
  const client = useQueryClient();
  const { role } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      orderItemId: string;
      supplier: string | null;
      quantity: number;
      unitCost: number | null;
      fulfilledAt: string | null;
    }) => {
      if (isDemoMode) {
        assertDemoRole(role, ["admin"]);
        editDemo((next) => {
          const item = next.orders
            .flatMap((order) => order.items)
            .find((item) => item.id === input.orderItemId);
          if (!item) throw new Error("Order item not found");
          if (
            !Number.isInteger(input.quantity) ||
            input.quantity < 0 ||
            input.quantity > item.quantity ||
            (input.quantity > 0 &&
              (!input.supplier?.trim() ||
                input.unitCost === null ||
                !Number.isFinite(input.unitCost) ||
                input.unitCost < 0 ||
                !input.fulfilledAt))
          )
            throw new Error("Invalid supplier-direct allocation");
          item.dropship = input.quantity
            ? {
                supplier: input.supplier!,
                quantity: input.quantity,
                unitCost: input.unitCost!,
                fulfilledAt: input.fulfilledAt!,
              }
            : null;
        });
        return input;
      }

      const { error } = await db().rpc("set_order_item_dropship", {
        p_order_item_id: input.orderItemId,
        p_supplier: input.supplier,
        p_quantity: input.quantity,
        p_unit_cost: input.unitCost,
        p_fulfilled_at: input.fulfilledAt,
      });
      if (error) throw error;
      return input;
    },
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["orders"] }),
        client.invalidateQueries({ queryKey: ["inventory"] }),
        client.invalidateQueries({ queryKey: ["products"] }),
      ]),
  });
}

export const useCustomerNotes = (customerId: string) =>
  useQuery({
    queryKey: ["customer-notes", customerId],
    queryFn: async (): Promise<CustomerNote[]> => {
      if (isDemoMode)
        return readDemo().notes.filter(
          (note) => note.customerId === customerId,
        );

      const { data, error } = await db()
        .from("customer_notes")
        .select("*")
        .eq("customer_id", customerId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data.map((row) => ({
        id: row.id,
        customerId: row.customer_id,
        body: row.body,
        createdAt: row.created_at,
        author: row.author,
      }));
    },
  });

export function useSaveCustomerNotes(customerId: string) {
  const client = useQueryClient();
  const { displayName, role } = useAuth();
  return useMutation({
    mutationFn: async (
      action: { type: "add"; body: string } | { type: "delete"; id: string },
    ) => {
      if (isDemoMode) {
        assertDemoRole(role, ["admin", "sales"]);
        editDemo((next) => {
          if (action.type === "add") {
            if (!action.body.trim()) throw new Error("Enter a note");
            next.notes.unshift({
              id: crypto.randomUUID(),
              customerId,
              body: action.body.trim(),
              author: displayName,
              createdAt: new Date().toISOString(),
            });
          } else
            next.notes = next.notes.filter(
              (note) =>
                !(note.id === action.id && note.customerId === customerId),
            );
        });
        return action;
      }

      const result =
        action.type === "add"
          ? await db().from("customer_notes").insert({
              customer_id: customerId,
              body: action.body,
              author: displayName,
            })
          : await db().from("customer_notes").delete().eq("id", action.id);
      if (result.error) throw result.error;
      return action;
    },
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["customer-notes", customerId] }),
  });
}

export function useSaveOrderFreight() {
  const client = useQueryClient();
  const { role } = useAuth();
  return useMutation({
    mutationFn: async ({
      orderId,
      cost,
    }: {
      orderId: string;
      cost: number | null;
    }) => {
      if (isDemoMode) {
        assertDemoRole(role, ["admin"]);
        if (cost !== null && (!Number.isFinite(cost) || cost < 0))
          throw new Error("Invalid freight cost");
        editDemo((next) => {
          const order = next.orders.find((order) => order.id === orderId);
          if (!order) throw new Error("Order not found");
          order.freightCost = cost;
        });
        return;
      }

      const result =
        cost === null
          ? await db().from("order_freight").delete().eq("order_id", orderId)
          : await db()
              .from("order_freight")
              .upsert({ order_id: orderId, cost });
      if (result.error) throw result.error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["orders"] }),
  });
}
