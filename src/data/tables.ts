import Papa from 'papaparse';
import { readXls, isCfb } from './xls';
import { isZip, unzip } from './zip';
import { gunzip, isGzip, isParquet, looksLikeJson, parquetRecords, parseJsonText, tableFromRecords } from './records';

export interface RawTable {
  name: string;
  columns: string[];
  rows: Record<string, unknown>[];
  /** The sheet exactly as read (header row first), for exports that put two tables side by side. */
  grid?: Cell[][];
  /** Lines starting with "#" above the table (GA4 puts the date range there). */
  meta?: string[];
  /** The file the table came from, used to guess the platform when the columns alone don't say. */
  file?: string;
}

export type Cell = string | number | boolean | Date | null | undefined;

const filled = (r: Cell[]) => r.filter((c) => c !== null && c !== undefined && String(c).trim() !== '').length;

/** Turn a 2D sheet into a table. Exports often put banner rows ("Report start: …") above the header, so pick the widest text row near the top. */
export function tableFromGrid(name: string, grid: Cell[][]): RawTable | null {
  let hi = -1;
  let best = 0;
  for (let i = 0; i < Math.min(15, grid.length); i++) {
    const row = grid[i] || [];
    const strs = row.filter((c) => typeof c === 'string' && c.trim() !== '').length;
    if (strs >= 2 && strs > best && strs === filled(row)) {
      best = strs;
      hi = i;
    }
  }
  if (hi < 0) return null;
  const header = grid[hi].map((c) => (c === null || c === undefined ? '' : String(c).trim()));
  // duplicate header names (side-by-side tables) get a suffix so no column overwrites another
  const seen = new Map<string, number>();
  const keys = header.map((h) => { if (!h) return ''; const n = seen.get(h) ?? 0; seen.set(h, n + 1); return n ? `${h} (${n + 1})` : h; });
  const columns = keys.filter(Boolean);
  const rows: Record<string, unknown>[] = [];
  for (const r of grid.slice(hi + 1)) {
    if (!r || filled(r) === 0) continue;
    const o: Record<string, unknown> = {};
    keys.forEach((h, i) => {
      if (!h) return;
      const v = r[i];
      o[h] = v instanceof Date ? v.toISOString() : v === undefined ? null : v;
    });
    rows.push(o);
  }
  return { name, columns, rows, grid: grid.slice(hi) };
}

/** Decode text the way exports are actually written: UTF-8 (with or without BOM), UTF-16 (LinkedIn Campaign Manager), or Windows-1252. */
export function decodeText(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
  // UTF-16 without BOM: every other byte is zero in the first line
  if (b.length > 8 && b[1] === 0 && b[3] === 0 && b[0] !== 0) return new TextDecoder('utf-16le').decode(b);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^\uFEFF/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(b);
  }
}

