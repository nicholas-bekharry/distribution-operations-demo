import type { Order } from '../types'

export const money = (n: number, decimals = 0) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n)
export const date = (d: string, long = false) => {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d)
  const value = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(d)
  return new Intl.DateTimeFormat('en-CA', long
    ? { year: 'numeric', month: 'long', day: 'numeric' }
    : { month: 'short', day: 'numeric', year: 'numeric' }).format(value)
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
export const orderTotals = (order: Order) => {
  const revenue = order.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  const cost = order.items.reduce((sum, item) => sum + item.fifo.reduce((lotSum, lot) => lotSum + lot.quantity * lot.unitCost, 0), 0)
  return { revenue, cost, profit: revenue - cost, margin: revenue ? ((revenue - cost) / revenue) * 100 : 0 }
}
