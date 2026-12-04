import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Boxes,
  Check,
  PackagePlus,
  Search,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button, Card, PageHeader } from "../components/ui";
import { useAddInventoryPurchases, useProducts } from "../hooks/use-data";
import { date, money, multiplyMoney } from "../utils/format";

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
