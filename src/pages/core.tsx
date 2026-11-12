import { Fragment, useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  MoreHorizontal,
  Search,
  Trash2,
  TrendingUp,
  X,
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
  useSetOrderItemDropship,
  useSaveOrderFreight,
  useFiscalYearStart,
} from "../hooks/use-data";
import {
  addMoney,
  date,
  isTodayOrLater,
  itemTotals,
  money,
  multiplyMoney,
  orderTotals,
  torontoDate,
} from "../utils/format";
import { downloadCsv } from "../utils/csv";
import { downloadOrdersReportHtml } from "../utils/orders-report";
import { DashboardCalendar } from "../components/Calendar";
import { FreightReport } from "../components/FreightReport";
import { PricePerMeterConverter } from "../components/PricePerMeterConverter";
import { freightOrderDate } from "../utils/freight-report";
import { useAuth } from "../auth";

export function DashboardPage() {
  const { displayName } = useAuth();
  const { data: fiscalYearStart } = useFiscalYearStart();
  const firstName = displayName.trim().split(/[\s@]/)[0] || "there";
  const { data: orders, isLoading, isError } = useOrders(),
    { data: customers } = useCustomers(),
    { data: products } = useProducts();
  const [range, setRange] = useState("month");
  const [customerId, setCustomerId] = useState("all");
  const [customerSearch, setCustomerSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [productId, setProductId] = useState("all");
  const [productSearch, setProductSearch] = useState("");
  if (isLoading) return <Spinner />;
  if (isError || !orders) return <ErrorState />;
  const reportingStart = fiscalYearStart || "2026-08-17";
  const respectsFiscalYear = range === "fiscal";
  const end = new Date();
  const earliestOrder = orders
    .filter(
      (order) =>
        !respectsFiscalYear || isTodayOrLater(order.date, reportingStart),
    )
    .reduce(
      (earliest, order) => Math.min(earliest, new Date(order.date).getTime()),
      end.getTime(),
    );
  const rangeStart =
    range === "fiscal"
      ? new Date(`${reportingStart}T00:00:00`)
      : range === "month"
        ? new Date(end.getFullYear(), end.getMonth(), 1)
        : range === "last-month"
          ? new Date(end.getFullYear(), end.getMonth() - 1, 1)
          : range === "all"
            ? new Date(
                new Date(earliestOrder).getFullYear(),
                new Date(earliestOrder).getMonth(),
                1,
              )
            : new Date(
                end.getFullYear(),
                end.getMonth() - Number(range) + 1,
                1,
              );
  const months =
    range === "month" || range === "last-month"
      ? 1
      : range === "all"
        ? (end.getFullYear() - rangeStart.getFullYear()) * 12 +
          end.getMonth() -
          rangeStart.getMonth() +
          1
        : range === "fiscal"
          ? 12
          : Number(range);
  const reportingOrders = orders.filter((order) => {
    const orderDate = new Date(order.date);
    return (
      (!respectsFiscalYear || isTodayOrLater(order.date, reportingStart)) &&
      orderDate >= rangeStart &&
      (customerId === "all" || order.customerId === customerId) &&
      (status === "all" || order.status === status) &&
      (productId === "all" ||
        order.items.some((item) => item.productId === productId))
    );
  });
  const totals = reportingOrders.reduce(
    (sum, order) => {
      const current = orderTotals(order);
      return {
        revenue: addMoney(sum.revenue, current.revenue),
        cost: addMoney(sum.cost, current.cost),
        profit: addMoney(sum.profit, current.profit),
      };
    },
    { revenue: 0, cost: 0, profit: 0 },
  );
  const chartData =
    range === "month" || range === "last-month"
      ? Array.from(
          {
            length: new Date(
              rangeStart.getFullYear(),
              rangeStart.getMonth() + 1,
              0,
            ).getDate(),
          },
          (_, index) => {
            const day = new Date(
              rangeStart.getFullYear(),
              rangeStart.getMonth(),
              index + 1,
            );
            const dayOrders = reportingOrders.filter((order) => {
              const value = new Date(order.date);
              return (
                value.getFullYear() === day.getFullYear() &&
                value.getMonth() === day.getMonth() &&
                value.getDate() === day.getDate()
              );
            });
            const dayTotals = dayOrders.reduce(
              (sum, order) => {
                const value = orderTotals(order);
                return {
                  revenue: addMoney(sum.revenue, value.revenue),
                  profit: addMoney(sum.profit, value.profit),
                };
              },
              { revenue: 0, profit: 0 },
            );
            return {
              axisLabel: String(day.getDate()),
              fullLabel: day.toLocaleDateString("en-CA", {
                month: "long",
                day: "numeric",
                year: "numeric",
              }),
              m: day.toLocaleDateString("en-CA", {
                month: "short",
                day: "numeric",
              }),
              revenue: dayTotals.revenue,
              profit: dayTotals.profit,
            };
          },
        )
      : Array.from({ length: months }, (_, index) => {
          const month = new Date(
            rangeStart.getFullYear(),
            rangeStart.getMonth() + index,
            1,
          );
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
                revenue: addMoney(sum.revenue, value.revenue),
                profit: addMoney(sum.profit, value.profit),
              };
            },
            { revenue: 0, profit: 0 },
          );
          return {
            axisLabel: month.toLocaleDateString("en-CA", {
              month: "short",
              ...(range === "all" ? { year: "2-digit" as const } : {}),
            }),
            fullLabel: month.toLocaleDateString("en-CA", {
              month: "long",
              year: "numeric",
            }),
            // All-time ranges can contain the same month in multiple years.
            // Include the year so those buckets cannot be mistaken for one
            // another in the chart and tooltip.
            m: month.toLocaleDateString(
              "en-CA",
              range === "all"
                ? { month: "short", year: "numeric" }
                : { month: "short" },
            ),
            revenue: monthTotals.revenue,
            profit: monthTotals.profit,
          };
        });
  const dailyChart = range === "month" || range === "last-month";
  const chartPeriodStart = rangeStart.toLocaleDateString("en-CA", {
    month: "long",
    year: "numeric",
  });
  const chartPeriodEnd = new Date(
    rangeStart.getFullYear(),
    rangeStart.getMonth() + months - 1,
    1,
  ).toLocaleDateString("en-CA", { month: "long", year: "numeric" });
  const chartPeriod =
    dailyChart || chartPeriodStart === chartPeriodEnd
      ? chartPeriodStart
      : `${chartPeriodStart} – ${chartPeriodEnd}`;
  const dailyTicks = chartData
    .filter(
      (_, index) =>
        index === 0 ||
        index === chartData.length - 1 ||
        ((index + 1) % 5 === 0 && chartData.length - 1 - index >= 3),
    )
    .map((entry) => entry.m);
  const chartValues = chartData.flatMap(({ revenue, profit }) => [
    revenue,
    profit,
  ]);
  const chartMin = Math.min(...chartValues, 0);
  const chartMax = Math.max(...chartValues, 0);
  const chartDomain: [number, number] = [
    chartMin < 0 ? Math.floor(chartMin * 1.1) : 0,
    chartMax > 0 ? Math.ceil(chartMax * 1.1) : 1,
  ];
  const metricFooter = range === "all" ? "All time" : `Since ${reportingStart}`;
  return (
    <div className="page">
      <PageHeader
        eyebrow="Overview"
        title={`Welcome, ${firstName}`}
        description="Live performance from your connected business data."
        action={
          <Link className="button outline" to="/orders">
            <Download /> Order reports
          </Link>
        }
      />
      <div className="dashboard-filters chart-filters">
        <select
          aria-label="Chart time period"
          value={range}
          onChange={(event) => setRange(event.target.value)}
        >
          <option value="3">Last 3 months</option>
          <option value="month">This month</option>
          <option value="last-month">Last month</option>
          <option value="6">Last 6 months</option>
          <option value="12">Last 12 months</option>
          <option value="fiscal">Fiscal year</option>
          <option value="all">All time</option>
        </select>
        <input
          className="chart-filter-search"
          aria-label="Search customers"
          list="dashboard-customers"
          placeholder="All customers"
          value={customerSearch}
          onChange={(event) => {
            const value = event.target.value;
            setCustomerSearch(value);
            const match = (customers || []).find(
              (customer) => customer.name === value,
            );
            setCustomerId(match?.id || "all");
          }}
        />
        <datalist id="dashboard-customers">
          {(customers || []).map((customer) => (
            <option key={customer.id} value={customer.name} />
          ))}
        </datalist>
        <select
          aria-label="Filter by order status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="all">All statuses</option>
          <option value="Paid">Paid</option>
          <option value="Pending">Pending</option>
          <option value="Overdue">Overdue</option>
        </select>
        <input
          className="chart-filter-search"
          aria-label="Search products"
          list="dashboard-products"
          placeholder="All products"
          value={productSearch}
          onChange={(event) => {
            const value = event.target.value;
            setProductSearch(value);
            const match = (products || []).find(
              (product) => product.name === value,
            );
            setProductId(match?.id || "all");
          }}
        />
        <datalist id="dashboard-products">
          {(products || []).map((product) => (
            <option key={product.id} value={product.name} />
          ))}
        </datalist>
      </div>
      <section className="metrics four">
        <Metric
          label="Revenue"
          value={money(totals.revenue)}
          footer={metricFooter}
        />
        <Metric
          label="Cost of goods sold"
          value={money(totals.cost)}
          footer={metricFooter}
        />
        <Metric
          label="Gross profit"
          value={money(totals.profit)}
          intent="positive"
          footer={metricFooter}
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
              <p>Revenue and gross profit for the selected period</p>
            </div>
          </div>
          <div className="chart-toolbar">
            <span className="chart-unit">
              {range === "month" || range === "last-month"
                ? "Daily"
                : "Monthly"}{" "}
              totals · CAD
            </span>
            <div className="chart-legend" aria-label="Chart legend">
              <span>
                <i className="revenue" />
                Revenue
              </span>
              <span>
                <i className="profit-dot" />
                Gross profit
              </span>
            </div>
          </div>
          <div className="chart-plot">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                maxBarSize={28}
                barGap={4}
                barCategoryGap="24%"
                margin={{ left: 0, right: 16, top: 20, bottom: 8 }}
              >
                <CartesianGrid
                  strokeDasharray="2 6"
                  vertical={false}
                  stroke="var(--border)"
                />
                <XAxis
                  dataKey="m"
                  axisLine={{ stroke: "var(--border)" }}
                  tickLine={{ stroke: "var(--border)" }}
                  tickSize={4}
                  tickMargin={10}
                  minTickGap={dailyChart ? 16 : 24}
                  interval="preserveStartEnd"
                  ticks={dailyChart ? dailyTicks : undefined}
                  tickFormatter={(value) =>
                    chartData.find((entry) => entry.m === value)?.axisLabel ??
                    value
                  }
                  height={38}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  tickMargin={10}
                  domain={chartDomain}
                  tickCount={5}
                  tickFormatter={(value) => compactMoney(Number(value))}
                />
                <ReferenceLine y={0} stroke="var(--border)" />
                <Tooltip
                  formatter={(value) => money(Number(value))}
                  labelFormatter={(label, payload) =>
                    payload[0]?.payload.fullLabel ?? label
                  }
                  cursor={{
                    fill: "var(--primary)",
                    fillOpacity: 0.06,
                    radius: 6,
                  }}
                  wrapperClassName="chart-tooltip"
                  contentStyle={{
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    padding: "12px 16px",
                    boxShadow: "0 8px 24px rgb(0 0 0 / 10%)",
                  }}
                  labelStyle={{
                    color: "var(--text)",
                    fontWeight: 600,
                    marginBottom: 6,
                  }}
                  itemStyle={{ padding: "3px 0", fontSize: 12 }}
                  separator=": "
                />
                <Bar
                  dataKey="revenue"
                  name="Revenue"
                  fill="var(--primary)"
                  radius={3}
                />
                <Bar
                  dataKey="profit"
                  name="Gross profit"
                  fill="var(--green)"
                  radius={3}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-period">{chartPeriod}</div>
        </Card>
        <DashboardCalendar />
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

function compactMoney(value: number) {
  const absolute = Math.abs(value);
  if (absolute >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}m`;
  if (absolute >= 1_000) return `$${(value / 1_000).toFixed(1)}k`;
  return money(value, 0);
}

export function CalendarPage() {
  return (
    <div className="page calendar-page">
      <PageHeader
        eyebrow="Schedule"
        title="Calendar"
        description="Plan your meetings and deadlines. Select a day to see its agenda."
      />
      <DashboardCalendar expanded />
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
  const hasFreight =
    financials && orders.some((order) => order.freightCost !== null);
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
            {hasFreight && <th className="num">Freight</th>}
            {financials && <th className="num">Profit</th>}
            {financials && <th className="num">Margin / Net Margin</th>}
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
                {hasFreight && (
                  <td className="num">
                    {o.freightCost !== null && (
                      <MoneyCell value={o.freightCost} />
                    )}
                  </td>
                )}
                {financials && (
                  <td className={`num ${t.profit < 0 ? "loss" : "profit"}`}>
                    <MoneyCell value={t.profit} />
                  </td>
                )}
                {financials && (
                  <td className="num">
                    <Margin value={t.grossMargin} />
                    <span className="muted"> / </span>
                    {o.freightCost === null ? (
                      <span className="muted">—</span>
                    ) : (
                      <Margin value={t.margin} />
                    )}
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

export { CustomersPage } from "./customers";

export function CustomerDetailPage() {
  const { can } = useAuth();
  const financials = can("view_financials");
  const { customerId } = useParams({ from: "/customers/$customerId" }),
    { data: customers, isLoading, isError: customersError } = useCustomers(),
    {
      data: orders,
      isLoading: ordersLoading,
      isError: ordersError,
    } = useOrders(),
    [tab, setTab] = useState("Orders");
  if (isLoading || ordersLoading) return <Spinner />;
  if (customersError || ordersError || !orders) return <ErrorState />;
  const c = customers?.find((x) => x.id === customerId);
  if (!c) return <ErrorState />;
  const co = orders.filter((o) => o.customerId === c.id),
    total = co.reduce(
      (a, o) => {
        const t = orderTotals(o);
        return {
          revenue: addMoney(a.revenue, t.revenue),
          cost: addMoney(a.cost, t.cost),
          profit: addMoney(a.profit, t.profit),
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
            <span className="customer-managed-note">
              Customer records are managed in QuickBooks.
            </span>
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
            label="Order cost"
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
            <Card>
              <h2>Company information</h2>
              <dl>
                <dt>Email</dt>
                <dd>
                  {c.email ? (
                    <a href={`mailto:${c.email}`}>{c.email}</a>
                  ) : (
                    "Not provided"
                  )}
                </dd>
                <dt>Phone</dt>
                <dd>
                  {c.phone ? (
                    <a href={`tel:${c.phone.replace(/[^+\d]/g, "")}`}>
                      {c.phone}
                    </a>
                  ) : (
                    "Not provided"
                  )}
                </dd>
                <dt>Location</dt>
                <dd>{c.location}</dd>
                <dt>Customer since</dt>
                <dd>{date(c.since, true)}</dd>
              </dl>
            </Card>
            {financials && (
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
                  <span>Lifetime margin after freight</span>
                </div>
              </Card>
            )}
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
  const [query, setQuery] = useState("");
  const { data: products = [] } = useProducts();
  const normalizedQuery = query.trim().toLowerCase();
  const rows = products
    .map((p) => {
      const purchases = orders.flatMap((order) =>
        order.items
          .filter((item) => item.productId === p.id)
          .map((item) => ({ order, item })),
      );
      const qty = purchases.reduce((sum, x) => sum + x.item.quantity, 0);
      const paid = addMoney(
        ...purchases.map((x) =>
          multiplyMoney(x.item.unitPrice, x.item.quantity),
        ),
      );
      const cost = addMoney(...purchases.map((x) => itemTotals(x.item).cost));
      return { p, purchases, qty, paid, cost };
    })
    .filter(
      (x) =>
        x.qty &&
        (!normalizedQuery ||
          [x.p.name, x.p.sku, x.p.description].some((value) =>
            value?.toLowerCase().includes(normalizedQuery),
          )),
    )
    .sort((a, b) => b.qty - a.qty);
  return (
    <Card className="table-card purchased-products-card">
      <div className="card-head purchased-products-head">
        <div>
          <h2>Products purchased</h2>
          <p>
            {showFinancials
              ? "Click a product to see every purchase and its inventory or same day costs."
              : "Click a product to see every purchase and the price paid."}
          </p>
        </div>
        <label className="purchased-products-search">
          <Search />
          <input
            aria-label="Search purchased products"
            placeholder="Search products"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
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
              {showFinancials && <th className="num">Order cost</th>}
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
                              const lineCost = itemTotals(item).cost;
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
                                            multiplyMoney(
                                              item.unitPrice,
                                              item.quantity,
                                            ),
                                            2,
                                          )}
                                        </dd>
                                      </div>
                                      {showFinancials && (
                                        <div>
                                          <dt>Order cost</dt>
                                          <dd>{money(lineCost, 2)}</dd>
                                        </div>
                                      )}
                                    </dl>
                                  </div>
                                  {showFinancials && (
                                    <div className="fifo-box">
                                      <div className="fifo-title">
                                        <b>Order cost breakdown</b>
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
                                                multiplyMoney(
                                                  layer.unitCost,
                                                  layer.quantity,
                                                ),
                                                2,
                                              )}
                                            </b>
                                          </div>
                                        ))}
                                        {item.dropship && (
                                          <div>
                                            <span>
                                              Same day ·{" "}
                                              {item.dropship.supplier} ·{" "}
                                              {item.dropship.quantity} units ×{" "}
                                              {money(item.dropship.unitCost, 2)}
                                            </span>
                                            <b>
                                              {money(
                                                multiplyMoney(
                                                  item.dropship.unitCost,
                                                  item.dropship.quantity,
                                                ),
                                                2,
                                              )}
                                            </b>
                                          </div>
                                        )}
                                        <div className="fifo-total">
                                          <span>Total order cost</span>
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
  const { can } = useAuth();
  const {
      data: orders,
      isLoading: ordersLoading,
      isError: ordersError,
    } = useOrders(),
    {
      data: customers = [],
      isLoading: customersLoading,
      isError: customersError,
    } = useCustomers(),
    {
      data: products = [],
      isLoading: productsLoading,
      isError: productsError,
    } = useProducts(),
    [q, setQ] = useState(""),
    [status, setStatus] = useState("all"),
    [customerQuery, setCustomerQuery] = useState(""),
    [productQuery, setProductQuery] = useState(""),
    [fromDate, setFromDate] = useState(""),
    [toDate, setToDate] = useState(""),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(25);
  if (ordersLoading || customersLoading || productsLoading) return <Spinner />;
  if (ordersError || customersError || productsError || !orders)
    return <ErrorState />;
  const normalizedQuery = q.trim().toLowerCase();
  const normalizedCustomerQuery = customerQuery.trim().toLowerCase();
  const normalizedProductQuery = productQuery.trim().toLowerCase();
  const filtered = orders.filter((o) => {
    const customer = customers.find((c) => c.id === o.customerId);
    const orderDate = freightOrderDate(o.date);
    return (
      (!normalizedQuery ||
        o.number.toLowerCase().includes(normalizedQuery) ||
        customer?.name.toLowerCase().includes(normalizedQuery)) &&
      (status === "all" || o.status === status) &&
      (!normalizedCustomerQuery ||
        customer?.name.toLowerCase().includes(normalizedCustomerQuery)) &&
      (!normalizedProductQuery ||
        o.items.some((item) => {
          const product = products.find(
            (candidate) => candidate.id === item.productId,
          );
          return product?.name.toLowerCase().includes(normalizedProductQuery);
        })) &&
      (!fromDate || orderDate >= fromDate) &&
      (!toDate || orderDate <= toDate)
    );
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageStart = (currentPage - 1) * pageSize;
  const visibleOrders = filtered.slice(pageStart, pageStart + pageSize);
  const hasFilters = Boolean(
    q ||
    status !== "all" ||
    customerQuery ||
    productQuery ||
    fromDate ||
    toDate,
  );
  const financials = can("view_financials");
  const freightOrderCount = financials
    ? filtered.filter((order) => order.freightCost !== null).length
    : 0;
  const reportFilters = {
    search: q,
    status,
    customer: customerQuery,
    product: productQuery,
    fromDate,
    toDate,
  };
  const exportOrdersCsv = () => {
    const headers = ["Order", "Customer", "Date", "Status", "Revenue"];
    if (financials)
      headers.push(
        "Product cost",
        "Freight",
        "Total cost",
        "Gross profit",
        "Gross margin",
        "Net profit",
        "Net margin",
      );
    const rows = filtered.map((order) => {
      const customer = customers.find(
        (candidate) => candidate.id === order.customerId,
      );
      const totals = orderTotals(order);
      const row = [
        order.number,
        customer?.name || "",
        torontoDate(new Date(order.date)),
        order.status,
        totals.revenue.toFixed(2),
      ];
      if (financials)
        row.push(
          (totals.cost - (order.freightCost ?? 0)).toFixed(2),
          order.freightCost === null ? "" : order.freightCost.toFixed(2),
          order.freightCost === null ? "" : totals.cost.toFixed(2),
          totals.grossProfit.toFixed(2),
          `${totals.grossMargin.toFixed(2)}%`,
          order.freightCost === null ? "" : totals.profit.toFixed(2),
          order.freightCost === null ? "" : `${totals.margin.toFixed(2)}%`,
        );
      return row;
    });
    downloadCsv(`orders-report-${torontoDate()}.csv`, headers, rows);
  };
  const downloadHtmlReport = () =>
    downloadOrdersReportHtml(filtered, customers, reportFilters, financials);
  const clearFilters = () => {
    setPage(1);
    setQ("");
    setStatus("all");
    setCustomerQuery("");
    setProductQuery("");
    setFromDate("");
    setToDate("");
  };
  return (
    <div className="page">
      <PageHeader
        eyebrow="Sales"
        title="Orders"
        description="Filter orders, then download a report of the matching results."
        action={<Button>+ New order</Button>}
      />
      <Card className="table-card">
        <div className="table-toolbar">
          <label className="input-search">
            <Search />
            <input
              placeholder="Search orders or customers…"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <select
            aria-label="Filter by order status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All statuses</option>
            <option value="Paid">Paid</option>
            <option value="Pending">Pending</option>
            <option value="Overdue">Overdue</option>
          </select>
          <input
            className="table-filter-search"
            aria-label="Search customers"
            list="orders-customers"
            placeholder="All customers"
            value={customerQuery}
            onChange={(e) => {
              setCustomerQuery(e.target.value);
              setPage(1);
            }}
          />
          <datalist id="orders-customers">
            {customers.map((customer) => (
              <option key={customer.id} value={customer.name} />
            ))}
          </datalist>
          <input
            className="table-filter-search"
            aria-label="Search products"
            list="orders-products"
            placeholder="All products"
            value={productQuery}
            onChange={(e) => {
              setProductQuery(e.target.value);
              setPage(1);
            }}
          />
          <datalist id="orders-products">
            {products.map((product) => (
              <option key={product.id} value={product.name} />
            ))}
          </datalist>
          <label className="date-filter">
            From{" "}
            <input
              aria-label="Orders from date"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className="date-filter">
            To{" "}
            <input
              aria-label="Orders to date"
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
            />
          </label>
          {hasFilters && (
            <Button className="text-button" onClick={clearFilters}>
              Clear
            </Button>
          )}
          <Button
            className="outline"
            onClick={exportOrdersCsv}
            disabled={!filtered.length}
          >
            <Download /> Download CSV
          </Button>
          <Button onClick={downloadHtmlReport} disabled={!filtered.length}>
            <Download /> Download HTML report
          </Button>
          {financials && (
            <a className="button outline" href="#orders-freight-report">
              Freight accounting
            </a>
          )}
        </div>
        <div className="table-filter-summary">
          Showing {filtered.length} of {orders.length} orders · Report includes
          all matching orders
          {financials && ` · ${freightOrderCount} with recorded freight`}
        </div>
        {filtered.length ? (
          <OrdersTable orders={visibleOrders} customers={customers} />
        ) : (
          <div className="table-filter-summary" role="status">
            No matching orders. Adjust or clear the filters.
          </div>
        )}
        <div className="table-pagination orders-pagination">
          <span role="status" aria-live="polite">
            Showing {filtered.length ? pageStart + 1 : 0}–
            {pageStart + visibleOrders.length} of {filtered.length} matching
            orders
          </span>
          <div>
            <label className="orders-page-size">
              Rows per page
              <select
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
              >
                {[10, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <nav
              className="orders-pagination-controls"
              aria-label="Orders pagination"
            >
              <Button
                className="outline"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft /> Previous
              </Button>
              <span>
                Page {currentPage} of {pageCount}
              </span>
              <Button
                className="outline"
                disabled={currentPage === pageCount}
                onClick={() => setPage(currentPage + 1)}
              >
                Next <ChevronRight />
              </Button>
            </nav>
          </div>
        </div>
      </Card>
      {financials && (
        <FreightReport
          orders={filtered}
          customers={customers}
          filters={reportFilters}
        />
      )}
    </div>
  );
}

function OrderFreightForm({
  orderId,
  cost,
}: {
  orderId: string;
  cost: number | null;
}) {
  const [value, setValue] = useState(cost === null ? "" : cost.toFixed(2));
  const [editing, setEditing] = useState(cost === null);
  const save = useSaveOrderFreight();
  const [message, setMessage] = useState("");
  return (
    <Card className="order-freight-card">
      <div className="order-freight-copy">
        <h2>Actual outbound freight</h2>
        <p>
          Record the shipping cost paid by the business. It is included in this
          order’s net profit.
        </p>
      </div>
      {cost !== null && !editing ? (
        <div className="order-freight-saved">
          <div>
            <span>Recorded freight</span>
            <strong>{money(cost)}</strong>
          </div>
          <Button
            type="button"
            className="outline"
            onClick={() => {
              setValue(cost.toFixed(2));
              setMessage("");
              setEditing(true);
            }}
          >
            Edit
          </Button>
        </div>
      ) : (
        <form
          className="order-freight-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const amount = value === "" ? null : Number(value);
            if (
              amount !== null &&
              (!Number.isFinite(amount) ||
                amount < 0 ||
                amount > 9999999999.99 ||
                !/^\d+(\.\d{1,2})?$/.test(value))
            ) {
              setMessage(
                "Enter a non-negative amount with at most two decimal places.",
              );
              return;
            }
            try {
              await save.mutateAsync({ orderId, cost: amount });
              setEditing(amount === null);
              setMessage(
                amount === null
                  ? "Freight cost removed."
                  : "Freight cost saved.",
              );
            } catch {
              setMessage("Could not save freight cost. Please try again.");
            }
          }}
        >
          <div className="form-grid freight-field">
            <label>
              Freight cost
              <div className="input-prefix">
                <span>$</span>
                <input
                  type="number"
                  min="0"
                  max="9999999999.99"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0.00"
                  required={cost === null}
                  disabled={save.isPending}
                  value={value}
                  onChange={(event) => {
                    setValue(event.target.value);
                    setMessage("");
                  }}
                />
                <i>CAD</i>
              </div>
              <small>
                {cost === null
                  ? "Enter 0.00 if there was no charge."
                  : "Clear the amount and save to remove it."}
              </small>
            </label>
          </div>
          <div className="order-freight-actions">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending
                ? "Saving…"
                : cost === null
                  ? "Save freight"
                  : "Save changes"}
            </Button>
            {cost !== null && (
              <Button
                type="button"
                className="outline"
                disabled={save.isPending}
                onClick={() => {
                  setValue(cost.toFixed(2));
                  setMessage("");
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        </form>
      )}
      {message && (
        <p className="freight-message" role="status">
          {message}
        </p>
      )}
    </Card>
  );
}

export function OrderDetailPage() {
  const { can } = useAuth();
  const financials = can("view_financials");
  const { orderId } = useParams({ from: "/orders/$orderId" }),
    { data: orders, isLoading } = useOrders(),
    { data: customers = [] } = useCustomers(),
    { data: products = [] } = useProducts(),
    [expanded, setExpanded] = useState<string[]>([]);
  const [dropshipItemId, setDropshipItemId] = useState<string | null>(null);
  const [dropshipSupplier, setDropshipSupplier] = useState("");
  const [dropshipQuantity, setDropshipQuantity] = useState("1");
  const [dropshipUnitCost, setDropshipUnitCost] = useState("");
  const [dropshipDate, setDropshipDate] = useState("");
  const setDropship = useSetOrderItemDropship();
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
            item.fifo.reduce((lotSum, lot) => lotSum + lot.quantity, 0) -
            (item.dropship?.quantity || 0),
        ),
      0,
    );
  const editingDropshipItem = o.items.find(
    (item) => item.id === dropshipItemId,
  );
  const openDropshipForm = (itemId: string) => {
    const item = o.items.find((entry) => entry.id === itemId);
    if (!item) return;
    setDropshipItemId(item.id);
    setDropshipSupplier(item.dropship?.supplier || "");
    setDropshipQuantity(
      String(
        item.dropship?.quantity ||
          Math.max(
            1,
            item.quantity -
              item.fifo.reduce((sum, lot) => sum + lot.quantity, 0),
          ),
      ),
    );
    setDropshipUnitCost(item.dropship?.unitCost.toFixed(2) || "");
    setDropshipDate(
      item.dropship?.fulfilledAt || torontoDate(new Date(o.date)),
    );
    setDropship.reset();
  };
  const closeDropshipForm = () => {
    setDropshipItemId(null);
    setDropship.reset();
  };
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
              This invoice is saved. Add a dated inventory purchase or record
              supplier direct fulfillment to complete its cost allocation.
            </span>
          </div>
        </div>
      )}
      <section className={`metrics ${financials ? "three" : "one"}`}>
        <Metric label="Actual invoice revenue" value={money(t.revenue)} />
        {financials && (
          <Metric
            label="Gross profit"
            value={money(t.grossProfit)}
            intent={t.grossProfit < 0 ? "negative" : "positive"}
            footer="Before freight"
          />
        )}
        {financials && (
          <Metric
            label="Net profit"
            value={o.freightCost === null ? "—" : money(t.profit)}
            intent={
              o.freightCost === null
                ? "default"
                : t.profit < 0
                  ? "negative"
                  : "positive"
            }
            footer={
              o.freightCost === null
                ? "Enter freight to calculate"
                : "After product cost and freight"
            }
          />
        )}
        {financials && (
          <Metric
            label="Order cost"
            value={money(t.cost)}
            footer="Includes entered freight"
          />
        )}
        {financials && (
          <Metric
            label="Freight cost"
            value={
              o.freightCost === null ? "Not entered" : money(o.freightCost)
            }
          />
        )}
        {financials && (
          <Metric
            label="Net margin"
            value={o.freightCost === null ? "—" : `${t.margin.toFixed(1)}%`}
            intent={
              o.freightCost !== null && t.margin < 0 ? "negative" : "default"
            }
          />
        )}
      </section>
      {financials && (
        <OrderFreightForm key={o.id} orderId={o.id} cost={o.freightCost} />
      )}
      <Card className="table-card order-items">
        <div className="card-head">
          <div>
            <h2>{financials ? "Products & order cost" : "Products"}</h2>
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
                {financials && <th className="num">Order cost</th>}
                {financials && <th className="num">Profit</th>}
                {financials && <th className="num">Margin</th>}
              </tr>
            </thead>
            <tbody>
              {o.items.map((i) => {
                const p = products.find((p) => p.id === i.productId)!,
                  cost = itemTotals(i).cost,
                  rev = itemTotals(i).revenue,
                  open = expanded.includes(i.id);
                return (
                  <Fragment key={i.id}>
                    <tr
                      className="expand-row"
                      key={i.id}
                      onClick={() =>
                        setExpanded((x) =>
                          open ? x.filter((y) => y !== i.id) : [...x, i.id],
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
                      <tr className="fifo-row" key={`${i.id}-fifo`}>
                        <td colSpan={7}>
                          <div className="fifo-box">
                            <div className="fifo-title">
                              <div>
                                <b>Order cost breakdown</b>
                                <span>
                                  FIFO stock cost plus any same day fulfillment
                                </span>
                              </div>
                              <Button
                                className="outline compact"
                                onClick={() => openDropshipForm(i.id)}
                              >
                                {i.dropship
                                  ? "Edit same day"
                                  : "Record same day"}
                              </Button>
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
                                  <b>
                                    {money(
                                      multiplyMoney(l.unitCost, l.quantity),
                                      2,
                                    )}
                                  </b>
                                </div>
                              ))}
                              {i.dropship && (
                                <div className="dropship-cost-row">
                                  <span className="layer-num">D</span>
                                  <div>
                                    <b>Same day · {i.dropship.supplier}</b>
                                    <small>
                                      Fulfilled{" "}
                                      {date(i.dropship.fulfilledAt, true)}
                                    </small>
                                  </div>
                                  <span>
                                    {i.dropship.quantity} units ×{" "}
                                    {money(i.dropship.unitCost, 2)}
                                  </span>
                                  <b>
                                    {money(
                                      multiplyMoney(
                                        i.dropship.unitCost,
                                        i.dropship.quantity,
                                      ),
                                      2,
                                    )}
                                  </b>
                                </div>
                              )}
                              <div className="fifo-total">
                                <span>Total order cost</span>
                                <b>{money(cost, 2)}</b>
                              </div>
                            </div>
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
      {editingDropshipItem && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDropshipForm();
          }}
        >
          <section
            className="modal-card calendar-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dropship-title"
          >
            <div className="modal-head">
              <div>
                <h2 id="dropship-title">
                  {editingDropshipItem.dropship
                    ? "Edit same day"
                    : "Record same day"}
                </h2>
                <p>
                  {products.find(
                    (product) => product.id === editingDropshipItem.productId,
                  )?.name || "Order item"}{" "}
                  · {editingDropshipItem.quantity} units on the invoice
                </p>
              </div>
              <Button
                className="icon-button"
                aria-label="Close"
                onClick={closeDropshipForm}
              >
                <X />
              </Button>
            </div>
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                try {
                  await setDropship.mutateAsync({
                    orderItemId: editingDropshipItem.id,
                    supplier: dropshipSupplier.trim(),
                    quantity: Number(dropshipQuantity),
                    unitCost: Number(dropshipUnitCost),
                    fulfilledAt: dropshipDate,
                  });
                  closeDropshipForm();
                } catch {
                  // Keep the form open so the mutation error can be shown.
                }
              }}
            >
              <div className="form-grid">
                <label>
                  Supplier
                  <input
                    required
                    minLength={2}
                    value={dropshipSupplier}
                    onChange={(event) =>
                      setDropshipSupplier(event.target.value)
                    }
                    placeholder="Supplier name"
                  />
                </label>
                <label>
                  Same day quantity
                  <input
                    type="number"
                    required
                    min="1"
                    max={editingDropshipItem.quantity}
                    step="1"
                    value={dropshipQuantity}
                    onChange={(event) =>
                      setDropshipQuantity(event.target.value)
                    }
                  />
                </label>
                <div>
                  <label>
                    Unit cost
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={dropshipUnitCost}
                      onChange={(event) =>
                        setDropshipUnitCost(event.target.value)
                      }
                      placeholder="0.00"
                    />
                  </label>
                  <PricePerMeterConverter
                    key={editingDropshipItem.id}
                    itemName={
                      products.find(
                        (product) =>
                          product.id === editingDropshipItem.productId,
                      )?.name || "Order item"
                    }
                    kind="cost"
                    onApply={(unitCost) =>
                      setDropshipUnitCost(unitCost.toFixed(2))
                    }
                  />
                </div>
                <label>
                  Fulfillment date
                  <input
                    type="date"
                    required
                    value={dropshipDate}
                    onChange={(event) => setDropshipDate(event.target.value)}
                  />
                </label>
              </div>
              <p className="dropship-form-note">
                These units will be removed from the order’s FIFO allocation and
                returned to inventory. Later sales may consume them through
                FIFO.
              </p>
              {setDropship.isError && (
                <div className="form-error">
                  {setDropship.error.message ||
                    "Could not save same day details."}
                </div>
              )}
              <div className="form-actions">
                {editingDropshipItem.dropship && (
                  <Button
                    type="button"
                    className="danger outline"
                    disabled={setDropship.isPending}
                    onClick={async () => {
                      try {
                        await setDropship.mutateAsync({
                          orderItemId: editingDropshipItem.id,
                          supplier: null,
                          quantity: 0,
                          unitCost: null,
                          fulfilledAt: null,
                        });
                        closeDropshipForm();
                      } catch {
                        // Keep the form open so the mutation error can be shown.
                      }
                    }}
                  >
                    Remove same day
                  </Button>
                )}
                <Button
                  type="button"
                  className="outline"
                  onClick={closeDropshipForm}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={setDropship.isPending}>
                  {setDropship.isPending ? "Saving…" : "Save same day"}
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
