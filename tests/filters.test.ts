import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS, filterSetToSQL, lit, windowOf, type FilterSet } from '../src/core/filters';
import type { QueryEngine } from '../src/data/engine';
import { mockDataset } from './fixtures';
import { nodeEngine } from './helpers';

const ASOF = '2026-12-19';
const fs = (o: Partial<FilterSet> = {}): FilterSet => ({ ...DEFAULT_FILTERS, ...o });

describe('filterSetToSQL (shape)', () => {
  it('computes inclusive windows', () => {
    expect(windowOf(14, ASOF)).toMatchObject({ from: '2026-12-06', to: ASOF, prevFrom: '2026-11-22', prevTo: '2026-12-05' });
    expect(windowOf(1, ASOF).from).toBe(ASOF);
  });

  it('recomputes rates from sums, never averages', () => {
    const q = filterSetToSQL(fs({ metrics: ['er'] }), { kind: 'timeseries' }, ASOF);
    expect(q.sql).toContain('SUM(m.engagements)::DOUBLE / SUM(m.impressions)');
    expect(q.sql).not.toMatch(/AVG\(/i);
  });

  it('groups per platform vs combined', () => {
    expect(filterSetToSQL(fs({ view: 'per' }), { kind: 'timeseries' }, ASOF).sql).toContain('GROUP BY 1, 2');
    expect(filterSetToSQL(fs({ view: 'combined' }), { kind: 'timeseries' }, ASOF).sql).toContain('GROUP BY 1\n');
  });

  it('drops non-combinable metrics (reach) in combined view and says why', () => {
    const q = filterSetToSQL(fs({ view: 'combined', metrics: ['reach', 'clicks'] }), { kind: 'summary' }, ASOF);
    expect(q.metrics).toEqual(['clicks']);
    expect(q.notes[0]).toMatch(/Reach/);
    const only = filterSetToSQL(fs({ view: 'combined', metrics: ['reach'] }), { kind: 'summary' }, ASOF);
    expect(only.metrics).toEqual(['impressions']);
  });

  it('keeps reach in per-platform view', () => {
    expect(filterSetToSQL(fs({ view: 'per', metrics: ['reach'] }), { kind: 'summary' }, ASOF).metrics).toEqual(['reach']);
  });

  it('applies platform, channel and format filters', () => {
    const sql = filterSetToSQL(fs({ platforms: ['instagram'], channel: 'paid', formats: ['REEL'] }), { kind: 'top' }, ASOF).sql;
    expect(sql).toContain("m.platform IN ('instagram')");
    expect(sql).toContain("m.channel_type = 'paid'");
    expect(sql).toContain("c.format IN ('REEL')");
  });

  it('is injection-safe', () => {
    expect(lit("x'; DROP TABLE content; --")).toBe("'x''; DROP TABLE content; --'");
    const q = filterSetToSQL(fs({ formats: ["a'); DROP TABLE content;--"] }), { kind: 'top' }, ASOF).sql;
    expect(q).toContain("'a''); DROP TABLE content;--'");
    // unknown metrics/platforms are dropped, not interpolated
    const bad = filterSetToSQL({ ...fs(), metrics: ['er; DROP' as never], platforms: ['evil' as never] }, { kind: 'summary' }, ASOF);
    expect(bad.sql).not.toContain('DROP');
    expect(bad.sql).not.toContain('evil');
    expect(() => filterSetToSQL(fs(), { kind: 'summary' }, "2026-12-19'; --")).toThrow();
  });

  it('clamps top limit and breakdown uses whitelisted dimensions', () => {
    expect(filterSetToSQL(fs(), { kind: 'top', limit: 99999 }, ASOF).sql).toContain('LIMIT 100');
    expect(filterSetToSQL(fs(), { kind: 'breakdown', by: 'format' }, ASOF).sql).toContain('c.format AS format');
  });
});

describe('filterSetToSQL (executed against the mock workbook)', () => {
  let eng: QueryEngine;
  let all: Awaited<ReturnType<typeof mockDataset>>;
  beforeAll(async () => {
    all = await mockDataset();
    eng = await nodeEngine();
    await eng.load(all.dataset);
  });
  afterAll(() => eng.close());

  it('imports platform exports, unified sheets, and skips unsupported ones', () => {
    const kinds = all.report.imported.map((i) => i.source).sort();
    expect(kinds).toEqual(expect.arrayContaining(['instagram', 'linkedin', 'meta_ads', 'youtube']));
    expect(all.report.skipped.length).toBeGreaterThan(0);
    expect(new Set(all.dataset.content.map((c) => c.platform))).toEqual(new Set(['instagram', 'linkedin', 'youtube', 'meta_ads', 'webflow']));
  });

  it('ties cross-posts together via the mapping sheet', () => {
    const g = all.dataset.content.filter((c) => c.title === 'Q1 product launch teaser');
    expect(g.length).toBe(4);
    expect(new Set(g.map((c) => c.content_group_id)).size).toBe(1);
  });

  it('combined ER equals total engagements / total impressions', async () => {
    const [sum] = await eng.query(filterSetToSQL(fs({ view: 'combined', metrics: ['er', 'engagements', 'impressions'], days: 30 }), { kind: 'summary' }, ASOF).sql.replace(/ORDER BY.*$/s, ''));
    const cur = (await eng.query(filterSetToSQL(fs({ view: 'combined', metrics: ['er', 'engagements', 'impressions'], days: 30 }), { kind: 'summary' }, ASOF).sql)).find((r) => r.period === 'current')!;
    expect(sum).toBeDefined();
    expect(Number(cur.er)).toBeCloseTo(Number(cur.engagements) / Number(cur.impressions), 10);
  });

  it('per-platform rows sum to the combined total for additive metrics', async () => {
    const per = await eng.query(filterSetToSQL(fs({ view: 'per', metrics: ['engagements'], days: 30 }), { kind: 'summary' }, ASOF).sql);
    const comb = await eng.query(filterSetToSQL(fs({ view: 'combined', metrics: ['engagements'], days: 30 }), { kind: 'summary' }, ASOF).sql);
    const p = per.filter((r) => r.period === 'current').reduce((a, r) => a + Number(r.engagements), 0);
    expect(p).toBe(Number(comb.find((r) => r.period === 'current')!.engagements));
  });

  it('platform filter restricts results; paid-only returns only meta_ads', async () => {
    const rows = await eng.query(filterSetToSQL(fs({ channel: 'paid', metrics: ['spend', 'cpa'], days: 30 }), { kind: 'breakdown', by: 'platform' }, ASOF).sql);
    expect(rows.map((r) => r.platform)).toEqual(['meta_ads']);
    expect(Number(rows[0].spend)).toBeGreaterThan(0);
  });

  it('top returns sorted, limited content', async () => {
    const rows = await eng.query(filterSetToSQL(fs({ metrics: ['impressions'], days: 30 }), { kind: 'top', limit: 3 }, ASOF).sql);
    expect(rows).toHaveLength(3);
    expect(Number(rows[0].impressions)).toBeGreaterThanOrEqual(Number(rows[1].impressions));
    const asc = await eng.query(filterSetToSQL(fs({ metrics: ['impressions'], days: 30, sort: 'asc' }), { kind: 'top', limit: 3 }, ASOF).sql);
    expect(Number(asc[0].impressions)).toBeLessThanOrEqual(Number(asc[1].impressions));
  });

  it('timeseries respects the window', async () => {
    const rows = await eng.query(filterSetToSQL(fs({ view: 'combined', metrics: ['impressions'], days: 7 }), { kind: 'timeseries' }, ASOF).sql);
    expect(rows.length).toBeLessThanOrEqual(7);
    expect(rows.every((r) => String(r.date) >= '2026-12-13')).toBe(true);
  });
});
