import { useState } from "react";
import { Download } from "lucide-react";
import type { InventoryLot, Product } from "../types";
import { Button, Card } from "./ui";
import {
  buildInventoryReport,
  downloadInventoryHtml,
  inventoryReportNames,
  type InventoryReportKind,
} from "../utils/inventory-report";
import { downloadCsv } from "../utils/csv";
import { torontoDate } from "../utils/format";

export function InventoryReports({
  products,
  lots,
  financials,
  scope,
}: {
  products: Product[];
  lots: InventoryLot[];
  financials: boolean;
  scope: string;
}) {
  const [kind, setKind] = useState<InventoryReportKind>("stock");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const dated = kind === "purchases" || kind === "suppliers";
  const invalid = dated && !!from && !!to && from > to;
  const report = buildInventoryReport(
    kind,
    products,
    lots,
    financials,
    dated ? from : "",
    dated ? to : "",
  );
  const reportScope = `${scope}${dated ? ` · Purchase dates: ${from || "Any"} to ${to || "Any"}` : ""}`;
  const filename = `inventory-${kind}-${torontoDate()}`;
  return (
    <Card className="table-card inventory-reports">
      <div className="card-head">
        <div>
          <h2>Inventory reports</h2>
          <p>
            Review stock, plan replenishment, and track purchase costs.
            Downloads include every matching row.
          </p>
        </div>
      </div>
      <div className="table-toolbar">
        <label>
          Report
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as InventoryReportKind)}
          >
            {Object.entries(inventoryReportNames).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {dated && (
          <>
            <label>
              Purchased from
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label>
              Purchased through
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
          </>
        )}
        <Button
          className="outline"
          disabled={invalid || !report.rows.length}
          onClick={() =>
            downloadCsv(`${filename}.csv`, report.headers, report.rows)
          }
        >
          <Download /> Download CSV
        </Button>
        <Button
          className="outline"
          disabled={invalid || !report.rows.length}
          onClick={() =>
            downloadInventoryHtml(report, reportScope, `${filename}.html`)
          }
        >
          <Download /> Download printable report
        </Button>
      </div>
      <div className="inventory-report-notes">
        <p>{reportScope}</p>
        <p>{report.note}</p>
        <p>
          Open the downloaded printable report and choose “Print / Save as PDF”
          to create a PDF.
        </p>
        {invalid && (
          <p role="alert">The start date must be on or before the end date.</p>
        )}
      </div>
      {!invalid && (
        <>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {report.headers.map((header) => (
                    <th key={header}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.rows.slice(0, 10).map((row, index) => (
                  <tr key={index}>
                    {row.map((cell, column) => (
                      <td key={column}>{cell}</td>
                    ))}
                  </tr>
                ))}
                {!report.rows.length && (
                  <tr>
                    <td colSpan={report.headers.length}>
                      No matching records. Adjust the inventory filters or
                      purchase dates.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="table-pagination">
            <span>
              {report.rows.length
                ? `Previewing ${Math.min(10, report.rows.length)} of ${report.rows.length} rows · Downloads include all ${report.rows.length} rows`
                : "0 matching rows"}
            </span>
          </div>
        </>
      )}
    </Card>
  );
}
