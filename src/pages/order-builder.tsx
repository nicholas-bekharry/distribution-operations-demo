import { useMemo, useState } from "react";
import { Plus, Search, ShoppingCart, Trash2, X } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Margin,
  PageHeader,
  Spinner,
} from "../components/ui";
import { useOrders, useProducts } from "../hooks/use-data";
import type { Product } from "../types";
import { money } from "../utils/format";

type OrderLine = {
  productId: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
};

const parseAmount = (value: string) => {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : 0;
};

const suggestedPrice = (product: Product, recentPrice?: number) =>
  recentPrice && recentPrice > 0
    ? recentPrice
    : Math.round(product.fifoCost * 1.35 * 100) / 100;

export function OrderBuilderPage() {
  const { data: products, isLoading: productsLoading } = useProducts();
  const { data: orders = [] } = useOrders();
  const [search, setSearch] = useState("");
  const [lines, setLines] = useState<OrderLine[]>([]);

  const recentPrices = useMemo(() => {
    const prices = new Map<string, number>();
    for (const order of orders) {
      for (const item of order.items) {
        if (!prices.has(item.productId) && item.unitPrice > 0)
          prices.set(item.productId, item.unitPrice);
      }
    }
    return prices;
  }, [orders]);
  const selectedProducts = useMemo(
    () => new Map((products || []).map((product) => [product.id, product])),
    [products],
  );
  const availableProducts = (products || []).filter(
    (product) =>
      !lines.some((line) => line.productId === product.id) &&
      `${product.name} ${product.sku} ${product.category}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const totals = lines.reduce(
    (result, line) => {
      const product = selectedProducts.get(line.productId);
      if (!product) return result;
      result.revenue += line.unitPrice * line.quantity;
      result.cost += line.unitCost * line.quantity;
      return result;
    },
    { revenue: 0, cost: 0 },
  );
  const profit = totals.revenue - totals.cost;
  const margin = totals.revenue ? (profit / totals.revenue) * 100 : 0;

  const addProduct = (product: Product) => {
    setLines((current) => [
      ...current,
      {
        productId: product.id,
        quantity: 1,
        unitPrice: suggestedPrice(product, recentPrices.get(product.id)),
        unitCost: product.fifoCost,
      },
    ]);
    setSearch("");
  };
  const updateLine = (productId: string, patch: Partial<OrderLine>) =>
    setLines((current) =>
      current.map((line) =>
        line.productId === productId ? { ...line, ...patch } : line,
      ),
    );
  const removeLine = (productId: string) =>
    setLines((current) =>
      current.filter((line) => line.productId !== productId),
    );

  if (productsLoading) return <Spinner />;

  return (
    <div className="page order-builder-page">
      <PageHeader
        eyebrow="Sales tools"
        title="Order Builder"
        description="Select the products you’re selling, set your price, and check the margin before you quote."
        action={
          lines.length > 0 ? (
            <Button className="outline" onClick={() => setLines([])}>
              <X /> Clear builder
            </Button>
          ) : undefined
        }
      />
      <section className="metrics four builder-metrics">
        <div className="card metric">
          <div className="metric-label">Selling total</div>
          <div className="metric-value">{money(totals.revenue)}</div>
          <div className="metric-footer">
            {lines.length} {lines.length === 1 ? "product" : "products"}
          </div>
        </div>
        <div className="card metric">
          <div className="metric-label">Total cost</div>
          <div className="metric-value">{money(totals.cost)}</div>
          <div className="metric-footer">Based on entered unit costs</div>
        </div>
        <div className="card metric">
          <div className="metric-label">Gross profit</div>
          <div className="metric-value profit">{money(profit)}</div>
          <div className="metric-footer">Selling total less cost</div>
        </div>
        <div className="card metric">
          <div className="metric-label">Overall margin</div>
          <div className="metric-value">
            <Margin value={margin} />
          </div>
          <div className="metric-footer">Profit as a share of sales</div>
        </div>
      </section>

      <div className="order-builder-grid">
        <Card className="builder-lines-card">
          <div className="builder-card-head">
            <div>
              <h2>Order items</h2>
              <p>Adjust quantity, cost, and sale price for each product.</p>
            </div>
            <Badge tone={lines.length ? "success" : "neutral"}>
              {lines.length} selected
            </Badge>
          </div>
          {lines.length === 0 ? (
            <div className="builder-empty">
              <ShoppingCart />
              <b>Your order is empty</b>
              <span>
                Search for a product on the right to start building an order.
              </span>
            </div>
          ) : (
            <div className="builder-table-wrap">
              <table className="builder-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Cost / unit</th>
                    <th>Sale price</th>
                    <th>Qty</th>
                    <th>Margin</th>
                    <th>Total</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line) => {
                    const product = selectedProducts.get(line.productId);
                    if (!product) return null;
                    const lineMargin = line.unitPrice
                      ? ((line.unitPrice - line.unitCost) / line.unitPrice) *
                        100
                      : 0;
                    return (
                      <tr key={line.productId}>
                        <td>
                          <div className="builder-product">
                            <b>{product.name}</b>
                            <small>
                              {product.description || "No description"}
                            </small>
                            <small>
                              {product.sku} · {product.stock.toLocaleString()}{" "}
                              in stock
                            </small>
                          </div>
                        </td>
                        <td>
                          <label className="money-input">
                            <span>$</span>
                            <input
                              aria-label={`Cost per unit for ${product.name}`}
                              type="number"
                              min="0"
                              step="0.01"
                              value={line.unitCost}
                              onChange={(event) =>
                                updateLine(line.productId, {
                                  unitCost: parseAmount(event.target.value),
                                })
                              }
                            />
                          </label>
                        </td>
                        <td>
                          <label className="money-input">
                            <span>$</span>
                            <input
                              aria-label={`Sale price for ${product.name}`}
                              type="number"
                              min="0"
                              step="0.01"
                              value={line.unitPrice}
                              onChange={(event) =>
                                updateLine(line.productId, {
                                  unitPrice: parseAmount(event.target.value),
                                })
                              }
                            />
                          </label>
                        </td>
                        <td>
                          <input
                            className="quantity-input"
                            aria-label={`Quantity for ${product.name}`}
                            type="number"
                            min="1"
                            max={Math.max(product.stock, 1)}
                            step="1"
                            value={line.quantity}
                            onChange={(event) =>
                              updateLine(line.productId, {
                                quantity: Math.max(
                                  1,
                                  Math.floor(parseAmount(event.target.value)),
                                ),
                              })
                            }
                          />
                        </td>
                        <td>
                          <Margin value={lineMargin} />
                        </td>
                        <td className="builder-total">
                          {money(line.unitPrice * line.quantity)}
                        </td>
                        <td>
                          <button
                            className="builder-remove"
                            aria-label={`Remove ${product.name}`}
                            onClick={() => removeLine(line.productId)}
                          >
                            <Trash2 />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="builder-products-card">
          <div className="builder-card-head">
            <div>
              <h2>Add products</h2>
              <p>Choose from your active product catalogue.</p>
            </div>
          </div>
          <label className="builder-search">
            <Search />
            <input
              aria-label="Search products"
              placeholder="Search products or SKU…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          {search.trim() && (
            <div className="builder-product-list">
              {availableProducts.length ? (
                availableProducts.map((product) => (
                  <button
                    className="builder-product-option"
                    key={product.id}
                    onClick={() => addProduct(product)}
                  >
                    <span className="builder-product-icon">
                      <ShoppingCart />
                    </span>
                    <span className="builder-product-option-copy">
                      <b>{product.name}</b>
                      <small>{product.description || "No description"}</small>
                      <small>
                        {product.sku} · Cost {money(product.fifoCost)}
                      </small>
                    </span>
                    <Plus />
                  </button>
                ))
              ) : (
                <div className="builder-no-results">
                  No products match your search.
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
