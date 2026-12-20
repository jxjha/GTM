import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fetchMetaAds, conversionsOf, validateAccountId } from '../src/connectors/meta';
import { compareBy, gaps } from '../src/core/competitors';
import { DEFAULT_FILTERS, filterSetToSQL } from '../src/core/filters';
import { byStage, leadsToCsv, rollupBySource } from '../src/core/leads';
import { nudge, predictBand, scoreThemes } from '../src/core/planner';
import { exportReports, importReports, makeReport } from '../src/core/reports';
import { themeOf } from '../src/core/themes';
import type { QueryEngine } from '../src/data/engine';
import { buildDataset, mergeDatasets } from '../src/data/normalize';
import { mockDataset } from './fixtures';
import { nodeEngine } from './helpers';

const ASOF = '2026-12-19';
let all: Awaited<ReturnType<typeof mockDataset>>;
let eng: QueryEngine;
beforeAll(async () => {
  all = await mockDataset();
  eng = await nodeEngine();
  await eng.load(all.dataset);
});
afterAll(() => eng.close());

describe('combined view merges cross-posts', () => {
  it('one card per content_group_id with summed metrics and merged platforms', async () => {
    const q = filterSetToSQL({ ...DEFAULT_FILTERS, view: 'combined', metrics: ['impressions', 'er'], days: 30 }, { kind: 'top', limit: 50 }, ASOF).sql;
    const rows = await eng.query(q);
    const ids = rows.map((r) => r.content_id);
    expect(new Set(ids).size).toBe(ids.length);
    const teaser = rows.find((r) => r.title === 'Q1 product launch teaser')!;
    expect(String(teaser.platform).split(',').length).toBe(4);
    const per = await eng.query(filterSetToSQL({ ...DEFAULT_FILTERS, view: 'per', metrics: ['impressions'], days: 30 }, { kind: 'top', limit: 100 }, ASOF).sql);
    const sum = per.filter((r) => r.title === 'Q1 product launch teaser').reduce((a, r) => a + Number(r.impressions), 0);
    expect(Number(teaser.impressions)).toBe(sum);
  });
  it('content selection filters charts but not the strip', async () => {
    const fs = { ...DEFAULT_FILTERS, view: 'combined' as const, content: [all.dataset.content.find((c) => c.title === 'Q1 product launch teaser')!.content_group_id], metrics: ['impressions' as const], days: 30 };
    const bd = await eng.query(filterSetToSQL(fs, { kind: 'breakdown', by: 'platform' }, ASOF).sql);
    expect(bd.length).toBeGreaterThan(0);
    const top = await eng.query(filterSetToSQL(fs, { kind: 'top', limit: 50 }, ASOF).sql);
    expect(top.length).toBeGreaterThan(1);
  });
});

