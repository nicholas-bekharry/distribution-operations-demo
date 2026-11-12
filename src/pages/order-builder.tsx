import { Fragment, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Check,
  Copy,
  Download,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Margin,
  PageHeader,
  Spinner,
} from "../components/ui";
import { useOrders, useProducts } from "../hooks/use-data";
import type { Product } from "../types";
import { money, torontoDate } from "../utils/format";
import { useAuth } from "../auth";
import { PricePerMeterConverter } from "../components/PricePerMeterConverter";

type OrderLine = {
  productId: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  customProduct?: {
    name: string;
    sku: string;
    description: string;
  };
};
type CustomItemDraft = {
  id: string;
  name: string;
  sku: string;
  description: string;
  cost: string;
  price: string;
  quantity: string;
};

const ORDER_BUILDER_DRAFT_KEY = "order-builder-draft";

const readOrderBuilderDraft = (key: string): OrderLine[] => {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(key) || "null");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (line): line is OrderLine =>
        line &&
        typeof line.productId === "string" &&
        typeof line.quantity === "number" &&
        Number.isFinite(line.quantity) &&
        typeof line.unitPrice === "number" &&
        Number.isFinite(line.unitPrice) &&
        typeof line.unitCost === "number" &&
        Number.isFinite(line.unitCost) &&
        (!line.customProduct ||
          (typeof line.customProduct.name === "string" &&
            typeof line.customProduct.sku === "string" &&
            typeof line.customProduct.description === "string")),
    );
  } catch {
    return [];
  }
};

const parseAmount = (value: string) => {
  const amount = Number(value.replace(/,/g, "").trim());
  return Number.isFinite(amount) && amount >= 0 ? amount : 0;
};

const parsePastedItems = (value: string): CustomItemDraft[] => {
  const units = new Set([
    "length",
    "each",
    "ea",
    "ft",
    "feet",
    "m",
    "meter",
    "meters",
    "roll",
    "box",
    "piece",
    "pcs",
  ]);
  const cleanCell = (cell: string) =>
    cell
      .replace(/<br\s*\/?\s*>/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&nbsp;|&#x20;|&#32;/gi, " ")
      .trim();
  const quantityPattern = /^\d[\d,]*(\.\d+)?$/;
  const createItem = (textCells: string[], quantity: number) => {
    const unitIndex = textCells.findIndex((cell) =>
      units.has(cell.toLowerCase()),
    );
    const unit = unitIndex >= 0 ? textCells[unitIndex] : "";
    const itemCells = textCells.filter((_, index) => index !== unitIndex);
    if (!itemCells.length || !Number.isFinite(quantity)) return null;
    return {
      ...blankCustomItem(),
      name: itemCells[0],
      sku: itemCells[1] || "",
      description: [itemCells.slice(2).join(" "), unit ? `Unit: ${unit}` : ""]
        .filter(Boolean)
        .join(" · "),
      quantity: String(quantity),
    };
  };
  const parsedRows = value
    .split(/\r?\n/)
    .map((row) => {
      const cells = (row.includes("|") ? row.split("|") : row.split("\t"))
        .map(cleanCell)
        .filter(Boolean);
      if (!cells.length || cells.every((cell) => /^:?-{3,}:?$/.test(cell)))
        return null;
      if (/^(item|item name|product|product name|description)$/i.test(cells[0]))
        return null;

      const quantityIndex = cells.findIndex((cell) =>
        quantityPattern.test(cell),
      );
      if (quantityIndex < 0) return null;
      const quantity = Number(cells[quantityIndex].replace(/,/g, ""));
      const textCells = cells.filter(
        (cell, index) => index !== quantityIndex && !quantityPattern.test(cell),
      );
      return createItem(textCells, quantity);
    })
    .filter((item): item is CustomItemDraft => item !== null);
  if (parsedRows.length) return parsedRows;

  // Some clipboard sources flatten selected table cells into one value per line.
  const flattenedCells = value.split(/\r?\n/).map(cleanCell).filter(Boolean);
  const imported: CustomItemDraft[] = [];
  let pendingText: string[] = [];
  for (const cell of flattenedCells) {
    if (
      /^:?-{3,}:?$/.test(cell) ||
      /^(item|item name|product|product name|description)$/i.test(cell)
    )
      continue;
    if (quantityPattern.test(cell)) {
      const item = createItem(pendingText, Number(cell.replace(/,/g, "")));
      if (item) imported.push(item);
      pendingText = [];
    } else if (
      units.has(cell.toLowerCase()) &&
      imported.length &&
      !pendingText.length
    ) {
      const last = imported[imported.length - 1];
      last.description = [last.description, `Unit: ${cell}`]
        .filter(Boolean)
        .join(" · ");
    } else {
      pendingText.push(cell);
    }
  }
  return imported;
};

const newCustomItemId = () =>
  `custom-${
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  }`;

const blankCustomItem = (): CustomItemDraft => ({
  id: newCustomItemId(),
  name: "",
  sku: "",
  description: "",
  cost: "",
  price: "",
  quantity: "1",
});

const suggestedPrice = (product: Product, recentPrice?: number) =>
  recentPrice && recentPrice > 0
    ? recentPrice
    : Math.round(product.fifoCost * 1.35 * 100) / 100;

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character] || character,
  );

