import { readFileSync } from 'node:fs';
import readXlsx from 'read-excel-file/node';
import { describe, expect, it } from 'vitest';
import { normHeader, parseNum, parseWhen, readPlatformExport } from '../src/data/exports';
import { buildDataset } from '../src/data/normalize';
import { decodeText, parseBytes, type SheetReader } from '../src/data/tables';

const reader: SheetReader = async (b) => (await readXlsx(Buffer.from(b as Uint8Array))) as never;
const load = async (f: string) => parseBytes(f, new Uint8Array(readFileSync(`tests/fixtures/exports/${f}`)), reader);
const imp = async (...files: string[]) => buildDataset((await Promise.all(files.map(load))).flat());

describe('value parsing', () => {
  it.each([
    ['1,234', 1234], ['1.234', 1234], ['1.234,56', 1234.56], ['12,5', 12.5], ['€1,234.50', 1234.5], ['4.2%', 4.2], ['1.2K', 1200], ['-', null], ['', null], [' 87 ', 87], ['3 450', 3450],
  ])('number %s', (v, n) => expect(parseNum(v)).toBe(n));
  it.each([
    ['12/18/2026 09:30', '2026-12-18', 9], ['18/12/2026', '2026-12-18', null], ['18.12.2026', '2026-12-18', null], ['Dec 18, 2026', '2026-12-18', null],
    ['Wed, Dec 16, 2026', '2026-12-16', null], ['2026-12-18 14:05 +0000', '2026-12-18', 14], ['20261218', '2026-12-18', null], ['18 December 2026', '2026-12-18', null],
    ['Dec 18, 2026, 3:15 PM', '2026-12-18', 15], [46374, '2026-12-18', null],
  ])('date %s', (v, d, h) => expect(parseWhen(v)).toEqual({ date: d, hour: h }));
  it('reads a month-day date with no year as the most recent such day', () => {
    expect(parseWhen('December 18', false, new Date('2026-12-20'))?.date).toBe('2026-12-18');
    expect(parseWhen('December 30', false, new Date('2026-12-20'))?.date).toBe('2025-12-30');
  });
  it('skips Lifetime and Total', () => expect(parseWhen('Lifetime')).toBeNull());
  it('normalises headers', () => expect(normHeader('Amount spent (EUR)')).toBe('amount spent eur'));
  it('decodes UTF-16 with BOM', () => expect(decodeText(new Uint8Array([0xff, 0xfe, 0x41, 0, 0x42, 0]))).toBe('AB'));
});

