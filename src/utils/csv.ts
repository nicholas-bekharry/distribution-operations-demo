type CsvValue = string | number;

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: CsvValue[][],
) {
  const escapeCell = (value: CsvValue) => {
    const raw = String(value);
    // Spreadsheet apps can evaluate formulas even when a cell is quoted.
    const safe =
      typeof value === "string" && /^\s*[=+\-@]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const csv = [headers, ...rows]
    .map((row) => row.map(escapeCell).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
