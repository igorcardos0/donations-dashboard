/**
 * CSV para Excel pt-BR: separador ";", BOM UTF-8 e CRLF. Porta de lib/csv.ts.
 */
export type CsvCell = string | number | null | undefined;

function csvCell(value: CsvCell): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [headers.map(csvCell).join(';')];
  for (const row of rows) lines.push(row.map(csvCell).join(';'));
  return lines.join('\r\n');
}

/** Número pt-BR sem milhar, para o Excel ler como número ("1234,5"). */
export function csvNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '';
  return new Intl.NumberFormat('pt-BR', { useGrouping: false, maximumFractionDigits: 2 }).format(value);
}

export function downloadCsv(filename: string, headers: string[], rows: CsvCell[][]): void {
  const csv = buildCsv(headers, rows);
  downloadBlob(filename.endsWith('.csv') ? filename : `${filename}.csv`, new Blob([String.fromCharCode(0xfeff) + csv], { type: 'text/csv;charset=utf-8;' }));
}

export function downloadJson(filename: string, data: unknown): void {
  downloadBlob(filename.endsWith('.json') ? filename : `${filename}.json`, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8;' }));
}

function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
