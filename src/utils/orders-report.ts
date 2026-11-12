import type { Customer, Order } from "../types";
import {
  buildFreightReport,
  freightCoverageLabels,
  freightReportNote,
  type FreightCoverage,
} from "./freight-report";
import { addMoney, money, orderTotals, torontoDate } from "./format";

export type ReportFilters = {
  search: string;
  status: string;
  customer: string;
  product: string;
  fromDate: string;
  toDate: string;
};

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character] || character,
  );

const renderFilters = (filters: ReportFilters) => {
  const selected = [
    ["Search", filters.search.trim()],
    ["Status", filters.status === "all" ? "" : filters.status],
    ["Customer", filters.customer.trim()],
    ["Product", filters.product.trim()],
    ["From", filters.fromDate],
    ["To", filters.toDate],
  ].filter(([, value]) => value);
  return selected.length
    ? selected
        .map(
          ([label, value]) =>
            `<span class="filter"><b>${escapeHtml(label)}:</b> ${escapeHtml(value)}</span>`,
        )
        .join("")
    : '<span class="filter">No filters selected</span>';
};

const reportStyles = (landscape: boolean) => `
    :root { color-scheme: light; font-family: Arial, Helvetica, sans-serif; color: #172036; background: #f3f5f8; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px; }
    .report { max-width: 1320px; margin: auto; padding: 32px; background: white; box-shadow: 0 2px 20px #17203614; }
    .top { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; border-bottom: 3px solid #263d63; padding-bottom: 18px; }
    .eyebrow { margin: 0 0 8px; color: #d66b27; font-size: 11px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
    h1 { margin: 0; font-size: 30px; }
    .date { margin: 6px 0 0; color: #657084; font-size: 13px; }
    .print-controls { text-align: right; }
    .print-controls button { border: 0; border-radius: 6px; padding: 11px 16px; background: #263d63; color: white; font: 600 14px Arial, sans-serif; cursor: pointer; }
    .print-controls p { max-width: 185px; margin: 8px 0 0; color: #657084; font-size: 11px; line-height: 1.4; }
    h2 { margin: 24px 0 10px; font-size: 15px; }
    .filters { display: flex; flex-wrap: wrap; gap: 7px; }
    .filter { border: 1px solid #dce3ec; border-radius: 5px; padding: 7px 9px; background: #f8fafc; font-size: 12px; }
    .metrics { display: flex; flex-wrap: wrap; gap: 10px; margin: 22px 0; }
    .metric { flex: 1 1 160px; border: 1px solid #dce3ec; border-radius: 6px; padding: 13px; }
    .metric span { display: block; margin-bottom: 5px; color: #657084; font-size: 11px; }
    .metric strong { font-size: 19px; }
    .note { color: #657084; font-size: 11px; line-height: 1.45; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: ${landscape ? "10px" : "12px"}; }
    th, td { border-bottom: 1px solid #e3e8ef; padding: 9px 7px; text-align: left; vertical-align: top; }
    th { background: #e9eef5; color: #263d63; font-size: 10px; font-weight: 700; }
    td:first-child { font-weight: 700; }
    td.number { text-align: right; white-space: nowrap; }
    th.number { text-align: right; }
    tr:nth-child(even) td { background: #f8fafc; }
    @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 12mm; }
    @media print {
      :root { background: white; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      body { padding: 0; }
      .report { max-width: none; padding: 0; box-shadow: none; }
      .print-controls { display: none; }
      .table-wrap { overflow: visible; }
      thead { display: table-header-group; }
      tr { break-inside: avoid; page-break-inside: avoid; }
      .top, .metrics { break-inside: avoid; }
    }
`;