describe('real platform exports', () => {
  it('Meta Business Suite, Instagram: views stand in for impressions, Lifetime rows dated by publish time', async () => {
    const { dataset, report } = await imp('meta-business-suite-instagram.csv');
    expect(report.imported[0]).toMatchObject({ platform: 'instagram', source: 'platform_export' });
    expect(dataset.content.every((c) => c.platform === 'instagram')).toBe(true);
    const m = dataset.metrics[0];
    expect(m.impressions).toBeGreaterThan(900); // "9,123" parsed with its thousands comma
    expect(m.engagements).toBe(m.likes + m.comments + m.shares + m.saves);
    expect(dataset.content.some((c) => c.format === 'REEL')).toBe(true);
    expect(dataset.content.every((c) => typeof c.published_hour === 'number')).toBe(true);
    expect(dataset.content[0].caption).toMatch(/#/);
    expect(report.imported[0].notes!.join(' ')).toMatch(/Lifetime/);
  });
  it('Meta Business Suite, Facebook: detected from Page columns, reactions as likes, total clicks', async () => {
    const { dataset, report } = await imp('meta-business-suite-facebook.csv');
    expect(report.imported[0].platform).toBe('facebook');
    expect(dataset.metrics.every((m) => m.clicks > 0 || m.clicks === 0)).toBe(true);
    expect(dataset.metrics[0].engagements).toBeGreaterThan(0);
  });
  it('LinkedIn Page analytics (.xls, BIFF8): reads All posts past the banner row and skips the account-level Metrics sheet', async () => {
    const tables = await load('linkedin-page-content.xls');
    expect(tables.map((t) => t.name)).toEqual(['linkedin-page-content · Metrics', 'linkedin-page-content · All posts']);
    const { dataset, report } = buildDataset(tables);
    expect(report.skipped[0].reason).toMatch(/Account-level/);
    expect(report.imported[0].platform).toBe('linkedin');
    expect(dataset.content.length).toBe(14);
    expect(dataset.content.some((c) => c.channel_type === 'paid')).toBe(true); // "Sponsored" post type
    expect(dataset.content.some((c) => c.title.includes('é€'))).toBe(true); // unicode survives the old format
    const m = dataset.metrics[0];
    expect(m.engagements).toBe(m.likes + m.comments + m.shares + m.clicks);
  });
  it('LinkedIn creator analytics (.xlsx): joins the two side-by-side TOP POSTS tables by post URL', async () => {
    const { dataset, report } = await imp('linkedin-creator-analytics.xlsx');
    const top = report.imported.find((i) => /TOP POSTS/.test(i.table))!;
    expect(top.platform).toBe('linkedin');
    expect(dataset.content.length).toBe(12);
    expect(dataset.metrics.every((m) => m.impressions > 0 && m.engagements > 0)).toBe(true);
    expect(report.skipped.map((s) => s.table).join()).toMatch(/ENGAGEMENT/);
  });
  it('LinkedIn Campaign Manager: UTF-16, tabs, banner rows, paid campaigns per day', async () => {
    const { dataset, report } = await imp('linkedin-campaign-manager.csv');
    expect(report.imported[0]).toMatchObject({ platform: 'linkedin' });
    expect(dataset.content.length).toBe(2);
    expect(dataset.content.every((c) => c.channel_type === 'paid')).toBe(true);
    expect(dataset.metrics.length).toBe(28);
    expect(dataset.metrics.every((m) => m.spend > 0 && m.impressions > 0)).toBe(true);
  });
  it('YouTube Studio zip: Table data without the Total row, Chart data per day, Totals skipped', async () => {
    const tables = await load('youtube-studio-export.zip');
    expect(tables.length).toBe(3);
    const { dataset, report } = buildDataset(tables);
    expect(dataset.content.every((c) => c.platform === 'youtube')).toBe(true);
    expect(dataset.content.length).toBe(6);
    expect(dataset.content.some((c) => c.format === 'short')).toBe(true);
    expect(report.imported.find((i) => /Table data/.test(i.table))!.notes!.join(' ')).toMatch(/Total/);
    expect(report.skipped.some((s) => /Totals/.test(s.table))).toBe(true);
  });
  it('TikTok Studio: Video Posts with year-less dates; Last 7 days is account-level', async () => {
    const { dataset, report } = await imp('tiktok-Video Posts.csv', 'tiktok-Last 7 days.csv');
    expect(dataset.content.length).toBe(14);
    expect(dataset.content.every((c) => c.platform === 'tiktok' && c.format === 'VIDEO')).toBe(true);
    expect(dataset.metrics.every((m) => /^20\d\d-12-/.test(m.date) || /^20\d\d-11-/.test(m.date))).toBe(true);
    expect(report.skipped[0].reason).toMatch(/Account-level/);
  });
  it('X analytics: the classic tweet activity export and the newer content export', async () => {
    const { dataset, report } = await imp('tweet_activity_metrics_acmegtm_20261121_20261218_en.csv', 'account_analytics_content_2026-11-21_2026-12-18.csv');
    expect(report.imported.map((i) => i.platform)).toEqual(['x', 'x']);
    expect(dataset.content.length).toBe(14 + 9);
    expect(dataset.content.filter((c) => c.published_hour !== null && c.published_hour !== undefined).length).toBe(14);
    const newer = dataset.metrics.find((m) => m.content_id.startsWith('x:19'))!;
    expect(newer.impressions).toBeGreaterThan(999);
  });
  it('Meta Ads Manager: English report with a Day breakdown, and a German semicolon export with decimal commas', async () => {
    const { dataset, report } = await imp('meta-ads-manager-report.csv', 'Meta-Ads-Bericht-EU.csv');
    expect(report.imported.map((i) => i.platform)).toEqual(['meta_ads', 'meta_ads']);
    const de = dataset.metrics.filter((m) => m.content_id.includes('product tour'));
    expect(de.length).toBe(10);
    expect(de.every((m) => m.spend > 999 && m.spend < 1401 && m.impressions > 2999)).toBe(true);
    expect(dataset.metrics.every((m) => m.channel_type === 'paid')).toBe(true);
  });
  it('GA4: comment header skipped, Date dimension read, pages become Website content', async () => {
    const { dataset, report } = await imp('ga4-pages-and-screens.csv');
    expect(report.imported[0].platform).toBe('website');
    expect(dataset.content.map((c) => c.title).sort()).toEqual(['/', '/blog/summed-reach-is-wrong', '/demo', '/pricing']);
    expect(dataset.metrics.length).toBe(56);
    expect(report.skipped.length + report.imported.length).toBe(2); // the totals block is its own table
  });
  it('every file at once: one dataset across platforms with a receipt per table', async () => {
    const { dataset, report } = await imp('meta-business-suite-instagram.csv', 'meta-business-suite-facebook.csv', 'linkedin-page-content.xls', 'youtube-studio-export.zip', 'tiktok-Video Posts.csv', 'account_analytics_content_2026-11-21_2026-12-18.csv', 'meta-ads-manager-report.csv', 'ga4-pages-and-screens.csv');
    expect(new Set(dataset.content.map((c) => c.platform))).toEqual(new Set(['instagram', 'facebook', 'linkedin', 'youtube', 'tiktok', 'x', 'meta_ads', 'website']));
    for (const i of report.imported) expect(i.from && i.to && i.posts).toBeTruthy();
  });
  it('unknown files are skipped with a reason, never guessed', () => {
    const r = readPlatformExport({ name: 'misc', columns: ['Name', 'Score'], rows: [{ Name: 'a', Score: 1 }] });
    expect('skip' in r).toBe(true);
  });
});

describe('lifetime and daily files for the same posts', () => {
  it('YouTube Table data + Chart data: views come from the daily file only, likes from the lifetime file', async () => {
    const tables = await load('youtube-studio-export.zip');
    const { dataset } = buildDataset(tables);
    const chart = tables.find((t) => /Chart data/.test(t.name))!;
    const dailyViews = chart.rows.reduce((a, r) => a + Number(r.Views), 0);
    expect(dataset.metrics.reduce((a, m) => a + m.video_views, 0)).toBe(dailyViews);
    expect(dataset.metrics.reduce((a, m) => a + m.likes, 0)).toBeGreaterThan(0);
  });
  it('a day that only has daily views does not claim to have likes (so rates show n/a, not 0)', async () => {
    const { dataset } = buildDataset(await load('youtube-studio-export.zip'));
    const viewsOnly = dataset.metrics.filter((m) => m.likes === 0 && m.engagements === 0 && m.video_views > 0);
    expect(viewsOnly.length).toBeGreaterThan(0);
    expect(viewsOnly.every((m) => m.avail && !m.avail.includes('engagements') && m.avail.includes('video_views'))).toBe(true);
    const publishDays = dataset.metrics.filter((m) => m.likes > 0);
    expect(publishDays.every((m) => m.avail?.includes('engagements') && m.avail.includes('impressions'))).toBe(true);
  });
  it('Facebook titles come from the description when the Title column is empty', async () => {
    const { dataset } = await imp('meta-business-suite-facebook.csv');
    expect(dataset.content.every((c) => !/^Facebook post/.test(c.title))).toBe(true);
  });
});
