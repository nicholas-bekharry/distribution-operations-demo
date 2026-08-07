import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowLeft,
  Boxes,
  Check,
  Filter,
  PackagePlus,
  Pencil,
  Search,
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
import { useAddInventoryLot, useInventory, useOrders, useProducts, useUpdateInventoryLot } from "../hooks/use-data";
import type { InventoryLot, Product } from "../types";
import { date, money } from "../utils/format";
import { useAuth } from "../auth";

export function InventoryPage() {
  const { role, can } = useAuth();
  const financials = can("view_financials");
  const { data: products, isLoading } = useProducts(),
    { data: inventory = [] } = useInventory(),
    [q, setQ] = useState(""),
    [stock, setStock] = useState("All"),
    [editing, setEditing] = useState<InventoryLot | null>(null);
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
  const value = (products || []).reduce((a, p) => a + p.stock * p.fifoCost, 0),
    low = (products || []).filter((p) => p.stock < p.reorderPoint).length;
  return (
    <div className="page">
      <PageHeader
        eyebrow="Operations"
        title="Inventory"
        description="Monitor stock levels, FIFO valuation, and replenishment needs."
        action={role !== "sales" ? (
          <Link to="/inventory/new" className="button">
            <PackagePlus /> Add inventory purchase
          </Link>
        ) : undefined}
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
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <select value={stock} onChange={(e) => setStock(e.target.value)}>
            <option>All</option>
            <option>Low</option>
            <option>Healthy</option>
          </select>
          <Button className="outline">
            <Filter /> More filters
          </Button>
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
                <th className="num">Avg. selling price</th>
                {financials && <th className="num">Margin</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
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
                  <td className="num">{money(p.avgPrice, 2)}</td>
                  {financials && <td className="num">
                    <Margin
                      value={((p.avgPrice - p.fifoCost) / p.avgPrice) * 100}
                    />
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {role !== "sales" && (
        <Card className="table-card purchase-history">
          <div className="card-head">
            <div>
              <h2>Inventory purchases</h2>
              <p>Review and correct individual FIFO lots.</p>
            </div>
          </div>
          <div className="table-scroll">
            <table>
              <thead><tr><th>Purchase date</th><th>Product</th><th>Supplier</th><th className="num">Original</th><th className="num">Remaining</th><th className="num">Unit cost</th><th aria-label="Actions" /></tr></thead>
              <tbody>{inventory.slice().sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt)).map((lot) => {
                const product = products?.find((item) => item.id === lot.productId)
                return <tr key={lot.id}>
                  <td>{date(lot.purchasedAt, true)}</td>
                  <td><b>{product?.name || "Unknown product"}</b><small>{product?.sku}</small></td>
                  <td>{lot.supplier}</td>
                  <td className="num">{lot.originalQuantity}</td>
                  <td className="num">{lot.remainingQuantity}</td>
                  <td className="num">{money(lot.unitCost, 2)}</td>
                  <td className="num"><Button className="outline compact" onClick={() => setEditing(lot)}><Pencil /> Edit</Button></td>
                </tr>
              })}</tbody>
            </table>
          </div>
        </Card>
      )}
      {editing && <EditPurchaseDialog key={editing.id} lot={editing} products={products || []} onClose={() => setEditing(null)} />}
    </div>
  );
}

const purchaseSchema = z.object({
  supplier: z.string().min(2, "Select a supplier"),
  productId: z.string().min(1, "Select a product"),
  quantity: z.number().int().positive("Enter a valid quantity"),
  cost: z.number().positive("Enter a valid cost"),
  purchaseDate: z.string().min(1, "Select a purchase date"),
});
type PurchaseForm = z.infer<typeof purchaseSchema>;

