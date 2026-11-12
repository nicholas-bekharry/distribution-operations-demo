import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import type { Customer, Order } from "../types";
import { Button, Card, Metric } from "./ui";
import {
  buildFreightReport,
  freightCoverageLabels,
  freightReportNote,
  type FreightCoverage,
} from "../utils/freight-report";
import { downloadCsv } from "../utils/csv";
import { date, money, torontoDate } from "../utils/format";
import {
  downloadFreightReportHtml,
  type ReportFilters,
} from "../utils/orders-report";

type View = "orders" | "monthly" | "customers";
const views: { value: View; label: string }[] = [
  { value: "orders", label: "By order" },
  { value: "monthly", label: "By month" },
  { value: "customers", label: "By customer" },
];
const entryLabels: Record<FreightCoverage, string> = {
  all: "All orders",
  recorded: "Cost entered",
  missing: "Cost missing",
};

export function FreightReport({
  orders,
  customers,
  filters,
}: {
  orders: Order[];
  customers: Customer[];
  filters: ReportFilters;
}) {
  const [coverage, setCoverage] = useState<FreightCoverage>("all");
  const [view, setView] = useState<View>("orders");
  const overview = buildFreightReport(orders, customers);
  const report =
    coverage === "all"
      ? overview
      : buildFreightReport(orders, customers, coverage);
  const invalidDates =
    !!filters.fromDate && !!filters.toDate && filters.fromDate > filters.toDate;
  const summaryHeaders = [
    "Orders",
    "Cost entered",
    "Cost missing",
    "Freight total (CAD)",
  ];
  const summaryValues = (group: {
    orders: number;
    recorded: number;
    missing: number;
    total: number;
  }) => [
    String(group.orders),
    String(group.recorded),
    String(group.missing),
    group.total.toFixed(2),
  ];
  const headers =
    view === "orders"
      ? report.headers
      : view === "monthly"
        ? ["Order month", ...summaryHeaders]
        : ["Customer", "Customer ID", ...summaryHeaders];
  const rows =
    view === "orders"
      ? report.rows
      : view === "monthly"
        ? report.monthly.map((group) => [group.id, ...summaryValues(group)])
        : report.byCustomer.map((group) => [
            group.name,
            group.id,
            ...summaryValues(group),
          ]);
  const scope = [
    `Order dates: ${filters.fromDate || "Any"} through ${filters.toDate || "Any"}`,
    `Order status: ${filters.status}`,
    `Search: ${filters.search || "Any"}`,
    `Customer: ${filters.customer || "Any"}`,
    `Product: ${filters.product || "Any"}`,
    freightCoverageLabels[coverage],
  ].join(" · ");
  const activeFilters = [
    (filters.fromDate || filters.toDate) &&
      `Order dates: ${filters.fromDate ? date(filters.fromDate) : "Any"} to ${filters.toDate ? date(filters.toDate) : "Any"}`,
    filters.status !== "all" && `Status: ${filters.status}`,
    filters.search && `Search: ${filters.search}`,
    filters.customer && `Customer: ${filters.customer}`,
    filters.product && `Product: ${filters.product}`,
  ].filter(Boolean);
  const exportCsv = () =>
    downloadCsv(
      `freight-${view}-${coverage}-${torontoDate()}.csv`,
      [...headers, "Report filters", "Prepared date", "Reporting basis"],
      rows.map((row) => [...row, scope, torontoDate(), freightReportNote]),
    );
  const displayHeaders =
    view === "orders"
      ? ["Order", "Customer", "Order date", "Freight cost (CAD)"]
      : [view === "monthly" ? "Month" : "Customer", ...summaryHeaders];
  const displayRows =
    view === "orders"
      ? report.rows.map((row) => [
          row[0],
          row[2],
          date(row[4]),
          row[8] === "" ? "Cost missing" : money(Number(row[8])),
        ])
      : (view === "monthly"
          ? report.monthly.map((group) => ({
              ...group,
              label: new Intl.DateTimeFormat("en-CA", {
                month: "long",
                year: "numeric",
                timeZone: "America/Toronto",
              }).format(new Date(`${group.id}-15T12:00:00Z`)),
            }))
          : report.byCustomer.map((group) => ({ ...group, label: group.name }))
        ).map((group) => [
          group.label,
          String(group.orders),
          String(group.recorded),
          String(group.missing),
          money(group.total),
        ]);

  return (
    <Card
      id="orders-freight-report"
      tabIndex={-1}
      className="table-card freight-report"
    >
      <div className="card-head">
        <div>
          <h2>Freight costs</h2>
          <p>
            See shipping costs entered on orders and find costs that still need
            to be added.
          </p>
        </div>
        <span className="freight-report-currency">CAD</span>
      </div>
      <div className="freight-report-scope">
        <p>
          Based on all {overview.orders} orders matching the filters above,
          across every page.
        </p>
        {!!activeFilters.length && <p>{activeFilters.join(" · ")}</p>}
        {invalidDates && (
          <p role="alert">The start date must be on or before the end date.</p>
        )}
      </div>
      {!invalidDates && (
        <>
          <div className="freight-report-metrics">
            <Metric
              label="Freight total"
              value={money(overview.total)}
              footer="CAD · Adds up the costs already entered"
            />
            <Metric
              label="Cost entered"
              value={String(overview.recorded)}
              footer="Orders with a saved cost, including $0.00"
            />
            <Metric
              label="Cost missing"
              value={String(overview.missing)}
              footer="Orders that still need a freight cost"
            />
          </div>
          {overview.missing > 0 && (
            <div className="freight-report-followup">
              <p>
                <strong>
                  {overview.missing}{" "}
                  {overview.missing === 1 ? "order needs" : "orders need"} a
                  freight cost.
                </strong>{" "}
                The total will be complete once these costs are added.
              </p>
              <Button
                className="outline"
                onClick={() => {
                  setCoverage("missing");
                  setView("orders");
                }}
              >
                Show orders with missing costs
              </Button>
            </div>
          )}
        </>
      )}
      <div className="freight-report-controls">
        <div
          className="freight-report-views"
          role="group"
          aria-label="Group freight costs"
        >
          {views.map(({ value, label }) => (
            <Button
              key={value}
              className="freight-report-view"
              aria-pressed={view === value}
              onClick={() => setView(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        <label>
          Show
          <select
            value={coverage}
            onChange={(event) =>
              setCoverage(event.target.value as FreightCoverage)
            }
          >
            {Object.entries(entryLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!invalidDates && (
        <>
          <p className="freight-report-table-help">
            {view === "orders"
              ? "Select an order number to view or enter its freight cost."
              : `Freight costs grouped by ${view === "monthly" ? "the month of the order date" : "customer"}. Only entered costs contribute to the total.`}
          </p>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {displayHeaders.map((header, column) => (
                    <th
                      className={
                        (view !== "orders" && column > 0) ||
                        column === displayHeaders.length - 1
                          ? "num"
                          : undefined
                      }
                      key={header}
                      scope="col"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {displayRows.slice(0, 10).map((row, index) => (
                  <tr
                    key={
                      view === "orders"
                        ? report.selected[index].id
                        : view === "monthly"
                          ? report.monthly[index].id
                          : report.byCustomer[index].id
                    }
                  >
                    {row.map((cell, column) => (
                      <td
                        className={
                          (view !== "orders" && column > 0) ||
                          column === row.length - 1
                            ? "num"
                            : undefined
                        }
                        key={column}
                      >
                        {view === "orders" && column === 0 ? (
                          <Link
                            className="order-link"
                            to="/orders/$orderId"
                            params={{ orderId: report.selected[index].id }}
                          >
                            {cell}
                          </Link>
                        ) : cell === "Cost missing" ? (
                          <span className="freight-report-missing">{cell}</span>
                        ) : (
                          cell
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
                {!displayRows.length && (
                  <tr>
                    <td colSpan={displayHeaders.length}>
                      No orders match this selection. Try “All orders” or adjust
                      the filters above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="table-pagination">
            <span>
              Showing {Math.min(10, rows.length)} of {rows.length}{" "}
              {view === "orders"
                ? "orders"
                : view === "monthly"
                  ? "months"
                  : "customers"}
              . Downloads include all results for this selection.
            </span>
          </div>
        </>
      )}
      <div className="freight-report-downloads">
        <div>
          <Button
            className="outline"
            disabled={invalidDates || !rows.length}
            onClick={exportCsv}
          >
            <Download /> Download CSV
          </Button>
          <p>Current view and selection, with references for accounting.</p>
        </div>
        <div>
          <Button
            className="outline"
            disabled={invalidDates || !report.orders}
            onClick={() =>
              downloadFreightReportHtml(orders, customers, filters, coverage)
            }
          >
            <Download /> Download printable report
          </Button>
          <p>
            Orders and both summaries for this selection. Open the HTML file to
            print or save as PDF.
          </p>
        </div>
      </div>
      <details className="freight-report-details">
        <summary>How the totals work</summary>
        <p>
          The figures at the top cover all orders matching the Orders filters.
          “Show” changes the table and downloads.
        </p>
        <p>
          Missing costs are left blank in exports and excluded from totals. A
          saved $0.00 counts as entered. All amounts are in CAD.
        </p>
        <p>
          Dates refer to order dates in Toronto time. Carrier invoices, tax
          breakdowns, and carrier payments need to be checked separately.
        </p>
      </details>
    </Card>
  );
}
