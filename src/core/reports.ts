import { DEFAULT_FILTERS, sanitize, type FilterSet, type QueryShape } from './filters';

export interface SavedReport {
  id: string;
  name: string;
  question?: string;
  filters: FilterSet;
  shape: QueryShape;
  createdAt: string;
}

export function makeReport(name: string, filters: FilterSet, shape: QueryShape, question?: string, now = new Date()): SavedReport {
  return { id: `r_${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: name.trim().slice(0, 80) || 'Untitled report', question, filters: sanitize({ ...DEFAULT_FILTERS, ...filters }).fs, shape, createdAt: now.toISOString() };
}

/** Export/import as JSON so reports are portable (right to export). Import is validated, never trusted. */
export function exportReports(rs: SavedReport[]): string {
  return JSON.stringify({ version: 1, reports: rs }, null, 2);
}

export function importReports(json: string): SavedReport[] {
  const o = JSON.parse(json) as { version?: number; reports?: unknown[] };
  if (!o || o.version !== 1 || !Array.isArray(o.reports)) throw new Error('Not a GTM Copilot reports file.');
  const shapes = new Set(['timeseries', 'breakdown', 'top', 'summary']);
  return o.reports.flatMap((r) => {
    const x = r as Partial<SavedReport>;
    if (!x || typeof x.name !== 'string' || !x.filters || !x.shape || !shapes.has((x.shape as QueryShape).kind)) return [];
    const by = (x.shape as { by?: string }).by;
    const shape: QueryShape = x.shape.kind === 'breakdown' ? { kind: 'breakdown', by: (['platform', 'format', 'channel', 'content'].includes(by ?? '') ? by : 'platform') as 'platform' } : x.shape.kind === 'top' ? { kind: 'top', limit: 8 } : ({ kind: x.shape.kind } as QueryShape);
    return [makeReport(x.name, x.filters as FilterSet, shape, typeof x.question === 'string' ? x.question : undefined)];
  });
}