describe('themes, planner, competitors, leads', () => {
  it('maps titles to the shared theme vocabulary', () => {
    expect(themeOf('How-to: GTM metrics that matter')).toBe('How-to / education');
    expect(themeOf('Behind the scenes: build week')).toBe('Behind the scenes');
    expect(themeOf('Q1 product launch teaser')).toBe('Product launch');
    expect(themeOf('zzz')).toBe('Other');
  });
  it('imports competitor posts and leads from the workbook', () => {
    expect(all.dataset.competitors!.length).toBe(18);
    expect(all.dataset.leads!.length).toBe(26);
  });
  it('scores themes from organic posts only, rates from sums', () => {
    const rows = scoreThemes(all.dataset.content, all.dataset.metrics);
    expect(rows.length).toBeGreaterThan(1);
    expect(rows[0].er!).toBeGreaterThanOrEqual(rows[rows.length - 1].er!);
    for (const r of rows) expect(r.er).toBeCloseTo(r.engagements / r.impressions, 12);
  });
  it('predicts a band (range), widening scope, and refuses on thin evidence', () => {
    const b = predictBand(all.dataset.content, all.dataset.metrics, { platform: 'instagram', format: 'REEL', theme: 'Product launch' });
    expect(b).not.toBeNull();
    expect(b!.low).toBeLessThanOrEqual(b!.high);
    expect(b!.basis).toBeGreaterThanOrEqual(3);
    expect(predictBand(all.dataset.content, all.dataset.metrics, { platform: 'webflow', format: 'ZZZ', theme: 'Other' })).toBeNull();
  });
  it('nudges only with evidence', () => {
    const n = nudge(all.dataset.content, all.dataset.metrics, 'instagram', 'IMAGE');
    expect(n === null || /based on past results only/.test(n)).toBe(true);
  });
  it('compares own vs competitor estimates and labels gaps', () => {
    const rows = compareBy(all.dataset, all.dataset.competitors!, 'theme');
    expect(rows.length).toBeGreaterThan(2);
    const g = gaps(rows, 'theme');
    expect(g.every((x) => /est\./.test(x.text))).toBe(true);
  });
  it('builds a lead board and source rollup; CSV is formula-safe', () => {
    const b = byStage(all.dataset.leads!);
    expect(Object.values(b).flat().length).toBe(26);
    const r = rollupBySource(all.dataset.leads!);
    expect(r.reduce((a, x) => a + x.leads, 0)).toBe(26);
    const csv = leadsToCsv([{ ...all.dataset.leads![0], company_domain: '=HYPERLINK("x")' }]);
    expect(csv).toContain("'=HYPERLINK");
  });
  it('re-import keeps a stage edited by the user', () => {
    const edited = { ...all.dataset, leads: all.dataset.leads!.map((l, i) => (i === 0 ? { ...l, stage: 'Qualified' as const } : l)) };
    const merged = mergeDatasets(edited, all.dataset);
    expect(merged.leads!.find((l) => l.lead_id === all.dataset.leads![0].lead_id)!.stage).toBe('Qualified');
    expect(merged.leads).toHaveLength(26);
  });
});

describe('saved reports', () => {
  it('round-trips through export/import and sanitises', () => {
    const r = makeReport('  Weekly ER  ', { ...DEFAULT_FILTERS, metrics: ['er'] }, { kind: 'breakdown', by: 'format' }, 'q');
    const back = importReports(exportReports([r]));
    expect(back).toHaveLength(1);
    expect(back[0].name).toBe('Weekly ER');
    expect(back[0].shape).toEqual({ kind: 'breakdown', by: 'format' });
  });
  it('rejects junk and drops malformed entries', () => {
    expect(() => importReports('{"x":1}')).toThrow();
    expect(importReports(JSON.stringify({ version: 1, reports: [{ name: 5 }, { name: 'ok', filters: { metrics: ['bogus'] }, shape: { kind: 'summary' } }] }))).toHaveLength(1);
  });
});

