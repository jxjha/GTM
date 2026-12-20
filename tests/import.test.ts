import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { fetchMetaAds, conversionsOf, validateAccountId } from '../src/connectors/meta';
import { themeOf } from '../src/core/themes';
import { buildDataset, detectSource, mergeDatasets } from '../src/data/normalize';
import { parseCsvText } from '../src/data/tables';
import { toProtoData } from '../src/proto/adapter';
import { mockDataset } from './fixtures';

let all: Awaited<ReturnType<typeof mockDataset>>;
beforeAll(async () => {
  all = await mockDataset();
});

describe('mock workbook import', () => {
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
  it('imports competitor posts and leads', () => {
    expect(all.dataset.competitors!.length).toBe(18);
    expect(all.dataset.leads!.length).toBe(26);
  });
  it('re-import keeps a stage edited by the user', () => {
    const edited = { ...all.dataset, leads: all.dataset.leads!.map((l, i) => (i === 0 ? { ...l, stage: 'Qualified' as const } : l)) };
    const merged = mergeDatasets(edited, all.dataset);
    expect(merged.leads!.find((l) => l.lead_id === all.dataset.leads![0].lead_id)!.stage).toBe('Qualified');
    expect(merged.leads).toHaveLength(26);
  });
});

describe('themes (the prototype vocabulary)', () => {
  it.each([
    ['Q1 product launch teaser', 'Product launch'],
    ['Customer story: Nordwind GmbH', 'Customer story'],
    ['How-to: GTM metrics that matter', 'How-to / education'],
    ['Webinar: multi-channel reporting', 'Webinar promo'],
    ['Behind the scenes: build week', 'Behind the scenes'],
    ['Blog: why summed reach is wrong', 'Thought leadership'],
    ['Meme: dashboard fatigue', 'Humor'],
    ['Hiring: we are growing', 'Hiring'],
    ['Full demo walkthrough', 'Product demo'],
    ['Retargeting: book a demo', 'Retargeting offer'],
    ['zzz', 'Other'],
  ])('%s -> %s', (title, theme) => expect(themeOf(title)).toBe(theme));
});

describe('interface data adapter', () => {
  it('shapes the unified dataset the way the interface reads it', () => {
    const d = toProtoData(all.dataset);
    expect(d.m[0]).toHaveLength(14); // 11 metrics + id, date, per-row availability bits
    expect(d.content[0]).toHaveProperty('g');
    expect(d.leads).toHaveLength(26);
    expect(d.comp).toHaveLength(18);
    expect(d.themeByGroup[all.dataset.content.find((c) => c.title.startsWith('Meme'))!.content_group_id]).toBe('Humor');
  });
});

const fx = (n: string) => parseCsvText(n, readFileSync(`tests/fixtures/brightdata/${n}.csv`, 'utf8'));

describe('Bright Data public dataset samples (github.com/luminati-io/Social-media-dataset-samples)', () => {
  it('recognises each file by its columns', () => {
    expect(detectSource(fx('x-posts')[0])).toBe('x_posts');
    expect(detectSource(fx('instagram-comments')[0])).toBe('instagram_comments');
    expect(detectSource(fx('facebook-comments')[0])).toBe('facebook_comments');
    expect(detectSource(fx('tiktok-comments')[0])).toBe('tiktok_comments');
  });
  it('X: one post per row with views as impressions, and no account names imported', () => {
    const { dataset, report } = buildDataset(fx('x-posts'));
    expect(report.imported[0].source).toBe('x_posts');
    expect(dataset.content.length).toBeGreaterThan(40);
    expect(dataset.content.every((c) => c.platform === 'x')).toBe(true);
    expect(dataset.metrics.some((m) => m.impressions > 0 && m.engagements > 0)).toBe(true);
    expect(dataset.metrics.every((m) => /^\d{4}-\d{2}-\d{2}$/.test(m.date))).toBe(true);
    expect(JSON.stringify(dataset)).not.toContain('"user_posted"');
  });
  it.each([['instagram-comments', 'instagram'], ['facebook-comments', 'facebook'], ['tiktok-comments', 'tiktok']])('%s: comments roll up to one post per post_id', (file, platform) => {
    const rows = fx(file)[0].rows.length;
    const { dataset, report } = buildDataset(fx(file));
    expect(dataset.content.length).toBeGreaterThan(0);
    expect(dataset.content.length).toBeLessThan(rows);
    expect(dataset.content.every((c) => c.platform === platform)).toBe(true);
    const comments = dataset.metrics.reduce((a, m) => a + m.comments, 0);
    expect(comments).toBeGreaterThan(0);
    expect(comments).toBeLessThanOrEqual(rows);
    expect(dataset.metrics.every((m) => m.impressions === 0)).toBe(true);
    expect(report.warnings.join(' ')).toMatch(/no impressions/);
    expect(new Set(dataset.content.map((c) => c.title)).size).toBe(dataset.content.length); // distinct posts never merge by title
  });
  it('mixed platforms import together and merge into one dataset', () => {
    const { dataset } = buildDataset([...fx('x-posts'), ...fx('tiktok-comments'), ...fx('facebook-comments')]);
    expect(new Set(dataset.content.map((c) => c.platform))).toEqual(new Set(['x', 'tiktok', 'facebook']));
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
