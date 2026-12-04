import { Link } from "@tanstack/react-router";
import { MoreHorizontal } from "lucide-react";
import { useAuth } from "../../auth";
import { useCustomers, useOrders } from "../../hooks/use-data";
import { date, orderTotals } from "../../utils/format";
import { Badge, Margin, MoneyCell } from "../ui";

export function OrdersTable({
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
