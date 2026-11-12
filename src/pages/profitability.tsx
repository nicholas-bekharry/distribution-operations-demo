import { Fragment, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, Download, Search } from "lucide-react";
import {
  Badge,
  Button,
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
import { date, money, torontoDate } from "../utils/format";
import { downloadCsv } from "../utils/csv";
import {
  buildProductPerformance,
  marginChange,
  previousWindow,
  profitabilityWindow,
  profitContribution,
  summarizePerformance,
} from "../utils/product-profitability";
import type {
  ProductPerformance,
  ProfitabilityPeriod,
} from "../utils/product-profitability";
import "./profitability.css";

type Attention =
  "all" | "loss" | "below" | "declining" | "pending" | "no-sales";
type Sort = "profit" | "loss" | "margin" | "revenue" | "declining";
const quantity = (value: number) =>
  new Intl.NumberFormat("en-CA", { maximumFractionDigits: 8 }).format(value);
const percent = (value: number | null) =>
  value === null ? "—" : `${value.toFixed(1)}%`;
const points = (value: number | null) =>
  value === null
    ? "—"
    : `${value > 0 ? "+" : ""}${value.toFixed(1)} percentage points`;
const change = (current: number, previous: number) =>
  `${current - previous >= 0 ? "+" : "−"}${money(Math.abs(current - previous))} vs previous period`;

export function ProfitabilityPage() {
  const products = useProducts();
  const orders = useOrders();
  const customers = useCustomers();
  const fiscal = useFiscalYearStart();
  const today = torontoDate();
  const [period, setPeriod] = useState<ProfitabilityPeriod>("reporting");
  const [custom, setCustom] = useState({
    from: `${today.slice(0, 4)}-01-01`,
    to: today,
  });
  const [query, setQuery] = useState("");
  const [attention, setAttention] = useState<Attention>("all");
  const [marginBand, setMarginBand] = useState("all");
  const [targetInput, setTargetInput] = useState("30");
  const [sort, setSort] = useState<Sort>("profit");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showExtraColumns, setShowExtraColumns] = useState(false);
  const { window, validWindow, previous, allRows, previousRows } =
    useMemo(() => {
      const window = profitabilityWindow(
        period,
        today,
        fiscal.data || "2026-08-17",
        custom,
      );
      const validWindow = Boolean(
        window.to &&
        (period !== "custom" || window.from) &&
        (!window.from || window.from <= window.to),
      );
      const previous = validWindow ? previousWindow(window) : null;
      return {
        window,
        validWindow,
        previous,
        allRows: validWindow
          ? buildProductPerformance(
              products.data || [],
              orders.data || [],
              window,
            )
          : [],
        previousRows: previous
          ? buildProductPerformance(
              products.data || [],
              orders.data || [],
              previous,
            )
          : [],
      };
    }, [period, today, fiscal.data, custom, products.data, orders.data]);
  const targetValid =
    targetInput.trim() !== "" &&
    Number.isFinite(Number(targetInput)) &&
    Number(targetInput) >= 0 &&
    Number(targetInput) <= 100;
  const target = targetValid ? Number(targetInput) : 30;
  const previousById = new Map(
    previousRows.map((row) => [row.product.id, row]),
  );
  const matchesAttention = (row: ProductPerformance, filter: Attention) => {
    const delta = marginChange(row, previousById.get(row.product.id));
    return (
      filter === "all" ||
      (filter === "loss" && row.profit < 0) ||
      (filter === "pending" && row.pending > 0) ||
      (filter === "no-sales" && row.transactions.length === 0) ||
      (filter === "below" &&
        row.pending === 0 &&
        row.margin !== null &&
        row.margin < target) ||
      (filter === "declining" && delta !== null && delta < -0.05)
    );
  };
  const rows = allRows
    .filter((row) => {
      const search = query.trim().toLowerCase();
      return (
        (!search ||
          `${row.product.name} ${row.product.sku}`
            .toLowerCase()
            .includes(search)) &&
        matchesAttention(row, attention) &&
        (marginBand === "all" ||
          (row.transactions.length > 0 &&
            row.margin !== null &&
            (marginBand === "under30"
              ? row.margin < 30
              : marginBand === "30to50"
                ? row.margin >= 30 && row.margin < 50
                : row.margin >= 50)))
      );
    })
    .sort((a, b) => {
      let difference: number;
      if (sort === "margin")
        difference = (b.margin ?? -Infinity) - (a.margin ?? -Infinity);
      else if (sort === "revenue") difference = b.revenue - a.revenue;
      else if (sort === "loss") difference = a.profit - b.profit;
      else if (sort === "declining")
        difference =
          (marginChange(a, previousById.get(a.product.id)) ?? Infinity) -
          (marginChange(b, previousById.get(b.product.id)) ?? Infinity);
      else difference = b.profit - a.profit;
      return (
        (Number.isNaN(difference) ? 0 : difference) ||
        a.product.name.localeCompare(b.product.name)
      );
    });
  const total = summarizePerformance(rows);
  const ids = new Set(rows.map((row) => row.product.id));
  const priorTotal = summarizePerformance(
    previousRows.filter((row) => ids.has(row.product.id)),
  );
  const filtered = Boolean(
    query.trim() || attention !== "all" || marginBand !== "all",
  );
  const pageCount = Math.max(1, Math.ceil(rows.length / 20));
  const currentPage = Math.min(page, pageCount);
  const visibleRows = rows.slice((currentPage - 1) * 20, currentPage * 20);
  const customerNames = new Map(
    (customers.data || []).map((customer) => [customer.id, customer.name]),
  );
  const selectAttention = (value: Attention) => {
    setAttention(value);
    setPage(1);
  };
  const reset = () => {
    setQuery("");
    setAttention("all");
    setMarginBand("all");
    setPage(1);
  };
  const attentionOptions: { value: Attention; label: string }[] = [
    { value: "all", label: "All products" },
    { value: "loss", label: "Losing money" },
    { value: "below", label: `Below ${target}% goal` },
    { value: "declining", label: "Profit percentage fell" },
    { value: "pending", label: "Missing costs" },
    { value: "no-sales", label: "No sales" },
  ];
  const exportRows = () =>
    downloadCsv(
      `product-profitability-${window.from || "all-time"}-to-${window.to}.csv`,
      [
        "Period start",
        "Period end",
        "Previous start",
        "Previous end",
        "Product",
        "SKU",
        "Quantity unit",
        "Units sold",
        "Revenue CAD",
        "Recorded product cost CAD (excludes freight)",
        "Gross profit CAD",
        "Margin",
        "Cost status",
        "Uncosted units",
        "Average selling price CAD",
        "Average recorded cost CAD",
        "Profit per unit CAD",
        "Previous revenue CAD",
        "Previous gross profit CAD",
        "Margin change pp",
        "Share of positive product profit",
        "Margin target",
      ],
      rows.map((row) => {
        const prior = previousById.get(row.product.id);
        const contribution = profitContribution(row.profit, allRows);
        const delta = marginChange(row, prior);
        return [
          window.from,
          window.to,
          previous?.from || "",
          previous?.to || "",
          row.product.name,
          row.product.sku,
          "Recorded quantity; UOM not configured",
          row.units,
          row.revenue.toFixed(2),
          row.cost.toFixed(2),
          row.profit.toFixed(2),
          row.margin === null ? "" : `${row.margin.toFixed(2)}%`,
          row.pending > 0
            ? "Provisional — cost pending"
            : row.transactions.length
              ? "Fully costed"
              : "No sales",
          row.pending,
          row.units ? (row.revenue / row.units).toFixed(2) : "",
          row.units ? (row.cost / row.units).toFixed(2) : "",
          row.units ? (row.profit / row.units).toFixed(2) : "",
          previous ? (prior?.revenue ?? 0).toFixed(2) : "",
          previous ? (prior?.profit ?? 0).toFixed(2) : "",
          delta === null ? "" : delta.toFixed(2),
          contribution.share === null
            ? ""
            : `${contribution.share.toFixed(2)}%`,
          `${target}%`,
        ];
      }),
    );

  if (products.isLoading || orders.isLoading || fiscal.isLoading)
    return <Spinner />;
  if (products.isError || orders.isError || fiscal.isError)
    return <ErrorState />;
  return (
    <div className="page product-profitability-page">
      <PageHeader
        eyebrow="Analytics"
        title="Product profitability"
        description="See how much money each product brings in, what it costs, and what is left over."
        action={
          <Button
            className="outline"
            disabled={!validWindow || !rows.length}
            onClick={exportRows}
          >
            <Download /> Download spreadsheet
          </Button>
        }
      />
      <Card className="profit-period-controls">
        <label>
          Show sales for
          <select
            value={period}
            onChange={(event) => {
              setPeriod(event.target.value as ProfitabilityPeriod);
              setPage(1);
            }}
          >
            <option value="reporting">Since reporting start date</option>
            <option value="90">Last 90 days</option>
            <option value="ytd">This year</option>
            <option value="all">All time</option>
            <option value="custom">Choose dates</option>
          </select>
        </label>
        {period === "custom" && (
          <>
            <label>
              From
              <input
                type="date"
                value={custom.from}
                onChange={(event) => {
                  setCustom({ ...custom, from: event.target.value });
                  setPage(1);
                }}
              />
            </label>
            <label>
              To
              <input
                type="date"
                value={custom.to}
                onChange={(event) => {
                  setCustom({ ...custom, to: event.target.value });
                  setPage(1);
                }}
              />
            </label>
          </>
        )}
        <div className="profit-period-description">
          {validWindow ? (
            <>
              <b>
                {window.from ? date(window.from) : "Earliest available sale"} –{" "}
                {date(window.to)}
              </b>
              <small>
                {previous
                  ? `Changes are compared with ${date(previous.from)} – ${date(previous.to)} (the same number of days).`
                  : "There is no earlier period to compare with all-time sales."}
              </small>
            </>
          ) : (
            <span role="alert">
              Choose a start and end date. The start must be on or before the
              end.
            </span>
          )}
        </div>
      </Card>
      <p className="profit-method">
        <b>Profit after product costs = sales − product costs.</b> Shipping and
        other business expenses are not included.
      </p>
      <details className="profit-explainer">
        <summary>How to read this page</summary>
        <div>
          <p>
            <b>Sales</b> is the amount billed to customers. <b>Product cost</b>{" "}
            is what the products sold cost to buy.{" "}
            <b>Profit after product costs</b> is sales minus those product
            costs.
          </p>
          <p>
            <b>Profit percentage</b> shows how much of each sales dollar is left
            after product costs. For example, if you sell an item for $100 and
            it costs $70, the profit is $30 and the profit percentage is 30%.
          </p>
          <p>
            These figures include paid and unpaid invoices. Product costs use
            the oldest available purchased stock first, plus any recorded costs
            for products sent directly by a supplier. Shipping and other
            business expenses are not included, so this is not the business’s
            final profit. All amounts are in Canadian dollars.
          </p>
          <p>
            When comparing profit percentages, a change from 30% to 35% is an
            increase of 5 percentage points. A dash means there is not enough
            information to calculate a figure.
          </p>
        </div>
      </details>
      {validWindow && (
        <>
          <div className="profit-results-heading">
            <b>
              {filtered
                ? "Filtered results"
                : "All products in selected period"}
            </b>
            <span>
              {rows.length} of {allRows.length} products
            </span>
          </div>
          <section className="metrics three">
            <Metric
              label="Sales to customers"
              value={money(total.revenue)}
              footer={
                previous
                  ? change(total.revenue, priorTotal.revenue)
                  : "Total billed for products"
              }
            />
            <Metric
              label="Product costs recorded"
              value={money(total.cost)}
              footer={
                total.pending > 0
                  ? `${quantity(total.pending)} units still need costs`
                  : "Cost of products sold, excluding shipping"
              }
            />
            <Metric
              label={
                total.pending > 0
                  ? "Profit after product costs · estimate"
                  : "Profit after product costs"
              }
              value={money(total.profit)}
              intent={total.profit < 0 ? "negative" : "positive"}
              footer={`${percent(total.margin)} of sales left after product costs${previous ? ` · ${change(total.profit, priorTotal.profit)}${total.pending || priorTotal.pending ? " (estimated)" : ` · ${points(total.margin !== null && priorTotal.margin !== null ? total.margin - priorTotal.margin : null)} change in profit percentage`}` : ""}`}
            />
          </section>
          {allRows.some((row) => row.pending > 0) && (
            <div className="profit-cost-warning" role="status">
              <b>
                Some product costs are missing, so the profit shown may be too
                high.
              </b>
              <span>
                Select “Missing costs,” then select a product to find the
                invoices that need a product cost.
              </span>
            </div>
          )}
          <Card className="profit-attention-panel">
            <div className="profit-attention-header">
              <b>Find products to review</b>
              <label>
                Profit percentage goal{" "}
                <span>
                  <input
                    aria-label="Profit percentage goal"
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={targetInput}
                    onChange={(event) => {
                      setTargetInput(event.target.value);
                      setPage(1);
                    }}
                  />{" "}
                  %
                </span>
              </label>
            </div>
            {!targetValid && (
              <p role="alert">
                Enter a goal from 0% to 100%. Using 30% until corrected.
              </p>
            )}
            <div className="profit-attention-options">
              {attentionOptions.map((option) => (
                <Button
                  key={option.value}
                  className={
                    attention === option.value ? "compact" : "outline compact"
                  }
                  aria-pressed={attention === option.value}
                  disabled={option.value === "declining" && !previous}
                  onClick={() => selectAttention(option.value)}
                >
                  {option.label}
                  <span>
                    {
                      allRows.filter((row) =>
                        matchesAttention(row, option.value),
                      ).length
                    }
                  </span>
                </Button>
              ))}
            </div>
            <small>
              Select a button to see those products. The number shows how many
              there are. “Below goal” and “Profit percentage fell” only include
              products with complete costs; the latter compares products sold in
              both date ranges.
            </small>
          </Card>
          <Card className="table-card">
            <div className="table-toolbar">
              <label className="input-search">
                <Search />
                <input
                  aria-label="Search products by name or SKU"
                  placeholder="Search name or SKU…"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                />
              </label>
              <label className="profit-select-label">
                Sort by
                <select
                  value={sort}
                  onChange={(event) => {
                    setSort(event.target.value as Sort);
                    setPage(1);
                  }}
                >
                  <option value="profit">Most profit</option>
                  <option value="loss">Least profit</option>
                  <option value="margin">Highest profit percentage</option>
                  <option value="revenue">Most sales</option>
                  <option value="declining" disabled={!previous}>
                    Biggest drop in profit percentage
                  </option>
                </select>
              </label>
              <label className="profit-select-label">
                Profit percentage
                <select
                  value={marginBand}
                  onChange={(event) => {
                    setMarginBand(event.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">Any percentage</option>
                  <option value="under30">Under 30%</option>
                  <option value="30to50">30%–49.9%</option>
                  <option value="50plus">50% or higher</option>
                </select>
              </label>
              <Button
                className="outline compact"
                aria-pressed={showExtraColumns}
                onClick={() => setShowExtraColumns((visible) => !visible)}
              >
                {showExtraColumns ? "Hide extra columns" : "Show extra columns"}
              </Button>
            </div>
            <div className="profit-filter-summary">
              <span>
                {filtered
                  ? `Showing products matching: ${[query.trim() && `Search “${query.trim()}”`, attention !== "all" && attentionOptions.find((option) => option.value === attention)?.label, marginBand !== "all" && `Profit percentage: ${marginBand === "under30" ? "under 30%" : marginBand === "30to50" ? "30%–49.9%" : "50% or higher"}`].filter(Boolean).join(" · ")}`
                  : "Showing all products."}
              </span>
              {filtered && (
                <Button className="text-button" onClick={reset}>
                  Show all products
                </Button>
              )}
            </div>
            <p className="profit-table-note">
              Select a product name to see its invoices and costs. Comparisons
              use the same products in both date ranges. Figures marked
              “Estimate” may change when missing costs are added.
            </p>
            <div className="table-scroll">
              <table
                className={`product-profit-table${showExtraColumns ? " has-extra-columns" : ""}`}
              >
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="num">Units sold</th>
                    <th className="num">Sales</th>
                    <th className="num">Product cost</th>
                    <th className="num">Profit after product costs</th>
                    <th className="num">Profit percentage / change</th>
                    {showExtraColumns && (
                      <>
                        <th className="num">Average sale price / unit</th>
                        <th className="num">Average cost / unit</th>
                        <th className="num">Profit / unit</th>
                        <th>Share of profit</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => {
                    const prior = previousById.get(row.product.id);
                    const contribution = profitContribution(
                      row.profit,
                      allRows,
                    );
                    const isExpanded = expanded === row.product.id;
                    return (
                      <Fragment key={row.product.id}>
                        <tr>
                          <td>
                            <Button
                              className="text-button profit-expand"
                              aria-expanded={isExpanded}
                              aria-controls={`profit-detail-${row.product.id}`}
                              onClick={() =>
                                setExpanded(isExpanded ? null : row.product.id)
                              }
                            >
                              {isExpanded ? <ChevronDown /> : <ChevronRight />}{" "}
                              {row.product.name}
                            </Button>
                            <small>{row.product.sku}</small>
                            <Badge
                              tone={
                                row.pending > 0
                                  ? "warning"
                                  : row.transactions.length
                                    ? "success"
                                    : "neutral"
                              }
                            >
                              {row.pending > 0
                                ? `Missing costs · ${quantity(row.pending)} units`
                                : row.transactions.length
                                  ? "Costs recorded"
                                  : "No sales"}
                            </Badge>
                          </td>
                          <td className="num">{quantity(row.units)}</td>
                          <td className="num">
                            {money(row.revenue)}
                            {previous && (
                              <small>
                                {change(row.revenue, prior?.revenue ?? 0)}
                              </small>
                            )}
                          </td>
                          <td className="num">{money(row.cost)}</td>
                          <td
                            className={`num ${row.profit < 0 ? "loss" : "profit"}`}
                          >
                            {money(row.profit)}
                            {row.pending > 0 && <small>Estimate</small>}
                            {previous && (
                              <small>
                                {change(row.profit, prior?.profit ?? 0)}
                                {row.pending || prior?.pending
                                  ? " · estimate"
                                  : ""}
                              </small>
                            )}
                          </td>
                          <td className="num">
                            {percent(row.margin)}
                            {previous && (
                              <small>{points(marginChange(row, prior))}</small>
                            )}
                          </td>
                          {showExtraColumns && (
                            <>
                              <td className="num">
                                {row.units
                                  ? money(row.revenue / row.units)
                                  : "—"}
                              </td>
                              <td className="num">
                                {row.units ? money(row.cost / row.units) : "—"}
                                {row.pending > 0 && <small>Estimate</small>}
                              </td>
                              <td className="num">
                                {row.units
                                  ? money(row.profit / row.units)
                                  : "—"}
                              </td>
                              <td>
                                <span>
                                  {row.profit < 0
                                    ? `Loss ${money(Math.abs(row.profit))}`
                                    : contribution.share === null
                                      ? "—"
                                      : `${contribution.share.toFixed(1)}% of profits from profitable products`}
                                </span>
                                <div
                                  className={`profit-contribution-bar ${row.profit < 0 ? "is-loss" : ""}`}
                                >
                                  <i
                                    style={{ width: `${contribution.width}%` }}
                                  />
                                </div>
                              </td>
                            </>
                          )}
                        </tr>
                        {isExpanded && (
                          <tr className="profit-detail-row">
                            <td colSpan={showExtraColumns ? 10 : 6}>
                              <section
                                id={`profit-detail-${row.product.id}`}
                                aria-label={`${row.product.name} transactions`}
                              >
                                <h3>Sales and product costs</h3>
                                <p>
                                  {row.product.description || row.product.name}
                                </p>
                                {!row.transactions.length ? (
                                  <p>
                                    No sales for this product in the selected
                                    dates.
                                  </p>
                                ) : (
                                  <table className="profit-transactions">
                                    <thead>
                                      <tr>
                                        <th>Invoice / date</th>
                                        <th>Customer</th>
                                        <th className="num">
                                          Quantity / sale price
                                        </th>
                                        <th>
                                          Where the product cost comes from
                                        </th>
                                        <th className="num">Sales</th>
                                        <th className="num">Product cost</th>
                                        <th className="num">
                                          Profit after product costs
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {row.transactions.map((transaction) => (
                                        <tr
                                          key={`${transaction.order.id}-${transaction.item.id}`}
                                        >
                                          <td>
                                            <Link
                                              to="/orders/$orderId"
                                              params={{
                                                orderId: transaction.order.id,
                                              }}
                                            >
                                              {transaction.order.number}
                                            </Link>
                                            <small>
                                              {date(transaction.order.date)}
                                            </small>
                                            <small>
                                              {transaction.order.status}
                                            </small>
                                          </td>
                                          <td>
                                            {customers.isLoading
                                              ? "Loading customer…"
                                              : customerNames.get(
                                                  transaction.order.customerId,
                                                ) ||
                                                `Unavailable customer (${transaction.order.customerId})`}
                                          </td>
                                          <td className="num">
                                            {quantity(
                                              transaction.item.quantity,
                                            )}{" "}
                                            ×{" "}
                                            {money(transaction.item.unitPrice)}
                                          </td>
                                          <td>
                                            {transaction.item.fifo.map(
                                              (lot, index) => (
                                                <small
                                                  key={`${lot.lotId}-${index}`}
                                                >
                                                  Purchased stock ·{" "}
                                                  {lot.label || lot.lotId} ·{" "}
                                                  {quantity(lot.quantity)} ×{" "}
                                                  {money(lot.unitCost)}
                                                </small>
                                              ),
                                            )}
                                            {transaction.item.dropship && (
                                              <small>
                                                Sent by supplier ·{" "}
                                                {
                                                  transaction.item.dropship
                                                    .supplier
                                                }{" "}
                                                ·{" "}
                                                {date(
                                                  transaction.item.dropship
                                                    .fulfilledAt,
                                                )}{" "}
                                                ·{" "}
                                                {quantity(
                                                  transaction.item.dropship
                                                    .quantity,
                                                )}{" "}
                                                ×{" "}
                                                {money(
                                                  transaction.item.dropship
                                                    .unitCost,
                                                )}
                                              </small>
                                            )}
                                            {transaction.pending > 0 && (
                                              <Badge tone="warning">
                                                {quantity(transaction.pending)}{" "}
                                                units need costs — open the
                                                invoice to add them
                                              </Badge>
                                            )}
                                            {!transaction.item.fifo.length &&
                                              !transaction.item.dropship &&
                                              !transaction.pending && (
                                                <small>
                                                  No product costs recorded
                                                </small>
                                              )}
                                          </td>
                                          <td className="num">
                                            {money(transaction.revenue)}
                                          </td>
                                          <td className="num">
                                            {money(transaction.cost)}
                                          </td>
                                          <td className="num">
                                            {money(transaction.profit)}
                                            {transaction.pending > 0 && (
                                              <small>Estimate</small>
                                            )}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                )}
                              </section>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                  {!rows.length && (
                    <tr>
                      <td colSpan={showExtraColumns ? 10 : 6}>
                        <div className="empty-state">
                          <h3>No matching products</h3>
                          <p>Try different dates or show all products.</p>
                          {filtered && (
                            <Button className="outline" onClick={reset}>
                              Show all products
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {showExtraColumns && (
              <p className="profit-table-note">
                Per-unit figures use the quantities recorded on invoices; a unit
                of measure has not been set. Share of profit shows each
                product’s share of the profits from profitable products across
                the selected dates, including products hidden by filters. Losses
                are shown separately. Longer bars mean a larger profit or loss.
                Missing costs can make these figures estimates.
              </p>
            )}
            <div className="table-pagination">
              <span>
                {rows.length
                  ? `${(currentPage - 1) * 20 + 1}–${Math.min(currentPage * 20, rows.length)} of ${rows.length}`
                  : "0 products"}
              </span>
              <div>
                <Button
                  className="outline compact"
                  disabled={currentPage === 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Previous
                </Button>
                <span>
                  Page {currentPage} of {pageCount}
                </span>
                <Button
                  className="outline compact"
                  disabled={currentPage === pageCount}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
