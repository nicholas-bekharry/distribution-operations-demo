import { downloadOrdersReportHtml } from "../utils/orders-report";
import { Link, useParams } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Download,
  MoreHorizontal,
  X,
} from "lucide-react";
import { Fragment, useState } from "react";
import { useAuth } from "../auth";
import { OrderFreightForm } from "../components/orders/OrderFreightForm";
import { PricePerMeterConverter } from "../components/PricePerMeterConverter";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Margin,
  Metric,
  PageHeader,
  Spinner,
} from "../components/ui";
import {
  useCustomers,
  useOrders,
  useProducts,
  useSetOrderItemDropship,
} from "../hooks/use-data";
import {
  date,
  itemTotals,
  money,
  multiplyMoney,
  orderTotals,
  torontoDate,
} from "../utils/format";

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
  const editingDropshipItem = o.items.find(
    (item) => item.id === dropshipItemId,
  );
  const openDropshipForm = (itemId: string) => {
    const item = o.items.find((entry) => entry.id === itemId);
    if (!item) return;
    setDropshipItemId(item.id);
    setDropshipSupplier(item.dropship?.supplier || "");
    setDropshipQuantity(
      String(
        item.dropship?.quantity ||
          Math.max(
            1,
            item.quantity -
              item.fifo.reduce((sum, lot) => sum + lot.quantity, 0),
          ),
      ),
    );
    setDropshipUnitCost(item.dropship?.unitCost.toFixed(2) || "");
    setDropshipDate(
      item.dropship?.fulfilledAt || torontoDate(new Date(o.date)),
    );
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
            <Button
              className="outline"
              onClick={() =>
                downloadOrdersReportHtml(
                  [o],
                  customers,
                  {
                    search: o.number,
                    status: "all",
                    customer: "",
                    product: "",
                    fromDate: "",
                    toDate: "",
                  },
                  financials,
                )
              }
            >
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
            intent={
              o.freightCost === null
                ? "default"
                : t.profit < 0
                  ? "negative"
                  : "positive"
            }
            footer={
              o.freightCost === null
                ? "Enter freight to calculate"
                : "After product cost and freight"
            }
          />
        )}
        {financials && (
          <Metric
            label="Order cost"
            value={money(t.cost)}
            footer="Includes entered freight"
          />
        )}
        {financials && (
          <Metric
            label="Freight cost"
            value={
              o.freightCost === null ? "Not entered" : money(o.freightCost)
            }
          />
        )}
        {financials && (
          <Metric
            label="Net margin"
            value={o.freightCost === null ? "—" : `${t.margin.toFixed(1)}%`}
            intent={
              o.freightCost !== null && t.margin < 0 ? "negative" : "default"
            }
          />
        )}
      </section>
      {financials && (
        <OrderFreightForm key={o.id} orderId={o.id} cost={o.freightCost} />
      )}
      <Card className="table-card order-items">
        <div className="card-head">
          <div>
            <h2>{financials ? "Products & order cost" : "Products"}</h2>
            <p>
              Prices shown are the recorded prices on this order ·{" "}
              {o.items.length} products ·{" "}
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
                          open ? x.filter((y) => y !== i.id) : [...x, i.id],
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
                                <span>
                                  FIFO stock cost plus any same day fulfillment
                                </span>
                              </div>
                              <Button
                                className="outline compact"
                                onClick={() => openDropshipForm(i.id)}
                              >
                                {i.dropship
                                  ? "Edit same day"
                                  : "Record same day"}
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
                                    <small>
                                      Fulfilled{" "}
                                      {date(i.dropship.fulfilledAt, true)}
                                    </small>
                                  </div>
                                  <span>
                                    {i.dropship.quantity} units ×{" "}
                                    {money(i.dropship.unitCost, 2)}
                                  </span>
                                  <b>
                                    {money(
                                      multiplyMoney(
                                        i.dropship.unitCost,
                                        i.dropship.quantity,
                                      ),
                                      2,
                                    )}
                                  </b>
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
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDropshipForm();
          }}
        >
          <section
            className="modal-card calendar-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dropship-title"
          >
            <div className="modal-head">
              <div>
                <h2 id="dropship-title">
                  {editingDropshipItem.dropship
                    ? "Edit same day"
                    : "Record same day"}
                </h2>
                <p>
                  {products.find(
                    (product) => product.id === editingDropshipItem.productId,
                  )?.name || "Order item"}{" "}
                  · {editingDropshipItem.quantity} units on the invoice
                </p>
              </div>
              <Button
                className="icon-button"
                aria-label="Close"
                onClick={closeDropshipForm}
              >
                <X />
              </Button>
            </div>
            <form
              onSubmit={async (event) => {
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
              }}
            >
              <div className="form-grid">
                <label>
                  Supplier
                  <input
                    required
                    minLength={2}
                    value={dropshipSupplier}
                    onChange={(event) =>
                      setDropshipSupplier(event.target.value)
                    }
                    placeholder="Supplier name"
                  />
                </label>
                <label>
                  Same day quantity
                  <input
                    type="number"
                    required
                    min="1"
                    max={editingDropshipItem.quantity}
                    step="1"
                    value={dropshipQuantity}
                    onChange={(event) =>
                      setDropshipQuantity(event.target.value)
                    }
                  />
                </label>
                <div>
                  <label>
                    Unit cost
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={dropshipUnitCost}
                      onChange={(event) =>
                        setDropshipUnitCost(event.target.value)
                      }
                      placeholder="0.00"
                    />
                  </label>
                  <PricePerMeterConverter
                    key={editingDropshipItem.id}
                    itemName={
                      products.find(
                        (product) =>
                          product.id === editingDropshipItem.productId,
                      )?.name || "Order item"
                    }
                    kind="cost"
                    onApply={(unitCost) =>
                      setDropshipUnitCost(unitCost.toFixed(2))
                    }
                  />
                </div>
                <label>
                  Fulfillment date
                  <input
                    type="date"
                    required
                    value={dropshipDate}
                    onChange={(event) => setDropshipDate(event.target.value)}
                  />
                </label>
              </div>
              <p className="dropship-form-note">
                These units will be removed from the order’s FIFO allocation and
                returned to inventory. Later sales may consume them through
                FIFO.
              </p>
              {setDropship.isError && (
                <div className="form-error">
                  {setDropship.error.message ||
                    "Could not save same day details."}
                </div>
              )}
              <div className="form-actions">
                {editingDropshipItem.dropship && (
                  <Button
                    type="button"
                    className="danger outline"
                    disabled={setDropship.isPending}
                    onClick={async () => {
                      try {
                        await setDropship.mutateAsync({
                          orderItemId: editingDropshipItem.id,
                          supplier: null,
                          quantity: 0,
                          unitCost: null,
                          fulfilledAt: null,
                        });
                        closeDropshipForm();
                      } catch {
                        // Keep the form open so the mutation error can be shown.
                      }
                    }}
                  >
                    Remove same day
                  </Button>
                )}
                <Button
                  type="button"
                  className="outline"
                  onClick={closeDropshipForm}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={setDropship.isPending}>
                  {setDropship.isPending ? "Saving…" : "Save same day"}
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
