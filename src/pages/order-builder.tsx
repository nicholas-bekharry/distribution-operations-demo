import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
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
import { money, torontoDate } from "../utils/format";
import { useAuth } from "../auth";

type OrderLine = {
  productId: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
};

const ORDER_BUILDER_DRAFT_KEY = "order-builder-draft";

const readOrderBuilderDraft = (key: string): OrderLine[] => {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(key) || "null");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (line): line is OrderLine =>
        line &&
        typeof line.productId === "string" &&
        typeof line.quantity === "number" &&
        Number.isFinite(line.quantity) &&
        typeof line.unitPrice === "number" &&
        Number.isFinite(line.unitPrice) &&
        typeof line.unitCost === "number" &&
        Number.isFinite(line.unitCost),
    );
  } catch {
    return [];
  }
};

const parseAmount = (value: string) => {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : 0;
};

const suggestedPrice = (product: Product, recentPrice?: number) =>
  recentPrice && recentPrice > 0
    ? recentPrice
    : Math.round(product.fifoCost * 1.35 * 100) / 100;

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

const downloadQuote = (
  lines: OrderLine[],
  products: Map<string, Product>,
  total: number,
) => {
  const rows = lines
    .map((line) => {
      const product = products.get(line.productId);
      if (!product) return "";
      return `<tr><td style="padding:12px 8px 12px 0;border-bottom:1px solid #e4e7ec;font-size:15px;color:#172036;vertical-align:top;">${escapeHtml(product.name)}</td><td style="padding:12px 8px;border-bottom:1px solid #e4e7ec;font-size:14px;line-height:19px;color:#697386;vertical-align:top;">${escapeHtml(product.description || "—")}</td><td align="center" style="padding:12px 8px;border-bottom:1px solid #e4e7ec;font-size:15px;color:#172036;vertical-align:top;">${line.quantity}</td><td align="right" style="padding:12px 0 12px 8px;border-bottom:1px solid #e4e7ec;font-size:15px;color:#172036;white-space:nowrap;vertical-align:top;">${money(line.unitPrice * line.quantity)}</td></tr>`;
    })
    .join("");
  const quoteDate = torontoDate();
  const documentMarkup = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Quote - ${quoteDate}</title></head>
<body style="margin:0;padding:24px 12px;background:#f6f7f9;font-family:Arial,Helvetica,sans-serif;color:#172036;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:680px;background:#ffffff;border:1px solid #e4e7ec;border-radius:8px;">
<tr><td style="padding:28px 28px 20px;border-bottom:2px solid #5046e5;"><h1 style="margin:0 0 8px;font-size:28px;line-height:34px;color:#172036;">Quote</h1><p style="margin:0;font-size:14px;line-height:20px;color:#697386;">Prepared ${quoteDate}</p></td></tr>
<tr><td style="padding:20px 28px 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><thead><tr><th align="left" style="padding:0 8px 8px 0;font-size:12px;line-height:16px;text-transform:uppercase;letter-spacing:.06em;color:#697386;">Item</th><th align="left" style="padding:0 8px 8px;font-size:12px;line-height:16px;text-transform:uppercase;letter-spacing:.06em;color:#697386;">Description</th><th align="center" style="padding:0 8px 8px;font-size:12px;line-height:16px;text-transform:uppercase;letter-spacing:.06em;color:#697386;">Qty</th><th align="right" style="padding:0 0 8px 8px;font-size:12px;line-height:16px;text-transform:uppercase;letter-spacing:.06em;color:#697386;">Line total</th></tr></thead><tbody>${rows}</tbody></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px;"><tr><td style="font-size:20px;line-height:26px;font-weight:bold;color:#172036;">Total</td><td align="right" style="font-size:20px;line-height:26px;font-weight:bold;color:#5046e5;white-space:nowrap;">${money(total)}</td></tr></table></td></tr>
</table></td></tr></table></body></html>`;
  const url = URL.createObjectURL(
    new Blob([documentMarkup], { type: "text/html;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `quote-${quoteDate}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const downloadInternalOrder = (
  lines: OrderLine[],
  products: Map<string, Product>,
  totals: { revenue: number; cost: number },
) => {
  const rows = lines
    .map((line) => {
      const product = products.get(line.productId);
      if (!product) return "";
      const lineTotal = line.unitPrice * line.quantity;
      const lineCost = line.unitCost * line.quantity;
      const lineMargin = lineTotal
        ? ((lineTotal - lineCost) / lineTotal) * 100
        : 0;
      const lineProfit = lineTotal - lineCost;
      const cellStyle = "padding:12px 8px;border-bottom:1px solid #e4e7ec;font-size:13px;line-height:18px;vertical-align:top;color:#172036;";
      return `<tr><td style="${cellStyle}padding-left:0;">${escapeHtml(product.name)}<br><span style="font-size:12px;line-height:17px;color:#697386;">${escapeHtml(product.description || "No description")} · SKU ${escapeHtml(product.sku)}</span></td><td align="right" style="${cellStyle}">${line.quantity}</td><td align="right" style="${cellStyle}white-space:nowrap;">${money(line.unitCost)}</td><td align="right" style="${cellStyle}white-space:nowrap;">${money(line.unitPrice)}</td><td align="right" style="${cellStyle}white-space:nowrap;">${money(lineCost)}</td><td align="right" style="${cellStyle}white-space:nowrap;">${money(lineTotal)}</td><td align="right" style="${cellStyle}white-space:nowrap;">${money(lineProfit)}</td><td align="right" style="${cellStyle}padding-right:0;white-space:nowrap;">${lineMargin.toFixed(1)}%</td></tr>`;
    })
    .join("");
  const orderDate = torontoDate();
  const profit = totals.revenue - totals.cost;
  const margin = totals.revenue ? (profit / totals.revenue) * 100 : 0;
  const documentMarkup = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Internal Order - ${orderDate}</title></head>
<body style="margin:0;padding:24px 12px;background:#f6f7f9;font-family:Arial,Helvetica,sans-serif;color:#172036;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:1100px;background:#ffffff;border:1px solid #e4e7ec;border-radius:8px;"><tr><td style="padding:28px 28px 20px;border-bottom:2px solid #087c5b;"><div style="margin:0 0 8px;color:#087c5b;font-size:12px;line-height:16px;font-weight:bold;letter-spacing:.08em;text-transform:uppercase;">Internal use only</div><h1 style="margin:0 0 8px;font-size:28px;line-height:34px;color:#172036;">Order detail</h1><p style="margin:0;font-size:14px;line-height:20px;color:#697386;">Prepared ${orderDate}</p></td></tr><tr><td style="padding:20px 28px 28px;overflow-x:auto;"><table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;min-width:860px;"><thead><tr><th align="left" style="padding:0 8px 8px 0;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Product</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Qty</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Unit cost</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Sale price</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Total cost</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Line total</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Line profit</th><th align="right" style="padding:0 0 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Margin</th></tr></thead><tbody>${rows}</tbody></table><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0 auto;width:280px;"><tr><td style="padding:5px 0;font-size:14px;line-height:20px;color:#172036;">Total cost</td><td align="right" style="padding:5px 0;font-size:14px;line-height:20px;color:#172036;">${money(totals.cost)}</td></tr><tr><td style="padding:5px 0;font-size:14px;line-height:20px;color:#172036;">Gross profit</td><td align="right" style="padding:5px 0;font-size:14px;line-height:20px;color:#172036;">${money(profit)}</td></tr><tr><td style="padding:5px 0;font-size:14px;line-height:20px;color:#172036;">Overall margin</td><td align="right" style="padding:5px 0;font-size:14px;line-height:20px;color:#172036;">${margin.toFixed(1)}%</td></tr><tr><td style="border-top:2px solid #087c5b;padding:12px 0 0;font-size:18px;line-height:24px;font-weight:bold;color:#172036;">Selling total</td><td align="right" style="border-top:2px solid #087c5b;padding:12px 0 0;font-size:18px;line-height:24px;font-weight:bold;color:#087c5b;">${money(totals.revenue)}</td></tr></table></td></tr></table></td></tr></table></body></html>`;
  const url = URL.createObjectURL(
    new Blob([documentMarkup], { type: "text/html;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `internal-order-${orderDate}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const copyForSalesOrder = async (
  lines: OrderLine[],
  products: Map<string, Product>,
) => {
  const rows = lines
    .map((line) => {
      const product = products.get(line.productId);
      if (!product) return "";
      return [
        product.name,
        product.sku,
        product.description || "",
        line.quantity,
        line.unitPrice.toFixed(2),
        (line.unitPrice * line.quantity).toFixed(2),
        "",
      ].join("\t");
    })
    .filter(Boolean)
    .join("\n");

  try {
    await navigator.clipboard.writeText(rows);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = rows;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }
};

const copyForEstimate = async (
  lines: OrderLine[],
  products: Map<string, Product>,
) => {
  const rows = lines
    .map((line) => {
      const product = products.get(line.productId);
      if (!product) return "";
      return [
        "", // Service Date is intentionally left blank for the estimate.
        product.name,
        product.sku,
        product.description || "",
        line.quantity,
        line.unitPrice.toFixed(2),
        (line.unitPrice * line.quantity).toFixed(2),
        "", // Sales tax is entered in the estimate.
      ].join("\t");
    })
    .filter(Boolean)
    .join("\n");

  try {
    await navigator.clipboard.writeText(rows);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = rows;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }
};

export function OrderBuilderPage() {
  const { user } = useAuth();
  const { data: products, isLoading: productsLoading } = useProducts();
  const { data: orders = [] } = useOrders();
  const [search, setSearch] = useState("");
  const draftKey = `${ORDER_BUILDER_DRAFT_KEY}:${user?.id || "anonymous"}`;
  const [lines, setLines] = useState<OrderLine[]>(() =>
    readOrderBuilderDraft(draftKey),
  );
  const [salesOrderCopied, setSalesOrderCopied] = useState(false);
  const [estimateCopied, setEstimateCopied] = useState(false);

  useEffect(() => {
    if (lines.length) {
      sessionStorage.setItem(draftKey, JSON.stringify(lines));
    } else {
      sessionStorage.removeItem(draftKey);
    }
  }, [draftKey, lines]);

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
      `${product.name} ${product.sku} ${product.category} ${product.description || ""}`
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
          <div className="builder-header-actions">
            {lines.length > 0 && (
              <Button
                className="outline"
                onClick={() =>
                  downloadQuote(lines, selectedProducts, totals.revenue)
                }
              >
                <Download /> Download quote
              </Button>
            )}
            {lines.length > 0 && (
              <Button
                className="internal-download"
                onClick={() =>
                  downloadInternalOrder(lines, selectedProducts, totals)
                }
              >
                <Download /> Download internal order
              </Button>
            )}
            {lines.length > 0 && (
              <Button
                className="sales-order-copy"
                onClick={async () => {
                  await copyForSalesOrder(lines, selectedProducts);
                  setSalesOrderCopied(true);
                  window.setTimeout(() => setSalesOrderCopied(false), 2200);
                }}
              >
                {salesOrderCopied ? <Check /> : <Copy />}
                {salesOrderCopied
                  ? "Copied for Sales Order"
                  : "Copy line items for Sales Order"}
              </Button>
            )}
            {lines.length > 0 && (
              <Button
                className="estimate-copy"
                onClick={async () => {
                  await copyForEstimate(lines, selectedProducts);
                  setEstimateCopied(true);
                  window.setTimeout(() => setEstimateCopied(false), 2200);
                }}
              >
                {estimateCopied ? <Check /> : <Copy />}
                {estimateCopied ? "Copied estimate lines" : "Copy estimate lines"}
              </Button>
            )}
            {lines.length > 0 && (
              <Button className="outline" onClick={() => setLines([])}>
                <X /> Clear builder
              </Button>
            )}
          </div>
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
              placeholder="Search products, SKU, or description…"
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
