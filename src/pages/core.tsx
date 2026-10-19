import { Fragment, useMemo, useState } from "react";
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
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Filter,
  MoreHorizontal,
  Plus,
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
  useAddCalendarEvent,
  useCalendarEvents,
  useCustomers,
  useDeleteCalendarEvent,
  useOrders,
  useProducts,
  useSaveCustomerNotes,
  useSetOrderItemDropship,
  useSaveOrderFreight,
  useUpdateCalendarEvent,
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
          : new Date(end.getFullYear(), end.getMonth() - Number(range) + 1, 1);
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
          <Button className="outline">
            <Download /> Export report
          </Button>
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
                width={68}
                domain={chartDomain}
                tickCount={5}
                tickFormatter={(value) => compactMoney(Number(value))}
              />
              <Tooltip formatter={(value) => [money(Number(value))]} />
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

function localDateTimeValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function CalendarPage() {
  return (
    <div className="page calendar-page">
      <PageHeader
        eyebrow="Schedule"
        title="Calendar"
        description="Manage your meetings, deadlines, and reminders."
      />
      <DashboardCalendar />
    </div>
  );
}

function DashboardCalendar() {
  const { data: events = [] } = useCalendarEvents();
  const addEvent = useAddCalendarEvent();
  const deleteEvent = useDeleteCalendarEvent();
  const updateEvent = useUpdateCalendarEvent();
  const today = useMemo(() => new Date(), []);
  const [month, setMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [selected, setSelected] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), today.getDate()),
  );
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"meeting" | "deadline">("meeting");
  const [startsAt, setStartsAt] = useState(() => localDateTimeValue(today));
  const [notes, setNotes] = useState("");
  const [notifyBefore, setNotifyBefore] = useState("15");
  const monthKey = (value: Date) =>
    `${value.getFullYear()}-${value.getMonth()}-${value.getDate()}`;
  const selectedEvents = events.filter(
    (event) => monthKey(new Date(event.startsAt)) === monthKey(selected),
  );
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: firstDay + days }, (_, index) =>
    index < firstDay ? null : index - firstDay + 1,
  );
  const openAdd = (day = selected) => {
    setSelected(day);
    const initial = new Date(day);
    initial.setHours(9, 0, 0, 0);
    setStartsAt(localDateTimeValue(initial));
    setTitle("");
    setKind("meeting");
    setNotes("");
    setNotifyBefore("15");
    setEditingId(null);
    setAdding(true);
  };
  const openEdit = (event: (typeof events)[number]) => {
    const eventDate = new Date(event.startsAt);
    setSelected(
      new Date(
        eventDate.getFullYear(),
        eventDate.getMonth(),
        eventDate.getDate(),
      ),
    );
    setMonth(new Date(eventDate.getFullYear(), eventDate.getMonth(), 1));
    setTitle(event.title);
    setKind(event.kind);
    setStartsAt(localDateTimeValue(eventDate));
    setNotes(event.notes);
    setNotifyBefore(
      event.notifyMinutesBefore === null
        ? "none"
        : String(event.notifyMinutesBefore),
    );
    setEditingId(event.id);
    setAdding(true);
  };
  return (
    <>
      <Card className="alerts-card calendar-card">
        <div className="card-head calendar-heading">
          <div>
            <h2>Calendar</h2>
            <p>Meetings and deadlines</p>
          </div>
          <Button className="small" onClick={() => openAdd()}>
            <Plus /> Add
          </Button>
        </div>
        <div className="calendar-nav">
          <Button
            className="icon-button"
            aria-label="Previous month"
            onClick={() =>
              setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))
            }
          >
            <ChevronLeft />
          </Button>
          <div className="calendar-period">
            <select
              aria-label="Calendar month"
              value={month.getMonth()}
              onChange={(event) =>
                setMonth(
                  new Date(month.getFullYear(), Number(event.target.value), 1),
                )
              }
            >
              {Array.from({ length: 12 }, (_, index) => (
                <option key={index} value={index}>
                  {new Date(2000, index, 1).toLocaleDateString("en-CA", {
                    month: "long",
                  })}
                </option>
              ))}
            </select>
            <input
              aria-label="Calendar year"
              type="number"
              min="1"
              max="9999"
              value={month.getFullYear()}
              onChange={(event) => {
                const year = Number(event.target.value);
                if (year >= 1 && year <= 9999) {
                  const next = new Date(month);
                  next.setFullYear(year);
                  setMonth(next);
                }
              }}
            />
          </div>
          <Button
            className="icon-button"
            aria-label="Next month"
            onClick={() =>
              setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))
            }
          >
            <ChevronRight />
          </Button>
        </div>
        <div className="calendar-grid calendar-weekdays">
          {["S", "M", "T", "W", "T", "F", "S"].map((label, i) => (
            <span key={`${label}-${i}`}>{label}</span>
          ))}
        </div>
        <div className="calendar-grid">
          {cells.map((day, index) => {
            if (!day) return <span key={`blank-${index}`} />;
            const value = new Date(month.getFullYear(), month.getMonth(), day);
            const hasEvent = events.some(
              (event) => monthKey(new Date(event.startsAt)) === monthKey(value),
            );
            const isToday = monthKey(value) === monthKey(today);
            const isSelected = monthKey(value) === monthKey(selected);
            return (
              <button
                key={day}
                className={`${isToday ? "today" : ""} ${isSelected ? "selected" : ""}`}
                onClick={() => setSelected(value)}
                onDoubleClick={() => openAdd(value)}
              >
                {day}
                {hasEvent && <i />}
              </button>
            );
          })}
        </div>
        <div className="calendar-agenda">
          <b>
            {selected.toLocaleDateString("en-CA", {
              weekday: "short",
              month: "short",
              day: "numeric",
            })}
          </b>
          {selectedEvents.length ? (
            selectedEvents.map((event) => (
              <div className={`calendar-event ${event.kind}`} key={event.id}>
                <div>
                  <strong>{event.title}</strong>
                  <small>
                    {new Date(event.startsAt).toLocaleTimeString("en-CA", {
                      hour: "numeric",
                      minute: "2-digit",
                    })}{" "}
                    · {event.kind}
                  </small>
                </div>
                <span className="calendar-event-actions">
                  <Button
                    className="calendar-action edit"
                    onClick={() => openEdit(event)}
                  >
                    Edit
                  </Button>
                  <Button
                    className="calendar-action delete"
                    onClick={() => deleteEvent.mutate(event.id)}
                  >
                    Delete
                  </Button>
                </span>
              </div>
            ))
          ) : (
            <p>No events scheduled.</p>
          )}
        </div>
      </Card>
      {adding && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAdding(false);
          }}
        >
          <section
            className="modal-card calendar-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-event-title"
          >
            <div className="modal-head">
              <div>
                <h2 id="calendar-event-title">
                  {editingId ? "Edit event" : "Add to calendar"}
                </h2>
                <p>
                  {editingId
                    ? "Update the event details or its reminder."
                    : "Schedule a meeting or deadline and choose when to be reminded."}
                </p>
              </div>
              <Button
                className="icon-button"
                aria-label="Close"
                onClick={() => setAdding(false)}
              >
                <X />
              </Button>
            </div>
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                const values = {
                  title: title.trim(),
                  kind,
                  startsAt: new Date(startsAt).toISOString(),
                  notes: notes.trim(),
                  notifyMinutesBefore:
                    notifyBefore === "none" ? null : Number(notifyBefore),
                };
                if (editingId)
                  await updateEvent.mutateAsync({ id: editingId, ...values });
                else await addEvent.mutateAsync(values);
                setTitle("");
                setNotes("");
                setEditingId(null);
                setAdding(false);
              }}
            >
              <div className="form-grid">
                <label className="calendar-title-field">
                  Title
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Quarterly planning"
                  />
                </label>
                <label>
                  Type
                  <select
                    value={kind}
                    onChange={(e) =>
                      setKind(e.target.value as "meeting" | "deadline")
                    }
                  >
                    <option value="meeting">Meeting</option>
                    <option value="deadline">Deadline</option>
                  </select>
                </label>
                <label>
                  Date and time
                  <input
                    required
                    type="datetime-local"
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                  />
                </label>
                <label>
                  Notify me
                  <select
                    value={notifyBefore}
                    onChange={(e) => setNotifyBefore(e.target.value)}
                  >
                    <option value="none">No notification</option>
                    <option value="0">At event time</option>
                    <option value="15">15 minutes before</option>
                    <option value="60">1 hour before</option>
                    <option value="1440">1 day before</option>
                  </select>
                </label>
                <label className="calendar-title-field">
                  Notes
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional details"
                  />
                </label>
              </div>
              {(addEvent.isError || updateEvent.isError) && (
                <div className="form-error">
                  Could not save this event. Please try again.
                </div>
              )}
              <div className="form-actions">
                <Button
                  type="button"
                  className="outline"
                  onClick={() => setAdding(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={addEvent.isPending || updateEvent.isPending}
                >
                  {editingId ? "Save changes" : "Save event"}
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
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
  const hasFreight = financials && orders.some((order) => order.freightCost !== null);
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
                    {o.freightCost !== null && <MoneyCell value={o.freightCost} />}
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
                    {o.freightCost === null ? <span className="muted">—</span> : <Margin value={t.margin} />}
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
                return {
                  r: addMoney(a.r, t.revenue),
                  p: addMoney(a.p, t.profit),
                };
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
      const cost = addMoney(
        ...purchases.map((x) => itemTotals(x.item).cost),
      );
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
                                            <span>Same day · {item.dropship.supplier} · {item.dropship.quantity} units × {money(item.dropship.unitCost, 2)}</span>
                                            <b>{money(multiplyMoney(item.dropship.unitCost, item.dropship.quantity), 2)}</b>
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
  const { data: orders, isLoading } = useOrders(),
    { data: customers = [] } = useCustomers(),
    { data: products = [] } = useProducts(),
    [q, setQ] = useState(""),
    [status, setStatus] = useState("all"),
    [customerQuery, setCustomerQuery] = useState(""),
    [productQuery, setProductQuery] = useState(""),
    [fromDate, setFromDate] = useState(""),
    [toDate, setToDate] = useState("");
  if (isLoading) return <Spinner />;
  const normalizedQuery = q.trim().toLowerCase();
  const normalizedCustomerQuery = customerQuery.trim().toLowerCase();
  const normalizedProductQuery = productQuery.trim().toLowerCase();
  const filtered = (orders || []).filter((o) => {
    const customer = customers.find((c) => c.id === o.customerId);
    const orderDate = o.date.slice(0, 10);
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
  const hasFilters = Boolean(
    q ||
    status !== "all" ||
    customerQuery ||
    productQuery ||
    fromDate ||
    toDate,
  );
  const exportOrders = () => {
    const financials = can("view_financials");
    const hasFreight = financials && filtered.some((order) => order.freightCost !== null);
    const headers = ["Order", "Customer", "Date", "Status", "Revenue"];
    if (hasFreight) headers.push("Freight");
    if (financials) headers.push("Profit", "Margin", "Net Margin");
    const rows = filtered.map((order) => {
      const customer = customers.find(
        (candidate) => candidate.id === order.customerId,
      );
      const totals = orderTotals(order);
      const row = [
        order.number,
        customer?.name || "",
        order.date.slice(0, 10),
        order.status,
        totals.revenue.toFixed(2),
      ];
      if (hasFreight) row.push(order.freightCost === null ? "" : order.freightCost.toFixed(2));
      if (financials)
        row.push(
          totals.profit.toFixed(2),
          `${totals.grossMargin.toFixed(2)}%`,
          order.freightCost === null ? "" : `${totals.margin.toFixed(2)}%`,
        );
      return row;
    });
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((value) => `"${value.replace(/"/g, '""')}"`).join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const clearFilters = () => {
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
        description="Track sales, fulfillment costs, and profit on every transaction."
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
          <select
            aria-label="Filter by order status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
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
            onChange={(e) => setCustomerQuery(e.target.value)}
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
            onChange={(e) => setProductQuery(e.target.value)}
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
              onChange={(e) => setFromDate(e.target.value)}
            />
          </label>
          <label className="date-filter">
            To{" "}
            <input
              aria-label="Orders to date"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </label>
          {hasFilters && (
            <Button className="text-button" onClick={clearFilters}>
              Clear
            </Button>
          )}
          <Button className="outline" onClick={exportOrders}>
            <Download /> Export
          </Button>
        </div>
        <div className="table-filter-summary">
          Showing {filtered.length} of {(orders || []).length} orders
        </div>
        <OrdersTable orders={filtered} customers={customers} />
      </Card>
    </div>
  );
}

function OrderFreightForm({ orderId, cost }: { orderId: string; cost: number | null }) {
  const [value, setValue] = useState(cost === null ? "" : cost.toFixed(2));
  const [editing, setEditing] = useState(cost === null);
  const save = useSaveOrderFreight();
  const [message, setMessage] = useState("");
  return (
    <Card className="order-freight-card">
      <div className="order-freight-copy">
        <h2>Actual outbound freight</h2>
        <p>Record the shipping cost paid by the business. It is included in this order’s net profit.</p>
      </div>
      {cost !== null && !editing ? (
        <div className="order-freight-saved">
          <div>
            <span>Recorded freight</span>
            <strong>{money(cost)}</strong>
          </div>
          <Button type="button" className="outline" onClick={() => {
            setValue(cost.toFixed(2));
            setMessage("");
            setEditing(true);
          }}>Edit</Button>
        </div>
      ) : (
        <form className="order-freight-form" onSubmit={async (event) => {
          event.preventDefault();
          const amount = value === "" ? null : Number(value);
          if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 9999999999.99 || !/^\d+(\.\d{1,2})?$/.test(value))) {
            setMessage("Enter a non-negative amount with at most two decimal places.");
            return;
          }
          try {
            await save.mutateAsync({ orderId, cost: amount });
            setEditing(amount === null);
            setMessage(amount === null ? "Freight cost removed." : "Freight cost saved.");
          } catch {
            setMessage("Could not save freight cost. Please try again.");
          }
        }}>
          <div className="form-grid freight-field">
            <label>Freight cost
              <div className="input-prefix"><span>$</span><input type="number" min="0" max="9999999999.99" step="0.01" inputMode="decimal" placeholder="0.00" required={cost === null} disabled={save.isPending} value={value} onChange={(event) => { setValue(event.target.value); setMessage(""); }} /><i>CAD</i></div>
              <small>{cost === null ? "Enter 0.00 if there was no charge." : "Clear the amount and save to remove it."}</small>
            </label>
          </div>
          <div className="order-freight-actions">
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : cost === null ? "Save freight" : "Save changes"}</Button>
            {cost !== null && <Button type="button" className="outline" disabled={save.isPending} onClick={() => {
              setValue(cost.toFixed(2));
              setMessage("");
              setEditing(false);
            }}>Cancel</Button>}
          </div>
        </form>
      )}
      {message && <p className="freight-message" role="status">{message}</p>}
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
  const editingDropshipItem = o.items.find((item) => item.id === dropshipItemId);
  const openDropshipForm = (itemId: string) => {
    const item = o.items.find((entry) => entry.id === itemId);
    if (!item) return;
    setDropshipItemId(item.id);
    setDropshipSupplier(item.dropship?.supplier || "");
    setDropshipQuantity(String(item.dropship?.quantity || Math.max(1, item.quantity - item.fifo.reduce((sum, lot) => sum + lot.quantity, 0))));
    setDropshipUnitCost(item.dropship?.unitCost.toFixed(2) || "");
    setDropshipDate(item.dropship?.fulfilledAt || torontoDate(new Date(o.date)));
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
            intent={o.freightCost === null ? "default" : t.profit < 0 ? "negative" : "positive"}
            footer={o.freightCost === null ? "Enter freight to calculate" : "After product cost and freight"}
          />
        )}
        {financials && <Metric label="Order cost" value={money(t.cost)} footer="Includes entered freight" />}
        {financials && <Metric label="Freight cost" value={o.freightCost === null ? "Not entered" : money(o.freightCost)} />}
        {financials && (
          <Metric
            label="Net margin"
            value={o.freightCost === null ? "—" : `${t.margin.toFixed(1)}%`}
            intent={o.freightCost !== null && t.margin < 0 ? "negative" : "default"}
          />
        )}
      </section>
      {financials && <OrderFreightForm key={o.id} orderId={o.id} cost={o.freightCost} />}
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
                          open
                            ? x.filter((y) => y !== i.id)
                            : [...x, i.id],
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
                                <span>FIFO stock cost plus any same day fulfillment</span>
                              </div>
                              <Button className="outline compact" onClick={() => openDropshipForm(i.id)}>
                                {i.dropship ? "Edit same day" : "Record same day"}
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
                                    <small>Fulfilled {date(i.dropship.fulfilledAt, true)}</small>
                                  </div>
                                  <span>{i.dropship.quantity} units × {money(i.dropship.unitCost, 2)}</span>
                                  <b>{money(multiplyMoney(i.dropship.unitCost, i.dropship.quantity), 2)}</b>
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
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeDropshipForm();
        }}>
          <section className="modal-card calendar-modal" role="dialog" aria-modal="true" aria-labelledby="dropship-title">
            <div className="modal-head">
              <div>
                <h2 id="dropship-title">{editingDropshipItem.dropship ? "Edit same day" : "Record same day"}</h2>
                <p>{products.find((product) => product.id === editingDropshipItem.productId)?.name || "Order item"} · {editingDropshipItem.quantity} units on the invoice</p>
              </div>
              <Button className="icon-button" aria-label="Close" onClick={closeDropshipForm}><X /></Button>
            </div>
            <form onSubmit={async (event) => {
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
            }}>
              <div className="form-grid">
                <label>Supplier<input required minLength={2} value={dropshipSupplier} onChange={(event) => setDropshipSupplier(event.target.value)} placeholder="Supplier name" /></label>
                <label>Same day quantity<input type="number" required min="1" max={editingDropshipItem.quantity} step="1" value={dropshipQuantity} onChange={(event) => setDropshipQuantity(event.target.value)} /></label>
                <label>Unit cost<input type="number" required min="0" step="0.01" value={dropshipUnitCost} onChange={(event) => setDropshipUnitCost(event.target.value)} placeholder="0.00" /></label>
                <label>Fulfillment date<input type="date" required value={dropshipDate} onChange={(event) => setDropshipDate(event.target.value)} /></label>
              </div>
              <p className="dropship-form-note">These units will be removed from the order’s FIFO allocation and returned to inventory. Later sales may consume them through FIFO.</p>
              {setDropship.isError && <div className="form-error">{setDropship.error.message || "Could not save same day details."}</div>}
              <div className="form-actions">
                {editingDropshipItem.dropship && <Button type="button" className="danger outline" disabled={setDropship.isPending} onClick={async () => {
                  try {
                    await setDropship.mutateAsync({ orderItemId: editingDropshipItem.id, supplier: null, quantity: 0, unitCost: null, fulfilledAt: null });
                    closeDropshipForm();
                  } catch {
                    // Keep the form open so the mutation error can be shown.
                  }
                }}>Remove same day</Button>}
                <Button type="button" className="outline" onClick={closeDropshipForm}>Cancel</Button>
                <Button type="submit" disabled={setDropship.isPending}>{setDropship.isPending ? "Saving…" : "Save same day"}</Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
