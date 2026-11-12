import { useState } from "react";
import { ArrowRightLeft, ChevronDown } from "lucide-react";
import { money } from "../utils/format";
import "./price-per-meter-converter.css";

export function PricePerMeterConverter({
  itemName,
  kind = "price",
  onApply,
}: {
  itemName: string;
  kind?: "price" | "cost";
  onApply: (price: number) => void;
}) {
  const [price, setPrice] = useState("");
  const [feet, setFeet] = useState("1");
  const amount = Number(price);
  const lengthInFeet = Number(feet);
  const isCost = kind === "cost";
  // One foot is exactly 0.3048 meters. Round to the destination field's cents.
  const pricePerMeter =
    Math.round((amount / (lengthInFeet * 0.3048)) * 100) / 100;
  const valid =
    price.trim() !== "" &&
    Number.isFinite(amount) &&
    amount >= 0 &&
    Number.isFinite(lengthInFeet) &&
    lengthInFeet > 0 &&
    Number.isFinite(pricePerMeter);

  return (
    <details className="price-meter-converter">
      <summary>
        <ArrowRightLeft aria-hidden="true" />
        <span>Feet to meters{isCost ? " · cost" : ""}</span>
        <ChevronDown className="price-meter-chevron" aria-hidden="true" />
      </summary>
      <div className="price-meter-converter-body">
        <div className="price-meter-fields">
          <label>
            {isCost ? "Total cost" : "Total price"}
            <span className="price-meter-control">
              <span aria-hidden="true">$</span>
              <input
                aria-label={`${isCost ? "Cost" : "Price"} for length of ${itemName}`}
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                placeholder="0.00"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
              />
            </span>
          </label>
          <label>
            Length in feet
            <span className="price-meter-control">
              <input
                aria-label={`Number of feet for ${itemName}${isCost ? " cost" : ""}`}
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={feet}
                onChange={(event) => setFeet(event.target.value)}
              />
              <span aria-hidden="true">ft</span>
            </span>
          </label>
        </div>
        <output className="price-meter-result" aria-live="polite">
          <span>{isCost ? "Cost per meter" : "Price per meter"}</span>
          <strong>
            {valid ? money(pricePerMeter) : "—"}
            <span> / m</span>
          </strong>
        </output>
        <button
          type="button"
          disabled={!valid}
          onClick={() => {
            if (valid) onApply(pricePerMeter);
          }}
        >
          {isCost ? "Use as unit cost" : "Use as sale price"}
        </button>
        <small>
          Enter a {isCost ? "cost" : "price"} for any length in feet. Apply the
          result, then use meters for quantity.
        </small>
      </div>
    </details>
  );
}
