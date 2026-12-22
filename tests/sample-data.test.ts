import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDataset } from '../src/data/normalize';
import { parseCsvText } from '../src/data/tables';
import { sampleFiles, type SampleSource } from '../src/sample';

/** The bundled per-source samples must load through the real importer and land on the right platform. */
const load = (source: SampleSource) =>
  buildDataset(sampleFiles(source).flatMap((f) => parseCsvText(f.replace('.csv', ''), readFileSync(`public/sample/${f}`, 'utf8'))));
const sum = (ds: ReturnType<typeof load>['dataset'], k: 'impressions' | 'engagements' | 'video_views' | 'spend' | 'conversions') =>
  ds.metrics.reduce((a, m) => a + m[k], 0);

const CASES: { source: SampleSource; platform: string; content: number; impressions: number; engagements: number }[] = [
  { source: 'instagram', platform: 'instagram', content: 14, impressions: 97496, engagements: 8651 },
  { source: 'facebook', platform: 'facebook', content: 12, impressions: 46740, engagements: 1863 },
  { source: 'linkedin', platform: 'linkedin', content: 16, impressions: 48419, engagements: 4379 },
  { source: 'youtube', platform: 'youtube', content: 10, impressions: 187694, engagements: 9557 },
  { source: 'tiktok', platform: 'tiktok', content: 14, impressions: 464676, engagements: 32046 },
  { source: 'x', platform: 'x', content: 18, impressions: 98660, engagements: 2754 },
  { source: 'meta_ads', platform: 'meta_ads', content: 3, impressions: 406179, engagements: 2391 },
  { source: 'ga4', platform: 'website', content: 10, impressions: 58600, engagements: 0 },
];

describe('per-source sample data', () => {
  for (const c of CASES) {
    it(`${c.source}: detected as ${c.platform}, totals pinned`, () => {
      const { dataset, report } = load(c.source);
      expect(report.skipped).toEqual([]);
      expect(report.imported.every((i) => i.platform === c.platform)).toBe(true);
      expect(dataset.content).toHaveLength(c.content);
      expect(dataset.content.every((x) => x.platform === c.platform)).toBe(true);
      expect(sum(dataset, 'impressions')).toBe(c.impressions);
      expect(sum(dataset, 'engagements')).toBe(c.engagements);
      const dates = dataset.metrics.map((m) => m.date).sort();
      expect(dates[0]).toBe('2026-11-01');
      expect(dates[dates.length - 1] >= '2026-11-27').toBe(true);
    });
  }

  it('youtube: views counted once across table and chart files', () => {
    const { dataset } = load('youtube');
    expect(sum(dataset, 'video_views')).toBe(187694);
  });

  it('meta ads: spend and results survive the import', () => {
    const { dataset } = load('meta_ads');
    expect(Math.round(sum(dataset, 'spend') * 100) / 100).toBe(3547.27);
    expect(sum(dataset, 'conversions')).toBe(228);
  });

  it('ga4: key events become conversions', () => {
    const { dataset } = load('ga4');
    expect(sum(dataset, 'conversions')).toBe(3042);
  });

  it('all: every source together, nothing skipped', () => {
    const { dataset, report } = load('all');
    expect(report.skipped).toEqual([]);
    expect(new Set(report.imported.map((i) => i.platform))).toEqual(
      new Set(['instagram', 'facebook', 'linkedin', 'youtube', 'tiktok', 'x', 'meta_ads', 'website']),
    );
    expect(dataset.content).toHaveLength(97);
  });
});

describe('sample content identity', () => {
  it('the same sample post merges across platforms with zero uploads', () => {
    const { dataset } = load('all');
    const byGroup = new Map<string, typeof dataset.content>();
    for (const c of dataset.content) byGroup.set(c.content_group_id, [...(byGroup.get(c.content_group_id) ?? []), c]);
    const multi = [...byGroup.values()].filter((g) => new Set(g.map((c) => c.platform)).size > 1);
    // The bundled sample repeats titles across sources on purpose, so the merge must be visible.
    expect(multi.length).toBeGreaterThanOrEqual(5);
    const widest = Math.max(...multi.map((g) => new Set(g.map((c) => c.platform)).size));
    expect(widest).toBeGreaterThanOrEqual(4);
  });
});
