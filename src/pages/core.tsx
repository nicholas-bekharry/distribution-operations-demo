import { Fragment, useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Filter,
  MoreHorizontal,
  PackageX,
  Search,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Margin,
  Metric,
  MoneyCell,
  PageHeader,
  Spinner,
} from "../components/ui";
import {
  useCustomerNotes,
  useCustomers,
  useOrders,
  useProducts,
  useSaveCustomerNotes,
} from "../hooks/use-data";
import {
  date,
  isTodayOrLater,
  itemTotals,
  money,
  orderTotals,
  REVENUE_REPORTING_START,
} from "../utils/format";
import { useAuth } from "../auth";

export function DashboardPage() {
  const { displayName } = useAuth();
  const firstName = displayName.trim().split(/[\s@]/)[0] || "there";
  const { data: orders, isLoading, isError } = useOrders(),
    { data: customers } = useCustomers(),
    {
      data: products = [],
      isLoading: productsLoading,
      isError: productsError,
    } = useProducts();
  if (isLoading || productsLoading) return <Spinner />;
  if (isError || productsError || !orders) return <ErrorState />;
  const reportingStart = REVENUE_REPORTING_START;
  const reportingOrders = orders.filter((order) =>
    isTodayOrLater(order.date, reportingStart),
  );
  const totals = reportingOrders.reduce(
    (sum, order) => {
      const current = orderTotals(order);
      return {
        revenue: sum.revenue + current.revenue,
        cost: sum.cost + current.cost,
        profit: sum.profit + current.profit,
      };
    },
    { revenue: 0, cost: 0, profit: 0 },
  );
  const lowProducts = products.filter(
    (product) => product.stock < product.reorderPoint,
  );
  const end = new Date();
  const chartData = Array.from({ length: 12 }, (_, index) => {
    const month = new Date(end.getFullYear(), end.getMonth() - 11 + index, 1);
    const monthOrders = reportingOrders.filter((order) => {
      const value = new Date(order.date);
      return (
        value.getFullYear() === month.getFullYear() &&
        value.getMonth() === month.getMonth()
      );
    });
    const monthTotals = monthOrders.reduce(
      (sum, order) => {
        const value = orderTotals(order);
        return {
          revenue: sum.revenue + value.revenue,
          profit: sum.profit + value.profit,
        };
      },
      { revenue: 0, profit: 0 },
    );
    return {
      m: month.toLocaleDateString("en-CA", { month: "short" }),
      revenue: Math.round(monthTotals.revenue / 1000),
      profit: Math.round(monthTotals.profit / 1000),
    };
  });
  return (
    <div className="page">
      <PageHeader
        eyebrow="Overview"
        title={`Welcome, ${firstName}`}
        description="Live performance from your connected business data."
        action={
          <Button className="outline">
            <Download /> Export report
          </Button>
        }
      />
      <section className="metrics four">
        <Metric
          label="Revenue"
          value={money(totals.revenue)}
          footer={`Since ${reportingStart}`}
        />
        <Metric
          label="Cost of goods sold"
          value={money(totals.cost)}
          footer={`Since ${reportingStart}`}
        />
        <Metric
          label="Gross profit"
          value={money(totals.profit)}
          intent="positive"
          footer={`Since ${reportingStart}`}
        />
        <Metric
          label="Profit margin"
          value={`${totals.revenue ? ((totals.profit / totals.revenue) * 100).toFixed(1) : "0.0"}%`}
        />
      </section>
      <section className="dash-grid">
        <Card className="chart-card">
          <div className="card-head">
            <div>
              <h2>Financial performance</h2>
              <p>Revenue and gross profit since {reportingStart}</p>
            </div>
            <select>
              <option>Last 12 months</option>
            </select>
          </div>
          <div className="chart-legend">
            <span>
              <i className="revenue" />
              Revenue
            </span>
            <span>
              <i className="profit-dot" />
              Gross profit
            </span>
          </div>
          <ResponsiveContainer width="100%" height={275}>
            <AreaChart
              data={chartData}
              margin={{ left: 0, right: 10, top: 8, bottom: 0 }}
            >
              <defs>
                <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4f46e5" stopOpacity=".22" />
                  <stop offset="100%" stopColor="#4f46e5" stopOpacity="0" />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="var(--border)"
              />
              <XAxis dataKey="m" axisLine={false} tickLine={false} />
              <YAxis
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `$${v}k`}
              />
              <Tooltip formatter={(v) => [`$${v}k`]} />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#4f46e5"
                strokeWidth={2}
                fill="url(#rev)"
              />
              <Area
                type="monotone"
                dataKey="profit"
                stroke="#10b981"
                strokeWidth={2}
                fill="transparent"
              />
            </AreaChart>
          </ResponsiveContainer>
        </Card>
        <Card className="alerts-card">
          <div className="card-head">
            <div>
              <h2>Inventory alerts</h2>
              <p>Items that need your attention</p>
            </div>
            <Badge tone={lowProducts.length ? "danger" : "success"}>
              {lowProducts.length} low
            </Badge>
          </div>
          {lowProducts.slice(0, 3).map((p) => (
            <div className="alert-row" key={p.id}>
              <div className="product-icon">
                <PackageX />
              </div>
              <div>
                <b>{p.name}</b>
                <small>
                  {p.sku} · Reorder at {p.reorderPoint}
                </small>
              </div>
              <div className="stock-low">
                <b>{p.stock}</b>
                <small>in stock</small>
              </div>
            </div>
          ))}
          <Link className="card-link" to="/inventory">
            View all inventory <ChevronRight />
          </Link>
        </Card>
      </section>
      <Card className="table-card">
        <div className="card-head">
          <div>
            <h2>Recent orders</h2>
            <p>Latest customer orders and profitability</p>
          </div>
          <Link className="text-link" to="/orders">
            View all <ChevronRight />
          </Link>
        </div>
        <OrdersTable orders={orders.slice(0, 6)} customers={customers || []} />
      </Card>
    </div>
  );
}

