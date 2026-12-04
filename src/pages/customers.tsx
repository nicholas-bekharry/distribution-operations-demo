import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Mail,
  MapPin,
  Phone,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import "./customers.css";
import { useAuth } from "../auth";
import {
  Button,
  Card,
  ErrorState,
  PageHeader,
  Spinner,
} from "../components/ui";
import { useCustomers, useOrders } from "../hooks/use-data";
import { date, money } from "../utils/format";
import {
  buildCustomerDirectory,
  defaultDirectoryFilters,
  restoreDirectoryFilters,
  type DirectoryFilters,
} from "../utils/customer-directory";
import type { Customer } from "../types";

function CompanyMark({ name }: { name: string }) {
  const tone =
    [...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 4;
  return (
    <span className="company-mark" data-tone={tone} aria-hidden="true">
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}

function Contact({ customer }: { customer: Customer }) {
  return (
    <div className="customer-contact">
      {customer.email && (
        <a href={`mailto:${customer.email}`}>
          <Mail aria-hidden="true" />
          <span>{customer.email}</span>
        </a>
      )}
      {customer.phone && (
        <a href={`tel:${customer.phone.replace(/[^+\d]/g, "")}`}>
          <Phone aria-hidden="true" />
          <span>{customer.phone}</span>
        </a>
      )}
      {!customer.email && !customer.phone && (
        <span className="customer-contact-missing">No contact details</span>
      )}
    </div>
  );
}

export function CustomersPage() {
  const { user } = useAuth();
  return <CustomerDirectory key={user?.id ?? "anonymous"} />;
}

function CustomerDirectory() {
  const { can, user } = useAuth();
  const financials = can("view_financials");
  const storageKey = `customer-directory:${user?.id ?? "anonymous"}`;
  const [filters, setFilters] = useState<DirectoryFilters>(() => {
    try {
      return restoreDirectoryFilters(
        JSON.parse(sessionStorage.getItem(storageKey) ?? "null"),
      );
    } catch {
      return { ...defaultDirectoryFilters };
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(filters));
    } catch {
      /* Storage may be disabled. */
    }
  }, [filters, storageKey]);
  const { data: customers = [], isLoading, isError } = useCustomers();
  const {
    data: orders,
    isLoading: ordersLoading,
    isError: ordersError,
    refetch,
  } = useOrders();
  const ordersReady = Boolean(orders) && !ordersLoading && !ordersError;
  // Never sort or filter using incomplete order metrics.
  const rows = useMemo(
    () =>
      buildCustomerDirectory(customers, orders ?? [], {
        ...filters,
        activity: ordersReady ? filters.activity : "all",
        sort:
          ordersReady && (financials || filters.sort !== "profit")
            ? filters.sort
            : "name",
      }),
    [customers, orders, filters, ordersReady, financials],
  );
  const locations = [
    ...new Set(customers.map((customer) => customer.location).filter(Boolean)),
  ].sort();
  const invalidDates = Boolean(
    filters.from && filters.to && filters.from > filters.to,
  );
  const pages = Math.max(1, Math.ceil(rows.length / filters.pageSize));
  const page = Math.min(filters.page, pages);
  const start = (page - 1) * filters.pageSize;
  const visible = invalidDates
    ? []
    : rows.slice(start, start + filters.pageSize);
  const update = (next: Partial<DirectoryFilters>) =>
    setFilters((current) => ({ ...current, ...next, page: 1 }));
  const metric = (value: number, currency = false) =>
    ordersReady
      ? currency
        ? money(value)
        : String(value)
      : ordersError
        ? "Unavailable"
        : "Loading…";
  const lastOrder = (latest: string) =>
    ordersReady
      ? latest
        ? date(latest)
        : "No orders"
      : ordersError
        ? "Unavailable"
        : "Loading…";
  const period =
    filters.from || filters.to
      ? `${filters.from ? date(filters.from) : "Beginning"} – ${filters.to ? date(filters.to) : "No end date"}`
      : "All time";
  const hasFilters = Boolean(
    filters.query ||
    filters.location ||
    filters.activity !== "all" ||
    filters.from ||
    filters.to,
  );
  if (isLoading) return <Spinner />;
  if (isError) return <ErrorState />;
  return (
    <div className="page customer-directory">
      <PageHeader
        eyebrow="Sales / Relationships"
        title="Customers"
        description="Your customer relationships, in one place."
        action={
          <div className="customer-source">
            <span className="customer-source-icon">
              <Building2 aria-hidden="true" />
            </span>
            <div>
              <strong>Read-only directory</strong>
              <span>Customer details and order history</span>
            </div>
          </div>
        }
      />
      <Card className="customer-directory-controls">
        <div className="customer-controls-heading">
          <div>
            <SlidersHorizontal aria-hidden="true" />
            <h2>Find your customers</h2>
          </div>
          <span>Search, filter, and explore</span>
        </div>
        <div className="customer-directory-search-row">
          <label className="input-search">
            <Search aria-hidden="true" />
            <input
              type="search"
              aria-label="Search customers by company, location, email, or phone"
              placeholder="Company, location, email, or phone…"
              value={filters.query}
              onChange={(event) => update({ query: event.target.value })}
            />
          </label>
          <div
            className="customer-view-toggle"
            role="group"
            aria-label="Customer view"
          >
            <Button
              className="outline"
              aria-pressed={filters.view === "table"}
              onClick={() => update({ view: "table" })}
            >
              <List aria-hidden="true" />
              Table
            </Button>
            <Button
              className="outline"
              aria-pressed={filters.view === "cards"}
              onClick={() => update({ view: "cards" })}
            >
              <LayoutGrid aria-hidden="true" />
              Cards
            </Button>
          </div>
        </div>
        <div className="customer-directory-filters">
          <label>
            Location
            <select
              value={filters.location}
              onChange={(event) => update({ location: event.target.value })}
            >
              <option value="">All locations</option>
              {locations.map((location) => (
                <option key={location}>{location}</option>
              ))}
            </select>
          </label>
          <label>
            Sort by
            <select
              value={
                filters.sort === "profit" && !financials ? "name" : filters.sort
              }
              onChange={(event) =>
                update({ sort: event.target.value as DirectoryFilters["sort"] })
              }
            >
              <option value="name">Company A–Z</option>
              <option value="latest" disabled={!ordersReady}>
                Latest order
              </option>
              <option value="revenue" disabled={!ordersReady}>
                Highest revenue
              </option>
              <option value="orders" disabled={!ordersReady}>
                Most orders
              </option>
              {financials && (
                <option value="profit" disabled={!ordersReady}>
                  Highest profit
                </option>
              )}
            </select>
          </label>
          <label>
            Purchasing activity
            <select
              value={filters.activity}
              disabled={!ordersReady}
              onChange={(event) =>
                update({
                  activity: event.target.value as DirectoryFilters["activity"],
                })
              }
            >
              <option value="all">All customers</option>
              <option value="none">Never ordered</option>
              <option value="quiet">No orders in over 90 days</option>
            </select>
          </label>
          <label>
            Orders from
            <input
              type="date"
              value={filters.from}
              onChange={(event) => update({ from: event.target.value })}
            />
          </label>
          <label>
            Orders to
            <input
              type="date"
              value={filters.to}
              onChange={(event) => update({ to: event.target.value })}
            />
          </label>
          {hasFilters && (
            <Button
              className="outline customer-clear-filters"
              onClick={() =>
                update({
                  query: "",
                  location: "",
                  activity: "all",
                  from: "",
                  to: "",
                })
              }
            >
              Clear filters
            </Button>
          )}
        </div>
        <div className="customer-directory-scope">
          <span className="customer-period">{period}</span>
          <span className="customer-currency">CAD</span>
          <p>
            Order totals use the selected dates. Purchasing activity uses all
            history.
          </p>
        </div>
        {invalidDates && (
          <p role="alert">The end date must be on or after the start date.</p>
        )}
        {!ordersReady && (
          <div className="customer-data-status" role="status">
            {ordersError ? (
              <>
                Order metrics are unavailable. Purchasing activity filters and
                metric sorting are paused.{" "}
                <Button className="outline" onClick={() => void refetch()}>
                  Retry orders
                </Button>
              </>
            ) : (
              "Loading order metrics… Purchasing activity filters and metric sorting will be available shortly."
            )}
          </div>
        )}
      </Card>
      <div className="section-head customer-results-heading">
        <div>
          <h2>{hasFilters ? "Matching customers" : "Customer directory"}</h2>
          <span className="customer-count" role="status" aria-live="polite">
            {invalidDates ? "Check dates" : rows.length}
          </span>
        </div>
        <p>
          {invalidDates
            ? "Adjust your date range to continue"
            : `${customers.length} companies in your directory`}
        </p>
      </div>
      {!invalidDates && !visible.length ? (
        <Card className="empty">
          <Search aria-hidden="true" />
          <b>
            {customers.length
              ? "No matching customers"
              : "No customer records available"}
          </b>
          <span>
            {customers.length
              ? "Adjust or clear the filters to find a customer."
              : "Customer records are supplied by the selected data source."}
          </span>
          {hasFilters && (
            <Button
              className="outline customer-clear-filters"
              onClick={() =>
                update({
                  query: "",
                  location: "",
                  activity: "all",
                  from: "",
                  to: "",
                })
              }
            >
              Clear filters
            </Button>
          )}
        </Card>
      ) : (
        !invalidDates &&
        (filters.view === "table" ? (
          <Card className="table-card customer-results-table">
            <div
              className="table-scroll"
              tabIndex={0}
              role="region"
              aria-label="Customer directory results"
            >
              <table className="customer-directory-table">
                <thead>
                  <tr>
                    <th scope="col">Company</th>
                    <th scope="col">Location</th>
                    <th scope="col">Contact</th>
                    <th scope="col">Last order</th>
                    <th scope="col" className="num">
                      Orders
                    </th>
                    <th scope="col" className="num">
                      Revenue
                    </th>
                    {financials && (
                      <th scope="col" className="num">
                        Profit
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((customer) => (
                    <tr key={customer.id}>
                      <td>
                        <Link
                          className="customer-company-link"
                          to="/customers/$customerId"
                          params={{ customerId: customer.id }}
                        >
                          <CompanyMark name={customer.name} />
                          <span>{customer.name}</span>
                        </Link>
                      </td>
                      <td>
                        <span className="customer-location">
                          <MapPin aria-hidden="true" />
                          {customer.location || "—"}
                        </span>
                      </td>
                      <td>
                        <Contact customer={customer} />
                      </td>
                      <td>
                        <span
                          className={
                            ordersReady && !customer.latest
                              ? "customer-no-orders"
                              : "customer-last-order"
                          }
                        >
                          {lastOrder(customer.latest)}
                        </span>
                      </td>
                      <td className="num customer-order-count">
                        {metric(customer.count)}
                      </td>
                      <td className="num customer-revenue">
                        {metric(customer.revenue, true)}
                      </td>
                      {financials && (
                        <td
                          className={`num ${ordersReady && customer.profit < 0 ? "customer-negative" : "customer-profit"}`}
                        >
                          {metric(customer.profit, true)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ) : (
          <div className="customer-grid">
            {visible.map((customer) => (
              <Card className="customer-card" key={customer.id}>
                <CompanyMark name={customer.name} />
                <div className="company-main">
                  <h3>
                    <Link
                      to="/customers/$customerId"
                      params={{ customerId: customer.id }}
                    >
                      {customer.name}
                    </Link>
                  </h3>
                  <p className="customer-location">
                    <MapPin aria-hidden="true" />
                    {customer.location || "Location unavailable"}
                  </p>
                </div>
                <ChevronRight aria-hidden="true" />
                <div className="customer-card-contact">
                  <Contact customer={customer} />
                  <p>
                    <span>Last order</span>
                    <span>{lastOrder(customer.latest)}</span>
                  </p>
                </div>
                <div
                  className="customer-stats"
                  style={{
                    gridTemplateColumns: `repeat(${financials ? 3 : 2}, 1fr)`,
                  }}
                >
                  <span>
                    <small>Orders</small>
                    <b>{metric(customer.count)}</b>
                  </span>
                  <span>
                    <small>Revenue</small>
                    <b>{metric(customer.revenue, true)}</b>
                  </span>
                  {financials && (
                    <span>
                      <small>Profit</small>
                      <b
                        className={
                          ordersReady && customer.profit < 0
                            ? "customer-negative"
                            : "customer-profit"
                        }
                      >
                        {metric(customer.profit, true)}
                      </b>
                    </span>
                  )}
                </div>
              </Card>
            ))}
          </div>
        ))
      )}
      {!invalidDates && (
        <div className="table-pagination">
          <span role="status" aria-live="polite">
            Showing {rows.length ? start + 1 : 0}–{start + visible.length} of{" "}
            {rows.length} customers
          </span>
          <div>
            <label className="customer-page-size">
              Per page{" "}
              <select
                value={filters.pageSize}
                onChange={(event) =>
                  update({ pageSize: Number(event.target.value) })
                }
              >
                {[10, 25, 50, 100].map((size) => (
                  <option key={size}>{size}</option>
                ))}
              </select>
            </label>
            <nav aria-label="Customer pagination">
              <Button
                className="outline"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() =>
                  setFilters((current) => ({ ...current, page: page - 1 }))
                }
              >
                <ChevronLeft />
              </Button>
              <span>
                Page {page} of {pages}
              </span>
              <Button
                className="outline"
                aria-label="Next page"
                disabled={page >= pages}
                onClick={() =>
                  setFilters((current) => ({ ...current, page: page + 1 }))
                }
              >
                <ChevronRight />
              </Button>
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
