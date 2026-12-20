import { lit } from '../core/filters';
import type { UnifiedDataset } from '../core/types';
import { CONTENT_COLUMNS, METRIC_COLUMNS } from '../core/types';

const TEXT_COLS = new Set(['content_id', 'content_group_id', 'platform', 'channel_type', 'format', 'title', 'permalink', 'thumbnail_url', 'published_at', 'date', 'currency']);
const type = (c: string) => (TEXT_COLS.has(c) ? 'VARCHAR' : 'DOUBLE');

export const DDL = [
  'DROP TABLE IF EXISTS metrics_daily',
  'DROP TABLE IF EXISTS content',
  `CREATE TABLE content (${CONTENT_COLUMNS.map((c) => `${c} ${type(c)}`).join(', ')})`,
  `CREATE TABLE metrics_daily (${METRIC_COLUMNS.map((c) => `${c} ${type(c)}`).join(', ')})`,
];

function insertStatements(table: string, cols: readonly string[], rows: Record<string, unknown>[], chunk = 400): string[] {
  const out: string[] = [];
  for (let i = 0; i < rows.length; i += chunk) {
    const values = rows
      .slice(i, i + chunk)
      .map((r) => `(${cols.map((c) => (TEXT_COLS.has(c) ? lit(String(r[c] ?? '')) : String(Number(r[c]) || 0))).join(', ')})`)
      .join(',\n');
    out.push(`INSERT INTO ${table} VALUES ${values}`);
  }
  return out;
}

export function loadStatements(ds: UnifiedDataset): string[] {
  return [
    ...DDL,
    ...insertStatements('content', CONTENT_COLUMNS, ds.content as never),
    ...insertStatements('metrics_daily', METRIC_COLUMNS, ds.metrics as never),
  ];
}
