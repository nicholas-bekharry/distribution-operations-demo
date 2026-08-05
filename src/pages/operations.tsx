import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowLeft,
  Boxes,
  Check,
  CheckCircle2,
  ExternalLink,
  Filter,
  PackagePlus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UserRound,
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
import { useAddInventoryLot, useOrders, useProducts } from "../hooks/use-data";
import { date, money } from "../utils/format";
import { useAuth } from "../auth";

export function InventoryPage() {
  const { role, can } = useAuth();
  const financials = can("view_financials");
  const { data: products, isLoading } = useProducts(),
    [q, setQ] = useState(""),
    [stock, setStock] = useState("All");
  if (isLoading) return <Spinner />;
  const rows = (products || []).filter(
    (p) =>
      (p.name.toLowerCase().includes(q.toLowerCase()) ||
        p.sku.toLowerCase().includes(q.toLowerCase())) &&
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
      supplier: "Demo Supply Co.",
      productId: "p1",
      quantity: 500,
      cost: 12.5,
      purchaseDate: "2026-07-29",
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
              <select {...register("supplier")}>
                <option>Demo Supply Co.</option>
                <option>Demo Supply Partners</option>
                <option>Demo Trade Supply</option>
              </select>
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
  const { can, roleLabel } = useAuth();
  const financials = can("view_financials");
  const [syncing, setSyncing] = useState(false),
    [done, setDone] = useState(false);
  const sync = () => {
    setSyncing(true);
    setDone(false);
    setTimeout(() => {
      setSyncing(false);
      setDone(true);
    }, 1000);
  };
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
          {financials && <a>
            <Boxes /> Company
          </a>}
          {financials && <a>
            <RefreshCw /> Integrations
          </a>}
          <a>
            <SlidersHorizontal /> Preferences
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
              <span>NS</span>
              <div>
                <b>Joe Ward</b>
                <p>nicole@example.invalid</p>
              </div>
              <Button className="outline small">Change photo</Button>
            </div>
            <div className="form-grid">
              <label>
                Full name
                <input defaultValue="Joe Ward" />
              </label>
              <label>
                Email address
                <input defaultValue="nicole@example.invalid" />
              </label>
              <label>
                Role
                <input value={roleLabel} disabled readOnly />
              </label>
            </div>
            <div className="card-actions">
              <Button>Save changes</Button>
            </div>
          </Card>
          {financials && <Card>
            <div className="settings-head">
              <div>
                <h2>Company information</h2>
                <p>Details used across reports and invoices.</p>
              </div>
            </div>
            <div className="form-grid">
              <label>
                Company name
                <input defaultValue="Margin Supply Co." />
              </label>
              <label>
                Business number
                <input defaultValue="81234 5678 RT0001" />
              </label>
              <label>
                Currency
                <select>
                  <option>CAD — Canadian Dollar</option>
                </select>
              </label>
              <label>
                Timezone
                <select>
                  <option>Eastern Time (Toronto)</option>
                </select>
              </label>
            </div>
          </Card>}
          {financials && <Card className="integration">
            <div className="qb-large">qb</div>
            <div>
              <h2>QuickBooks Online</h2>
              <p>Accounting and transaction synchronization</p>
              <span className="connected">
                <CheckCircle2 /> Connected
              </span>
            </div>
            <div className="sync-info">
              <small>Last synced</small>
              <b>{done ? "Just now" : "Today at 9:42 AM"}</b>
              <span>247 transactions imported</span>
            </div>
            <Button className="outline" onClick={sync} disabled={syncing}>
              <RefreshCw className={syncing ? "spin" : ""} />
              {syncing ? "Syncing…" : "Sync now"}
            </Button>
            <Button className="icon-button">
              <ExternalLink />
            </Button>
          </Card>}
        </div>
      </div>
    </div>
  );
}
