import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowLeft,
  Boxes,
  Check,
  Download,
  Filter,
  History,
  PackagePlus,
  Pencil,
  Search,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Margin,
  Metric,
  PageHeader,
  Spinner,
} from "../components/ui";
import { useAddInventoryLot, useDeleteInventoryLot, useInventory, useOrders, useProducts, useUpdateInventoryLot } from "../hooks/use-data";
import type { InventoryLot, Product } from "../types";
import { date, isTodayOrLater, itemTotals, money, REVENUE_REPORTING_START } from "../utils/format";
import { useAuth } from "../auth";

type CsvValue = string | number;
const INVENTORY_PAGE_SIZE = 20;
const PROFITABILITY_PAGE_SIZE = 20;

function downloadCsv(filename: string, headers: string[], rows: CsvValue[][]) {
  const escapeCell = (value: CsvValue) => {
    const raw = String(value);
    const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function InventoryPage() {
  const { role, can } = useAuth();
  const financials = can("view_financials");
  const { data: products, isLoading } = useProducts(),
    { data: inventory = [] } = useInventory(),
    [q, setQ] = useState(""),
    [stock, setStock] = useState("All"),
    [inventoryPage, setInventoryPage] = useState(1),
    [editing, setEditing] = useState<InventoryLot | null>(null),
    [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  if (isLoading) return <Spinner />;
  const rows = (products || []).filter(
    (p) =>
      (p.name.toLowerCase().includes(q.toLowerCase()) ||
        p.sku.toLowerCase().includes(q.toLowerCase()) ||
        p.description.toLowerCase().includes(q.toLowerCase())) &&
      (stock === "All" ||
        (stock === "Low"
          ? p.stock < p.reorderPoint
          : p.stock >= p.reorderPoint)),
  );
  const inventoryPageCount = Math.max(1, Math.ceil(rows.length / INVENTORY_PAGE_SIZE));
  const currentInventoryPage = Math.min(inventoryPage, inventoryPageCount);
  const paginatedRows = rows.slice(
    (currentInventoryPage - 1) * INVENTORY_PAGE_SIZE,
    currentInventoryPage * INVENTORY_PAGE_SIZE,
  );
  const activeInventory = inventory.filter((lot) => lot.active && !lot.qboPurchaseId);
  const value = (products || []).reduce((a, p) => a + p.stock * p.fifoCost, 0),
    low = (products || []).filter((p) => p.stock < p.reorderPoint).length;
  return (
    <div className="page">
      <PageHeader
        eyebrow="Operations"
        title="Inventory"
        description="Stock levels and FIFO costs are calculated from inventory purchases entered here."
        action={can("manage_inventory") ? <Link to="/inventory/new" className="button"><PackagePlus /> Receive inventory</Link> : undefined}
      />
      <section className="metrics three">
        {financials && <Metric
          label="Inventory value"
          value={money(value)}
          footer="At current FIFO cost"
        />}
        <Metric
          label="Units on hand"
          value={(products || [])
            .reduce((a, p) => a + p.stock, 0)
            .toLocaleString()}
          footer={`Across ${products?.length} products`}
        />
        <Metric
          label="Low stock items"
          value={String(low)}
          footer="Require attention"
        />
      </section>
      <Card className="table-card">
        <div className="table-toolbar">
          <label className="input-search">
            <Search />
            <input
              placeholder="Search products or SKU…"
              value={q}
              onChange={(e) => { setQ(e.target.value); setInventoryPage(1); }}
            />
          </label>
          <select value={stock} onChange={(e) => { setStock(e.target.value); setInventoryPage(1); }}>
            <option>All</option>
            <option>Low</option>
            <option>Healthy</option>
          </select>
          <Button className="outline">
            <Filter /> More filters
          </Button>
          {financials && <Button className="outline" onClick={() => {
            const visibleProductIds = new Set(rows.map((product) => product.id));
            downloadCsv(
              "inventory-and-purchase-history.csv",
              ["Product", "SKU", "Category", "Current stock status", "Current available", "Purchase date", "Supplier", "Quantity purchased", "Price paid per unit", "Remaining from purchase", "Purchase status", "Source"],
              inventory
                .filter((lot) => lot.active && visibleProductIds.has(lot.productId))
                .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt))
                .map((lot) => {
                  const product = products?.find((item) => item.id === lot.productId);
                  return [
                    product?.name || "Unknown product",
                    product?.sku || "",
                    product?.category || "",
                    product ? (product.stock < product.reorderPoint ? "Low stock" : "In stock") : "Unknown",
                    product?.stock ?? 0,
                    lot.purchasedAt.slice(0, 10),
                    lot.supplier,
                    lot.originalQuantity,
                    lot.unitCost.toFixed(2),
                    lot.remainingQuantity,
                    lot.remainingQuantity > 0 ? "In stock" : "Fully used",
                    lot.qboPurchaseId ? "QuickBooks" : "Legacy local record",
                  ];
                }),
            );
          }}>
            <Download /> Download inventory history
          </Button>}
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Stock level</th>
                <th className="num">Available</th>
                {role !== "sales" && <th className="num">FIFO cost</th>}
                {financials && <th className="num">Inventory value</th>}
                {financials && <th aria-label="Price history" />}
              </tr>
            </thead>
            <tbody>
              {paginatedRows.map((p) => (
                <tr key={p.id}>
                  <td>
                    <b>{p.name}</b>
                    <small>{p.sku}</small>
                  </td>
                  <td className="muted">{p.category}</td>
                  <td>
                    <Badge
                      tone={p.stock < p.reorderPoint ? "danger" : "success"}
                    >
                      {p.stock < p.reorderPoint ? "Low stock" : "In stock"}
                    </Badge>
                  </td>
                  <td className="num">
                    {p.stock}
                    <small> units</small>
                  </td>
                  {role !== "sales" && <td className="num">{money(p.fifoCost, 2)}</td>}
                  {financials && <td className="num">{money(p.stock * p.fifoCost)}</td>}
                  {financials && <td className="num">
                    <Button className="outline compact" onClick={() => setHistoryProduct(p)}>
                      <History /> Price history
                    </Button>
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-pagination">
          <span>
            {rows.length ? `${(currentInventoryPage - 1) * INVENTORY_PAGE_SIZE + 1}–${Math.min(currentInventoryPage * INVENTORY_PAGE_SIZE, rows.length)} of ${rows.length}` : "0 products"}
          </span>
          <div>
            <Button className="outline compact" disabled={currentInventoryPage === 1} onClick={() => setInventoryPage((page) => Math.max(1, page - 1))}>Previous</Button>
            <span>Page {currentInventoryPage} of {inventoryPageCount}</span>
            <Button className="outline compact" disabled={currentInventoryPage === inventoryPageCount} onClick={() => setInventoryPage((page) => Math.min(inventoryPageCount, page + 1))}>Next</Button>
          </div>
        </div>
      </Card>
      {role !== "sales" && (
        <Card className="table-card purchase-history">
          <div className="card-head">
            <div>
              <h2>Inventory purchases</h2>
              <p>Application-owned purchase lots are allocated to invoice sales using FIFO by purchase date.</p>
            </div>
            {financials && <Button className="outline" onClick={() => downloadCsv(
              "historical-purchase-prices.csv",
              ["Purchase date", "Product", "SKU", "Supplier", "Original quantity", "Remaining quantity", "Price paid per unit", "Record status", "Source"],
              activeInventory.slice().sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt)).map((lot) => {
                const product = products?.find((item) => item.id === lot.productId);
                return [lot.purchasedAt.slice(0, 10), product?.name || "Unknown product", product?.sku || "", lot.supplier, lot.originalQuantity, lot.remainingQuantity, lot.unitCost.toFixed(2), lot.remainingQuantity > 0 ? "In stock" : "Fully used", lot.qboPurchaseId ? "QuickBooks" : "Legacy local record"];
              }),
            )}><Download /> Download price history</Button>}
          </div>
          <div className="table-scroll">
            <table>
              <thead><tr><th>Purchase date</th><th>Product</th><th>Supplier</th><th className="num">Original</th><th className="num">Remaining</th><th className="num">Unit cost</th>{can("manage_inventory") && <th aria-label="Actions" />}</tr></thead>
              <tbody>{activeInventory.slice().sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt)).map((lot) => {
                const product = products?.find((item) => item.id === lot.productId)
                return <tr key={lot.id}>
                  <td>{date(lot.purchasedAt, true)}</td>
                  <td><b>{product?.name || "Unknown product"}</b><small>{product?.sku}</small></td>
                  <td>{lot.supplier}</td>
                  <td className="num">{lot.originalQuantity}</td>
                  <td className="num">{lot.remainingQuantity}</td>
                  <td className="num">{money(lot.unitCost, 2)}</td>
                  {can("manage_inventory") && <td className="num"><Button className="outline compact" onClick={() => setEditing(lot)}><Pencil /> Edit</Button></td>}
                </tr>
              })}</tbody>
            </table>
          </div>
        </Card>
      )}
      {historyProduct && (
        <PriceHistoryDialog
          product={historyProduct}
          lots={activeInventory.filter((lot) => lot.productId === historyProduct.id)}
          onClose={() => setHistoryProduct(null)}
        />
      )}
      {editing && <EditPurchaseDialog key={editing.id} lot={editing} products={products || []} onClose={() => setEditing(null)} />}
    </div>
  );
}

const purchaseSchema = z.object({
  supplier: z.string().trim().min(2, "Enter a supplier"),
  productId: z.string().min(1, "Select a product"),
  quantity: z.number().int().positive("Enter a valid quantity"),
  cost: z.number().positive("Enter a valid cost"),
  purchaseDate: z.string().min(1, "Select a purchase date"),
});
type PurchaseForm = z.infer<typeof purchaseSchema>;

function EditPurchaseDialog({ lot, products, onClose }: { lot: InventoryLot; products: Product[]; onClose: () => void }) {
  const updateLot = useUpdateInventoryLot();
  const deleteLot = useDeleteInventoryLot();
  const consumed = lot.originalQuantity - lot.remainingQuantity;
  const { register, handleSubmit, formState: { errors } } = useForm<PurchaseForm>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: { supplier: lot.supplier, productId: lot.productId, quantity: lot.originalQuantity, cost: lot.unitCost, purchaseDate: lot.purchasedAt.slice(0, 10) },
  });
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="edit-purchase-title">
      <div className="modal-head"><div><h2 id="edit-purchase-title">Edit inventory purchase</h2><p>FIFO allocations are recalculated automatically after saving.</p></div><Button className="icon-button" aria-label="Close" onClick={onClose}><X /></Button></div>
      <form onSubmit={handleSubmit(async (values) => { await updateLot.mutateAsync({ id: lot.id, ...values }); onClose(); })}>
        <div className="form-grid">
          <label>Supplier<input {...register("supplier")} />{errors.supplier && <em>{errors.supplier.message}</em>}</label>
          <label>Product<select {...register("productId")} disabled={consumed > 0}>{products.map((product) => <option value={product.id} key={product.id}>{product.name} · {product.sku}</option>)}</select>{consumed > 0 && <small>Cannot change after units have been allocated.</small>}</label>
          <label>Original quantity<input type="number" min={Math.max(1, consumed)} {...register("quantity", { valueAsNumber: true })} />{errors.quantity && <em>{errors.quantity.message}</em>}<small>{consumed} units allocated to invoices.</small></label>
          <label>Cost per unit<input type="number" min="0.01" step="0.01" {...register("cost", { valueAsNumber: true })} />{errors.cost && <em>{errors.cost.message}</em>}</label>
          <label>Purchase date<input type="date" {...register("purchaseDate")} />{errors.purchaseDate && <em>{errors.purchaseDate.message}</em>}</label>
        </div>
        {(updateLot.error || deleteLot.error) && <div className="form-error">{updateLot.error?.message || deleteLot.error?.message}</div>}
        <div className="form-actions"><Button type="button" className="outline" disabled={deleteLot.isPending} onClick={async () => { if (window.confirm("Delete this inventory purchase? FIFO allocations will be rebuilt.")) { await deleteLot.mutateAsync(lot.id); onClose(); } }}><Trash2 /> Delete</Button><Button type="button" className="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={updateLot.isPending}><Check /> {updateLot.isPending ? "Saving…" : "Save changes"}</Button></div>
      </form>
    </section>
  </div>;
}

