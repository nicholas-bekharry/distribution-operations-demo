import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ExternalLink, History, Search } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth";
import { Badge, Button, Card, PageHeader, Spinner } from "../components/ui";
import {
  useCustomers,
  useInventory,
  useOrders,
  useProducts,
} from "../hooks/use-data";
import { date, itemTotals, money, multiplyMoney } from "../utils/format";

const PRODUCT_SALES_PAGE_SIZE = 5;

export function ProductsPage() {
  const { can } = useAuth();
  const { productId: selectedId } = useSearch({ from: "/products" });
  const navigate = useNavigate({ from: "/products" });
  const financials = can("view_financials");
  const { data: products = [], isLoading } = useProducts();
  const { data: inventory = [] } = useInventory();
  const { data: orders = [], isLoading: ordersLoading } = useOrders();
  const {
    data: customers = [],
    isLoading: customersLoading,
    isError: customersError,
  } = useCustomers();
  const [query, setQuery] = useState("");
  const [salesPage, setSalesPage] = useState(1);
  const normalizedQuery = query.trim().toLowerCase();
  const filteredProducts = products.filter((product) =>
    [product.name, product.sku, product.category, product.description].some(
      (value) => (value || "").toLowerCase().includes(normalizedQuery),
    ),
  );
  const selectedProduct =
    products.find((product) => product.id === selectedId) || products[0];
  const selectedPurchases = selectedProduct
    ? inventory
        .filter((lot) => lot.productId === selectedProduct.id && lot.active)
        .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt))
    : [];
  const selectedSales = selectedProduct
    ? orders
        .flatMap((order) =>
          order.items
            .filter((item) => item.productId === selectedProduct.id)
            .map((item) => ({ order, item })),
        )
        .sort(
          (a, b) =>
            new Date(b.order.date).getTime() - new Date(a.order.date).getTime(),
        )
    : [];
  const salesPageCount = Math.max(
    1,
    Math.ceil(selectedSales.length / PRODUCT_SALES_PAGE_SIZE),
  );
  const currentSalesPage = Math.min(salesPage, salesPageCount);
  const visibleSales = selectedSales.slice(
    (currentSalesPage - 1) * PRODUCT_SALES_PAGE_SIZE,
    currentSalesPage * PRODUCT_SALES_PAGE_SIZE,
  );
  if (isLoading || ordersLoading || customersLoading) return <Spinner />;
  return (
    <div className="page">
      <PageHeader
        eyebrow="Catalog"
        title="Products"
        description="Read-only product information and standard prices synchronized from QuickBooks."
      />
      <div className="products-split">
        <Card className="product-list-window">
          <div className="product-list-toolbar">
            <label className="input-search">
              <Search />
              <input
                type="search"
                placeholder="Search products…"
                aria-label="Search products"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <small>{filteredProducts.length} products</small>
          </div>
          <div className="product-list" role="list">
            {filteredProducts.map((product) => (
              <button
                type="button"
                role="listitem"
                className={product.id === selectedProduct?.id ? "selected" : ""}
                aria-pressed={product.id === selectedProduct?.id}
                key={product.id}
                onClick={() => {
                  void navigate({ search: { productId: product.id } });
                  setSalesPage(1);
                }}
              >
                <span className="product-tile">
                  {product.name
                    .split(" ")
                    .map((part) => part[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <span className="product-list-copy">
                  <b>{product.name}</b>
                  <small>
                    {product.sku} · {product.category}
                  </small>
                  <span>
                    {product.description || "No description provided."}
                  </span>
                </span>
              </button>
            ))}
            {!filteredProducts.length && (
              <div className="product-list-empty">
                No products match “{query}”.
              </div>
            )}
          </div>
        </Card>

        <Card className="product-detail-window">
          {selectedProduct ? (
            <>
              <header className="product-detail-head">
                <div className="product-tile product-tile-large">
                  {selectedProduct.name
                    .split(" ")
                    .map((part) => part[0])
                    .slice(0, 2)
                    .join("")}
                </div>
                <div>
                  <span className="eyebrow">Product details</span>
                  <h2>{selectedProduct.name}</h2>
                  <p>
                    {selectedProduct.sku} · {selectedProduct.category}
                  </p>
                </div>
                <Badge
                  tone={
                    selectedProduct.stock < selectedProduct.reorderPoint
                      ? "danger"
                      : "success"
                  }
                >
                  {selectedProduct.stock < selectedProduct.reorderPoint
                    ? "Low stock"
                    : "In stock"}
                </Badge>
              </header>
              <section
                className="product-detail-description"
                aria-label="Product description"
              >
                <h3>Description</h3>
                <p>
                  {selectedProduct.description || "No description provided."}
                </p>
              </section>
              <dl className="product-detail-stats">
                <div>
                  <dt>Units in stock</dt>
                  <dd>{selectedProduct.stock.toLocaleString()}</dd>
                </div>
                <div>
                  <dt>Reorder point</dt>
                  <dd>{selectedProduct.reorderPoint.toLocaleString()}</dd>
                </div>
                {financials && (
                  <div>
                    <dt>Current FIFO cost</dt>
                    <dd>{money(selectedProduct.fifoCost, 2)}</dd>
                  </div>
                )}
              </dl>
              <section
                className="product-purchase-history"
                aria-labelledby="product-purchase-history-title"
              >
                <div className="product-section-head">
                  <div>
                    <h3 id="product-purchase-history-title">
                      Purchase history
                    </h3>
                    <p>Every inventory purchase recorded for this product.</p>
                  </div>
                  <Badge>
                    {selectedPurchases.length}{" "}
                    {selectedPurchases.length === 1 ? "purchase" : "purchases"}
                  </Badge>
                </div>
                {selectedPurchases.length ? (
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Supplier</th>
                          <th className="num">Quantity</th>
                          <th className="num">Price / unit</th>
                          <th className="num">Total cost</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedPurchases.map((lot) => (
                          <tr key={lot.id}>
                            <td>{date(lot.purchasedAt, true)}</td>
                            <td>{lot.supplier}</td>
                            <td className="num">
                              {lot.originalQuantity.toLocaleString()}
                            </td>
                            <td className="num">{money(lot.unitCost, 2)}</td>
                            <td className="num">
                              <b>
                                {money(
                                  multiplyMoney(
                                    lot.unitCost,
                                    lot.originalQuantity,
                                  ),
                                  2,
                                )}
                              </b>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="product-history-empty">
                    <History />
                    <span>
                      No purchases have been recorded for this product yet.
                    </span>
                  </div>
                )}
              </section>
              <section
                className="product-purchase-history"
                aria-labelledby="product-sales-history-title"
              >
                <div className="product-section-head">
                  <div>
                    <h3 id="product-sales-history-title">Sales history</h3>
                    <p>Every invoice line recorded for this product.</p>
                  </div>
                  <Badge>
                    {selectedSales.length}{" "}
                    {selectedSales.length === 1 ? "sale" : "sales"}
                  </Badge>
                </div>
                {selectedSales.length ? (
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Invoice</th>
                          <th>Company</th>
                          <th className="num">Quantity</th>
                          <th className="num">Price / unit</th>
                          {financials && <th className="num">Order cost</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {visibleSales.map(({ order, item }) => {
                          const totals = itemTotals(item);
                          return (
                            <tr key={`${order.id}-${item.id}`}>
                              <td>{date(order.date, true)}</td>
                              <td>
                                <Link
                                  to="/orders/$orderId"
                                  params={{ orderId: order.id }}
                                >
                                  {order.number} <ExternalLink />
                                </Link>
                              </td>
                              <td>
                                {customersError
                                  ? "Company unavailable"
                                  : customers.find(
                                      (customer) =>
                                        customer.id === order.customerId,
                                    )?.name || "Unknown company"}
                              </td>
                              <td className="num">
                                {item.quantity.toLocaleString()}
                              </td>
                              <td className="num">
                                <b>{money(item.unitPrice, 2)}</b>
                                <small>{money(totals.revenue, 2)} total</small>
                              </td>
                              {financials && (
                                <td className="num">
                                  <b>{money(totals.cost, 2)}</b>
                                  <small>
                                    {money(
                                      item.quantity
                                        ? totals.cost / item.quantity
                                        : 0,
                                      2,
                                    )}{" "}
                                    / unit
                                  </small>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <div className="table-pagination">
                      <span>
                        {(currentSalesPage - 1) * PRODUCT_SALES_PAGE_SIZE + 1}–
                        {Math.min(
                          currentSalesPage * PRODUCT_SALES_PAGE_SIZE,
                          selectedSales.length,
                        )}{" "}
                        of {selectedSales.length} sales
                      </span>
                      <div>
                        <Button
                          className="outline compact"
                          disabled={currentSalesPage === 1}
                          onClick={() =>
                            setSalesPage((page) => Math.max(1, page - 1))
                          }
                        >
                          Previous
                        </Button>
                        <span>
                          Page {currentSalesPage} of {salesPageCount}
                        </span>
                        <Button
                          className="outline compact"
                          disabled={currentSalesPage === salesPageCount}
                          onClick={() =>
                            setSalesPage((page) =>
                              Math.min(salesPageCount, page + 1),
                            )
                          }
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="product-history-empty">
                    <History />
                    <span>
                      No sales have been recorded for this product yet.
                    </span>
                  </div>
                )}
              </section>
            </>
          ) : (
            <div className="product-list-empty">No products are available.</div>
          )}
        </Card>
      </div>
    </div>
  );
}
