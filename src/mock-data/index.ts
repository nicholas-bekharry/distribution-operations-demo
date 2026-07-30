import type { Customer, InventoryLot, Order, Product } from '../types'

export const products: Product[] = [
  ['p1','Copper Pipe 1/2"','CP-100','Pipe & tubing',350,120,12.8,25],
  ['p2','Brass Ball Valve','BV-220','Valves',42,60,34.2,68],
  ['p3','PEX Tubing 100ft','PX-310','Pipe & tubing',185,80,38.4,72],
  ['p4','PVC Elbow 90°','PE-090','Fittings',28,75,2.15,6.5],
  ['p5','Pressure Regulator','PR-440','Controls',96,30,46.8,89],
  ['p6','Sump Pump 1/2HP','SP-500','Pumps',17,20,128,229],
  ['p7','Pipe Hanger 2"','PH-200','Hardware',640,150,1.85,4.75],
  ['p8','Check Valve 1"','CV-110','Valves',73,40,21.4,49],
  ['p9','Drain Assembly','DA-330','Drainage',112,45,18.75,42],
  ['p10','Thermostatic Mixer','TM-800','Controls',31,25,94,179],
  ['p11','Copper Tee 3/4"','CT-075','Fittings',210,80,4.4,10.5],
  ['p12','Expansion Tank 2G','ET-200','Tanks',22,18,41,78],
].map(([id,name,sku,category,stock,reorderPoint,fifoCost,avgPrice]) => ({id,name,sku,category,stock,reorderPoint,fifoCost,avgPrice} as Product))

export const customers: Customer[] = [
  ['c1','Demo Plumbing Inc.','Toronto, Ontario','orders@example.invalid','(416) 555-0142','2024-01-12'],
  ['c2','Demo Mechanical','Vaughan, Ontario','ap@example.invalid','(905) 555-0187','2023-08-03'],
  ['c3','Demo Heating & Air','Mississauga, Ontario','purchasing@example.invalid','(647) 555-0119','2024-04-22'],
  ['c4','Demo Contractors','Oakville, Ontario','office@example.invalid','(289) 555-0163','2022-11-17'],
  ['c5','Demo Property Group','Markham, Ontario','maintenance@example.invalid','(905) 555-0128','2025-02-05'],
  ['c6','Demo Plumbing Co.','Barrie, Ontario','dispatch@example.invalid','(705) 555-0191','2023-05-19'],
  ['c7','Demo Developments','Hamilton, Ontario','ap@example.invalid','(905) 555-0155','2024-09-14'],
  ['c8','Demo Facility Services','Toronto, Ontario','procurement@example.invalid','(416) 555-0174','2022-06-28'],
  ['c9','Demo Renovations','Burlington, Ontario','hello@example.invalid','(289) 555-0136','2025-01-09'],
  ['c10','Demo Home Systems','Kingston, Ontario','sales@example.invalid','(613) 555-0108','2024-03-31'],
].map(([id,name,location,email,phone,since]) => ({id,name,location,email,phone,since}))

const status: Order['status'][] = ['Paid','Paid','Paid','Pending','Paid','Paid','Overdue']
export const orders: Order[] = Array.from({ length: 50 }, (_, i) => {
  const customerId = `c${(i % 10) + 1}`
  const count = 2 + (i % 3)
  const items = Array.from({ length: count }, (_, j) => {
    const product = products[(i * 3 + j) % products.length]
    const quantity = 8 + ((i * 13 + j * 17) % 65)
    const first = Math.ceil(quantity * .6)
    return { productId: product.id, quantity, unitPrice: product.avgPrice * (1 + ((i % 3) - 1) * .025), fifo: [
      { lotId: `${product.id}-a`, label: 'January purchase lot', quantity: first, unitCost: product.fifoCost * .94 },
      { lotId: `${product.id}-b`, label: 'March purchase lot', quantity: quantity - first, unitCost: product.fifoCost * 1.09 },
    ]}
  })
  return { id: `o${1045 - i}`, number: `INV-${1045 - i}`, customerId, date: new Date(2026, 0, 12 - i).toISOString(), status: status[i % status.length], items }
})

export const inventoryLots: InventoryLot[] = products.flatMap((p, i) => [
  { id: `${p.id}-a`, productId: p.id, purchasedAt: '2026-01-05', originalQuantity: 200 + i * 10, remainingQuantity: Math.round(p.stock * .38), unitCost: p.fifoCost * .94, supplier: 'Demo Supply Co.' },
  { id: `${p.id}-b`, productId: p.id, purchasedAt: '2026-03-10', originalQuantity: 300 + i * 8, remainingQuantity: Math.round(p.stock * .62), unitCost: p.fifoCost * 1.09, supplier: i % 2 ? 'Demo Supply Partners' : 'Demo Trade Supply' },
])

export const orderTotals = (order: Order) => {
  const revenue = order.items.reduce((s, x) => s + x.quantity * x.unitPrice, 0)
  const cost = order.items.reduce((s, x) => s + x.fifo.reduce((a, l) => a + l.quantity * l.unitCost, 0), 0)
  return { revenue, cost, profit: revenue - cost, margin: revenue ? (revenue - cost) / revenue * 100 : 0 }
}