export function AddPurchasePage() {
  const { data: products = [] } = useProducts();
  const addLot = useAddInventoryLot();
  const [created, setCreated] = useState<PurchaseForm | null>(null);
  const [productSearch, setProductSearch] = useState("");
  const [showProductSuggestions, setShowProductSuggestions] = useState(false);
  const { register, handleSubmit, control, setValue, formState: { errors } } = useForm<PurchaseForm>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: { supplier: "", productId: "", quantity: 1, cost: 0, purchaseDate: new Date().toISOString().slice(0, 10) },
  });
  const values = useWatch({ control });
  const product = products.find((item) => item.id === values.productId);
  const productSuggestions = productSearch.trim()
    ? products.filter((item) =>
        [item.name, item.sku, item.description].some((value) =>
          value.toLowerCase().includes(productSearch.trim().toLowerCase()),
        ),
      ).slice(0, 12)
    : [];
  if (created) return <div className="page narrow"><div className="success-panel"><span><Check /></span><h1>Inventory purchase added</h1><p>The FIFO lot was created and all affected invoice costs were recalculated.</p><Card><div><small>Product</small><b>{products.find((item) => item.id === created.productId)?.name}</b></div><div><small>Lot</small><b>{created.quantity} units × {money(created.cost, 2)}</b></div><div><small>Total value</small><b>{money(created.quantity * created.cost, 2)}</b></div><div><small>Purchase date</small><b>{date(created.purchaseDate, true)}</b></div></Card><Link className="button" to="/inventory">Return to inventory</Link></div></div>;
  return <div className="page narrow">
    <Link className="back" to="/inventory"><ArrowLeft /> Inventory</Link>
    <PageHeader title="Receive inventory" description="Record received inventory as a dated FIFO cost layer." />
    <form onSubmit={handleSubmit(async (input) => { await addLot.mutateAsync(input); setCreated(input); })}>
      <Card className="form-card">
        <div className="form-section"><div className="form-icon"><Boxes /></div><div><h2>Purchase details</h2><p>The purchase date controls when these units become available for FIFO allocation.</p></div></div>
        <div className="form-grid">
          <label>Supplier<input {...register("supplier")} placeholder="Supplier name" />{errors.supplier && <em>{errors.supplier.message}</em>}</label>
          <div className="form-field">
            <label htmlFor="inventory-product-search">Product</label>
            <div className="product-search-input">
              <Search />
              <input
                id="inventory-product-search"
                type="search"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={showProductSuggestions && Boolean(productSearch.trim())}
                aria-controls="inventory-product-suggestions"
                value={productSearch}
                placeholder="Search by product name or SKU"
                autoComplete="off"
                onFocus={() => setShowProductSuggestions(true)}
                onChange={(event) => {
                  setProductSearch(event.target.value);
                  setShowProductSuggestions(true);
                  setValue("productId", "", { shouldValidate: true });
                }}
              />
            </div>
            {showProductSuggestions && productSearch.trim() && (
              <div className="product-search-results" id="inventory-product-suggestions" role="listbox">
                {productSuggestions.map((item) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={item.id === values.productId}
                    key={item.id}
                    onClick={() => {
                      setProductSearch(`${item.name} · ${item.sku}`);
                      setValue("productId", item.id, { shouldValidate: true });
                      setShowProductSuggestions(false);
                    }}
                  >
                    <b>{item.name} <span>· {item.sku}</span></b>
                    {item.description && <small>{item.description}</small>}
                  </button>
                ))}
                {!productSuggestions.length && <p>No matching products.</p>}
              </div>
            )}
            <input type="hidden" {...register("productId")} />
            {errors.productId && <em>{errors.productId.message}</em>}
          </div>
          <label>Quantity<div className="input-suffix"><input type="number" min="1" {...register("quantity", { valueAsNumber: true })} /><span>units</span></div>{errors.quantity && <em>{errors.quantity.message}</em>}</label>
          <label>Cost per unit<div className="input-prefix"><span>$</span><input type="number" min="0.01" step="0.01" {...register("cost", { valueAsNumber: true })} /><i>CAD</i></div>{errors.cost && <em>{errors.cost.message}</em>}</label>
          <label>Purchase date<input type="date" {...register("purchaseDate")} />{errors.purchaseDate && <em>{errors.purchaseDate.message}</em>}</label>
        </div>
        {product && <div className="lot-preview"><div><span className="lot-icon"><PackagePlus /></span><div><b>FIFO lot preview</b><p>Older dated inventory is consumed first.</p></div></div><dl><div><dt>Product</dt><dd>{product.name}</dd></div><div><dt>Quantity</dt><dd>{values.quantity || 0} units</dd></div><div><dt>Unit cost</dt><dd>{money(values.cost || 0, 2)}</dd></div><div><dt>Total value</dt><dd>{money((values.quantity || 0) * (values.cost || 0), 2)}</dd></div></dl></div>}
      </Card>
      {addLot.error && <div className="form-error">{addLot.error.message}</div>}
      <div className="form-actions"><Link className="button outline" to="/inventory">Cancel</Link><Button type="submit" disabled={addLot.isPending}><Check /> {addLot.isPending ? "Receiving…" : "Receive inventory"}</Button></div>
    </form>
  </div>;
}