function EditPurchaseDialog({ lot, products, onClose }: { lot: InventoryLot; products: Product[]; onClose: () => void }) {
  const updateLot = useUpdateInventoryLot()
  const consumed = lot.originalQuantity - lot.remainingQuantity
  const { register, handleSubmit, formState: { errors } } = useForm<PurchaseForm>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: { supplier: lot.supplier, productId: lot.productId, quantity: lot.originalQuantity, cost: lot.unitCost, purchaseDate: lot.purchasedAt.slice(0, 10) },
  })
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="edit-purchase-title">
      <div className="modal-head"><div><h2 id="edit-purchase-title">Edit inventory purchase</h2><p>Correct the FIFO lot while preserving any units already sold.</p></div><Button className="icon-button" aria-label="Close" onClick={onClose}><X /></Button></div>
      <form onSubmit={handleSubmit(async (values) => { await updateLot.mutateAsync({ id: lot.id, ...values }); onClose() })}>
        <div className="form-grid">
          <label>Supplier<input {...register("supplier")} />{errors.supplier && <em>{errors.supplier.message}</em>}</label>
          <label>Product<select {...register("productId")} aria-disabled={consumed > 0}>{products.map((product) => <option value={product.id} key={product.id}>{product.name} · {product.sku}</option>)}</select>{consumed > 0 && <small>Cannot be changed because this lot has sales.</small>}</label>
          <label>Original quantity<input type="number" min={Math.max(1, consumed)} {...register("quantity", { valueAsNumber: true })} />{errors.quantity && <em>{errors.quantity.message}</em>}<small>{consumed} units have already been sold.</small></label>
          <label>Cost per unit<input type="number" min="0.01" step="0.01" {...register("cost", { valueAsNumber: true })} />{errors.cost && <em>{errors.cost.message}</em>}</label>
          <label>Purchase date<input type="date" {...register("purchaseDate")} />{errors.purchaseDate && <em>{errors.purchaseDate.message}</em>}</label>
        </div>
        {updateLot.error && <div className="form-error">{updateLot.error.message}</div>}
        <div className="form-actions"><Button type="button" className="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={updateLot.isPending}><Check /> {updateLot.isPending ? "Saving…" : "Save changes"}</Button></div>
      </form>
    </section>
  </div>
}

