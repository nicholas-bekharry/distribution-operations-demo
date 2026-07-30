export const money = (n: number, decimals = 0) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n)
export const date = (d: string, long = false) => new Intl.DateTimeFormat('en-CA', long ? { year: 'numeric', month: 'long', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(d))
export const cn = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ')

