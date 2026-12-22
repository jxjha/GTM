/**
 * Record-shaped files: JSON, NDJSON / JSON Lines, Parquet, and their .gz versions. Scraper and dataset vendors
 * (Bright Data, Apify, PhantomBuster) deliver these; each record becomes one row with flattened column names.
 */
import type { RawTable } from './tables';

type Rec = Record<string, unknown>;

export const isGzip = (b: Uint8Array) => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;
export const isParquet = (b: Uint8Array) => b.length > 8 && b[0] === 0x50 && b[1] === 0x41 && b[2] === 0x52 && b[3] === 0x31;

/** Same ceiling as zip imports: a .gz export should never expand without bound in the tab. */
export const MAX_GUNZIP_BYTES = 256 * 1024 * 1024;

export async function gunzip(b: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_GUNZIP_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new Error('This .gz file expands to more than 256 MB. Export a smaller range.');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

const isObj = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Date);

/** One level of nesting becomes "parent.child" (Facebook num_likes_type.num, Apify authorMeta.name). Lists of
 *  plain values are joined; lists of objects keep their length under "<name>.count" and their JSON. */
export function flattenRecord(r: Rec, prefix = '', depth = 0, out: Rec = {}): Rec {
  for (const [k, v] of Object.entries(r)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (isObj(v) && depth < 2) flattenRecord(v, key, depth + 1, out);
    else if (Array.isArray(v)) {
      if (v.every((x) => !isObj(x) && !Array.isArray(x))) out[key] = v.filter((x) => x !== null && x !== undefined).join(', ');
      else { out[key] = JSON.stringify(v); out[`${key}.count`] = v.length; }
    } else if (typeof v === 'bigint') out[key] = Number(v);
    else if (v instanceof Date) out[key] = v.toISOString();
    else out[key] = isObj(v) ? JSON.stringify(v) : v;
  }
  return out;
}

/** The records in a JSON document: a top-level array, or the biggest array of objects one level down
 *  ({ "data": [...] }, { "items": [...] }), or a single object. */
function recordsOf(doc: unknown): Rec[] {
  if (Array.isArray(doc)) return doc.filter(isObj);
  if (isObj(doc)) {
    const lists = Object.values(doc).filter((v): v is unknown[] => Array.isArray(v) && v.some(isObj));
    if (lists.length) return lists.sort((a, b) => b.length - a.length)[0].filter(isObj);
    return [doc];
  }
  return [];
}

export function parseJsonText(text: string): Rec[] {
  const t = text.replace(/^\uFEFF/, '').trim();
  if (!t) return [];
  try {
    return recordsOf(JSON.parse(t));
  } catch {
    // NDJSON / JSON Lines: one object per line
    const out: Rec[] = [];
    for (const line of t.split(/\r?\n/)) {
      const l = line.trim().replace(/,$/, '');
      if (!l || l === '[' || l === ']') continue;
      try { const v = JSON.parse(l); if (isObj(v)) out.push(v); } catch { /* skip a broken line */ }
    }
    return out;
  }
}

export const looksLikeJson = (text: string) => /^\s*[[{]/.test(text);

export function tableFromRecords(name: string, recs: Rec[]): RawTable | null {
  if (!recs.length) return null;
  const rows = recs.map((r) => flattenRecord(r));
  const cols: string[] = [];
  const seen = new Set<string>();
  for (const r of rows.slice(0, 500)) for (const k of Object.keys(r)) if (!seen.has(k)) { seen.add(k); cols.push(k); }
  return { name, columns: cols, rows };
}

export async function parquetRecords(bytes: Uint8Array): Promise<Rec[]> {
  const { parquetReadObjects } = await import('hyparquet');
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return (await parquetReadObjects({ file: ab })) as Rec[];
}
