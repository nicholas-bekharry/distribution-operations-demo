import { useQuery } from '@tanstack/react-query'
import { customers, inventoryLots, orders, products } from '../mock-data'
const mockFetch = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 180))
export const useCustomers = () => useQuery({ queryKey: ['customers'], queryFn: () => mockFetch(customers), staleTime: Infinity })
export const useOrders = () => useQuery({ queryKey: ['orders'], queryFn: () => mockFetch(orders), staleTime: Infinity })
export const useProducts = () => useQuery({ queryKey: ['products'], queryFn: () => mockFetch(products), staleTime: Infinity })
export const useInventory = () => useQuery({ queryKey: ['inventory'], queryFn: () => mockFetch(inventoryLots), staleTime: Infinity })

