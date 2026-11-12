import { useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowLeft,
  Boxes,
  Calculator,
  Check,
  Download,
  ExternalLink,
  Filter,
  History,
  PackagePlus,
  Pencil,
  Search,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Metric,
  PageHeader,
  Spinner,
  ErrorState,
} from "../components/ui";
import {
  useAddInventoryPurchases,
  useCustomers,
  useDeleteInventoryLot,
  useFiscalYearStart,
  useInventory,
  useOrders,
  useProducts,
  useUpdateInventoryLot,
} from "../hooks/use-data";
import type { InventoryLot, Product } from "../types";
import {
  addMoney,
  date,
  itemTotals,
  money,
  multiplyMoney,
  roundMoney,
} from "../utils/format";
import { downloadCsv } from "../utils/csv";
import { useAuth } from "../auth";
import { InventoryReports } from "../components/InventoryReports";
import { fuzzySearchScore } from "../utils/fuzzy-search";

const INVENTORY_PAGE_SIZE = 20;
const PRODUCT_SALES_PAGE_SIZE = 5;
const INVENTORY_PURCHASE_PAGE_SIZE = 5;

const numericValue = (value: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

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

const purchaseSchema = z.object({
  supplier: z.string().trim().min(2, "Enter a supplier"),
  productId: z.string().min(1, "Select a product"),
  quantity: z.number().int().positive("Enter a valid quantity"),
  cost: z.number().positive("Enter a valid cost"),
  purchaseDate: z.string().min(1, "Select a purchase date"),
});
type PurchaseForm = z.infer<typeof purchaseSchema>;

const receiveSchema = z.object({
  supplier: z.string().trim().min(2, "Enter a supplier"),
  purchaseDate: z.string().min(1, "Select a purchase date"),
  items: z
    .array(
      z.object({
        productId: z.string().min(1, "Select a product"),
        quantity: z.number().int().positive("Enter a valid quantity"),
        cost: z.number().positive("Enter a valid cost"),
      }),
    )
    .min(1, "Add at least one product"),
});
type ReceiveForm = z.infer<typeof receiveSchema>;

function EditPurchaseDialog({
  lot,
  products,
  onClose,
}: {
  lot: InventoryLot;
  products: Product[];
  onClose: () => void;
}) {
  const updateLot = useUpdateInventoryLot();
  const deleteLot = useDeleteInventoryLot();
  const consumed = lot.originalQuantity - lot.remainingQuantity;
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PurchaseForm>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: {
      supplier: lot.supplier,
      productId: lot.productId,
      quantity: lot.originalQuantity,
      cost: lot.unitCost,
      purchaseDate: lot.purchasedAt.slice(0, 10),
    },
  });
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-purchase-title"
      >
        <div className="modal-head">
          <div>
            <h2 id="edit-purchase-title">Edit inventory purchase</h2>
            <p>FIFO allocations are recalculated automatically after saving.</p>
          </div>
          <Button className="icon-button" aria-label="Close" onClick={onClose}>
            <X />
          </Button>
        </div>
        <form
          onSubmit={handleSubmit(async (values) => {
            await updateLot.mutateAsync({ id: lot.id, ...values });
            onClose();
          })}
        >
          <div className="form-grid">
            <label>
              Supplier
              <input {...register("supplier")} />
              {errors.supplier && <em>{errors.supplier.message}</em>}
            </label>
            <label>
              Product
              <select {...register("productId")} disabled={consumed > 0}>
                {products.map((product) => (
                  <option value={product.id} key={product.id}>
                    {product.name} · {product.sku}
                  </option>
                ))}
              </select>
              {consumed > 0 && (
                <small>Cannot change after units have been allocated.</small>
              )}
            </label>
            <label>
              Original quantity
              <input
                type="number"
                min={Math.max(1, consumed)}
                {...register("quantity", { valueAsNumber: true })}
              />
              {errors.quantity && <em>{errors.quantity.message}</em>}
              <small>{consumed} units allocated to invoices.</small>
            </label>
            <label>
              Cost per unit
              <input
                type="number"
                min="0.01"
                step="0.01"
                {...register("cost", { valueAsNumber: true })}
              />
              {errors.cost && <em>{errors.cost.message}</em>}
            </label>
            <label>
              Purchase date
              <input type="date" {...register("purchaseDate")} />
              {errors.purchaseDate && <em>{errors.purchaseDate.message}</em>}
            </label>
          </div>
          {(updateLot.error || deleteLot.error) && (
            <div className="form-error">
              {updateLot.error?.message || deleteLot.error?.message}
            </div>
          )}
          <div className="form-actions">
            <Button
              type="button"
              className="outline"
              disabled={deleteLot.isPending}
              onClick={async () => {
                if (
                  window.confirm(
                    "Delete this inventory purchase? FIFO allocations will be rebuilt.",
                  )
                ) {
                  await deleteLot.mutateAsync(lot.id);
                  onClose();
                }
              }}
            >
              <Trash2 /> Delete
            </Button>
            <Button type="button" className="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={updateLot.isPending}>
              <Check /> {updateLot.isPending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function AddPurchasePage() {
  const { data: products = [] } = useProducts();
  const addPurchases = useAddInventoryPurchases();
  const presetProductId =
    new URLSearchParams(window.location.search).get("productId") || "";
  const [created, setCreated] = useState<ReceiveForm | null>(null);
  const [productSearch, setProductSearch] = useState<Record<string, string>>(
    {},
  );
  const [showProductSuggestions, setShowProductSuggestions] = useState<
    string | null
  >(null);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<ReceiveForm>({
    resolver: zodResolver(receiveSchema),
    defaultValues: {
      supplier: "",
      items: [{ productId: presetProductId, quantity: 1, cost: 0 }],
      purchaseDate: new Date().toISOString().slice(0, 10),
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  const values = useWatch({ control });
  if (created)
    return (
      <div className="page narrow">
        <div className="success-panel">
          <span>
            <Check />
          </span>
          <h1>Inventory received</h1>
          <p>
            {created.items.length}{" "}
            {created.items.length === 1 ? "FIFO lot was" : "FIFO lots were"}{" "}
            created and all affected invoice costs were recalculated.
          </p>
          <Card>
            <div>
              <small>Products received</small>
              <b>{created.items.length}</b>
            </div>
            <div>
              <small>Total units</small>
              <b>
                {created.items.reduce((sum, item) => sum + item.quantity, 0)}
              </b>
            </div>
            <div>
              <small>Total value</small>
              <b>
                {money(
                  created.items.reduce(
                    (sum, item) =>
                      sum + multiplyMoney(item.cost, item.quantity),
                    0,
                  ),
                  2,
                )}
              </b>
            </div>
            <div>
              <small>Purchase date</small>
              <b>{date(created.purchaseDate, true)}</b>
            </div>
          </Card>
          <Link className="button" to="/inventory">
            Return to inventory
          </Link>
        </div>
      </div>
    );
  return (
    <div className="page narrow">
      <Link className="back" to="/inventory">
        <ArrowLeft /> Inventory
      </Link>
      <PageHeader
        title="Receive inventory"
        description="Record received inventory as a dated FIFO cost layer."
      />
      <form
        onSubmit={handleSubmit(async (input) => {
          await addPurchases.mutateAsync(input);
          setCreated(input);
        })}
      >
        <Card className="form-card">
          <div className="form-section">
            <div className="form-icon">
              <Boxes />
            </div>
            <div>
              <h2>Purchase details</h2>
              <p>
                Add every product from this delivery. Each row becomes a
                separate inventory purchase.
              </p>
            </div>
          </div>
          <div className="form-grid">
            <label>
              Supplier
              <input {...register("supplier")} placeholder="Supplier name" />
              {errors.supplier && <em>{errors.supplier.message}</em>}
            </label>
            <label>
              Purchase date
              <input type="date" {...register("purchaseDate")} />
              {errors.purchaseDate && <em>{errors.purchaseDate.message}</em>}
            </label>
          </div>
          <div className="receive-items">
            <div className="receive-items-head">
              <h3>Products in this delivery</h3>
              <span>
                {fields.length} {fields.length === 1 ? "product" : "products"}
              </span>
            </div>
            {fields.map((field, index) => {
              const selectedProduct = products.find(
                (item) => item.id === values.items?.[index]?.productId,
              );
              const searchValue =
                productSearch[field.id] ??
                (selectedProduct
                  ? `${selectedProduct.name} · ${selectedProduct.sku}`
                  : "");
              const suggestions = searchValue.trim()
                ? products
                    .filter((item) =>
                      [item.name, item.sku, item.description].some((value) =>
                        value
                          .toLowerCase()
                          .includes(searchValue.trim().toLowerCase()),
                      ),
                    )
                    .slice(0, 12)
                : [];
              const itemErrors = errors.items?.[index];
              return (
                <div className="receive-item" key={field.id}>
                  <div className="form-field">
                    <label htmlFor={`inventory-product-search-${field.id}`}>
                      Product
                    </label>
                    <div className="product-search-input">
                      <Search />
                      <input
                        id={`inventory-product-search-${field.id}`}
                        type="search"
                        role="combobox"
                        aria-autocomplete="list"
                        aria-expanded={
                          showProductSuggestions === field.id &&
                          Boolean(searchValue.trim())
                        }
                        value={searchValue}
                        placeholder="Search by product name or SKU"
                        autoComplete="off"
                        onFocus={() => setShowProductSuggestions(field.id)}
                        onChange={(event) => {
                          setProductSearch((current) => ({
                            ...current,
                            [field.id]: event.target.value,
                          }));
                          setShowProductSuggestions(field.id);
                          setValue(`items.${index}.productId`, "", {
                            shouldValidate: true,
                          });
                        }}
                      />
                    </div>
                    {showProductSuggestions === field.id &&
                      searchValue.trim() && (
                        <div className="product-search-results" role="listbox">
                          {suggestions.map((item) => (
                            <button
                              type="button"
                              role="option"
                              aria-selected={
                                item.id === values.items?.[index]?.productId
                              }
                              key={item.id}
                              onClick={() => {
                                setProductSearch((current) => ({
                                  ...current,
                                  [field.id]: `${item.name} · ${item.sku}`,
                                }));
                                setValue(`items.${index}.productId`, item.id, {
                                  shouldValidate: true,
                                });
                                setShowProductSuggestions(null);
                              }}
                            >
                              <b>
                                {item.name} <span>· {item.sku}</span>
                              </b>
                              {item.description && (
                                <small>{item.description}</small>
                              )}
                            </button>
                          ))}
                          {!suggestions.length && <p>No matching products.</p>}
                        </div>
                      )}
                    <input
                      type="hidden"
                      {...register(`items.${index}.productId`)}
                    />
                    {itemErrors?.productId && (
                      <em>{itemErrors.productId.message}</em>
                    )}
                  </div>
                  <label>
                    Quantity
                    <div className="input-suffix">
                      <input
                        type="number"
                        min="1"
                        {...register(`items.${index}.quantity`, {
                          valueAsNumber: true,
                        })}
                      />
                      <span>units</span>
                    </div>
                    {itemErrors?.quantity && (
                      <em>{itemErrors.quantity.message}</em>
                    )}
                  </label>
                  <label>
                    Cost per unit
                    <div className="input-prefix">
                      <span>$</span>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        {...register(`items.${index}.cost`, {
                          valueAsNumber: true,
                        })}
                      />
                      <i>CAD</i>
                    </div>
                    {itemErrors?.cost && <em>{itemErrors.cost.message}</em>}
                  </label>
                  {fields.length > 1 && (
                    <Button
                      type="button"
                      className="icon-button outline remove-receive-item"
                      aria-label={`Remove ${selectedProduct?.name || "product"}`}
                      onClick={() => remove(index)}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              );
            })}
            <Button
              type="button"
              className="outline add-receive-item"
              onClick={() => append({ productId: "", quantity: 1, cost: 0 })}
            >
              <PackagePlus /> Add another product
            </Button>
          </div>
        </Card>
        {addPurchases.error && (
          <div className="form-error">{addPurchases.error.message}</div>
        )}
        <div className="form-actions">
          <Link className="button outline" to="/inventory">
            Cancel
          </Link>
          <Button type="submit" disabled={addPurchases.isPending}>
            <Check />{" "}
            {addPurchases.isPending
              ? "Receiving…"
              : `Receive ${fields.length} ${fields.length === 1 ? "product" : "products"}`}
          </Button>
        </div>
      </form>
    </div>
  );
}

function PriceHistoryDialog({
  product,
  lots,
  onClose,
}: {
  product: Product;
  lots: InventoryLot[];
  onClose: () => void;
}) {
  const purchases = lots
    .slice()
    .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt));

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="price-history-title"
      >
        <div className="modal-head">
          <div>
            <h2 id="price-history-title">Purchase price history</h2>
            <p>
              {product.name} · {product.sku}
            </p>
          </div>
          <div className="modal-head-actions">
            <Button
              className="outline"
              onClick={() =>
                downloadCsv(
                  `${product.sku.replace(/[^a-z0-9_-]+/gi, "-")}-price-history.csv`,
                  [
                    "Purchase date",
                    "Product",
                    "SKU",
                    "Supplier",
                    "Quantity",
                    "Price paid per unit",
                    "Remaining quantity",
                    "Status",
                    "Source",
                  ],
                  purchases.map((lot) => [
                    lot.purchasedAt.slice(0, 10),
                    product.name,
                    product.sku,
                    lot.supplier,
                    lot.originalQuantity,
                    lot.unitCost.toFixed(2),
                    lot.remainingQuantity,
                    lot.remainingQuantity > 0 ? "In stock" : "Fully used",
                    lot.qboPurchaseId ? "QuickBooks" : "Legacy local record",
                  ]),
                )
              }
            >
              <Download /> Download CSV
            </Button>
            <Button
              className="icon-button"
              aria-label="Close"
              onClick={onClose}
            >
              <X />
            </Button>
          </div>
        </div>
        {purchases.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Purchase date</th>
                  <th>Supplier</th>
                  <th className="num">Quantity</th>
                  <th className="num">Price paid per unit</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((lot) => (
                  <tr key={lot.id}>
                    <td>{date(lot.purchasedAt, true)}</td>
                    <td>{lot.supplier}</td>
                    <td className="num">{lot.originalQuantity}</td>
                    <td className="num">
                      <b>{money(lot.unitCost, 2)}</b>
                    </td>
                    <td>
                      <Badge
                        tone={lot.remainingQuantity > 0 ? "success" : undefined}
                      >
                        {lot.remainingQuantity > 0
                          ? `${lot.remainingQuantity} remaining`
                          : "Fully used"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <History />
            <h3>No purchase history</h3>
            <p>
              No inventory purchases have been recorded for this product yet.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

export { ProfitabilityPage } from "./profitability";

export function QuoteCalculatorPage() {
  const { data: products = [], isLoading } = useProducts();
  const [mode, setMode] = useState<"price" | "margin">("price");
  const [costSource, setCostSource] = useState<"manual" | "product">("manual");
  const [productId, setProductId] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [showProductSuggestions, setShowProductSuggestions] = useState(false);
  const [unitCost, setUnitCost] = useState("0.00");
  const [additionalCost, setAdditionalCost] = useState("0.00");
  const [shippingCost, setShippingCost] = useState("0.00");
  const [pricePerThousandFeet, setPricePerThousandFeet] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [sellingPrice, setSellingPrice] = useState("0.00");
  const [targetMargin, setTargetMargin] = useState("30");

  if (isLoading) return <Spinner />;

  const cost = roundMoney(Math.max(0, numericValue(unitCost)));
  const extras = roundMoney(Math.max(0, numericValue(additionalCost)));
  const shipping = roundMoney(Math.max(0, numericValue(shippingCost)));
  const units = Math.max(0, numericValue(quantity));
  const invalidShippingAllocation = shipping > 0 && units <= 0;
  const shippingPerUnit = units > 0 ? shipping / units : 0;
  const landedCost = roundMoney(cost + extras + shippingPerUnit);
  const totalCost = addMoney(multiplyMoney(cost + extras, units), shipping);
  const exactScenarioUnitCost = units > 0 ? totalCost / units : cost + extras;
  const target = numericValue(targetMargin);
  const invalidTarget = mode === "margin" && (target < 0 || target >= 100);
  const invalidCalculation = invalidTarget || invalidShippingAllocation;
  const rawTargetPrice = invalidTarget
    ? 0
    : exactScenarioUnitCost / (1 - target / 100);
  // A quoted unit price must be chargeable in cents. Round upward so the
  // displayed price, extended revenue, and minimum target margin all agree.
  const roundedTargetPrice =
    Math.ceil((rawTargetPrice - Number.EPSILON) * 100) / 100;
  const price =
    mode === "margin"
      ? roundedTargetPrice
      : roundMoney(Math.max(0, numericValue(sellingPrice)));
  const totalRevenue = multiplyMoney(price, units);
  const totalProfit = roundMoney(totalRevenue - totalCost);
  const unitProfit =
    units > 0
      ? roundMoney(totalProfit / units)
      : roundMoney(price - landedCost);
  const margin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;
  const markup = totalCost > 0 ? (totalProfit / totalCost) * 100 : null;
  const belowCost = price > 0 && price < landedCost;
  const pricePerMetre = roundMoney(
    Math.max(0, numericValue(pricePerThousandFeet)) / 304.8,
  );
  const selectedProduct = products.find((product) => product.id === productId);
  const normalizedProductSearch = productSearch.trim().toLowerCase();
  const productSuggestions =
    productId || !normalizedProductSearch
      ? products.slice(0, 12)
      : products
          .filter((product) =>
            [product.name, product.sku, product.description].some((value) =>
              (value || "").toLowerCase().includes(normalizedProductSearch),
            ),
          )
          .slice(0, 12);

  const reset = () => {
    setMode("price");
    setCostSource("manual");
    setProductId("");
    setProductSearch("");
    setShowProductSuggestions(false);
    setUnitCost("0.00");
    setAdditionalCost("0.00");
    setShippingCost("0.00");
    setPricePerThousandFeet("");
    setQuantity("1");
    setSellingPrice("0.00");
    setTargetMargin("30");
  };

  return (
    <div className="page quote-calculator-page">
      <PageHeader
        eyebrow="Pricing tools"
        title="Quote Calculator"
        description="Model selling prices and gross margin using current FIFO or scenario costs."
        action={
          <Button className="outline" type="button" onClick={reset}>
            Reset calculator
          </Button>
        }
      />

      <div className="calculator-layout">
        <Card className="form-card calculator-inputs">
          <div className="form-section">
            <div className="form-icon">
              <Calculator />
            </div>
            <div>
              <b>Pricing scenario</b>
              <p>Choose a product or enter costs manually.</p>
            </div>
          </div>

          <section className="calculator-step">
            <div className="step-heading">
              <span>1</span>
              <div>
                <b>Choose your cost source</b>
                <small>
                  Enter a cost yourself or use a product's current FIFO cost.
                </small>
              </div>
            </div>
            <div className="calculator-source">
              <span className={costSource === "manual" ? "active" : ""}>
                Manual cost
              </span>
              <button
                type="button"
                className="source-switch"
                role="switch"
                aria-checked={costSource === "product"}
                aria-label="Switch between manual cost and product cost"
                onClick={() => {
                  const nextSource =
                    costSource === "manual" ? "product" : "manual";
                  setCostSource(nextSource);
                  setShowProductSuggestions(false);
                  if (nextSource === "manual") {
                    setProductId("");
                    setProductSearch("");
                  }
                }}
              >
                <i />
              </button>
              <span className={costSource === "product" ? "active" : ""}>
                Product cost
              </span>
            </div>
            {costSource === "product" && (
              <div className="form-field full-field">
                <label htmlFor="margin-product-search">Product</label>
                <div className="product-search-input">
                  <Search />
                  <input
                    id="margin-product-search"
                    type="search"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={showProductSuggestions}
                    aria-controls="margin-product-suggestions"
                    value={productSearch}
                    placeholder="Search by product name, SKU, or description"
                    autoComplete="off"
                    onFocus={() => setShowProductSuggestions(true)}
                    onChange={(event) => {
                      setProductSearch(event.target.value);
                      setProductId("");
                      setShowProductSuggestions(true);
                    }}
                  />
                </div>
                {showProductSuggestions && (
                  <div
                    className="product-search-results"
                    id="margin-product-suggestions"
                    role="listbox"
                  >
                    {productSuggestions.map((product) => (
                      <button
                        type="button"
                        role="option"
                        aria-selected={product.id === productId}
                        key={product.id}
                        onClick={() => {
                          setProductId(product.id);
                          setProductSearch(`${product.name} · ${product.sku}`);
                          setUnitCost(product.fifoCost.toFixed(2));
                          setShowProductSuggestions(false);
                        }}
                      >
                        <b>
                          {product.name} <span>· {product.sku}</span>
                        </b>
                        {product.description && (
                          <small>{product.description}</small>
                        )}
                      </button>
                    ))}
                    {!productSuggestions.length && <p>No matching products.</p>}
                  </div>
                )}
                {selectedProduct && (
                  <small>
                    Current FIFO cost: {money(selectedProduct.fifoCost, 2)} per
                    unit.
                  </small>
                )}
              </div>
            )}
          </section>

          <section className="calculator-step">
            <div className="step-heading">
              <span>2</span>
              <div>
                <b>Enter costs and quantity</b>
                <small>Shipping is spread evenly across every unit.</small>
              </div>
            </div>
            <div className="form-grid">
              {costSource === "manual" && (
                <label>
                  Cost per unit
                  <small>What you pay for one unit.</small>
                  <div className="input-prefix">
                    <span>$</span>
                    <input
                      aria-label="Cost per unit"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      type="number"
                      value={unitCost}
                      onChange={(event) => setUnitCost(event.target.value)}
                    />
                  </div>
                </label>
              )}
              <label>
                Other cost per unit{" "}
                <small>Optional duties, handling, or fees.</small>
                <div className="input-prefix">
                  <span>$</span>
                  <input
                    aria-label="Other cost per unit"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    type="number"
                    value={additionalCost}
                    onChange={(event) => setAdditionalCost(event.target.value)}
                  />
                </div>
              </label>
              <label>
                Total shipping{" "}
                <small>Optional cost for the whole quantity.</small>
                <div className="input-prefix">
                  <span>$</span>
                  <input
                    aria-label="Total shipping"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    type="number"
                    value={shippingCost}
                    onChange={(event) => setShippingCost(event.target.value)}
                  />
                </div>
                {invalidShippingAllocation && (
                  <em>Enter a quantity to allocate shipping costs.</em>
                )}
              </label>
              <label>
                Quantity <small>Number of units in this scenario.</small>
                <input
                  min="0"
                  step="1"
                  inputMode="numeric"
                  type="number"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                />
              </label>
            </div>
          </section>

          <section className="calculator-step last">
            <div className="step-heading">
              <span>3</span>
              <div>
                <b>Choose what to calculate</b>
                <small>
                  Check a known price or find the price needed for a target
                  margin.
                </small>
              </div>
            </div>
            <div className="calculator-mode" aria-label="Calculation mode">
              <button
                type="button"
                aria-pressed={mode === "price"}
                className={mode === "price" ? "active" : ""}
                onClick={() => setMode("price")}
              >
                <b>I know my price</b>
                <small>Calculate margin and profit</small>
              </button>
              <button
                type="button"
                aria-pressed={mode === "margin"}
                className={mode === "margin" ? "active" : ""}
                onClick={() => setMode("margin")}
              >
                <b>I know my target margin</b>
                <small>Calculate the required price</small>
              </button>
            </div>
            <div className="form-grid one-field">
              {mode === "price" ? (
                <label>
                  Selling price per unit
                  <div className="input-prefix">
                    <span>$</span>
                    <input
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      type="number"
                      value={sellingPrice}
                      onChange={(event) => setSellingPrice(event.target.value)}
                    />
                  </div>
                </label>
              ) : (
                <label>
                  Target gross margin
                  <div className="input-suffix">
                    <input
                      min="0"
                      max="99.99"
                      step="0.1"
                      inputMode="decimal"
                      type="number"
                      value={targetMargin}
                      onChange={(event) => setTargetMargin(event.target.value)}
                    />
                    <span>%</span>
                  </div>
                  {invalidTarget && (
                    <em>Enter a target from 0% to less than 100%.</em>
                  )}
                </label>
              )}
            </div>
          </section>
        </Card>

        <div className="calculator-results" aria-live="polite">
          <div className="calculator-top-row">
            <Card className="length-converter">
              <div className="section-head">
                <div>
                  <h2>Length price conversion</h2>
                  <p>Convert a price per 1,000 feet into a price per metre.</p>
                </div>
              </div>
              <label>
                Price per 1,000 ft
                <div className="input-prefix">
                  <span>$</span>
                  <input
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    type="number"
                    placeholder="0.00"
                    value={pricePerThousandFeet}
                    onChange={(event) =>
                      setPricePerThousandFeet(event.target.value)
                    }
                  />
                </div>
              </label>
              <div className="conversion-result">
                <span>Price per metre</span>
                <b>
                  {pricePerThousandFeet.trim() ? money(pricePerMetre) : "—"}
                </b>
              </div>
            </Card>
            <Card className="calculator-answer">
              <span>
                {mode === "margin"
                  ? "Required selling price per unit"
                  : "Selling price per unit"}
              </span>
              <strong>{invalidCalculation ? "—" : money(price)}</strong>
              <p>
                {mode === "margin"
                  ? `This price meets at least a ${target || 0}% gross margin.`
                  : "Based on the selling price you entered."}
              </p>
            </Card>
          </div>
          <section className="result-grid">
            <Card>
              <span>Landed cost per unit</span>
              <b>{invalidShippingAllocation ? "—" : money(landedCost)}</b>
              <small>Product, other costs, and shipping</small>
            </Card>
            <Card>
              <span>Gross margin</span>
              <b className={margin < 0 ? "loss" : "profit"}>
                {invalidCalculation ? "—" : `${margin.toFixed(1)}%`}
              </b>
              <small>Profit as a share of revenue</small>
            </Card>
            <Card>
              <span>Markup</span>
              <b className={markup !== null && markup < 0 ? "loss" : ""}>
                {invalidCalculation || markup === null
                  ? "—"
                  : `${markup.toFixed(1)}%`}
              </b>
              <small>Profit as a share of cost</small>
            </Card>
          </section>
          <Card className="calculator-summary">
            <div className="section-head">
              <div>
                <h2>Your scenario</h2>
                <p>
                  Totals for {units || 0} {units === 1 ? "unit" : "units"},
                  before tax and operating expenses.
                </p>
              </div>
            </div>
            <dl>
              <div>
                <dt>Total revenue</dt>
                <dd>{invalidCalculation ? "—" : money(totalRevenue)}</dd>
              </div>
              <div>
                <dt>Total cost</dt>
                <dd>{money(totalCost)}</dd>
              </div>
              <div>
                <dt>Gross profit</dt>
                <dd className={totalProfit < 0 ? "loss" : "profit"}>
                  {invalidCalculation ? "—" : money(totalProfit)}
                </dd>
              </div>
              <div>
                <dt>Profit per unit</dt>
                <dd className={unitProfit < 0 ? "loss" : "profit"}>
                  {invalidCalculation ? "—" : money(unitProfit, 2)}
                </dd>
              </div>
            </dl>
            {belowCost && (
              <div className="calculator-warning">
                The selling price is below landed cost, producing a negative
                gross margin.
              </div>
            )}
            <p className="calculator-note">
              Planning estimate only. Actual profitability continues to use the
              FIFO lots consumed by completed sales.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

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

export function SettingsPage() {
  const { displayName, roleLabel, user } = useAuth();
  const {
    data: fiscalYearStart = "2026-08-17",
    save,
    isSaving,
    saveError,
  } = useFiscalYearStart();
  const initials = displayName
    .split(/\s|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <div className="page settings-page">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Manage your profile, company, and connected services."
      />
      <div className="settings-layout">
        <nav>
          <a className="active">
            <UserRound /> Profile
          </a>
        </nav>
        <div className="settings-content">
          <Card>
            <div className="settings-head">
              <div>
                <h2>User profile</h2>
                <p>Your personal information and account preferences.</p>
              </div>
            </div>
            <div className="profile-row">
              <span>{initials}</span>
              <div>
                <b>{displayName}</b>
                <p>{user?.email}</p>
              </div>
            </div>
            <div className="form-grid">
              <label>
                Full name
                <input value={displayName} disabled readOnly />
              </label>
              <label>
                Email address
                <input value={user?.email || ""} disabled readOnly />
              </label>
              <label>
                Role
                <input value={roleLabel} disabled readOnly />
              </label>
            </div>
          </Card>
          <Card>
            <div className="settings-head">
              <div>
                <h2>Fiscal year</h2>
                <p>Analytics will include data from this date forward.</p>
              </div>
            </div>
            <form
              className="form-grid"
              key={fiscalYearStart}
              onSubmit={(event) => {
                event.preventDefault();
                void save(
                  new FormData(event.currentTarget).get(
                    "fiscalYearStart",
                  ) as string,
                );
              }}
            >
              <label>
                Fiscal year start date
                <input
                  name="fiscalYearStart"
                  type="date"
                  defaultValue={fiscalYearStart}
                  required
                />
              </label>
              <div className="form-actions">
                <Button type="submit" disabled={isSaving}>
                  {isSaving ? "Saving…" : "Save date"}
                </Button>
              </div>
              {saveError && (
                <div className="form-error">
                  Unable to save fiscal year start date: {saveError.message}
                </div>
              )}
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