const downloadQuote = (
  lines: OrderLine[],
  products: Map<string, Product>,
  total: number,
) => {
  const rows = lines
    .map((line) => {
      const product = products.get(line.productId);
      if (!product) return "";
      return `<tr><td style="padding:12px 8px 12px 0;border-bottom:1px solid #e4e7ec;font-size:15px;color:#172036;vertical-align:top;">${escapeHtml(product.name)}</td><td style="padding:12px 8px;border-bottom:1px solid #e4e7ec;font-size:14px;line-height:19px;color:#697386;vertical-align:top;">${escapeHtml(product.description || "—")}</td><td align="center" style="padding:12px 8px;border-bottom:1px solid #e4e7ec;font-size:15px;color:#172036;vertical-align:top;">${line.quantity}</td><td align="right" style="padding:12px 0 12px 8px;border-bottom:1px solid #e4e7ec;font-size:15px;color:#172036;white-space:nowrap;vertical-align:top;">${money(line.unitPrice * line.quantity)}</td></tr>`;
    })
    .join("");
  const quoteDate = torontoDate();
  const documentMarkup = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Quote - ${quoteDate}</title></head>
<body style="margin:0;padding:24px 12px;background:#f6f7f9;font-family:Arial,Helvetica,sans-serif;color:#172036;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:680px;background:#ffffff;border:1px solid #e4e7ec;border-radius:8px;">
<tr><td style="padding:28px 28px 20px;border-bottom:2px solid #5046e5;"><h1 style="margin:0 0 8px;font-size:28px;line-height:34px;color:#172036;">Quote</h1><p style="margin:0;font-size:14px;line-height:20px;color:#697386;">Prepared ${quoteDate}</p></td></tr>
<tr><td style="padding:20px 28px 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><thead><tr><th align="left" style="padding:0 8px 8px 0;font-size:12px;line-height:16px;text-transform:uppercase;letter-spacing:.06em;color:#697386;">Item</th><th align="left" style="padding:0 8px 8px;font-size:12px;line-height:16px;text-transform:uppercase;letter-spacing:.06em;color:#697386;">Description</th><th align="center" style="padding:0 8px 8px;font-size:12px;line-height:16px;text-transform:uppercase;letter-spacing:.06em;color:#697386;">Qty</th><th align="right" style="padding:0 0 8px 8px;font-size:12px;line-height:16px;text-transform:uppercase;letter-spacing:.06em;color:#697386;">Line total</th></tr></thead><tbody>${rows}</tbody></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px;"><tr><td style="font-size:20px;line-height:26px;font-weight:bold;color:#172036;">Total</td><td align="right" style="font-size:20px;line-height:26px;font-weight:bold;color:#5046e5;white-space:nowrap;">${money(total)}</td></tr></table></td></tr>
</table></td></tr></table></body></html>`;
  const url = URL.createObjectURL(
    new Blob([documentMarkup], { type: "text/html;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `quote-${quoteDate}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const downloadInternalOrder = (
  lines: OrderLine[],
  products: Map<string, Product>,
  totals: { revenue: number; cost: number; freight: number | null },
) => {
  const rows = lines
    .map((line) => {
      const product = products.get(line.productId);
      if (!product) return "";
      const lineTotal = line.unitPrice * line.quantity;
      const lineCost = line.unitCost * line.quantity;
      const lineMargin = lineTotal
        ? ((lineTotal - lineCost) / lineTotal) * 100
        : 0;
      const lineProfit = lineTotal - lineCost;
      const cellStyle =
        "padding:12px 8px;border-bottom:1px solid #e4e7ec;font-size:13px;line-height:18px;vertical-align:top;color:#172036;";
      return `<tr><td style="${cellStyle}padding-left:0;">${escapeHtml(product.name)}<br><span style="font-size:12px;line-height:17px;color:#697386;">${escapeHtml(product.description || "No description")} · SKU ${escapeHtml(product.sku || "—")}</span></td><td align="right" style="${cellStyle}">${line.quantity}</td><td align="right" style="${cellStyle}">${line.customProduct ? "—" : product.stock.toLocaleString()}</td><td align="right" style="${cellStyle}white-space:nowrap;">${money(line.unitCost)}</td><td align="right" style="${cellStyle}white-space:nowrap;">${money(line.unitPrice)}</td><td align="right" style="${cellStyle}white-space:nowrap;">${money(lineCost)}</td><td align="right" style="${cellStyle}white-space:nowrap;">${money(lineTotal)}</td><td align="right" style="${cellStyle}white-space:nowrap;">${money(lineProfit)}</td><td align="right" style="${cellStyle}white-space:nowrap;">${lineMargin.toFixed(1)}%</td></tr>`;
    })
    .join("");
  const orderDate = torontoDate();
  const profit = totals.revenue - totals.cost;
  const margin = totals.revenue ? (profit / totals.revenue) * 100 : 0;
  const documentMarkup = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Internal Order - ${orderDate}</title></head>
<body style="margin:0;padding:24px 12px;background:#f6f7f9;font-family:Arial,Helvetica,sans-serif;color:#172036;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:1100px;background:#ffffff;border:1px solid #e4e7ec;border-radius:8px;"><tr><td style="padding:28px 28px 20px;border-bottom:2px solid #087c5b;"><div style="margin:0 0 8px;color:#087c5b;font-size:12px;line-height:16px;font-weight:bold;letter-spacing:.08em;text-transform:uppercase;">Internal use only · Staff review</div><h1 style="margin:0 0 8px;font-size:28px;line-height:34px;color:#172036;">Order detail</h1><p style="margin:0;font-size:14px;line-height:20px;color:#697386;">Prepared ${orderDate} · Review stock, costs, and expected profit before confirming the sale.</p></td></tr><tr><td style="padding:20px 28px 28px;overflow-x:auto;"><table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;min-width:940px;"><thead><tr><th align="left" style="padding:0 8px 8px 0;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Product</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Order qty</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Stock on hand</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Unit cost</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Sale price / unit</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Total cost</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Selling total</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Line profit</th><th align="right" style="padding:0 0 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Margin</th></tr></thead><tbody>${rows}</tbody></table><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0 auto;width:280px;"><tr><td style="padding:5px 0;font-size:14px;line-height:20px;color:#b42318;">Estimated freight</td><td align="right" style="padding:5px 0;font-size:14px;line-height:20px;color:#b42318;">${totals.freight === null ? "Not entered" : money(totals.freight)}</td></tr><tr><td style="padding:5px 0;font-size:14px;line-height:20px;color:#b42318;">Total cost</td><td align="right" style="padding:5px 0;font-size:14px;line-height:20px;color:#b42318;">${money(totals.cost)}</td></tr><tr><td style="padding:5px 0;font-size:14px;line-height:20px;color:${profit > 0 ? "#087c5b" : "#b42318"};">Gross profit</td><td align="right" style="padding:5px 0;font-size:14px;line-height:20px;color:${profit > 0 ? "#087c5b" : "#b42318"};">${money(profit)}</td></tr><tr><td style="padding:5px 0;font-size:14px;line-height:20px;color:#172036;">Overall margin</td><td align="right" style="padding:5px 0;font-size:14px;line-height:20px;color:#172036;">${margin.toFixed(1)}%</td></tr><tr><td style="border-top:2px solid #087c5b;padding:12px 0 0;font-size:18px;line-height:24px;font-weight:bold;color:#2563eb;">Selling total</td><td align="right" style="border-top:2px solid #087c5b;padding:12px 0 0;font-size:18px;line-height:24px;font-weight:bold;color:#2563eb;">${money(totals.revenue)}</td></tr></table></td></tr></table></td></tr></table></body></html>`;
  const url = URL.createObjectURL(
    new Blob([documentMarkup], { type: "text/html;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `internal-order-${orderDate}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const downloadInventoryReport = (
  lines: OrderLine[],
  products: Map<string, Product>,
) => {
  const rows = lines
    .map((line) => {
      const product = products.get(line.productId);
      if (!product) return "";
      const cellStyle =
        "padding:12px 8px;border-bottom:1px solid #e4e7ec;font-size:13px;line-height:18px;vertical-align:top;color:#172036;";
      return `<tr><td style="${cellStyle}padding-left:0;">${escapeHtml(product.name)}${product.description ? `<br><span style="font-size:12px;line-height:17px;color:#697386;">${escapeHtml(product.description)}</span>` : ""}</td><td style="${cellStyle}">${escapeHtml(product.sku || "—")}</td><td align="right" style="${cellStyle}">${line.quantity}</td><td align="right" style="${cellStyle}padding-right:0;">${line.customProduct ? "Not tracked" : product.stock.toLocaleString()}</td></tr>`;
    })
    .filter(Boolean)
    .join("");
  const reportDate = torontoDate();
  const documentMarkup = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Inventory Report - ${reportDate}</title></head>
<body style="margin:0;padding:24px 12px;background:#f6f7f9;font-family:Arial,Helvetica,sans-serif;color:#172036;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:900px;background:#ffffff;border:1px solid #e4e7ec;border-radius:8px;"><tr><td style="padding:28px 28px 20px;border-bottom:2px solid #087c5b;"><div style="margin:0 0 8px;color:#087c5b;font-size:12px;line-height:16px;font-weight:bold;letter-spacing:.08em;text-transform:uppercase;">Inventory</div><h1 style="margin:0 0 8px;font-size:28px;line-height:34px;color:#172036;">Inventory report</h1><p style="margin:0;font-size:14px;line-height:20px;color:#697386;">Prepared ${reportDate}</p></td></tr><tr><td style="padding:20px 28px 28px;overflow-x:auto;"><table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;min-width:620px;"><thead><tr><th align="left" style="padding:0 8px 8px 0;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Product</th><th align="left" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">SKU</th><th align="right" style="padding:0 8px 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Order qty</th><th align="right" style="padding:0 0 8px;background:#f8fafc;font-size:11px;line-height:15px;text-transform:uppercase;letter-spacing:.05em;color:#697386;">Current inventory</th></tr></thead><tbody>${rows}</tbody></table></td></tr></table></td></tr></table></body></html>`;
  const url = URL.createObjectURL(
    new Blob([documentMarkup], { type: "text/html;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `inventory-report-${reportDate}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const copyForSalesOrder = async (
  lines: OrderLine[],
  products: Map<string, Product>,
) => {
  const rows = lines
    .map((line) => {
      const product = products.get(line.productId);
      if (!product) return "";
      return [
        product.name,
        product.sku,
        product.description || "",
        line.quantity,
        line.unitPrice.toFixed(2),
        (line.unitPrice * line.quantity).toFixed(2),
        "",
      ].join("\t");
    })
    .filter(Boolean)
    .join("\n");

  try {
    await navigator.clipboard.writeText(rows);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = rows;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }
};

const copyForEstimate = async (
  lines: OrderLine[],
  products: Map<string, Product>,
) => {
  const rows = lines
    .map((line) => {
      const product = products.get(line.productId);
      if (!product) return "";
      return [
        "", // Service Date is intentionally left blank for the estimate.
        product.name,
        product.sku,
        product.description || "",
        line.quantity,
        line.unitPrice.toFixed(2),
        (line.unitPrice * line.quantity).toFixed(2),
        "", // Sales tax is entered in the estimate.
      ].join("\t");
    })
    .filter(Boolean)
    .join("\n");

  try {
    await navigator.clipboard.writeText(rows);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = rows;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }
};

export function OrderBuilderPage() {
  const { user } = useAuth();
  const { data: products, isLoading: productsLoading } = useProducts();
  const { data: orders = [] } = useOrders();
  const [search, setSearch] = useState("");
  const draftKey = `${ORDER_BUILDER_DRAFT_KEY}:${user?.id || "anonymous"}`;
  const [lines, setLines] = useState<OrderLine[]>(() =>
    readOrderBuilderDraft(draftKey),
  );
  const [freightInput, setFreightInput] = useState(
    () => sessionStorage.getItem(`${draftKey}:freight`) ?? "",
  );
  const [salesOrderCopied, setSalesOrderCopied] = useState(false);
  const [estimateCopied, setEstimateCopied] = useState(false);
  const [customItemOpen, setCustomItemOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customSku, setCustomSku] = useState("");
  const [customDescription, setCustomDescription] = useState("");
  const [customCost, setCustomCost] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [customEditDraft, setCustomEditDraft] = useState({
    name: "",
    sku: "",
    description: "",
  });
  const [batchItemOpen, setBatchItemOpen] = useState(false);
  const [pastedItems, setPastedItems] = useState("");
  const [pasteMessage, setPasteMessage] = useState("");
  const [batchItems, setBatchItems] = useState<CustomItemDraft[]>([
    blankCustomItem(),
    blankCustomItem(),
    blankCustomItem(),
  ]);

  useEffect(() => {
    if (lines.length) {
      sessionStorage.setItem(draftKey, JSON.stringify(lines));
    } else {
      sessionStorage.removeItem(draftKey);
    }
  }, [draftKey, lines]);

  useEffect(() => {
    if (freightInput === "") sessionStorage.removeItem(`${draftKey}:freight`);
    else sessionStorage.setItem(`${draftKey}:freight`, freightInput);
  }, [draftKey, freightInput]);

  const recentPrices = useMemo(() => {
    const prices = new Map<string, number>();
    for (const order of orders) {
      for (const item of order.items) {
        if (!prices.has(item.productId) && item.unitPrice > 0)
          prices.set(item.productId, item.unitPrice);
      }
    }
    return prices;
  }, [orders]);
  const selectedProducts = useMemo(() => {
    const result = new Map(
      (products || []).map((product) => [product.id, product]),
    );
    for (const line of lines) {
      if (line.customProduct) {
        result.set(line.productId, {
          id: line.productId,
          ...line.customProduct,
          category: "Custom",
          stock: 0,
          reorderPoint: 0,
          fifoCost: line.unitCost,
        });
      }
    }
    return result;
  }, [products, lines]);
  const availableProducts = (products || []).filter(
    (product) =>
      !lines.some((line) => line.productId === product.id) &&
      `${product.name} ${product.sku} ${product.category} ${product.description || ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const productTotals = lines.reduce(
    (result, line) => {
      const product = selectedProducts.get(line.productId);
      if (!product) return result;
      result.revenue += line.unitPrice * line.quantity;
      result.cost += line.unitCost * line.quantity;
      return result;
    },
    { revenue: 0, cost: 0 },
  );
  const freight = freightInput === "" ? null : parseAmount(freightInput);
  const totals = {
    ...productTotals,
    cost: productTotals.cost + (freight ?? 0),
    freight,
  };
  const profit = totals.revenue - totals.cost;
  const margin = totals.revenue ? (profit / totals.revenue) * 100 : 0;

  const addProduct = (product: Product) => {
    setLines((current) => [
      ...current,
      {
        productId: product.id,
        quantity: 1,
        unitPrice: suggestedPrice(product, recentPrices.get(product.id)),
        unitCost: product.fifoCost,
      },
    ]);
    setSearch("");
  };
  const addCustomItem = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = customName.trim();
    if (!name) return;
    const productId = newCustomItemId();
    setLines((current) => [
      ...current,
      {
        productId,
        quantity: 1,
        unitPrice: parseAmount(customPrice),
        unitCost: parseAmount(customCost),
        customProduct: {
          name,
          sku: customSku.trim(),
          description: customDescription.trim(),
        },
      },
    ]);
    setCustomName("");
    setCustomSku("");
    setCustomDescription("");
    setCustomCost("");
    setCustomPrice("");
    setCustomItemOpen(false);
  };
  const addBatchCustomItems = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const entries = batchItems.filter((item) => item.name.trim());
    if (!entries.length) return;
    setLines((current) => [
      ...current,
      ...entries.map((item) => ({
        productId: item.id,
        quantity: Math.max(0.001, parseAmount(item.quantity)),
        unitPrice: parseAmount(item.price),
        unitCost: parseAmount(item.cost),
        customProduct: {
          name: item.name.trim(),
          sku: item.sku.trim(),
          description: item.description.trim(),
        },
      })),
    ]);
    setBatchItems([blankCustomItem(), blankCustomItem(), blankCustomItem()]);
    setPastedItems("");
    setPasteMessage("");
    setBatchItemOpen(false);
  };
  const importPastedItems = () => {
    const imported = parsePastedItems(pastedItems);
    if (!imported.length) {
      setPasteMessage(
        "No item rows found. Paste rows that include an item name and quantity.",
      );
      return;
    }
    setBatchItems(imported);
    setPasteMessage(
      `${imported.length} ${imported.length === 1 ? "item" : "items"} imported. Add unit costs and sale prices before adding them to the order.`,
    );
  };
  const updateLine = (productId: string, patch: Partial<OrderLine>) =>
    setLines((current) =>
      current.map((line) =>
        line.productId === productId ? { ...line, ...patch } : line,
      ),
    );
  const removeLine = (productId: string) =>
    setLines((current) =>
      current.filter((line) => line.productId !== productId),
    );
  const saveCustomEdit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingCustomId || !customEditDraft.name.trim()) return;
    setLines((current) =>
      current.map((line) =>
        line.productId === editingCustomId && line.customProduct
          ? {
              ...line,
              customProduct: {
                name: customEditDraft.name.trim(),
                sku: customEditDraft.sku.trim(),
                description: customEditDraft.description.trim(),
              },
            }
          : line,
      ),
    );
    setEditingCustomId(null);
  };

  if (productsLoading) return <Spinner />;

  return (
    <div className="page order-builder-page">
      <PageHeader
        eyebrow="Sales tools"
        title="Order Builder"
        description="Select the products you’re selling, set your price, and check the margin before you quote."
        action={
          <div className="builder-header-actions">
            {lines.length > 0 && (
              <div className="builder-action-panel">
                <div className="builder-action-group">
                  <div>
                    <span className="builder-action-label">Downloads</span>
                    <small className="builder-action-help">
                      Internal order includes cost, stock, and profit details
                      for staff.
                    </small>
                  </div>
                  <div className="builder-action-buttons">
                    <Button
                      className="internal-download"
                      onClick={() =>
                        downloadInternalOrder(lines, selectedProducts, totals)
                      }
                    >
                      <Download /> Internal order detail
                    </Button>
                    <Button
                      className="inventory-report-download"
                      onClick={() =>
                        downloadInventoryReport(lines, selectedProducts)
                      }
                    >
                      <Download /> Inventory report
                    </Button>
                    <Button
                      className="quote-download"
                      onClick={() =>
                        downloadQuote(lines, selectedProducts, totals.revenue)
                      }
                    >
                      <Download /> Quote
                    </Button>
                  </div>
                </div>
                <div className="builder-action-group">
                  <span className="builder-action-label">Copy to</span>
                  <div className="builder-action-buttons">
                    <Button
                      className="sales-order-copy"
                      onClick={async () => {
                        await copyForSalesOrder(lines, selectedProducts);
                        setSalesOrderCopied(true);
                        window.setTimeout(
                          () => setSalesOrderCopied(false),
                          2200,
                        );
                      }}
                    >
                      {salesOrderCopied ? <Check /> : <Copy />}
                      {salesOrderCopied ? "Copied" : "Sales Order"}
                    </Button>
                    <Button
                      className="estimate-copy"
                      onClick={async () => {
                        await copyForEstimate(lines, selectedProducts);
                        setEstimateCopied(true);
                        window.setTimeout(() => setEstimateCopied(false), 2200);
                      }}
                    >
                      {estimateCopied ? <Check /> : <Copy />}
                      {estimateCopied ? "Copied" : "Estimate"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
            {lines.length > 0 && (
              <Button
                className="builder-clear-button"
                onClick={() => {
                  setLines([]);
                  setFreightInput("");
                }}
              >
                <X /> Clear builder
              </Button>
            )}
          </div>
        }
      />
      <section className="metrics four builder-metrics">
        <div className="card metric">
          <div className="metric-label">Selling total</div>
          <div className="metric-value">{money(totals.revenue)}</div>
          <div className="metric-footer">
            {lines.length} {lines.length === 1 ? "product" : "products"}
          </div>
        </div>
        <div className="card metric">
          <div className="metric-label">Total cost</div>
          <div className="metric-value">{money(totals.cost)}</div>
          <div className="metric-footer">
            Includes estimated freight when entered
          </div>
        </div>
        <div className="card metric">
          <div className="metric-label">Gross profit</div>
          <div className="metric-value profit">{money(profit)}</div>
          <div className="metric-footer">
            Selling total less product and freight costs
          </div>
        </div>
        <div className="card metric">
          <div className="metric-label">Overall margin</div>
          <div className="metric-value">
            <Margin value={margin} />
          </div>
          <div className="metric-footer">Profit as a share of sales</div>
        </div>
      </section>

      <Card className="freight-card">
        <div className="freight-card-copy">
          <h2>Estimated outbound freight</h2>
          <p>
            Internal cost included in your estimated profit. It will not appear
            on the customer quote.
          </p>
        </div>
        <div className="form-grid freight-field">
          <label>
            Freight cost
            <div className="input-prefix">
              <span>$</span>
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                placeholder="Not entered"
                value={freightInput}
                onChange={(event) => setFreightInput(event.target.value)}
              />
              <i>CAD</i>
            </div>
            <small>Leave blank if the cost is unknown.</small>
          </label>
        </div>
      </Card>

      <div className="order-builder-grid">
        <Card className="builder-lines-card">
          <div className="builder-card-head">
            <div>
              <h2>Order items</h2>
              <p>Adjust quantity, cost, and sale price for each product.</p>
            </div>
            <Badge tone={lines.length ? "success" : "neutral"}>
              {lines.length} selected
            </Badge>
          </div>
          {lines.length === 0 ? (
            <div className="builder-empty">
              <ShoppingCart />
              <b>Your order is empty</b>
              <span>
                Search for a product on the right to start building an order.
              </span>
            </div>
          ) : (
            <div className="builder-table-wrap">
              <table className="builder-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Cost / unit</th>
                    <th>Sale price</th>
                    <th>Qty</th>
                    <th>Margin</th>
                    <th>Total</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line) => {
                    const product = selectedProducts.get(line.productId);
                    if (!product) return null;
                    const lineMargin = line.unitPrice
                      ? ((line.unitPrice - line.unitCost) / line.unitPrice) *
                        100
                      : 0;
                    return (
                      <Fragment key={line.productId}>
                        <tr>
                          <td>
                            <div className="builder-product">
                              <b>{product.name}</b>
                              <small>
                                {product.description || "No description"}
                              </small>
                              <small>
                                {line.customProduct
                                  ? product.sku ||
                                    "Custom item · no part number"
                                  : `${product.sku} · ${product.stock.toLocaleString()} in stock`}
                              </small>
                            </div>
                          </td>
                          <td>
                            <label className="money-input">
                              <span>$</span>
                              <input
                                aria-label={`Cost per unit for ${product.name}`}
                                type="number"
                                min="0"
                                step="0.01"
                                value={line.unitCost}
                                onChange={(event) =>
                                  updateLine(line.productId, {
                                    unitCost: parseAmount(event.target.value),
                                  })
                                }
                              />
                            </label>
                            <PricePerMeterConverter
                              itemName={product.name}
                              kind="cost"
                              onApply={(unitCost) =>
                                updateLine(line.productId, { unitCost })
                              }
                            />
                          </td>
                          <td>
                            <label className="money-input">
                              <span>$</span>
                              <input
                                aria-label={`Sale price for ${product.name}`}
                                type="number"
                                min="0"
                                step="0.01"
                                value={line.unitPrice}
                                onChange={(event) =>
                                  updateLine(line.productId, {
                                    unitPrice: parseAmount(event.target.value),
                                  })
                                }
                              />
                            </label>
                            <PricePerMeterConverter
                              itemName={product.name}
                              onApply={(unitPrice) =>
                                updateLine(line.productId, { unitPrice })
                              }
                            />
                          </td>
                          <td>
                            <input
                              className="quantity-input"
                              aria-label={`Quantity for ${product.name}`}
                              type="number"
                              min={line.customProduct ? 0.001 : 1}
                              max={
                                line.customProduct
                                  ? undefined
                                  : Math.max(product.stock, 1)
                              }
                              step={line.customProduct ? "any" : "1"}
                              value={line.quantity}
                              onChange={(event) =>
                                updateLine(line.productId, {
                                  quantity: line.customProduct
                                    ? Math.max(
                                        0.001,
                                        parseAmount(event.target.value),
                                      )
                                    : Math.max(
                                        1,
                                        Math.floor(
                                          parseAmount(event.target.value),
                                        ),
                                      ),
                                })
                              }
                            />
                          </td>
                          <td>
                            <Margin value={lineMargin} />
                          </td>
                          <td className="builder-total">
                            {money(line.unitPrice * line.quantity)}
                          </td>
                          <td>
                            <div className="builder-line-actions">
                              {line.customProduct && (
                                <button
                                  className="builder-edit"
                                  type="button"
                                  aria-label={`Edit ${product.name}`}
                                  onClick={() => {
                                    setEditingCustomId(line.productId);
                                    setCustomEditDraft({
                                      name: line.customProduct!.name,
                                      sku: line.customProduct!.sku,
                                      description:
                                        line.customProduct!.description,
                                    });
                                  }}
                                >
                                  <Pencil /> Edit
                                </button>
                              )}
                              <button
                                className="builder-remove"
                                type="button"
                                aria-label={`Remove ${product.name}`}
                                onClick={() => removeLine(line.productId)}
                              >
                                <Trash2 />
                              </button>
                            </div>
                          </td>
                        </tr>
                        {line.customProduct &&
                          editingCustomId === line.productId && (
                            <tr className="builder-edit-row">
                              <td colSpan={7}>
                                <form
                                  className="builder-edit-form"
                                  onSubmit={saveCustomEdit}
                                >
                                  <label>
                                    Item name
                                    <input
                                      required
                                      autoFocus
                                      value={customEditDraft.name}
                                      onChange={(event) =>
                                        setCustomEditDraft((draft) => ({
                                          ...draft,
                                          name: event.target.value,
                                        }))
                                      }
                                    />
                                  </label>
                                  <label>
                                    Part number
                                    <input
                                      value={customEditDraft.sku}
                                      onChange={(event) =>
                                        setCustomEditDraft((draft) => ({
                                          ...draft,
                                          sku: event.target.value,
                                        }))
                                      }
                                    />
                                  </label>
                                  <label>
                                    Description
                                    <input
                                      value={customEditDraft.description}
                                      onChange={(event) =>
                                        setCustomEditDraft((draft) => ({
                                          ...draft,
                                          description: event.target.value,
                                        }))
                                      }
                                    />
                                  </label>
                                  <div className="builder-custom-actions">
                                    <Button
                                      type="button"
                                      className="outline"
                                      onClick={() => setEditingCustomId(null)}
                                    >
                                      Cancel
                                    </Button>
                                    <Button type="submit">Save changes</Button>
                                  </div>
                                </form>
                              </td>
                            </tr>
                          )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="builder-products-card">
          <div className="builder-card-head">
            <div>
              <h2>Add items</h2>
              <p>Choose a catalogue product or enter a custom item.</p>
            </div>
          </div>
          <div className="builder-custom-entry-actions">
            <Button
              className="outline"
              type="button"
              onClick={() => {
                setBatchItemOpen(false);
                setCustomItemOpen((open) => !open);
              }}
            >
              <Plus /> Add one item
            </Button>
            <Button
              className="outline"
              type="button"
              onClick={() => {
                setCustomItemOpen(false);
                setBatchItemOpen((open) => !open);
              }}
            >
              <Plus /> Add multiple items
            </Button>
          </div>
          {customItemOpen && (
            <form className="builder-custom-form" onSubmit={addCustomItem}>
              <label>
                Item name <span aria-hidden="true">*</span>
                <input
                  autoFocus
                  required
                  value={customName}
                  onChange={(event) => setCustomName(event.target.value)}
                  placeholder="e.g. Custom fabrication"
                />
              </label>
              <label>
                Part number <small>Optional</small>
                <input
                  value={customSku}
                  onChange={(event) => setCustomSku(event.target.value)}
                  placeholder="No part number"
                />
              </label>
              <label>
                Description <small>Optional</small>
                <input
                  value={customDescription}
                  onChange={(event) => setCustomDescription(event.target.value)}
                  placeholder="Details for the quote"
                />
              </label>
              <div className="builder-custom-prices">
                <label>
                  Unit cost
                  <span className="builder-custom-money">
                    <span>$</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={customCost}
                      onChange={(event) => setCustomCost(event.target.value)}
                      placeholder="0.00"
                    />
                  </span>
                </label>
                <label>
                  Sale price
                  <span className="builder-custom-money">
                    <span>$</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={customPrice}
                      onChange={(event) => setCustomPrice(event.target.value)}
                      placeholder="0.00"
                    />
                  </span>
                </label>
              </div>
              <PricePerMeterConverter
                itemName={customName || "custom item"}
                kind="cost"
                onApply={(cost) => setCustomCost(cost.toFixed(2))}
              />
              <PricePerMeterConverter
                itemName={customName || "custom item"}
                onApply={(price) => setCustomPrice(price.toFixed(2))}
              />
              <div className="builder-custom-actions">
                <Button
                  type="button"
                  className="outline"
                  onClick={() => setCustomItemOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">Add to order</Button>
              </div>
            </form>
          )}
          {batchItemOpen && (
            <form
              className="builder-custom-form builder-batch-form"
              onSubmit={addBatchCustomItems}
            >
              <div className="builder-paste-import">
                <label htmlFor="builder-paste-items">
                  Paste spreadsheet rows
                </label>
                <p>
                  Paste copied rows with item name, part number, quantity, and
                  optional unit. Tab separated and pipe separated tables are
                  supported.
                </p>
                <textarea
                  id="builder-paste-items"
                  rows={5}
                  value={pastedItems}
                  onChange={(event) => {
                    setPastedItems(event.target.value);
                    setPasteMessage("");
                  }}
                  placeholder="Paste rows from a spreadsheet here…"
                />
                <div className="builder-paste-actions">
                  <Button
                    type="button"
                    className="outline"
                    onClick={importPastedItems}
                  >
                    Import pasted rows
                  </Button>
                  {pasteMessage && <small role="status">{pasteMessage}</small>}
                </div>
              </div>
              <div className="builder-batch-heading">
                <div>
                  <b>Enter several custom items</b>
                  <small>Only rows with an item name will be added.</small>
                </div>
              </div>
              {batchItems.map((item, index) => (
                <div className="builder-batch-row" key={item.id}>
                  <div className="builder-batch-fields">
                    <label>
                      Item name
                      <input
                        aria-label={`Item name, row ${index + 1}`}
                        value={item.name}
                        onChange={(event) =>
                          setBatchItems((current) =>
                            current.map((row) =>
                              row.id === item.id
                                ? { ...row, name: event.target.value }
                                : row,
                            ),
                          )
                        }
                        placeholder="Item name"
                      />
                    </label>
                    <label>
                      Part number
                      <input
                        aria-label={`Part number, row ${index + 1}`}
                        value={item.sku}
                        onChange={(event) =>
                          setBatchItems((current) =>
                            current.map((row) =>
                              row.id === item.id
                                ? { ...row, sku: event.target.value }
                                : row,
                            ),
                          )
                        }
                        placeholder="Optional"
                      />
                    </label>
                    <label className="builder-batch-description">
                      Description
                      <input
                        aria-label={`Description, row ${index + 1}`}
                        value={item.description}
                        onChange={(event) =>
                          setBatchItems((current) =>
                            current.map((row) =>
                              row.id === item.id
                                ? { ...row, description: event.target.value }
                                : row,
                            ),
                          )
                        }
                        placeholder="Optional"
                      />
                    </label>
                  </div>
                  <div className="builder-batch-prices">
                    <label>
                      Cost
                      <input
                        aria-label={`Unit cost, row ${index + 1}`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.cost}
                        onChange={(event) =>
                          setBatchItems((current) =>
                            current.map((row) =>
                              row.id === item.id
                                ? { ...row, cost: event.target.value }
                                : row,
                            ),
                          )
                        }
                        placeholder="0.00"
                      />
                    </label>
                    <label>
                      Sale price
                      <input
                        aria-label={`Sale price, row ${index + 1}`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.price}
                        onChange={(event) =>
                          setBatchItems((current) =>
                            current.map((row) =>
                              row.id === item.id
                                ? { ...row, price: event.target.value }
                                : row,
                            ),
                          )
                        }
                        placeholder="0.00"
                      />
                    </label>
                    <label>
                      Qty
                      <input
                        aria-label={`Quantity, row ${index + 1}`}
                        type="number"
                        min="0.001"
                        step="any"
                        value={item.quantity}
                        onChange={(event) =>
                          setBatchItems((current) =>
                            current.map((row) =>
                              row.id === item.id
                                ? { ...row, quantity: event.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                    </label>
                    <button
                      className="builder-remove"
                      type="button"
                      aria-label={`Remove row ${index + 1}`}
                      disabled={batchItems.length === 1}
                      onClick={() =>
                        setBatchItems((current) =>
                          current.filter((row) => row.id !== item.id),
                        )
                      }
                    >
                      <X />
                    </button>
                  </div>
                  <PricePerMeterConverter
                    itemName={item.name || `row ${index + 1}`}
                    kind="cost"
                    onApply={(cost) =>
                      setBatchItems((current) =>
                        current.map((row) =>
                          row.id === item.id
                            ? { ...row, cost: cost.toFixed(2) }
                            : row,
                        ),
                      )
                    }
                  />
                  <PricePerMeterConverter
                    itemName={item.name || `row ${index + 1}`}
                    onApply={(price) =>
                      setBatchItems((current) =>
                        current.map((row) =>
                          row.id === item.id
                            ? { ...row, price: price.toFixed(2) }
                            : row,
                        ),
                      )
                    }
                  />
                </div>
              ))}
              <div className="builder-custom-actions">
                <Button
                  type="button"
                  className="outline"
                  onClick={() =>
                    setBatchItems((current) => [...current, blankCustomItem()])
                  }
                >
                  <Plus /> Add row
                </Button>
                <Button
                  type="button"
                  className="outline"
                  onClick={() => setBatchItemOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">Add named items to order</Button>
              </div>
            </form>
          )}
          <label className="builder-search">
            <Search />
            <input
              aria-label="Search products"
              placeholder="Search products, SKU, or description…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          {search.trim() && (
            <div className="builder-product-list">
              {availableProducts.length ? (
                availableProducts.map((product) => (
                  <button
                    className="builder-product-option"
                    key={product.id}
                    onClick={() => addProduct(product)}
                  >
                    <span className="builder-product-icon">
                      <ShoppingCart />
                    </span>
                    <span className="builder-product-option-copy">
                      <b>{product.name}</b>
                      <small>{product.description || "No description"}</small>
                      <small>
                        {product.sku} · Cost {money(product.fifoCost)}
                      </small>
                    </span>
                    <Plus />
                  </button>
                ))
              ) : (
                <div className="builder-no-results">
                  No products match your search.
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
