import Papa from 'papaparse';

export interface RawTable {
  name: string;
  columns: string[];
  rows: Record<string, unknown>[];
}

type Cell = string | number | boolean | Date | null | undefined;

/** Turn a 2D sheet into a table. Exports often have a "Source: …" banner above the header, so pick the widest of the first rows. */
export function tableFromGrid(name: string, grid: Cell[][]): RawTable | null {
  const filled = (r: Cell[]) => r.filter((c) => c !== null && c !== undefined && c !== '').length;
  let hi = -1;
  let best = 0;
  for (let i = 0; i < Math.min(6, grid.length); i++) {
    const strs = grid[i].filter((c) => typeof c === 'string' && c.trim() !== '').length;
    if (strs >= 2 && strs > best && strs === filled(grid[i])) {
      best = strs;
      hi = i;
    }
  }
  if (hi < 0) return null;
  const header = grid[hi].map((c) => (c === null || c === undefined ? '' : String(c).trim()));
  const columns = header.filter(Boolean);
  const rows: Record<string, unknown>[] = [];
  for (const r of grid.slice(hi + 1)) {
    if (filled(r) === 0) continue;
    const o: Record<string, unknown> = {};
    header.forEach((h, i) => {
      if (!h) return;
      const v = r[i];
      o[h] = v instanceof Date ? v.toISOString() : v === undefined ? null : v;
    });
    rows.push(o);
  }
  return { name, columns, rows };
}

export function parseCsvText(name: string, text: string): RawTable[] {
  const res = Papa.parse<Cell[]>(text.replace(/^\uFEFF/, ''), { skipEmptyLines: 'greedy', dynamicTyping: false });
  const t = tableFromGrid(name, res.data);
  return t ? [t] : [];
}

export interface SheetDump {
  sheet: string;
  data: Cell[][];
}
export type SheetReader = (input: unknown) => Promise<SheetDump[]>;

export async function parseXlsxBuffer(buf: unknown, readSheets: SheetReader): Promise<RawTable[]> {
  const sheets = await readSheets(buf);
  return sheets.map((s) => tableFromGrid(s.sheet, s.data)).filter((t): t is RawTable => t !== null);
}

/** Browser entry: dynamic import keeps the xlsx reader out of the initial bundle. */
export async function parseFile(file: File): Promise<RawTable[]> {
  const base = file.name.replace(/\.[^.]+$/, '');
  if (/\.(xlsx)$/i.test(file.name)) {
    const mod = await import('read-excel-file/browser');
    return parseXlsxBuffer(file, mod.default as never);
  }
  if (/\.(csv|tsv|txt)$/i.test(file.name)) return parseCsvText(base, await file.text());
  throw new Error(`Unsupported file type: ${file.name}. Use .csv or .xlsx.`);
}
