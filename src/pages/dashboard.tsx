import { Link } from "@tanstack/react-router";
import { ChevronRight, Download } from "lucide-react";
import { useState } from "react";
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
import { useAuth } from "../auth";
import { DashboardCalendar } from "../components/Calendar";
import { OrdersTable } from "../components/orders/OrdersTable";
import {
  Card,
  ErrorState,
  Metric,
  PageHeader,
  Spinner,
} from "../components/ui";
import {
  useCustomers,
  useFiscalYearStart,
  useOrders,
  useProducts,
} from "../hooks/use-data";
import { addMoney, isTodayOrLater, money, orderTotals } from "../utils/format";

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
        description="Revenue, inventory costs, and profitability for the selected records."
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
