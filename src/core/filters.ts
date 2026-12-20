import { METRICS, isMetricId, type MetricId } from './metrics';
import { PLATFORMS, type Channel, type Dimension, type Platform, type ViewMode } from './types';

export interface FilterSet {
  metrics: MetricId[];
  /** Window length in days, ending at `asOf` (inclusive). */
  days: number;
  platforms: Platform[];
  /** Empty = all formats. */
  formats: string[];
  channel: Channel;
  view: ViewMode;
  sort: 'asc' | 'desc';
}

export const DEFAULT_FILTERS: FilterSet = {
  metrics: ['er'],
  days: 14,
  platforms: [...PLATFORMS],
  formats: [],
  channel: 'all',
  view: 'per',
  sort: 'desc',
};

export type QueryShape =
  | { kind: 'timeseries' }
  | { kind: 'breakdown'; by: Exclude<Dimension, 'date'> }
  | { kind: 'top'; limit?: number }
  | { kind: 'summary' };

export interface BuiltQuery {
  sql: string;
  /** Metrics actually selected (reach dropped in combined view, etc.). */
  metrics: MetricId[];
  /** Human-readable notes about adjustments, shown as a caveat in the UI. */
  notes: string[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Escape a string literal for DuckDB. Every user-controlled string goes through this. */
export function lit(v: string): string {
  return `'${v.replace(/'/g, "''")}'`;
}

function addDays(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function windowOf(days: number, asOf: string) {
  const n = Math.max(1, Math.min(3650, Math.floor(days)));
  return { from: addDays(asOf, -(n - 1)), to: asOf, prevFrom: addDays(asOf, -(2 * n - 1)), prevTo: addDays(asOf, -n), n };
}

const DIM_SQL: Record<Exclude<Dimension, 'date'>, { select: string; label: string }> = {
  platform: { select: 'm.platform', label: 'platform' },
  format: { select: 'c.format', label: 'format' },
  channel: { select: 'm.channel_type', label: 'channel' },
  content: { select: 'c.title', label: 'content' },
};

/** Normalise + validate a filter set, returning the metrics to use and notes explaining changes. */
export function sanitize(fs: FilterSet): { fs: FilterSet; notes: string[] } {
  const notes: string[] = [];
  const platforms = fs.platforms.filter((p) => (PLATFORMS as readonly string[]).includes(p));
  let metrics = fs.metrics.filter(isMetricId);
  if (metrics.length === 0) metrics = ['er'];
  if (fs.view === 'combined') {
    const dropped = metrics.filter((m) => !METRICS[m].combinable);
    if (dropped.length) {
      notes.push(`${dropped.map((m) => METRICS[m].label).join(', ')} can't be de-duplicated across platforms, so it isn't summed in the combined view.`);
      metrics = metrics.filter((m) => METRICS[m].combinable);
      if (metrics.length === 0) metrics = ['impressions'];
    }
  }
  return { fs: { ...fs, metrics, platforms: platforms.length ? platforms : [...PLATFORMS] }, notes };
}

function where(fs: FilterSet, range: { from: string; to: string }): string {
  const c: string[] = [`m.date BETWEEN ${lit(range.from)} AND ${lit(range.to)}`];
  if (fs.platforms.length) c.push(`m.platform IN (${fs.platforms.map(lit).join(', ')})`);
  if (fs.channel !== 'all') c.push(`m.channel_type = ${lit(fs.channel)}`);
  if (fs.formats.length) c.push(`c.format IN (${fs.formats.map(lit).join(', ')})`);
  return c.join(' AND ');
}

const FROM = 'metrics_daily m JOIN content c ON c.content_id = m.content_id';

function selectMetrics(metrics: MetricId[]): string {
  return metrics.map((id) => `${METRICS[id].sql} AS ${id}`).join(',\n  ');
}

/**
 * Turn a FilterSet into one SQL string. Deterministic and side-effect free:
 * all identifiers come from whitelists and all literals are escaped.
 */
export function filterSetToSQL(input: FilterSet, shape: QueryShape, asOf: string): BuiltQuery {
  if (!ISO_DATE.test(asOf)) throw new Error(`asOf must be YYYY-MM-DD, got "${asOf}"`);
  const { fs, notes } = sanitize(input);
  const w = windowOf(fs.days, asOf);
  const cur = where(fs, { from: w.from, to: w.to });
  const dir = fs.sort === 'asc' ? 'ASC' : 'DESC';
  const sortKey = fs.metrics[0];
  const per = fs.view === 'per';

  let sql: string;
  switch (shape.kind) {
    case 'timeseries':
      sql = `SELECT m.date AS date${per ? ', m.platform AS platform' : ''},\n  ${selectMetrics(fs.metrics)}\nFROM ${FROM}\nWHERE ${cur}\nGROUP BY ${per ? '1, 2' : '1'}\nORDER BY 1${per ? ', 2' : ''}`;
      break;
    case 'breakdown': {
      const d = DIM_SQL[shape.by];
      sql = `SELECT ${d.select} AS ${d.label},\n  ${selectMetrics(fs.metrics)}\nFROM ${FROM}\nWHERE ${cur}\nGROUP BY 1\nORDER BY ${sortKey} ${dir} NULLS LAST`;
      break;
    }
    case 'top': {
      const limit = Math.max(1, Math.min(100, Math.floor(shape.limit ?? 10)));
      sql = `SELECT c.content_id AS content_id, c.title AS title, c.platform AS platform, c.format AS format, c.channel_type AS channel,\n  c.thumbnail_url AS thumbnail_url, c.permalink AS permalink,\n  ${selectMetrics(fs.metrics)}\nFROM ${FROM}\nWHERE ${cur}\nGROUP BY 1, 2, 3, 4, 5, 6, 7\nORDER BY ${sortKey} ${dir} NULLS LAST, 1\nLIMIT ${limit}`;
      break;
    }
    case 'summary': {
      const both = `(${where(fs, { from: w.prevFrom, to: w.to })})`;
      sql = `SELECT CASE WHEN m.date >= ${lit(w.from)} THEN 'current' ELSE 'previous' END AS period${per ? ', m.platform AS platform' : ''},\n  ${selectMetrics(fs.metrics)}\nFROM ${FROM}\nWHERE ${both}\nGROUP BY ${per ? '1, 2' : '1'}\nORDER BY 1${per ? ', 2' : ''}`;
      break;
    }
  }
  return { sql, metrics: fs.metrics, notes };
}
