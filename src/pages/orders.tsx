import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth";
import { FreightReport } from "../components/FreightReport";
import { OrdersTable } from "../components/orders/OrdersTable";
import {
  Button,
  Card,
  ErrorState,
  PageHeader,
  Spinner,
} from "../components/ui";
import { useCustomers, useOrders, useProducts } from "../hooks/use-data";
import { downloadCsv } from "../utils/csv";
import { orderTotals, torontoDate } from "../utils/format";
import { freightOrderDate } from "../utils/freight-report";
import { downloadOrdersReportHtml } from "../utils/orders-report";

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
        action={
          <Link className="button" to="/order-builder">
            Build order draft
          </Link>
        }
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