describe('Meta Ads connector', () => {
  const page = (data: unknown[], next?: string) => ({ ok: true, status: 200, json: async () => ({ data, paging: next ? { next } : undefined }) }) as Response;
  const row = { ad_id: '1', campaign_name: 'C', adset_name: 'S', date_start: '2026-12-10', impressions: '100', reach: '80', clicks: '5', inline_link_clicks: '4', spend: '12.5', actions: [{ action_type: 'lead', value: '2' }, { action_type: 'link_click', value: '9' }], account_currency: 'EUR' };
  it('validates inputs', () => {
    expect(validateAccountId('act_1234567890')).toBe('1234567890');
    expect(() => validateAccountId('1; drop')).toThrow();
  });
  it('counts only conversion-type actions', () => expect(conversionsOf(row.actions)).toBe(2));
  it('fetches with a bearer header (token never in the URL) and feeds the normaliser', async () => {
    const seen: { url: string; auth?: string }[] = [];
    const f = (async (u: string, init?: RequestInit) => {
      seen.push({ url: u, auth: (init?.headers as Record<string, string>).authorization });
      return page([row]);
    }) as unknown as typeof fetch;
    const t = await fetchMetaAds({ accountId: '1234567890', token: 'SECRET', since: '2026-12-01', until: '2026-12-19', fetchImpl: f });
    expect(seen[0].url).not.toContain('SECRET');
    expect(seen[0].auth).toBe('Bearer SECRET');
    const { dataset } = buildDataset([t]);
    expect(dataset.metrics[0]).toMatchObject({ platform: 'meta_ads', spend: 12.5, conversions: 2, clicks: 4 });
  });
  it('does not follow pagination off graph.facebook.com', async () => {
    let calls = 0;
    const f = (async () => (++calls, page([row], 'https://evil.example/steal'))) as unknown as typeof fetch;
    await fetchMetaAds({ accountId: '1234567890', token: 't', since: '2026-12-01', until: '2026-12-19', fetchImpl: f });
    expect(calls).toBe(1);
  });
  it('turns an expired token into a clear message', async () => {
    const f = (async () => ({ ok: false, status: 400, json: async () => ({ error: { code: 190, message: 'x' } }) })) as unknown as typeof fetch;
    await expect(fetchMetaAds({ accountId: '1234567890', token: 't', since: '2026-12-01', until: '2026-12-19', fetchImpl: f })).rejects.toThrow(/expired/);
  });
});

import { exportHtml, exportTables, type ExportInput } from '../src/core/export';

describe('export', () => {
  const d: ExportInput = { title: '<img src=x onerror=alert(1)>', asOf: '2026-12-19', days: 14, currency: 'EUR', metrics: ['er', 'clicks'], breakdownBy: 'platform', breakdown: [{ platform: 'instagram', er: 0.05, clicks: 10 }], posts: [{ title: '<script>x</script>', platform: 'instagram', format: 'REEL', channel: 'organic', er: 0.05, clicks: 10 }], series: [{ date: '2026-12-19', platform: 'instagram', er: 0.05, clicks: 10 }], takeaways: ['A & B'], notes: [] };
  it('keeps raw numbers in tables', () => {
    const t = exportTables(d);
    expect(t.map((x) => x.name)).toEqual(['Takeaways', 'By platform', 'Posts', 'Trend']);
    expect(t[1].rows[0]).toEqual(['instagram', 0.05, 10]);
    expect(t[3].header).toEqual(['Date', 'Platform', 'Engagement rate', 'Clicks']);
  });
  it('escapes everything in the HTML report and forbids scripts via CSP', () => {
    const h = exportHtml(d);
    expect(h).not.toContain('<script>');
    expect(h).not.toContain('<img src=x');
    expect(h).toContain('&lt;img src=x');
    expect(h).toContain("default-src 'none'");
    expect(h).toContain('A &amp; B');
  });
});

import { activeMedia, mediaOf, toggleMedia } from '../src/core/media';

describe('media buckets', () => {
  const all = ['REEL', 'IMAGE', 'CAROUSEL', 'ARTICLE', 'short'];
  it('maps formats to buckets', () => {
    expect(mediaOf('REEL')).toBe('video');
    expect(mediaOf('short')).toBe('video');
    expect(mediaOf('CAROUSEL')).toBe('image');
    expect(mediaOf('ARTICLE')).toBe('text');
  });
  it('toggles buckets into a format filter and back', () => {
    const noText = toggleMedia([], all, 'text');
    expect(noText.sort()).toEqual(['CAROUSEL', 'IMAGE', 'REEL', 'short']);
    expect([...activeMedia(noText, all)].sort()).toEqual(['image', 'video']);
    expect(toggleMedia(noText, all, 'text')).toEqual([]);
  });
  it('never turns every bucket off', () => {
    const onlyVideo = toggleMedia(toggleMedia([], all, 'text'), all, 'image');
    expect(toggleMedia(onlyVideo, all, 'video')).toEqual(onlyVideo);
  });
});