export function AddPurchasePage() {
  const { data: products = [] } = useProducts(),
    [created, setCreated] = useState<PurchaseForm | null>(null),
    addInventoryLot = useAddInventoryLot();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<PurchaseForm>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: {
      supplier: "",
      productId: "p1",
      quantity: 500,
      cost: 12.5,
      purchaseDate: new Date().toISOString().slice(0, 10),
    },
  });
  const values = useWatch({ control }),
    product = products.find((p) => p.id === values.productId);
  if (created)
    return (
      <div className="page narrow">
        <div className="success-panel">
          <span>
            <Check />
          </span>
          <h1>Inventory purchase added</h1>
          <p>A new FIFO lot has been created and is ready to be received.</p>
          <Card>
            <div>
              <small>Product</small>
              <b>{products.find((p) => p.id === created.productId)?.name}</b>
            </div>
            <div>
              <small>New inventory lot</small>
              <b>
                {created.quantity} units × {money(created.cost, 2)}
              </b>
            </div>
            <div>
              <small>Total value</small>
              <b>{money(created.quantity * created.cost, 2)}</b>
            </div>
            <div>
              <small>Purchase date</small>
              <b>{date(created.purchaseDate, true)}</b>
            </div>
          </Card>
          <Link className="button" to="/inventory">
            Return to inventory
          </Link>
        </div>
      </div>
    );
  return (
    <div className="page narrow">
      <Link className="back" to="/inventory">
        <ArrowLeft /> Inventory
      </Link>
      <PageHeader
        title="Add inventory purchase"
        description="Record a purchase and create a new FIFO inventory lot."
      />
      <form onSubmit={handleSubmit(async (input) => { await addInventoryLot.mutateAsync(input); setCreated(input) })}>
        <Card className="form-card">
          <div className="form-section">
            <div className="form-icon">
              <Boxes />
            </div>
            <div>
              <h2>Purchase details</h2>
              <p>Enter the supplier invoice information.</p>
            </div>
          </div>
          <div className="form-grid">
            <label>
              Supplier
              <input {...register("supplier")} placeholder="Supplier name" />
              {errors.supplier && <em>{errors.supplier.message}</em>}
            </label>
            <label>
              Product
              <select {...register("productId")}>
                {products.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name} · {p.sku}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Quantity
              <div className="input-suffix">
                <input
                  type="number"
                  {...register("quantity", { valueAsNumber: true })}
                />
                <span>units</span>
              </div>
              {errors.quantity && <em>{errors.quantity.message}</em>}
            </label>
            <label>
              Cost per unit
              <div className="input-prefix">
                <span>$</span>
                <input
                  type="number"
                  step=".01"
                  {...register("cost", { valueAsNumber: true })}
                />
                <i>CAD</i>
              </div>
              {errors.cost && <em>{errors.cost.message}</em>}
            </label>
            <label>
              Purchase date
              <input type="date" {...register("purchaseDate")} />
            </label>
          </div>
          {product && (
            <div className="lot-preview">
              <div>
                <span className="lot-icon">
                  <PackagePlus />
                </span>
                <div>
                  <b>New FIFO lot preview</b>
                  <p>
                    This lot enters the inventory queue after existing stock.
                  </p>
                </div>
              </div>
              <dl>
                <div>
                  <dt>Product</dt>
                  <dd>{product.name}</dd>
                </div>
                <div>
                  <dt>Quantity</dt>
                  <dd>{values.quantity || 0} units</dd>
                </div>
                <div>
                  <dt>Unit cost</dt>
                  <dd>{money(values.cost || 0, 2)}</dd>
                </div>
                <div>
                  <dt>Total value</dt>
                  <dd>
                    {money((values.quantity || 0) * (values.cost || 0), 2)}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </Card>
        <div className="form-actions">
          <Link className="button outline" to="/inventory">
            Cancel
          </Link>
          <Button type="submit">
            <Check /> Add inventory purchase
          </Button>
        </div>
      </form>
    </div>
  );
}

export function ProfitabilityPage() {
  const { data: products = [], isLoading } = useProducts(),
    { data: orders = [] } = useOrders(),
    [q, setQ] = useState(""),
    [sort, setSort] = useState("profit");
  const rows = useMemo(
    () =>
      products
        .map((p) => {
          const items = orders
              .flatMap((o) => o.items)
              .filter((i) => i.productId === p.id),
            units = items.reduce((a, i) => a + i.quantity, 0),
            revenue = items.reduce((a, i) => a + i.quantity * i.unitPrice, 0),
            cost = items.reduce(
              (a, i) =>
                a + i.fifo.reduce((x, l) => x + l.quantity * l.unitCost, 0),
              0,
            );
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
    [products, orders, q, sort],
  );
  if (isLoading) return <Spinner />;
  const total = rows.reduce(
    (a, r) => ({ revenue: a.revenue + r.revenue, cost: a.cost + r.cost }),
    { revenue: 0, cost: 0 },
  );
  return (
    <div className="page">
      <PageHeader
        eyebrow="Analytics"
        title="Product profitability"
        description="Understand which products create the most value using true FIFO costs."
        action={<Button className="outline">Export CSV</Button>}
      />
      <section className="metrics three">
        <Metric label="Product revenue" value={money(total.revenue)} />
        <Metric label="FIFO cost" value={money(total.cost)} />
        <Metric
          label="Gross profit"
          value={money(total.revenue - total.cost)}
          intent="positive"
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
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <select>
            <option>Jan 1 – Jan 31, 2026</option>
            <option>Last 90 days</option>
            <option>Year to date</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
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
              {rows.map((r) => (
                <tr key={r.p.id}>
                  <td>
                    <b>{r.p.name}</b>
                    <small>{r.p.sku}</small>
                  </td>
                  <td className="num">{r.units}</td>
                  <td className="num">{money(r.revenue)}</td>
                  <td className="num">{money(r.cost)}</td>
                  <td className="num profit">{money(r.profit)}</td>
                  <td className="num">
                    <Margin value={r.margin} />
                  </td>
                  <td>
                    <div className="bar">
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
      </Card>
    </div>
  );
}

export function ProductsPage() {
  const { can } = useAuth();
  const financials = can("view_financials");
  const { data: products = [], isLoading } = useProducts();
  if (isLoading) return <Spinner />;
  return (
    <div className="page">
      <PageHeader
        eyebrow="Catalog"
        title="Products"
        description="Manage product catalog, pricing, and inventory settings."
        action={<Button>+ Add product</Button>}
      />
      <div className="product-grid">
        {products.map((p) => (
          <Card key={p.id} className="product-card">
            <div className="product-tile">
              {p.name
                .split(" ")
                .map((x) => x[0])
                .slice(0, 2)
                .join("")}
            </div>
            <div>
              <h3>{p.name}</h3>
              <p>
                {p.sku} · {p.category}
              </p>
            </div>
            <section className="product-description" aria-label="Product description">
              <span>Description</span>
              <p>{p.description || "No description provided."}</p>
            </section>
            <dl>
              <span>
                <dt>In stock</dt>
                <dd>{p.stock}</dd>
              </span>
              <span>
                <dt>Sell price</dt>
                <dd>{money(p.avgPrice, 2)}</dd>
              </span>
              {financials && <span>
                <dt>Margin</dt>
                <dd className="profit">
                  {(((p.avgPrice - p.fifoCost) / p.avgPrice) * 100).toFixed(1)}%
                </dd>
              </span>}
            </dl>
          </Card>
        ))}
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
