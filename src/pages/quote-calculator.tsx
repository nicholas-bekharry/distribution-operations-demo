import { Calculator, Search } from "lucide-react";
import { useState } from "react";
import { Button, Card, PageHeader, Spinner } from "../components/ui";
import { useProducts } from "../hooks/use-data";
import { addMoney, money, multiplyMoney, roundMoney } from "../utils/format";

const numericValue = (value: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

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
