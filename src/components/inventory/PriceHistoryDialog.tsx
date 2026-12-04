import { Download, History, X } from "lucide-react";
import type { InventoryLot, Product } from "../../types";
import { downloadCsv } from "../../utils/csv";
import { date, money } from "../../utils/format";
import { Badge, Button } from "../ui";

export function PriceHistoryDialog({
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