function OrdersTable({
  orders,
  customers,
}: {
  orders: NonNullable<ReturnType<typeof useOrders>["data"]>;
  customers: NonNullable<ReturnType<typeof useCustomers>["data"]>;
}) {
  const { can } = useAuth();
  const financials = can("view_financials");
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Order</th>
            <th>Customer</th>
            <th>Date</th>
            <th>Status</th>
            <th className="num">Revenue</th>
            {financials && <th className="num">Profit</th>}
            {financials && <th className="num">Margin</th>}
            <th />
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => {
            const t = orderTotals(o),
              c = customers.find((c) => c.id === o.customerId);
            return (
              <tr key={o.id}>
                <td>
                  <Link
                    className="order-link"
                    to="/orders/$orderId"
                    params={{ orderId: o.id }}
                  >
                    {o.number}
                  </Link>
                </td>
                <td>{c?.name}</td>
                <td className="muted">{date(o.date)}</td>
                <td>
                  <Badge
                    tone={
                      o.status === "Paid"
                        ? "success"
                        : o.status === "Overdue"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {o.status}
                  </Badge>
                </td>
                <td className="num">
                  <MoneyCell value={t.revenue} />
                </td>
                {financials && (
                  <td className={`num ${t.profit < 0 ? "loss" : "profit"}`}>
                    <MoneyCell value={t.profit} />
                  </td>
                )}
                {financials && (
                  <td className="num">
                    <Margin value={t.margin} />
                  </td>
                )}
                <td>
                  <MoreHorizontal />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function CustomersPage() {
  const { can } = useAuth();
  const financials = can("view_financials");
  const { data: customers, isLoading, isError } = useCustomers(),
    { data: orders = [] } = useOrders(),
    [query, setQuery] = useState("");
  if (isLoading) return <Spinner />;
  if (isError || !customers) return <ErrorState />;
  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.location.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="page">
      <PageHeader
        eyebrow="Sales"
        title="Customers"
        description="Search companies and understand the value of every relationship."
        action={<Button>+ Add customer</Button>}
      />
      <Card className="search-hero">
        <div>
          <h2>Find a customer</h2>
          <p>Search by company name, location, email, or phone number.</p>
        </div>
        <label className="big-search">
          <Search />
          <input
            autoFocus
            placeholder="Try “ABC Plumbing”"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <kbd>⌘ K</kbd>
        </label>
      </Card>
      <div className="section-head">
        <div>
          <h2>{query ? `Search results` : "All customers"}</h2>
          <p>{filtered.length} companies</p>
        </div>
        <Button className="outline">
          <Filter /> Filter
        </Button>
      </div>
      <div className="customer-grid">
        {filtered.map((c) => {
          const co = orders.filter((o) => o.customerId === c.id),
            totals = co.reduce(
              (a, o) => {
                const t = orderTotals(o);
                return { r: a.r + t.revenue, p: a.p + t.profit };
              },
              { r: 0, p: 0 },
            );
          return (
            <Link
              to="/customers/$customerId"
              params={{ customerId: c.id }}
              key={c.id}
              className="customer-card card"
            >
              <div className="company-mark">
                {c.name
                  .split(" ")
                  .slice(0, 2)
                  .map((x) => x[0])
                  .join("")}
              </div>
              <div className="company-main">
                <h3>{c.name}</h3>
                <p>{c.location}</p>
              </div>
              <ChevronRight />
              <div className="customer-stats">
                <span>
                  <small>Orders</small>
                  <b>{co.length}</b>
                </span>
                <span>
                  <small>Revenue</small>
                  <b>{money(totals.r)}</b>
                </span>
                {financials && (
                  <span>
                    <small>Profit</small>
                    <b className="profit">{money(totals.p)}</b>
                  </span>
                )}
              </div>
            </Link>
          );
        })}
      </div>
      {!filtered.length && (
        <div className="empty">
          <Search />
          <b>No customers match “{query}”</b>
          <span>Try a different company name or location.</span>
        </div>
      )}
    </div>
  );
}

export function CustomerDetailPage() {
  const { can } = useAuth();
  const financials = can("view_financials");
  const { customerId } = useParams({ from: "/customers/$customerId" }),
    { data: customers, isLoading } = useCustomers(),
    { data: orders = [] } = useOrders(),
    [tab, setTab] = useState("Orders");
  if (isLoading) return <Spinner />;
  const c = customers?.find((x) => x.id === customerId);
  if (!c) return <ErrorState />;
  const co = orders.filter((o) => o.customerId === c.id),
    total = co.reduce(
      (a, o) => {
        const t = orderTotals(o);
        return {
          revenue: a.revenue + t.revenue,
          cost: a.cost + t.cost,
          profit: a.profit + t.profit,
        };
      },
      { revenue: 0, cost: 0, profit: 0 },
    );
  return (
    <div className="page">
      <Link className="back" to="/customers">
        <ArrowLeft /> Customers
      </Link>
      <PageHeader
        title={c.name}
        description={`${c.location} · Customer since ${date(c.since, true)}`}
        action={
          <>
            <Button className="outline">Edit customer</Button>
            <Button>+ New order</Button>
          </>
        }
      />
      <section className={`metrics ${financials ? "four" : "two"}`}>
        <Metric
          label="Total orders"
          value={String(co.length)}
          footer="All time"
        />
        <Metric
          label="Revenue"
          value={money(total.revenue)}
          footer="All time"
        />
        {financials && (
          <Metric
            label="FIFO cost"
            value={money(total.cost)}
            footer="All time"
          />
        )}
        {financials && (
          <Metric
            label="Gross profit"
            value={money(total.profit)}
            intent="positive"
            footer={`${total.revenue ? ((total.profit / total.revenue) * 100).toFixed(1) : 0}% margin`}
          />
        )}
      </section>
      <div className="tabs">
        {["Overview", "Orders", "Products purchased"].map((x) => (
          <button
            className={tab === x ? "active" : ""}
            onClick={() => setTab(x)}
            key={x}
          >
            {x}
          </button>
        ))}
      </div>
      {tab === "Overview" ? (
        <>
          <div className="details-grid">
            {financials && (
              <Card>
                <h2>Company information</h2>
                <dl>
                  <dt>Email</dt>
                  <dd>{c.email}</dd>
                  <dt>Phone</dt>
                  <dd>{c.phone}</dd>
                  <dt>Location</dt>
                  <dd>{c.location}</dd>
                  <dt>Customer since</dt>
                  <dd>{date(c.since, true)}</dd>
                </dl>
              </Card>
            )}
            <Card>
              <h2>Profitability snapshot</h2>
              <div className="snapshot">
                <TrendingUp />
                <b>
                  {total.revenue
                    ? ((total.profit / total.revenue) * 100).toFixed(1)
                    : 0}
                  %
                </b>
                <span>Lifetime gross margin</span>
              </div>
            </Card>
          </div>
          <CustomerNotes key={c.id} customerId={c.id} />
        </>
      ) : tab === "Orders" ? (
        <Card className="table-card">
          <OrdersTable orders={co} customers={customers || []} />
        </Card>
      ) : (
        <PurchasedProducts orders={co} showFinancials={financials} />
      )}
    </div>
  );
}

function CustomerNotes({ customerId }: { customerId: string }) {
  const { data: notes = [] } = useCustomerNotes(customerId);
  const saveNote = useSaveCustomerNotes(customerId);
  const [body, setBody] = useState("");
  const addNote = () => {
    const text = body.trim();
    if (!text) return;
    saveNote.mutate({ type: "add", body: text });
    setBody("");
  };

  return (
    <Card className="notes-card">
      <div className="notes-heading">
        <div>
          <span className="notes-icon">
            <FileText />
          </span>
          <div>
            <h2>Customer notes</h2>
            <p>
              Keep internal context and follow-ups attached to this customer.
            </p>
          </div>
        </div>
        <span>
          {notes.length} {notes.length === 1 ? "note" : "notes"}
        </span>
      </div>
      <div className="note-composer">
        <textarea
          aria-label="Customer note"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter")
              addNote();
          }}
          placeholder="Add a note about this customer…"
        />
        <div>
          <span>Internal only · Press ⌘ Enter to save</span>
          <Button onClick={addNote} disabled={!body.trim()}>
            Add note
          </Button>
        </div>
      </div>
      <div className="notes-list">
        {notes.length ? (
          notes.map((note) => (
            <article className="note-item" key={note.id}>
              <div className="note-avatar">NS</div>
              <div>
                <div className="note-meta">
                  <b>{note.author}</b>
                  <time dateTime={note.createdAt}>
                    {new Intl.DateTimeFormat("en-CA", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(note.createdAt))}
                  </time>
                </div>
                <p>{note.body}</p>
              </div>
              <button
                aria-label="Delete note"
                title="Delete note"
                onClick={() => saveNote.mutate({ type: "delete", id: note.id })}
              >
                <Trash2 />
              </button>
            </article>
          ))
        ) : (
          <div className="notes-empty">
            <FileText />
            <div>
              <b>No notes yet</b>
              <span>
                Add important context, preferences, or follow-up reminders.
              </span>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

function PurchasedProducts({
  orders,
  showFinancials,
}: {
  orders: NonNullable<ReturnType<typeof useOrders>["data"]>;
  showFinancials: boolean;
}) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const { data: products = [] } = useProducts();
  const rows = products
    .map((p) => {
      const purchases = orders.flatMap((order) =>
        order.items
          .filter((item) => item.productId === p.id)
          .map((item) => ({ order, item })),
      );
      const qty = purchases.reduce((sum, x) => sum + x.item.quantity, 0);
      const paid = purchases.reduce(
        (sum, x) => sum + x.item.quantity * x.item.unitPrice,
        0,
      );
      const cost = purchases.reduce(
        (sum, x) =>
          sum +
          x.item.fifo.reduce(
            (fifoSum, layer) => fifoSum + layer.quantity * layer.unitCost,
            0,
          ),
        0,
      );
      return { p, purchases, qty, paid, cost };
    })
    .filter((x) => x.qty)
    .sort((a, b) => b.qty - a.qty);
  return (
    <Card className="table-card">
      <div className="card-head purchased-products-head">
        <div>
          <h2>Products purchased</h2>
          <p>
            {showFinancials
              ? "Click a product to see every purchase and its FIFO cost layers."
              : "Click a product to see every purchase and the price paid."}
          </p>
        </div>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>SKU</th>
              <th className="num">Purchases</th>
              <th className="num">Units purchased</th>
              <th className="num">Avg. paid price</th>
              {showFinancials && <th className="num">FIFO cost</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, purchases, qty, paid, cost }) => {
              const open = expanded.includes(p.id);
              return (
                <Fragment key={p.id}>
                  <tr
                    className="expand-row"
                    aria-expanded={open}
                    onClick={() =>
                      setExpanded((current) =>
                        open
                          ? current.filter((id) => id !== p.id)
                          : [...current, p.id],
                      )
                    }
                  >
                    <td>
                      <button
                        className="chevron"
                        aria-label={`${open ? "Hide" : "Show"} ${p.name} purchase history`}
                      >
                        {open ? <ChevronDown /> : <ChevronRight />}
                      </button>
                      <span className="strong">{p.name}</span>
                      {p.description && <small>{p.description}</small>}
                    </td>
                    <td className="muted">{p.sku}</td>
                    <td className="num">{purchases.length}</td>
                    <td className="num">{qty}</td>
                    <td className="num">{money(paid / qty, 2)}</td>
                    {showFinancials && (
                      <td className="num">{money(cost, 2)}</td>
                    )}
                  </tr>
                  {open && (
                    <tr className="product-history-row">
                      <td colSpan={showFinancials ? 6 : 5}>
                        <div className="purchase-history">
                          {purchases
                            .sort(
                              (a, b) =>
                                new Date(b.order.date).getTime() -
                                new Date(a.order.date).getTime(),
                            )
                            .map(({ order, item }) => {
                              const lineCost = item.fifo.reduce(
                                (sum, layer) =>
                                  sum + layer.quantity * layer.unitCost,
                                0,
                              );
                              return (
                                <section
                                  className="purchase-event"
                                  key={order.id}
                                >
                                  <div className="purchase-event-head">
                                    <div>
                                      <Link
                                        to="/orders/$orderId"
                                        params={{ orderId: order.id }}
                                        onClick={(event) =>
                                          event.stopPropagation()
                                        }
                                      >
                                        {order.number} <ExternalLink />
                                      </Link>
                                      <span>{date(order.date, true)}</span>
                                    </div>
                                    <dl>
                                      <div>
                                        <dt>Quantity</dt>
                                        <dd>{item.quantity}</dd>
                                      </div>
                                      <div>
                                        <dt>Price paid</dt>
                                        <dd>
                                          {money(item.unitPrice, 2)} / unit
                                        </dd>
                                      </div>
                                      <div>
                                        <dt>Total paid</dt>
                                        <dd>
                                          {money(
                                            item.quantity * item.unitPrice,
                                            2,
                                          )}
                                        </dd>
                                      </div>
                                      {showFinancials && (
                                        <div>
                                          <dt>FIFO cost</dt>
                                          <dd>{money(lineCost, 2)}</dd>
                                        </div>
                                      )}
                                    </dl>
                                  </div>
                                  {showFinancials && (
                                    <div className="fifo-box">
                                      <div className="fifo-title">
                                        <b>FIFO cost breakdown</b>
                                        <span>
                                          Oldest inventory consumed first
                                        </span>
                                      </div>
                                      <div className="layers">
                                        {item.fifo.map((layer, index) => (
                                          <div key={layer.lotId}>
                                            <span className="layer-num">
                                              {index + 1}
                                            </span>
                                            <div>
                                              <b>{layer.label}</b>
                                              <small>
                                                Lot {layer.lotId.toUpperCase()}
                                              </small>
                                            </div>
                                            <span>
                                              {layer.quantity} units ×{" "}
                                              {money(layer.unitCost, 2)}
                                            </span>
                                            <b>
                                              {money(
                                                layer.quantity * layer.unitCost,
                                                2,
                                              )}
                                            </b>
                                          </div>
                                        ))}
                                        <div className="fifo-total">
                                          <span>Total FIFO cost</span>
                                          <b>{money(lineCost, 2)}</b>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </section>
                              );
                            })}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function OrdersPage() {
  const { data: orders, isLoading } = useOrders(),
    { data: customers = [] } = useCustomers(),
    [q, setQ] = useState("");
  if (isLoading) return <Spinner />;
  const filtered = (orders || []).filter(
    (o) =>
      o.number.toLowerCase().includes(q.toLowerCase()) ||
      customers
        .find((c) => c.id === o.customerId)
        ?.name.toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <div className="page">
      <PageHeader
        eyebrow="Sales"
        title="Orders"
        description="Track sales, FIFO costs, and profit on every transaction."
        action={<Button>+ New order</Button>}
      />
      <Card className="table-card">
        <div className="table-toolbar">
          <label className="input-search">
            <Search />
            <input
              placeholder="Search orders or customers…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <Button className="outline">
            <Filter /> Filter
          </Button>
          <Button className="outline">
            <Download /> Export
          </Button>
        </div>
        <OrdersTable orders={filtered} customers={customers} />
      </Card>
    </div>
  );
}

export function OrderDetailPage() {
  const { can } = useAuth();
  const financials = can("view_financials");
  const { orderId } = useParams({ from: "/orders/$orderId" }),
    { data: orders, isLoading } = useOrders(),
    { data: customers = [] } = useCustomers(),
    { data: products = [] } = useProducts(),
    [expanded, setExpanded] = useState<string[]>(["p1"]);
  if (isLoading) return <Spinner />;
  const o = orders?.find((x) => x.id === orderId);
  if (!o) return <ErrorState />;
  const c = customers.find((x) => x.id === o.customerId),
    t = orderTotals(o),
    unallocated = o.items.reduce(
      (sum, item) =>
        sum +
        Math.max(
          0,
          item.quantity -
            item.fifo.reduce((lotSum, lot) => lotSum + lot.quantity, 0),
        ),
      0,
    );
  return (
    <div className="page">
      <Link className="back" to="/orders">
        <ArrowLeft /> Orders
      </Link>
      <PageHeader
        eyebrow={`Order ${o.number}`}
        title={o.number}
        description={`${c?.name} · ${date(o.date, true)}`}
        action={
          <>
            <Button className="outline">
              <Download /> Download
            </Button>
            <Button className="outline">
              <MoreHorizontal />
            </Button>
          </>
        }
      />
      {financials && unallocated > 0 && (
        <div className="fifo-pending" role="status">
          <AlertTriangle />
          <div>
            <b>
              FIFO cost pending for {unallocated}{" "}
              {unallocated === 1 ? "unit" : "units"}
            </b>
            <span>
              This invoice is saved. Add a dated inventory purchase later and
              its cost will be allocated automatically.
            </span>
          </div>
        </div>
      )}
      <section className={`metrics ${financials ? "four" : "one"}`}>
        <Metric label="Actual invoice revenue" value={money(t.revenue)} />
        {financials && <Metric label="FIFO cost" value={money(t.cost)} />}
        {financials && (
          <Metric
            label="Gross profit"
            value={money(t.profit)}
            intent={t.profit < 0 ? "negative" : "positive"}
          />
        )}
        {financials && (
          <Metric
            label="Profit margin"
            value={`${t.margin.toFixed(1)}%`}
            intent={t.margin < 0 ? "negative" : "default"}
          />
        )}
      </section>
      <Card className="table-card order-items">
        <div className="card-head">
          <div>
            <h2>{financials ? "Products & FIFO cost" : "Products"}</h2>
            <p>
              Prices shown are the actual prices charged on this QuickBooks
              invoice · {o.items.length} products ·{" "}
              {o.items.reduce((a, x) => a + x.quantity, 0)} total units
            </p>
          </div>
          <Badge tone={o.status === "Paid" ? "success" : "warning"}>
            {o.status}
          </Badge>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th className="num">Quantity</th>
                <th className="num">Actual invoice price</th>
                <th className="num">Revenue</th>
                {financials && <th className="num">FIFO cost</th>}
                {financials && <th className="num">Profit</th>}
                {financials && <th className="num">Margin</th>}
              </tr>
            </thead>
            <tbody>
              {o.items.map((i) => {
                const p = products.find((p) => p.id === i.productId)!,
                  cost = i.fifo.reduce(
                    (a, l) => a + l.quantity * l.unitCost,
                    0,
                  ),
                  rev = itemTotals(i).revenue,
                  open = expanded.includes(i.productId);
                return (
                  <>
                    <tr
                      className="expand-row"
                      key={i.productId}
                      onClick={() =>
                        setExpanded((x) =>
                          open
                            ? x.filter((y) => y !== i.productId)
                            : [...x, i.productId],
                        )
                      }
                    >
                      <td>
                        <button className="chevron">
                          {open ? <ChevronDown /> : <ChevronRight />}
                        </button>
                        <span className="strong">{p?.name}</span>
                        {p?.description && <small>{p.description}</small>}
                        <small>{p?.sku}</small>
                      </td>
                      <td className="num">{i.quantity}</td>
                      <td className="num">
                        {money(i.unitPrice, 2)}
                        <small>/ unit</small>
                      </td>
                      <td className="num">{money(rev)}</td>
                      {financials && <td className="num">{money(cost)}</td>}
                      {financials && (
                        <td
                          className={`num ${rev - cost < 0 ? "loss" : "profit"}`}
                        >
                          {money(rev - cost)}
                        </td>
                      )}
                      {financials && (
                        <td className="num">
                          <Margin value={((rev - cost) / rev) * 100} />
                        </td>
                      )}
                    </tr>
                    {open && financials && (
                      <tr className="fifo-row" key={`${i.productId}-fifo`}>
                        <td colSpan={7}>
                          <div className="fifo-box">
                            <div className="fifo-title">
                              <b>FIFO cost breakdown</b>

                              <span>Oldest inventory consumed first</span>
                            </div>
                            <div className="layers">
                              {i.fifo.map((l, n) => (
                                <div key={l.lotId}>
                                  <span className="layer-num">{n + 1}</span>
                                  <div>
                                    <b>{l.label}</b>
                                    <small>Lot {l.lotId.toUpperCase()}</small>
                                  </div>
                                  <span>
                                    {l.quantity} units × {money(l.unitCost, 2)}
                                  </span>
                                  <b>{money(l.quantity * l.unitCost, 2)}</b>
                                </div>
                              ))}
                              <div className="fifo-total">
                                <span>Total FIFO cost</span>
                                <b>{money(cost, 2)}</b>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
