import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, ExternalLink, Search } from "lucide-react";
import { Fragment, useState } from "react";
import { useOrders, useProducts } from "../../hooks/use-data";
import {
  addMoney,
  date,
  itemTotals,
  money,
  multiplyMoney,
} from "../../utils/format";
import { Card } from "../ui";

export function PurchasedProducts({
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
