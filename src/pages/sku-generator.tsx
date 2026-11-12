import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Copy, Tags } from "lucide-react";
import { Badge, Button, Card, PageHeader } from "../components/ui";
import { useProducts } from "../hooks/use-data";
import "./sku-generator.css";

const compact = (value: string) =>
  value.toUpperCase().replace(/[^A-Z0-9]/g, "");
const code = (value: string) => value.trim().toUpperCase();
const validCode = (value: string) => /^[A-Z0-9]+$/.test(code(value));
const commonPrefixLength = (left: string, right: string) => {
  let length = 0;
  while (length < left.length && left[length] === right[length]) length++;
  return length;
};

export function SkuGeneratorPage() {
  const {
    data: products = [],
    isPending,
    isError,
    isFetching,
    refetch,
  } = useProducts();
  const [family, setFamily] = useState("FA");
  const [gauge, setGauge] = useState("");
  const [conductors, setConductors] = useState("");
  const [shielding, setShielding] = useState("Shielded");
  const [shieldedCode, setShieldedCode] = useState("S");
  const [unshieldedCode, setUnshieldedCode] = useState("U");
  const [color, setColor] = useState("");
  const [rating, setRating] = useState("FT6");
  const [colorCode, setColorCode] = useState("");
  const [separator, setSeparator] = useState("");
  const [skuOverride, setSkuOverride] = useState<string | null>(null);
  const [nameOverride, setNameOverride] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [copyStatus, setCopyStatus] = useState("");

  const shieldingCode =
    shielding === "Shielded" ? shieldedCode : unshieldedCode;
  const validGauge =
    /^\d{1,2}$/.test(gauge) && Number(gauge) >= 1 && Number(gauge) <= 40;
  const validConductors =
    /^\d{1,3}$/.test(conductors) && Number(conductors) >= 1;
  const ready =
    validGauge &&
    validConductors &&
    validCode(shieldingCode) &&
    validCode(colorCode) &&
    Boolean(color.trim());
  const parts = [
    family,
    gauge,
    `${conductors}C`,
    code(shieldingCode),
    code(colorCode),
  ];
  const generatedSku = ready ? parts.join(separator) : "";
  const generatedName = ready
    ? `${Number(gauge)} GA ${Number(conductors)} CONDUCTORS ${shielding} ${rating.trim()} ${color.trim()}`
        .toUpperCase()
        .replace(/\s+/g, " ")
    : "";
  const suggestedSku = skuOverride ?? generatedSku;
  const suggestedName = nameOverride ?? generatedName;
  const normalizedSku = compact(suggestedSku);
  const duplicates = normalizedSku
    ? products.filter((product) => compact(product.sku) === normalizedSku)
    : [];
  const query = search.trim().toLowerCase();
  const related = products
    .filter((product) => compact(product.sku).startsWith(family))
    .filter(
      (product) =>
        !query ||
        [product.name, product.sku, product.description].some((value) =>
          value.toLowerCase().includes(query),
        ),
    )
    .sort((a, b) => {
      const target = compact(
        generatedSku ||
          `${family}${gauge}${conductors}${conductors ? "C" : ""}`,
      );
      return (
        commonPrefixLength(compact(b.sku), target) -
          commonPrefixLength(compact(a.sku), target) ||
        a.sku.localeCompare(b.sku)
      );
    });

  const resetSuggestions = () => {
    setSkuOverride(null);
    setNameOverride(null);
    setCopyStatus("");
  };
  const copy = async (value: string, label: string) => {
    setCopyStatus("");
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus(`${label} copied.`);
    } catch {
      setCopyStatus(
        "Could not copy. Select the suggestion and copy it manually.",
      );
    }
  };

  return (
    <div className="sku-page">
      <PageHeader
        eyebrow="Product tools"
        title="SKU Suggestions"
        description="Build a cable SKU and description, then compare them with your existing catalog."
      />
      <div className="sku-layout">
        <Card className="sku-panel">
          <h2>Cable details</h2>
          <p className="muted">
            Prefix → gauge → conductors + C → shielding → color
          </p>
          <div className="form-grid" onChange={resetSuggestions}>
            <label>
              Cable type
              <select
                value={family}
                onChange={(event) => setFamily(event.target.value)}
              >
                <option value="FA">Fire alarm cable · FA</option>
                <option value="C00">Other cable · C00</option>
              </select>
            </label>
            <label>
              Gauge (AWG)
              <input
                inputMode="numeric"
                placeholder="e.g. 18"
                value={gauge}
                onChange={(event) => setGauge(event.target.value)}
                aria-invalid={Boolean(gauge) && !validGauge}
              />
              <small>
                Enter a gauge from 1 to 40. Leading zeros are preserved.
              </small>
            </label>
            <label>
              Number of conductors
              <input
                inputMode="numeric"
                placeholder="e.g. 2"
                value={conductors}
                onChange={(event) => setConductors(event.target.value)}
                aria-invalid={Boolean(conductors) && !validConductors}
              />
              <small>Enter 1–999. Leading zeros are preserved.</small>
            </label>
            <label>
              Shielding
              <select
                value={shielding}
                onChange={(event) => setShielding(event.target.value)}
              >
                <option>Shielded</option>
                <option>Unshielded</option>
              </select>
            </label>
            <label>
              Cable rating
              <input
                placeholder="e.g. FT6"
                value={rating}
                onChange={(event) => setRating(event.target.value)}
              />
              <small>
                Included in the description only. Confirm the product’s rating
                before use.
              </small>
            </label>
            <label>
              Color
              <input
                placeholder="e.g. Red"
                value={color}
                onChange={(event) => setColor(event.target.value)}
              />
            </label>
            <label>
              Color code
              <input
                placeholder="Enter your catalog code"
                value={colorCode}
                onChange={(event) => setColorCode(event.target.value)}
                aria-invalid={Boolean(colorCode) && !validCode(colorCode)}
              />
              <small>Use your existing color abbreviation or number.</small>
            </label>
          </div>
          <details className="sku-format">
            <summary>SKU formatting</summary>
            <p className="muted">
              S and U are starting defaults. Check the records below and adjust
              these codes to match your convention. Codes use letters and
              numbers.
            </p>
            <div className="form-grid" onChange={resetSuggestions}>
              <label>
                Shielded code
                <input
                  value={shieldedCode}
                  onChange={(event) => setShieldedCode(event.target.value)}
                  aria-invalid={!validCode(shieldedCode)}
                />
              </label>
              <label>
                Unshielded code
                <input
                  value={unshieldedCode}
                  onChange={(event) => setUnshieldedCode(event.target.value)}
                  aria-invalid={!validCode(unshieldedCode)}
                />
              </label>
              <label>
                Separator
                <select
                  value={separator}
                  onChange={(event) => setSeparator(event.target.value)}
                >
                  <option value="">None</option>
                  <option value="-">Hyphen (-)</option>
                  <option value="/">Slash (/)</option>
                  <option value=" ">Space</option>
                </select>
              </label>
            </div>
          </details>
        </Card>
        <Card className="sku-panel sku-preview">
          <div className="sku-preview-heading">
            <Tags aria-hidden="true" />
            <h2>Your suggestion</h2>
          </div>
          {!ready ? (
            <p className="muted">
              Enter the cable details and valid shielding and color codes to
              generate a suggestion.
            </p>
          ) : (
            <>
              <label className="sku-output">
                Suggested SKU
                <input
                  value={suggestedSku}
                  onChange={(event) => {
                    setSkuOverride(event.target.value);
                    setCopyStatus("");
                  }}
                />
              </label>
              <label className="sku-output">
                Suggested description
                <textarea
                  rows={3}
                  value={suggestedName}
                  onChange={(event) => {
                    setNameOverride(event.target.value);
                    setCopyStatus("");
                  }}
                />
              </label>
              <div className="sku-actions">
                <Button
                  type="button"
                  disabled={!suggestedSku.trim()}
                  onClick={() => void copy(suggestedSku, "SKU")}
                >
                  <Copy />
                  Copy SKU
                </Button>
                <Button
                  type="button"
                  disabled={!suggestedName.trim()}
                  onClick={() => void copy(suggestedName, "Description")}
                >
                  Copy description
                </Button>
                <Button
                  type="button"
                  className="secondary"
                  onClick={resetSuggestions}
                >
                  Reset suggestion
                </Button>
              </div>
              {isPending || isError ? (
                <p className="muted">
                  {isError
                    ? "Catalog unavailable. Duplicate check could not be completed."
                    : "Checking the active catalog…"}
                </p>
              ) : (
                <div className="sku-match" aria-live="polite">
                  <Badge tone={duplicates.length ? "warning" : "success"}>
                    {duplicates.length
                      ? "Existing SKU found"
                      : "No active SKU match"}
                  </Badge>
                  <p className="muted">
                    Checks ignore case, spaces, and punctuation. Inactive
                    products are not included; this does not reserve a SKU.
                  </p>
                  {duplicates.map((product) => (
                    <p key={product.id}>
                      <Link to="/products" search={{ productId: product.id }}>
                        {product.sku} · {product.name}
                      </Link>
                    </p>
                  ))}
                </div>
              )}
            </>
          )}
          <p role="status" className="sku-copy-status">
            {copyStatus}
          </p>
          <p className="sku-note">
            Suggestions only. Review the codes before use. Product records
            continue to be managed in QuickBooks.
          </p>
        </Card>
      </div>
      <Card className="sku-panel">
        <div className="sku-catalog-heading">
          <div>
            <h2>Existing {family} records</h2>
            <p className="muted">
              Active products with this prefix, ordered by the closest SKU
              beginning. Use these to check your naming convention.
            </p>
          </div>
          <label className="sku-search">
            Search this cable family
            <input
              type="search"
              placeholder="SKU, name, or description"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
        {isPending ? (
          <p role="status">Loading catalog…</p>
        ) : isError ? (
          <div role="alert">
            <p>Could not load the catalog.</p>
            <Button disabled={isFetching} onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : related.length ? (
          <>
            <div className="sku-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product name</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {related.slice(0, 20).map((product) => (
                    <tr key={product.id}>
                      <td>
                        <Link to="/products" search={{ productId: product.id }}>
                          {product.sku}
                        </Link>
                      </td>
                      <td>{product.name}</td>
                      <td className="muted">{product.description || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted">
              Showing {Math.min(related.length, 20)} of {related.length}{" "}
              matching records.
            </p>
          </>
        ) : (
          <p className="muted">
            {query
              ? "No records match your search in this cable family."
              : `No active products with the ${family} prefix were found.`}
          </p>
        )}
      </Card>
    </div>
  );
}
