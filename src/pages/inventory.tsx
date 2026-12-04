import { Link } from "@tanstack/react-router";
import {
  Download,
  Filter,
  History,
  PackagePlus,
  Pencil,
  Search,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth";
import { EditPurchaseDialog } from "../components/inventory/EditPurchaseDialog";
import { PriceHistoryDialog } from "../components/inventory/PriceHistoryDialog";
import { InventoryReports } from "../components/InventoryReports";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Metric,
  PageHeader,
  Spinner,
} from "../components/ui";
import { useInventory, useProducts } from "../hooks/use-data";
import type { InventoryLot, Product } from "../types";
import { downloadCsv } from "../utils/csv";
import { addMoney, date, money, multiplyMoney } from "../utils/format";
import { fuzzySearchScore } from "../utils/fuzzy-search";

const INVENTORY_PAGE_SIZE = 20;

const INVENTORY_PURCHASE_PAGE_SIZE = 5;

export function InventoryPage() {
  const { role, can } = useAuth();
  const financials = can("view_financials");
  const { data: products, isLoading, isError: productsError } = useProducts(),
    {
      data: inventory = [],
      isLoading: inventoryLoading,
      isError: inventoryError,
    } = useInventory(),
    [q, setQ] = useState(""),
    [stock, setStock] = useState("All"),
    [description, setDescription] = useState(""),
    [supplier, setSupplier] = useState("All"),
    [lotStatus, setLotStatus] = useState("All"),
    [showFilters, setShowFilters] = useState(false),
    [availableSort, setAvailableSort] = useState<"asc" | "desc">("desc"),
    [inventoryPage, setInventoryPage] = useState(1),
    [purchasePage, setPurchasePage] = useState(1),
    [editing, setEditing] = useState<InventoryLot | null>(null),
    [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  if (isLoading || inventoryLoading) return <Spinner />;
  if (productsError || inventoryError) return <ErrorState />;
  const activeInventory = inventory.filter(
    (lot) => lot.active && !lot.qboPurchaseId,
  );
  const suppliers = Array.from(
    new Set(activeInventory.map((lot) => lot.supplier).filter(Boolean)),
  ).sort();
  const searchScores = new Map(
    (products || []).map((product) => [
      product.id,
      fuzzySearchScore(q, [product.name, product.sku, product.description]),
    ]),
  );
  const descriptionScores = new Map(
    (products || []).map((product) => [
      product.id,
      fuzzySearchScore(description, [product.description]),
    ]),
  );
  const filteredInventory = activeInventory.filter(
    (lot) =>
      (supplier === "All" || lot.supplier === supplier) &&
      (lotStatus === "All" ||
        (lotStatus === "Available"
          ? lot.remainingQuantity > 0
          : lot.remainingQuantity <= 0)) &&
      (!description.trim() ||
        (descriptionScores.get(lot.productId) ?? null) !== null),
  );
  const matchingProductIds = new Set(
    activeInventory
      .filter((lot) => supplier === "All" || lot.supplier === supplier)
      .filter(
        (lot) =>
          lotStatus === "All" ||
          (lotStatus === "Available"
            ? lot.remainingQuantity > 0
            : lot.remainingQuantity <= 0),
      )
      .map((lot) => lot.productId),
  );
  const rows = (products || []).filter(
    (p) =>
      searchScores.get(p.id) !== null &&
      (stock === "All" ||
        (stock === "Low"
          ? p.stock < p.reorderPoint
          : p.stock >= p.reorderPoint)) &&
      descriptionScores.get(p.id) !== null &&
      ((supplier === "All" && lotStatus === "All") ||
        matchingProductIds.has(p.id)),
  );
  const inventoryPageCount = Math.max(
    1,
    Math.ceil(rows.length / INVENTORY_PAGE_SIZE),
  );
  const currentInventoryPage = Math.min(inventoryPage, inventoryPageCount);
  const relevance = (product: Product) =>
    (searchScores.get(product.id) ?? 0) +
    (descriptionScores.get(product.id) ?? 0);
  const sortedRows = rows
    .slice()
    .sort(
      (a, b) =>
        relevance(a) - relevance(b) ||
        (availableSort === "asc" ? a.stock - b.stock : b.stock - a.stock),
    );
  const paginatedRows = sortedRows.slice(
    (currentInventoryPage - 1) * INVENTORY_PAGE_SIZE,
    currentInventoryPage * INVENTORY_PAGE_SIZE,
  );
  const sortedPurchases = filteredInventory
    .slice()
    .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt));
  const purchasePageCount = Math.max(
    1,
    Math.ceil(sortedPurchases.length / INVENTORY_PURCHASE_PAGE_SIZE),
  );
  const currentPurchasePage = Math.min(purchasePage, purchasePageCount);
  const paginatedPurchases = sortedPurchases.slice(
    (currentPurchasePage - 1) * INVENTORY_PURCHASE_PAGE_SIZE,
    currentPurchasePage * INVENTORY_PURCHASE_PAGE_SIZE,
  );
  const value = addMoney(
      ...(products || []).map((p) => multiplyMoney(p.fifoCost, p.stock)),
    ),
    low = (products || []).filter((p) => p.stock < p.reorderPoint).length;
  const inventoryColumnCount =
    4 +
    (role !== "sales" ? 1 : 0) +
    (financials ? 2 : 0) +
    (can("manage_inventory") ? 1 : 0);
  return (
    <div className="page">
      <PageHeader
        eyebrow="Operations"
        title="Inventory"
        description="Stock levels and FIFO costs are calculated from inventory purchases entered here."
        action={
          can("manage_inventory") ? (
            <Link to="/inventory/new" className="button">
              <PackagePlus /> Receive inventory
            </Link>
          ) : undefined
        }
      />
      <section className="metrics three">
        {financials && (
          <Metric
            label="Inventory value"
            value={money(value)}
            footer="At current FIFO cost"
          />
        )}
        <Metric
          label="Units on hand"
          value={(products || [])
            .reduce((a, p) => a + p.stock, 0)
            .toLocaleString()}
          footer={`Across ${products?.length} products`}
        />
        <Metric
          label="Low stock items"
          value={String(low)}
          footer="Require attention"
        />
      </section>
      <Card className="table-card profitability-table-card inventory-table-card">
        <div className="table-toolbar">
          <label className="input-search">
            <Search />
            <input
              type="search"
              aria-label="Search inventory by product name, SKU, or description"
              placeholder="Search name, SKU, or description…"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setInventoryPage(1);
              }}
            />
          </label>
          <select
            value={stock}
            onChange={(e) => {
              setStock(e.target.value);
              setInventoryPage(1);
            }}
          >
            <option>All</option>
            <option>Low</option>
            <option>Healthy</option>
          </select>
          <Button
            className="outline"
            aria-expanded={showFilters}
            onClick={() => setShowFilters((visible) => !visible)}
          >
            <Filter /> {showFilters ? "Hide filters" : "More filters"}
          </Button>
          {financials && (
            <Button
              className="outline"
              onClick={() => {
                const visibleProductIds = new Set(
                  rows.map((product) => product.id),
                );
                downloadCsv(
                  "inventory-and-purchase-history.csv",
                  [
                    "Product",
                    "SKU",
                    "Category",
                    "Current stock status",
                    "Current available",
                    "Purchase date",
                    "Supplier",
                    "Quantity purchased",
                    "Price paid per unit",
                    "Remaining from purchase",
                    "Purchase status",
                    "Source",
                  ],
                  filteredInventory
                    .filter((lot) => visibleProductIds.has(lot.productId))
                    .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt))
                    .map((lot) => {
                      const product = products?.find(
                        (item) => item.id === lot.productId,
                      );
                      return [
                        product?.name || "Unknown product",
                        product?.sku || "",
                        product?.category || "",
                        product
                          ? product.stock >= 1
                            ? "In stock"
                            : "Out of stock"
                          : "Unknown",
                        product?.stock ?? 0,
                        lot.purchasedAt.slice(0, 10),
                        lot.supplier,
                        lot.originalQuantity,
                        lot.unitCost.toFixed(2),
                        lot.remainingQuantity,
                        lot.remainingQuantity > 0 ? "In stock" : "Fully used",
                        lot.qboPurchaseId
                          ? "QuickBooks"
                          : "Legacy local record",
                      ];
                    }),
                );
              }}
            >
              <Download /> Download inventory history
            </Button>
          )}
        </div>
        {showFilters && (
          <div
            className="table-filter-summary"
            role="region"
            aria-label="Inventory filters"
          >
            <label>
              Product description
              <input
                value={description}
                placeholder="Search descriptions…"
                onChange={(e) => {
                  setDescription(e.target.value);
                  setInventoryPage(1);
                  setPurchasePage(1);
                }}
              />
            </label>
            <label>
              Supplier
              <select
                value={supplier}
                onChange={(e) => {
                  setSupplier(e.target.value);
                  setInventoryPage(1);
                  setPurchasePage(1);
                }}
              >
                <option>All</option>
                {suppliers.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Purchase lots
              <select
                value={lotStatus}
                onChange={(e) => {
                  setLotStatus(e.target.value);
                  setInventoryPage(1);
                  setPurchasePage(1);
                }}
              >
                <option>All</option>
                <option value="Available">Available units</option>
                <option value="Used">Fully used</option>
              </select>
            </label>
            {(description || supplier !== "All" || lotStatus !== "All") && (
              <Button
                className="outline compact"
                onClick={() => {
                  setDescription("");
                  setSupplier("All");
                  setLotStatus("All");
                  setInventoryPage(1);
                  setPurchasePage(1);
                }}
              >
                Clear filters
              </Button>
            )}
          </div>
        )}
        <div className="table-scroll">
          <table
            className={`profitability-table inventory-levels-table inventory-levels-columns-${inventoryColumnCount}`}
          >
            <thead>
              <tr>
                <th>Product</th>
                <th>Description</th>
                <th>Stock level</th>
                <th className="num">
                  <button
                    className="table-sort-button"
                    type="button"
                    onClick={() =>
                      setAvailableSort((direction) =>
                        direction === "asc" ? "desc" : "asc",
                      )
                    }
                    aria-label={`Sort available stock ${availableSort === "asc" ? "descending" : "ascending"}`}
                  >
                    Available {availableSort === "asc" ? "↑" : "↓"}
                  </button>
                </th>
                {role !== "sales" && <th className="num">FIFO cost</th>}
                {financials && <th className="num">Inventory value</th>}
                {financials && <th aria-label="Price history" />}
                {can("manage_inventory") && (
                  <th aria-label="Inventory actions" />
                )}
              </tr>
            </thead>
            <tbody>
              {paginatedRows.map((p) => (
                <tr key={p.id}>
                  <td>
                    {can("view_sales") ? (
                      <Link to="/products" search={{ productId: p.id }}>
                        <b>{p.name}</b>
                        <small>{p.sku}</small>
                      </Link>
                    ) : (
                      <>
                        <b>{p.name}</b>
                        <small>{p.sku}</small>
                      </>
                    )}
                  </td>
                  <td className="muted">
                    <span
                      className="inventory-description"
                      title={p.description || "No description provided."}
                    >
                      {p.description || "No description provided."}
                    </span>
                  </td>
                  <td>
                    <Badge tone={p.stock >= 1 ? "success" : "danger"}>
                      {p.stock >= 1 ? "In stock" : "Out of stock"}
                    </Badge>
                  </td>
                  <td className="num">
                    {p.stock}
                    <small> units</small>
                  </td>
                  {role !== "sales" && (
                    <td className="num">{money(p.fifoCost, 2)}</td>
                  )}
                  {financials && (
                    <td className="num">
                      {money(multiplyMoney(p.fifoCost, p.stock))}
                    </td>
                  )}
                  {financials && (
                    <td className="num">
                      <Button
                        className="outline compact"
                        onClick={() => setHistoryProduct(p)}
                      >
                        <History /> Price history
                      </Button>
                    </td>
                  )}
                  {can("manage_inventory") && (
                    <td className="num">
                      <Link
                        className="button outline compact"
                        to="/inventory/new"
                        search={{ productId: p.id }}
                      >
                        <PackagePlus /> Add inventory
                      </Link>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-pagination">
          <span>
            {rows.length
              ? `${(currentInventoryPage - 1) * INVENTORY_PAGE_SIZE + 1}–${Math.min(currentInventoryPage * INVENTORY_PAGE_SIZE, rows.length)} of ${rows.length}`
              : "0 products"}
          </span>
          <div>
            <Button
              className="outline compact"
              disabled={currentInventoryPage === 1}
              onClick={() => setInventoryPage((page) => Math.max(1, page - 1))}
            >
              Previous
            </Button>
            <span>
              Page {currentInventoryPage} of {inventoryPageCount}
            </span>
            <Button
              className="outline compact"
              disabled={currentInventoryPage === inventoryPageCount}
              onClick={() =>
                setInventoryPage((page) =>
                  Math.min(inventoryPageCount, page + 1),
                )
              }
            >
              Next
            </Button>
          </div>
        </div>
      </Card>
      <InventoryReports
        products={sortedRows}
        lots={filteredInventory}
        financials={financials}
        scope={`Search: ${q || "Any"} · Stock: ${stock} · Description: ${description || "Any"} · Supplier: ${supplier} · Purchase lots: ${lotStatus}`}
      />
      {role !== "sales" && (
        <Card className="table-card purchase-history inventory-purchase-history">
          <div className="card-head">
            <div>
              <h2>Inventory purchases</h2>
              <p>
                Application-owned purchase lots are allocated to invoice sales
                using FIFO by purchase date.
              </p>
            </div>
            {financials && (
              <Button
                className="outline"
                onClick={() =>
                  downloadCsv(
                    "historical-purchase-prices.csv",
                    [
                      "Purchase date",
                      "Product",
                      "Description",
                      "SKU",
                      "Supplier",
                      "Original quantity",
                      "Remaining quantity",
                      "Price paid per unit",
                      "Record status",
                      "Source",
                    ],
                    sortedPurchases.map((lot) => {
                      const product = products?.find(
                        (item) => item.id === lot.productId,
                      );
                      return [
                        lot.purchasedAt.slice(0, 10),
                        product?.name || "Unknown product",
                        product?.description || "",
                        product?.sku || "",
                        lot.supplier,
                        lot.originalQuantity,
                        lot.remainingQuantity,
                        lot.unitCost.toFixed(2),
                        lot.remainingQuantity > 0 ? "In stock" : "Fully used",
                        lot.qboPurchaseId
                          ? "QuickBooks"
                          : "Legacy local record",
                      ];
                    }),
                  )
                }
              >
                <Download /> Download price history
              </Button>
            )}
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Purchase date</th>
                  <th>Product</th>
                  <th>Description</th>
                  <th>Supplier</th>
                  <th className="num">Original</th>
                  <th className="num">Remaining</th>
                  <th className="num">Unit cost</th>
                  {can("manage_inventory") && <th aria-label="Actions" />}
                </tr>
              </thead>
              <tbody>
                {paginatedPurchases.map((lot) => {
                  const product = products?.find(
                    (item) => item.id === lot.productId,
                  );
                  return (
                    <tr key={lot.id}>
                      <td>{date(lot.purchasedAt, true)}</td>
                      <td>
                        {product && can("view_sales") ? (
                          <Link
                            to="/products"
                            search={{ productId: product.id }}
                          >
                            <b>{product.name}</b>
                            <small>{product.sku}</small>
                          </Link>
                        ) : (
                          <>
                            <b>{product?.name || "Unknown product"}</b>
                            <small>{product?.sku}</small>
                          </>
                        )}
                      </td>
                      <td className="muted">
                        <span
                          className="inventory-description"
                          title={
                            product?.description || "No description provided."
                          }
                        >
                          {product?.description || "No description provided."}
                        </span>
                      </td>
                      <td>{lot.supplier}</td>
                      <td className="num">{lot.originalQuantity}</td>
                      <td className="num">{lot.remainingQuantity}</td>
                      <td className="num">{money(lot.unitCost, 2)}</td>
                      {can("manage_inventory") && (
                        <td className="num">
                          <Button
                            className="outline compact"
                            onClick={() => setEditing(lot)}
                          >
                            <Pencil /> Edit
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="table-pagination">
            <span>
              {sortedPurchases.length
                ? `${(currentPurchasePage - 1) * INVENTORY_PURCHASE_PAGE_SIZE + 1}–${Math.min(currentPurchasePage * INVENTORY_PURCHASE_PAGE_SIZE, sortedPurchases.length)} of ${sortedPurchases.length}`
                : "0 purchases"}
            </span>
            <div>
              <Button
                className="outline compact"
                disabled={currentPurchasePage === 1}
                onClick={() => setPurchasePage((page) => Math.max(1, page - 1))}
              >
                Previous
              </Button>
              <span>
                Page {currentPurchasePage} of {purchasePageCount}
              </span>
              <Button
                className="outline compact"
                disabled={currentPurchasePage === purchasePageCount}
                onClick={() =>
                  setPurchasePage((page) =>
                    Math.min(purchasePageCount, page + 1),
                  )
                }
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}
      {historyProduct && (
        <PriceHistoryDialog
          product={historyProduct}
          lots={activeInventory.filter(
            (lot) => lot.productId === historyProduct.id,
          )}
          onClose={() => setHistoryProduct(null)}
        />
      )}
      {editing && (
        <EditPurchaseDialog
          key={editing.id}
          lot={editing}
          products={products || []}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
