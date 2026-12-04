import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Trash2, X } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  useDeleteInventoryLot,
  useUpdateInventoryLot,
} from "../../hooks/use-data";
import type { InventoryLot, Product } from "../../types";
import { Button } from "../ui";

const purchaseSchema = z.object({
  supplier: z.string().trim().min(2, "Enter a supplier"),
  productId: z.string().min(1, "Select a product"),
  quantity: z.number().int().positive("Enter a valid quantity"),
  cost: z.number().positive("Enter a valid cost"),
  purchaseDate: z.string().min(1, "Select a purchase date"),
});

type PurchaseForm = z.infer<typeof purchaseSchema>;

export function EditPurchaseDialog({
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
