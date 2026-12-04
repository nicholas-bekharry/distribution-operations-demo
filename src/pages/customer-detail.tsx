import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, TrendingUp } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth";
import { CustomerNotes } from "../components/customers/CustomerNotes";
import { PurchasedProducts } from "../components/customers/PurchasedProducts";
import { OrdersTable } from "../components/orders/OrdersTable";
import {
  Card,
  ErrorState,
  Metric,
  PageHeader,
  Spinner,
} from "../components/ui";
import { useCustomers, useOrders } from "../hooks/use-data";
import { addMoney, date, money, orderTotals } from "../utils/format";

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
              Customer records are read-only in this workspace.
            </span>
            <Link className="button" to="/order-builder">
              Build order draft
            </Link>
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