export function parseCsvText(name: string, text: string): RawTable[] {
  text = text.replace(/^\uFEFF/, '');
  // GA4 and some other exports add "# …" comment blocks and can hold several tables; take each block on its own
  // A "#" line is only a comment when it starts a record: a post text can run over several lines inside quotes and
  // one of them may well begin with a hashtag (Bright Data's X and TikTok samples do).
  const lines = text.split(/\r?\n/);
  const meta: string[] = [];
  const blocks: string[] = [];
  let curBlock: string[] = [];
  let inQuotes = false;
  for (const l of lines) {
    if (!inQuotes && l.startsWith('#')) {
      meta.push(l.replace(/^#\s?/, ''));
      if (curBlock.some((x) => x.trim())) blocks.push(curBlock.join('\n'));
      curBlock = [];
      continue;
    }
    curBlock.push(l);
    for (let i = 0; i < l.length; i++) if (l.charCodeAt(i) === 34) inQuotes = !inQuotes;
  }
  if (curBlock.some((x) => x.trim())) blocks.push(curBlock.join('\n'));
  const out: RawTable[] = [];
  blocks.forEach((blk, i) => {
    const res = Papa.parse<Cell[]>(blk, { skipEmptyLines: 'greedy', dynamicTyping: false, delimitersToGuess: [',', '\t', ';', '|'] });
    const t = tableFromGrid(blocks.length > 1 && i > 0 ? `${name} (${i + 1})` : name, res.data);
    if (t && t.rows.length) out.push({ ...t, meta: meta.length ? meta : undefined });
  });
  // with several blocks, keep the biggest one first (GA4: the detail table, not the totals)
  return out.sort((a, b) => b.rows.length - a.rows.length);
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

/** Some ".xls" downloads are really HTML or XML tables. Read the first table's cells. */
function htmlTable(text: string): Cell[][] {
  const rows: Cell[][] = [];
  const strip = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();
  for (const tr of text.match(/<(tr|Row)\b[\s\S]*?<\/(tr|Row)>/gi) ?? []) rows.push((tr.match(/<(td|th|Cell)\b[\s\S]*?<\/(td|th|Cell)>/gi) ?? []).map(strip));
  return rows;
}

const stem = (n: string) => n.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');

/** Read any supported file from its bytes. Kept free of browser APIs so it runs in tests too. */
/** One dropped file. Real platform exports sit far below this; it only stops accidents and abuse. */
export const MAX_FILE_BYTES = 64 * 1024 * 1024;
/** zip inside zip inside .gz and so on: a couple of layers is plenty for a real export. */
export const MAX_NESTING = 3;

export async function parseBytes(fileName: string, bytes: Uint8Array, readXlsx: SheetReader, depth = 0): Promise<RawTable[]> {
  if (depth > MAX_NESTING) throw new Error(`${fileName}: archives nested too deeply. Unzip it once and drop the files inside.`);
  if (isGzip(bytes)) return parseBytes(fileName.replace(/\.gz$/i, ''), await gunzip(bytes), readXlsx, depth + 1);
  const base = stem(fileName);
  const tag = (ts: RawTable[], file = fileName) => ts.map((t) => ({ ...t, file }));
  if (isZip(bytes) && !/\.xlsx$/i.test(fileName)) {
    // a zipped export folder (YouTube Studio, TikTok): read every table inside
    const out: RawTable[] = [];
    for (const e of await unzip(bytes)) {
      if (!/\.(csv|tsv|txt|xlsx|xls|json|jsonl|ndjson|parquet)(\.gz)?$/i.test(e.name)) continue;
      out.push(...(await parseBytes(`${base}/${e.name}`, e.data, readXlsx, depth + 1)).map((t) => ({ ...t, name: `${base} · ${stem(e.name)}`, file: `${fileName}/${e.name}` })));
    }
    if (!out.length) throw new Error(`${fileName}: no CSV or Excel files inside this zip.`);
    return out;
  }
  if (isZip(bytes)) return tag((await readXlsx(bytes)).map((s) => tableFromGrid(s.sheet, s.data)).filter((t): t is RawTable => t !== null).map((t) => ({ ...t, name: `${base} · ${t.name}` })));
  if (isCfb(bytes)) return tag(readXls(bytes).map((s) => tableFromGrid(s.sheet, s.data)).filter((t): t is RawTable => t !== null).map((t) => ({ ...t, name: `${base} · ${t.name}` })));
  if (isParquet(bytes)) { const t = tableFromRecords(base, await parquetRecords(bytes)); return t ? tag([t]) : []; }
  const text = decodeText(bytes);
  if (looksLikeJson(text)) {
    const t = tableFromRecords(base, parseJsonText(text));
    if (!t) throw new Error(`${fileName}: no records found in this JSON file.`);
    return tag([t]);
  }
  if (/^\s*</.test(text)) {
    const t = tableFromGrid(base, htmlTable(text));
    return t ? tag([t]) : [];
  }
  return tag(parseCsvText(base, text));
}

export const ACCEPTED = /\.(csv|tsv|txt|xlsx|xls|zip|json|jsonl|ndjson|parquet|gz)$/i;

/** Browser entry: dynamic import keeps the xlsx reader out of the initial bundle. */
export async function parseFile(file: File): Promise<RawTable[]> {
  if (!ACCEPTED.test(file.name)) throw new Error(`${file.name}: use a CSV, Excel, JSON, NDJSON, Parquet or .zip/.gz export.`);
  if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} is ${(file.size / 1048576).toFixed(0)} MB. The limit here is 64 MB per file; export a smaller date range.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  return parseBytes(file.name, bytes, async (b) => {
    const mod = await import('read-excel-file/browser');
    return (mod.default as unknown as SheetReader)(new Blob([b as BlobPart]));
  });
}