export function buildOrdersReportHtml(
  orders: Order[],
  customers: Customer[],
  filters: ReportFilters,
  financials: boolean,
) {
  const preparedAt = torontoDate();
  const customerNames = new Map(
    customers.map((customer) => [customer.id, customer.name]),
  );
  const totals = orders.reduce(
    (sum, order) => {
      const current = orderTotals(order);
      return {
        revenue: addMoney(sum.revenue, current.revenue),
        grossProfit: addMoney(sum.grossProfit, current.grossProfit),
        netProfit: addMoney(sum.netProfit, current.profit),
      };
    },
    { revenue: 0, grossProfit: 0, netProfit: 0 },
  );
  const freightComplete = orders.every((order) => order.freightCost !== null);
  const columns = ["Order", "Customer", "Date", "Status", "Revenue"];
  if (financials)
    columns.push(
      "Product cost",
      "Freight",
      "Total cost",
      "Gross profit",
      "Gross margin",
      "Net profit",
      "Net margin",
    );
  const rows = orders
    .map((order) => {
      const total = orderTotals(order);
      const values = [
        order.number,
        customerNames.get(order.customerId) || "—",
        torontoDate(new Date(order.date)),
        order.status,
        money(total.revenue),
      ];
      if (financials)
        values.push(
          money(total.cost - (order.freightCost ?? 0)),
          order.freightCost === null ? "—" : money(order.freightCost),
          order.freightCost === null ? "—" : money(total.cost),
          money(total.grossProfit),
          `${total.grossMargin.toFixed(1)}%`,
          order.freightCost === null ? "—" : money(total.profit),
          order.freightCost === null ? "—" : `${total.margin.toFixed(1)}%`,
        );
      return `<tr>${values.map((value, index) => `<td${index >= 4 ? ' class="number"' : ""}>${escapeHtml(value)}</td>`).join("")}</tr>`;
    })
    .join("\n");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Orders report - ${preparedAt}</title>
  <style>${reportStyles(financials)}</style>
</head>
<body>
  <main class="report">
    <header class="top">
      <div><p class="eyebrow">Distribution Operations Demo · Sales report</p><h1>Orders report</h1><p class="date">Prepared ${preparedAt} · Amounts in CAD</p></div>
      <div class="print-controls"><button type="button" onclick="window.print()">Save as PDF</button><p>Choose “Save as PDF” in the print dialog.</p></div>
    </header>
    <section aria-label="Selected filters"><h2>Selected filters</h2><div class="filters">${renderFilters(filters)}</div></section>
    <section class="metrics" aria-label="Report totals">
      <div class="metric"><span>Orders</span><strong>${orders.length.toLocaleString("en-CA")}</strong></div>
      <div class="metric"><span>Revenue</span><strong>${money(totals.revenue)}</strong></div>
      ${financials ? `<div class="metric"><span>Gross profit</span><strong>${money(totals.grossProfit)}</strong></div><div class="metric"><span>Net profit</span><strong>${freightComplete ? money(totals.netProfit) : "—"}</strong></div>` : ""}
    </section>
    ${financials && !freightComplete ? '<p class="note">Net profit and total cost are unavailable for orders without a recorded freight cost.</p>' : ""}
    <section aria-label="Orders"><h2>Matching orders</h2><div class="table-wrap"><table><thead><tr>${columns.map((column, index) => `<th scope="col"${index >= 4 ? ' class="number"' : ""}>${escapeHtml(column)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div></section>
  </main>
</body>
</html>`;
}

export function buildFreightReportHtml(
  orders: Order[],
  customers: Customer[],
  filters: ReportFilters,
  coverage: FreightCoverage = "all",
) {
  const preparedAt = torontoDate();
  const report = buildFreightReport(orders, customers, coverage);
  const table = (headers: string[], rows: string[][], totals = "") =>
    `<div class="table-wrap"><table><thead><tr>${headers.map((header) => `<th scope="col">${escapeHtml(header)}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${headers.length}">No matching orders.</td></tr>`}</tbody>${totals}</table></div>`;
  const summaryHeaders = [
    "Period / customer",
    "Orders",
    "Recorded",
    "Missing",
    "Recorded freight (CAD)",
  ];
  const summaryRow = (
    label: string,
    group: { orders: number; recorded: number; missing: number; total: number },
  ) => [
    label,
    String(group.orders),
    String(group.recorded),
    String(group.missing),
    money(group.total),
  ];
  const totalRow = `<tfoot><tr>${summaryRow("Total", report)
    .map((cell) => `<td><b>${escapeHtml(cell)}</b></td>`)
    .join("")}</tr></tfoot>`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Freight accounting report - ${preparedAt}</title>
  <style>${reportStyles(true)}
    table { table-layout: fixed; }
    td, th { overflow-wrap: anywhere; }
  </style>
</head>
<body>
  <main class="report">
    <header class="top">
      <div><p class="eyebrow">Distribution Operations Demo · Accounting support</p><h1>Freight accounting report</h1><p class="date">Prepared ${preparedAt} · Amounts in CAD</p></div>
      <div class="print-controls"><button type="button" onclick="window.print()">Print / Save as PDF</button><p>Choose “Save as PDF” in the print dialog.</p></div>
    </header>
    <section aria-label="Selected filters"><h2>Selected filters</h2><div class="filters">${renderFilters(filters)}<span class="filter">${freightCoverageLabels[coverage]}</span></div></section>
    <section class="metrics" aria-label="Freight totals">
      <div class="metric"><span>Orders reviewed</span><strong>${report.orders}</strong></div>
      <div class="metric"><span>Recorded freight</span><strong>${report.recorded}</strong></div>
      <div class="metric"><span>Missing freight</span><strong>${report.missing}</strong></div>
      <div class="metric"><span>Recorded freight total</span><strong>${money(report.total)}</strong></div>
    </section>
    <p class="note">${escapeHtml(freightReportNote)}</p>
    <section><h2>Monthly reconciliation</h2>${table(
      summaryHeaders,
      report.monthly.map((group) => summaryRow(group.id, group)),
      totalRow,
    )}</section>
    <section><h2>Customer reconciliation</h2>${table(
      summaryHeaders,
      report.byCustomer.map((group) =>
        summaryRow(group.name + " (" + group.id + ")", group),
      ),
      totalRow,
    )}</section>
    <section><h2>Order register</h2>${table(report.headers, report.rows)}<p class="note">Register total: ${money(report.total)} · Blank amounts require review.</p></section>
  </main>
</body>
</html>`;
}

function downloadHtml(filename: string, html: string) {
  const url = URL.createObjectURL(
    new Blob([html], { type: "text/html;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function downloadOrdersReportHtml(
  orders: Order[],
  customers: Customer[],
  filters: ReportFilters,
  financials: boolean,
) {
  downloadHtml(
    `orders-report-${torontoDate()}.html`,
    buildOrdersReportHtml(orders, customers, filters, financials),
  );
}

export function downloadFreightReportHtml(
  orders: Order[],
  customers: Customer[],
  filters: ReportFilters,
  coverage: FreightCoverage = "all",
) {
  downloadHtml(
    `freight-report-${torontoDate()}.html`,
    buildFreightReportHtml(orders, customers, filters, coverage),
  );
}
