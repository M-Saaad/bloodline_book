/** UTF-8 BOM so Excel opens exported CSV with correct encoding. */
export const UTF8_BOM = '\uFEFF';

export function csvCell(value: unknown): string {
  if (value == null) {
    return '';
  }
  const text =
    typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function rowsToCsv(
  columns: readonly string[],
  rows: ReadonlyArray<Record<string, unknown>>,
): string {
  const lines = [columns.map((column) => csvCell(column)).join(',')];
  for (const row of rows) {
    lines.push(columns.map((column) => csvCell(row[column])).join(','));
  }
  return `${lines.join('\n')}\n`;
}

export function withUtf8Bom(csv: string): string {
  return csv.startsWith(UTF8_BOM) ? csv : `${UTF8_BOM}${csv}`;
}

export function slugifyFarmName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || 'farm';
}

export function exportCsvFileName(
  farmName: string,
  exportKind: string,
  dateIso: string,
): string {
  return `${slugifyFarmName(farmName)}-${exportKind}-${dateIso}.csv`;
}

/** Normalize stored dates to `YYYY-MM-DD` for CSV export. */
export function formatExportDate(value: string | null | undefined): string {
  if (value == null || value === '') {
    return '';
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  return value;
}