import type { Order } from '../types'

export const money = (n: number, decimals = 0) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n)
export const date = (d: string, long = false) => new Intl.DateTimeFormat('en-CA', long ? { year: 'numeric', month: 'long', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(d))
export const cn = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ')
export const orderTotals = (order: Order) => {
  const revenue = order.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  const cost = order.items.reduce((sum, item) => sum + item.fifo.reduce((lotSum, lot) => lotSum + lot.quantity * lot.unitCost, 0), 0)
  return { revenue, cost, profit: revenue - cost, margin: revenue ? ((revenue - cost) / revenue) * 100 : 0 }
}