function PriceHistoryDialog({ product, lots, onClose }: { product: Product; lots: InventoryLot[]; onClose: () => void }) {
  const purchases = lots.slice().sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt))

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="price-history-title">
      <div className="modal-head">
        <div>
          <h2 id="price-history-title">Purchase price history</h2>
          <p>{product.name} · {product.sku}</p>
        </div>
        <div className="modal-head-actions">
          <Button className="outline" onClick={() => downloadCsv(
            `${product.sku.replace(/[^a-z0-9_-]+/gi, "-")}-price-history.csv`,
            ["Purchase date", "Product", "SKU", "Supplier", "Quantity", "Price paid per unit", "Remaining quantity", "Status", "Source"],
            purchases.map((lot) => [lot.purchasedAt.slice(0, 10), product.name, product.sku, lot.supplier, lot.originalQuantity, lot.unitCost.toFixed(2), lot.remainingQuantity, lot.remainingQuantity > 0 ? "In stock" : "Fully used", lot.qboPurchaseId ? "QuickBooks" : "Legacy local record"]),
          )}><Download /> Download CSV</Button>
          <Button className="icon-button" aria-label="Close" onClick={onClose}><X /></Button>
        </div>
      </div>
      {purchases.length ? <div className="table-scroll">
        <table>
          <thead><tr><th>Purchase date</th><th>Supplier</th><th className="num">Quantity</th><th className="num">Price paid per unit</th><th>Status</th></tr></thead>
          <tbody>{purchases.map((lot) => <tr key={lot.id}>
            <td>{date(lot.purchasedAt, true)}</td>
            <td>{lot.supplier}</td>
            <td className="num">{lot.originalQuantity}</td>
            <td className="num"><b>{money(lot.unitCost, 2)}</b></td>
            <td><Badge tone={lot.remainingQuantity > 0 ? "success" : undefined}>{lot.remainingQuantity > 0 ? `${lot.remainingQuantity} remaining` : "Fully used"}</Badge></td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="empty-state"><History /><h3>No purchase history</h3><p>No inventory purchases have been recorded for this product yet.</p></div>}
    </section>
  </div>
}

export function ProfitabilityPage() {
  const { data: products = [], isLoading } = useProducts(),
    { data: orders = [] } = useOrders(),
    [q, setQ] = useState(""),
    [sort, setSort] = useState("profit"),
    [profitabilityPage, setProfitabilityPage] = useState(1);
  const reportingStart = REVENUE_REPORTING_START;
  const reportingOrders = useMemo(
    () => orders.filter((order) => isTodayOrLater(order.date, reportingStart)),
    [orders, reportingStart],
  );
  const rows = useMemo(
    () =>
      products
        .map((p) => {
          const items = reportingOrders
              .flatMap((o) => o.items)
              .filter((i) => i.productId === p.id),
            totals = items.reduce((sum, item) => {
              const current = itemTotals(item);
              return {
                units: sum.units + current.quantity,
                revenue: sum.revenue + current.revenue,
                cost: sum.cost + current.cost,
              };
            }, { units: 0, revenue: 0, cost: 0 }),
            { units, revenue, cost } = totals;
          return {
            p,
            units,
            revenue,
            cost,
            profit: revenue - cost,
            margin: revenue ? ((revenue - cost) / revenue) * 100 : 0,
          };
        })
        .filter((x) => x.p.name.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) =>
          sort === "margin"
            ? b.margin - a.margin
            : sort === "revenue"
              ? b.revenue - a.revenue
              : b.profit - a.profit,
        ),
    [products, reportingOrders, q, sort],
  );
  if (isLoading) return <Spinner />;
  const profitabilityPageCount = Math.max(1, Math.ceil(rows.length / PROFITABILITY_PAGE_SIZE));
  const currentProfitabilityPage = Math.min(profitabilityPage, profitabilityPageCount);
  const paginatedProfitabilityRows = rows.slice(
    (currentProfitabilityPage - 1) * PROFITABILITY_PAGE_SIZE,
    currentProfitabilityPage * PROFITABILITY_PAGE_SIZE,
  );
  const total = rows.reduce(
    (a, r) => ({ revenue: a.revenue + r.revenue, cost: a.cost + r.cost }),
    { revenue: 0, cost: 0 },
  );
  return (
    <div className="page">
      <PageHeader
        eyebrow="Analytics"
        title="Product profitability"
        description={`Revenue and FIFO profitability from ${reportingStart} forward.`}
        action={<Button className="outline">Export CSV</Button>}
      />
      <section className="metrics three">
        <Metric label="Product revenue" value={money(total.revenue)} />
        <Metric label="FIFO cost" value={money(total.cost)} />
        <Metric
          label="Gross profit"
          value={money(total.revenue - total.cost)}
          intent={total.revenue - total.cost < 0 ? "negative" : "positive"}
          footer={`${total.revenue ? (((total.revenue - total.cost) / total.revenue) * 100).toFixed(1) : 0}% blended margin`}
        />
      </section>
      <Card className="table-card">
        <div className="table-toolbar">
          <label className="input-search">
            <Search />
            <input
              placeholder="Search products…"
              value={q}
              onChange={(e) => { setQ(e.target.value); setProfitabilityPage(1); }}
            />
          </label>
          <select>
            <option>Jan 1 – Jan 31, 2026</option>
            <option>Last 90 days</option>
            <option>Year to date</option>
          </select>
          <select value={sort} onChange={(e) => { setSort(e.target.value); setProfitabilityPage(1); }}>
            <option value="profit">Sort: Highest profit</option>
            <option value="margin">Sort: Highest margin</option>
            <option value="revenue">Sort: Revenue</option>
          </select>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th className="num">Units sold</th>
                <th className="num">Revenue</th>
                <th className="num">FIFO cost</th>
                <th className="num">Profit</th>
                <th className="num">Margin</th>
                <th>Profit contribution</th>
              </tr>
            </thead>
            <tbody>
              {paginatedProfitabilityRows.map((r) => (
                <tr key={r.p.id}>
                  <td>
                    <b>{r.p.name}</b>
                    <small>{r.p.sku}</small>
                  </td>
                  <td className="num">{r.units}</td>
                  <td className="num">{money(r.revenue)}</td>
                  <td className="num">{money(r.cost)}</td>
                  <td className={`num ${r.profit < 0 ? "loss" : "profit"}`}>{money(r.profit)}</td>
                  <td className="num">
                    <Margin value={r.margin} />
                  </td>
                  <td>
                    <div className={`bar ${r.profit < 0 ? "loss-bar" : ""}`}>
                      <i
                        style={{
                          width: `${Math.max(5, (r.profit / (rows[0]?.profit || 1)) * 100)}%`,
                        }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-pagination">
          <span>
            {rows.length ? `${(currentProfitabilityPage - 1) * PROFITABILITY_PAGE_SIZE + 1}–${Math.min(currentProfitabilityPage * PROFITABILITY_PAGE_SIZE, rows.length)} of ${rows.length}` : "0 products"}
          </span>
          <div>
            <Button className="outline compact" disabled={currentProfitabilityPage === 1} onClick={() => setProfitabilityPage((page) => Math.max(1, page - 1))}>Previous</Button>
            <span>Page {currentProfitabilityPage} of {profitabilityPageCount}</span>
            <Button className="outline compact" disabled={currentProfitabilityPage === profitabilityPageCount} onClick={() => setProfitabilityPage((page) => Math.min(profitabilityPageCount, page + 1))}>Next</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

export function ProductsPage() {
  const { can } = useAuth();
  const financials = can("view_financials");
  const { data: products = [], isLoading } = useProducts();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const normalizedQuery = query.trim().toLowerCase();
  const filteredProducts = products.filter((product) =>
    [product.name, product.sku, product.category, product.description].some((value) =>
      (value || "").toLowerCase().includes(normalizedQuery),
    ),
  );
  const selectedProduct =
    products.find((product) => product.id === selectedId) || products[0];
  if (isLoading) return <Spinner />;
  return (
    <div className="page">
      <PageHeader
        eyebrow="Catalog"
        title="Products"
        description="Read-only product information and standard prices synchronized from QuickBooks."
      />
      <div className="products-split">
        <Card className="product-list-window">
          <div className="product-list-toolbar">
            <label className="input-search">
              <Search />
              <input
                type="search"
                placeholder="Search products…"
                aria-label="Search products"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <small>{filteredProducts.length} products</small>
          </div>
          <div className="product-list" role="list">
            {filteredProducts.map((product) => (
              <button
                type="button"
                role="listitem"
                className={product.id === selectedProduct?.id ? "selected" : ""}
                aria-pressed={product.id === selectedProduct?.id}
                key={product.id}
                onClick={() => setSelectedId(product.id)}
              >
                <span className="product-tile">{product.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span>
                <span className="product-list-copy">
                  <b>{product.name}</b>
                  <small>{product.sku} · {product.category}</small>
                  <span>{product.description || "No description provided."}</span>
                </span>
              </button>
            ))}
            {!filteredProducts.length && (
              <div className="product-list-empty">No products match “{query}”.</div>
            )}
          </div>
        </Card>

        <Card className="product-detail-window">
          {selectedProduct ? (
            <>
              <header className="product-detail-head">
                <div className="product-tile product-tile-large">{selectedProduct.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</div>
                <div>
                  <span className="eyebrow">Product details</span>
                  <h2>{selectedProduct.name}</h2>
                  <p>{selectedProduct.sku} · {selectedProduct.category}</p>
                </div>
                <Badge tone={selectedProduct.stock < selectedProduct.reorderPoint ? "danger" : "success"}>
                  {selectedProduct.stock < selectedProduct.reorderPoint ? "Low stock" : "In stock"}
                </Badge>
              </header>
              <section className="product-detail-description" aria-label="Product description">
                <h3>Description</h3>
                <p>{selectedProduct.description || "No description provided."}</p>
              </section>
              <dl className="product-detail-stats">
                <div><dt>Units in stock</dt><dd>{selectedProduct.stock.toLocaleString()}</dd></div>
                <div><dt>Reorder point</dt><dd>{selectedProduct.reorderPoint.toLocaleString()}</dd></div>
                {financials && <div><dt>Current FIFO cost</dt><dd>{money(selectedProduct.fifoCost, 2)}</dd></div>}
              </dl>
            </>
          ) : (
            <div className="product-list-empty">No products are available.</div>
          )}
        </Card>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { displayName, roleLabel, user } = useAuth();
  const initials = displayName.split(/\s|@/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
  return (
    <div className="page settings-page">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Manage your profile, company, and connected services."
      />
      <div className="settings-layout">
        <nav>
          <a className="active">
            <UserRound /> Profile
          </a>
        </nav>
        <div className="settings-content">
          <Card>
            <div className="settings-head">
              <div>
                <h2>User profile</h2>
                <p>Your personal information and account preferences.</p>
              </div>
            </div>
            <div className="profile-row">
              <span>{initials}</span>
              <div>
                <b>{displayName}</b>
                <p>{user?.email}</p>
              </div>
            </div>
            <div className="form-grid">
              <label>
                Full name
                <input value={displayName} disabled readOnly />
              </label>
              <label>
                Email address
                <input value={user?.email || ""} disabled readOnly />
              </label>
              <label>
                Role
                <input value={roleLabel} disabled readOnly />
              </label>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
