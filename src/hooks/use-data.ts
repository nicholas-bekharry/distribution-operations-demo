import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { customers, inventoryLots, orders, products } from '../mock-data'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import type { Customer, CustomerNote, InventoryLot, Order, Product } from '../types'
import { useAuth, type UserRole } from '../auth'

const fallback = <T,>(value: T) => Promise.resolve(value)
const db = () => {
  if (!supabase) throw new Error('Supabase is not configured')
  return supabase
}

async function fetchCustomers(): Promise<Customer[]> {
  if (!isSupabaseConfigured) return fallback(customers)
  const { data, error } = await db().from('customers').select('*').order('name')
  if (error) throw error
  return data.map((row) => ({ id: row.id, name: row.name, location: row.location, email: row.email, phone: row.phone, since: row.since }))
}

async function fetchProducts(): Promise<Product[]> {
  if (!isSupabaseConfigured) return fallback(products)
  const [productResult, lotResult] = await Promise.all([
    db().from('products').select('*').order('name'),
    db().from('inventory_lots').select('product_id, remaining_quantity, unit_cost').gt('remaining_quantity', 0),
  ])
  if (productResult.error) throw productResult.error
  if (lotResult.error) throw lotResult.error
  return productResult.data.map((row) => {
    const lots = lotResult.data.filter((lot) => lot.product_id === row.id)
    const stock = lots.reduce((sum, lot) => sum + lot.remaining_quantity, 0)
    const value = lots.reduce((sum, lot) => sum + lot.remaining_quantity * lot.unit_cost, 0)
    return { id: row.id, name: row.name, sku: row.sku, category: row.category, stock, reorderPoint: row.reorder_point, fifoCost: stock ? value / stock : 0, avgPrice: row.average_price }
  })
}

async function fetchInventory(): Promise<InventoryLot[]> {
  if (!isSupabaseConfigured) return fallback(inventoryLots)
  const { data, error } = await db().from('inventory_lots').select('*').order('purchased_at')
  if (error) throw error
  return data.map((row) => ({ id: row.id, productId: row.product_id, purchasedAt: row.purchased_at, originalQuantity: row.original_quantity, remainingQuantity: row.remaining_quantity, unitCost: row.unit_cost, supplier: row.supplier }))
}

async function fetchOrders(role: UserRole): Promise<Order[]> {
  if (!isSupabaseConfigured) return fallback(orders)
  const [orderResult, itemResult, fifoResult] = await Promise.all([
    db().from('orders').select('*').order('ordered_at', { ascending: false }),
    db().from('order_items').select('*'),
    role === 'admin' ? db().from('fifo_consumptions').select('*') : Promise.resolve({ data: [], error: null }),
  ])
  if (orderResult.error) throw orderResult.error
  if (itemResult.error) throw itemResult.error
  if (fifoResult.error) throw fifoResult.error
  return orderResult.data.map((row) => ({
    id: row.id, number: row.number, customerId: row.customer_id, date: row.ordered_at, status: row.status,
    items: itemResult.data.filter((item) => item.order_id === row.id).map((item) => ({ productId: item.product_id, quantity: item.quantity, unitPrice: item.unit_price, fifo: fifoResult.data.filter((lot) => lot.order_item_id === item.id).map((lot) => ({ lotId: lot.inventory_lot_id, label: lot.label, quantity: lot.quantity, unitCost: lot.unit_cost })) })),
  }))
}

export const useCustomers = () => {
  const { can } = useAuth()
  return useQuery({ queryKey: ['customers'], queryFn: fetchCustomers, enabled: can('view_sales'), staleTime: 60_000 })
}
export const useOrders = () => {
  const { role, can } = useAuth()
  return useQuery({ queryKey: ['orders', role], queryFn: () => fetchOrders(role), enabled: can('view_sales'), staleTime: 60_000 })
}
export const useProducts = () => useQuery({ queryKey: ['products'], queryFn: fetchProducts, staleTime: 60_000 })
export const useInventory = () => useQuery({ queryKey: ['inventory'], queryFn: fetchInventory, staleTime: 60_000 })

export function useAddInventoryLot() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: { supplier: string; productId: string; quantity: number; cost: number; purchaseDate: string }) => {
      if (!isSupabaseConfigured) return input
      const { error } = await db().from('inventory_lots').insert({ product_id: input.productId, purchased_at: input.purchaseDate, original_quantity: input.quantity, remaining_quantity: input.quantity, unit_cost: input.cost, supplier: input.supplier })
      if (error) throw error
      return input
    },
    onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: ['inventory'] }), client.invalidateQueries({ queryKey: ['products'] })]),
  })
}

export const useCustomerNotes = (customerId: string) => useQuery({
  queryKey: ['customer-notes', customerId],
  queryFn: async (): Promise<CustomerNote[]> => {
    if (!isSupabaseConfigured) { try { return JSON.parse(localStorage.getItem(`margin-customer-notes-${customerId}`) || '[]') } catch { return [] } }
    const { data, error } = await db().from('customer_notes').select('*').eq('customer_id', customerId).order('created_at', { ascending: false })
    if (error) throw error
    return data.map((row) => ({ id: row.id, customerId: row.customer_id, body: row.body, createdAt: row.created_at, author: row.author }))
  },
})

export function useSaveCustomerNotes(customerId: string) {
  const client = useQueryClient()
  const { displayName } = useAuth()
  return useMutation({
    mutationFn: async (action: { type: 'add'; body: string } | { type: 'delete'; id: string }) => {
      if (!isSupabaseConfigured) {
        const key = `margin-customer-notes-${customerId}`
        let notes: CustomerNote[] = []
        try { notes = JSON.parse(localStorage.getItem(key) || '[]') } catch { /* ignore invalid old data */ }
        notes = action.type === 'add'
          ? [{ id: crypto.randomUUID(), customerId, body: action.body, createdAt: new Date().toISOString(), author: displayName }, ...notes]
          : notes.filter((note) => note.id !== action.id)
        localStorage.setItem(key, JSON.stringify(notes))
        return action
      }
      const result = action.type === 'add'
        ? await db().from('customer_notes').insert({ customer_id: customerId, body: action.body, author: displayName })
        : await db().from('customer_notes').delete().eq('id', action.id)
      if (result.error) throw result.error
      return action
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['customer-notes', customerId] }),
  })
}
