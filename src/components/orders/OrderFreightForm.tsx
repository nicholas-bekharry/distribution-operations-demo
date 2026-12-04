import { useState } from "react";
import { useSaveOrderFreight } from "../../hooks/use-data";
import { money } from "../../utils/format";
import { Button, Card } from "../ui";

export function OrderFreightForm({
  orderId,
  cost,
}: {
  orderId: string;
  cost: number | null;
}) {
  const [value, setValue] = useState(cost === null ? "" : cost.toFixed(2));
  const [editing, setEditing] = useState(cost === null);
  const save = useSaveOrderFreight();
  const [message, setMessage] = useState("");
  return (
    <Card className="order-freight-card">
      <div className="order-freight-copy">
        <h2>Actual outbound freight</h2>
        <p>
          Record the shipping cost paid by the business. It is included in this
          order’s net profit.
        </p>
      </div>
      {cost !== null && !editing ? (
        <div className="order-freight-saved">
          <div>
            <span>Recorded freight</span>
            <strong>{money(cost)}</strong>
          </div>
          <Button
            type="button"
            className="outline"
            onClick={() => {
              setValue(cost.toFixed(2));
              setMessage("");
              setEditing(true);
            }}
          >
            Edit
          </Button>
        </div>
      ) : (
        <form
          className="order-freight-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const amount = value === "" ? null : Number(value);
            if (
              amount !== null &&
              (!Number.isFinite(amount) ||
                amount < 0 ||
                amount > 9999999999.99 ||
                !/^\d+(\.\d{1,2})?$/.test(value))
            ) {
              setMessage(
                "Enter a non-negative amount with at most two decimal places.",
              );
              return;
            }
            try {
              await save.mutateAsync({ orderId, cost: amount });
              setEditing(amount === null);
              setMessage(
                amount === null
                  ? "Freight cost removed."
                  : "Freight cost saved.",
              );
            } catch {
              setMessage("Could not save freight cost. Please try again.");
            }
          }}
        >
          <div className="form-grid freight-field">
            <label>
              Freight cost
              <div className="input-prefix">
                <span>$</span>
                <input
                  type="number"
                  min="0"
                  max="9999999999.99"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0.00"
                  required={cost === null}
                  disabled={save.isPending}
                  value={value}
                  onChange={(event) => {
                    setValue(event.target.value);
                    setMessage("");
                  }}
                />
                <i>CAD</i>
              </div>
              <small>
                {cost === null
                  ? "Enter 0.00 if there was no charge."
                  : "Clear the amount and save to remove it."}
              </small>
            </label>
          </div>
          <div className="order-freight-actions">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending
                ? "Saving…"
                : cost === null
                  ? "Save freight"
                  : "Save changes"}
            </Button>
            {cost !== null && (
              <Button
                type="button"
                className="outline"
                disabled={save.isPending}
                onClick={() => {
                  setValue(cost.toFixed(2));
                  setMessage("");
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        </form>
      )}
      {message && (
        <p className="freight-message" role="status">
          {message}
        </p>
      )}
    </Card>
  );
}
