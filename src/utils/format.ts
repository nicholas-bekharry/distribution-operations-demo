import type { Order, OrderItem } from '../types'

export const REVENUE_REPORTING_START = '2026-08-17'

export const money = (n: number, decimals = 0) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n)
export const date = (d: string, long = false) => {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d)
  const value = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(d)
  return new Intl.DateTimeFormat('en-CA', long
    ? { timeZone: 'America/Toronto', year: 'numeric', month: 'long', day: 'numeric' }
    : { timeZone: 'America/Toronto', month: 'short', day: 'numeric', year: 'numeric' }).format(value)
}
export const torontoDate = (value = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}
export const isTodayOrLater = (value: string, today = torontoDate()) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value >= today
  const parsed = new Date(value)
  return !Number.isNaN(parsed.getTime()) && torontoDate(parsed) >= today
}
export const cn = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ')
export const itemTotals = (item: OrderItem) => {
  const quantity = item.quantity
  const revenue = quantity * item.unitPrice
  const cost = item.fifo.reduce((sum, lot) => sum + lot.quantity * lot.unitCost, 0)
  return { quantity, revenue, cost, profit: revenue - cost }
}
export const orderTotals = (order: Order) => {
  const totals = order.items.reduce((sum, item) => {
    const current = itemTotals(item)
    return { revenue: sum.revenue + current.revenue, cost: sum.cost + current.cost }
  }, { revenue: 0, cost: 0 })
  const { revenue, cost } = totals
  return { revenue, cost, profit: revenue - cost, margin: revenue ? ((revenue - cost) / revenue) * 100 : 0 }
}
