import { METRICS, formatValue, type MetricId } from './metrics';
import type { Row } from '../data/engine';

export interface Table {
  name: string;
  header: string[];
  rows: (string | number | null)[][];
}

export interface ExportInput {
  title: string;
  asOf: string;
  days: number;
  currency: string;
  metrics: MetricId[];
  breakdownBy: string;
  breakdown: Row[];
  posts: Row[];
  series: Row[];
  takeaways: string[];
  notes: string[];
}

const cell = (v: unknown): string | number | null => (v === null || v === undefined ? null : typeof v === 'number' ? v : String(v));

/** Raw, unformatted numbers: exports must stay re-computable in a spreadsheet. */
export function exportTables(d: ExportInput): Table[] {
  const mh = d.metrics.map((m) => METRICS[m].label);
  const t: Table[] = [
    { name: 'Takeaways', header: ['Takeaway'], rows: [...d.takeaways, ...d.notes.map((n) => `Note: ${n}`)].map((x) => [x]) },
    { name: `By ${d.breakdownBy}`.slice(0, 31), header: [d.breakdownBy, ...mh], rows: d.breakdown.map((r) => [cell(r[d.breakdownBy]), ...d.metrics.map((m) => cell(r[m]))]) },
    { name: 'Posts', header: ['Title', 'Platform', 'Format', 'Channel', ...mh], rows: d.posts.map((r) => [cell(r.title), cell(r.platform), cell(r.format), cell(r.channel), ...d.metrics.map((m) => cell(r[m]))]) },
  ];
  const per = d.series.some((r) => 'platform' in r);
  t.push({ name: 'Trend', header: ['Date', ...(per ? ['Platform'] : []), ...mh], rows: d.series.map((r) => [cell(r.date), ...(per ? [cell(r.platform)] : []), ...d.metrics.map((m) => cell(r[m]))]) });
  return t;
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Self-contained static report: no scripts, no external requests, every value escaped. */
export function exportHtml(d: ExportInput): string {
  const fmt = (m: MetricId, v: unknown) => formatValue(m, v === null || v === undefined ? null : Number(v), d.currency);
  const tbl = (head: string[], rows: string[][]) => `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const mh = d.metrics.map((m) => METRICS[m].label);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${esc(d.title)}</title><style>body{font:15px/1.5 -apple-system,system-ui,sans-serif;max-width:860px;margin:40px auto;padding:0 20px;color:#1d1d1f}h1{font-size:26px}h2{font-size:17px;margin-top:32px}table{border-collapse:collapse;width:100%;font-size:13px}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #e8e8ed}th{color:#6e6e73;font-weight:500}.m{color:#6e6e73;font-size:13px}li{margin:6px 0}</style></head><body><h1>${esc(d.title)}</h1><p class="m">Last ${d.days} days to ${esc(d.asOf)}. Computed on the author's device. Rates are recomputed from sums; reach is never summed across platforms.</p><h2>Takeaways</h2><ul>${[...d.takeaways, ...d.notes.map((n) => `Note: ${n}`)].map((x) => `<li>${esc(x)}</li>`).join('')}</ul><h2>By ${esc(d.breakdownBy)}</h2>${tbl([d.breakdownBy, ...mh], d.breakdown.map((r) => [String(r[d.breakdownBy]), ...d.metrics.map((m) => fmt(m, r[m]))]))}<h2>Posts</h2>${tbl(['Title', 'Platform', 'Format', ...mh], d.posts.slice(0, 50).map((r) => [String(r.title), String(r.platform), String(r.format), ...d.metrics.map((m) => fmt(m, r[m]))]))}</body></html>`;
}
