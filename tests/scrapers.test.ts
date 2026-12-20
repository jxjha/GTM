import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDataset } from '../src/data/normalize';
import readXlsx from 'read-excel-file/node';
import { parseBytes, type SheetReader } from '../src/data/tables';

const reader: SheetReader = async (b) => (await readXlsx(Buffer.from(b as Uint8Array))) as never;

const load = async (dir: string, f: string) => parseBytes(f, new Uint8Array(readFileSync(`tests/fixtures/${dir}/${f}`)), reader);
const imp = async (dir: string, ...files: string[]) => buildDataset((await Promise.all(files.map((f) => load(dir, f)))).flat());

describe('Bright Data public samples, full files', () => {
  it.each([
    ['facebook-comments.csv', 'facebook', 100],
    ['instagram-comments.csv', 'instagram', 400],
    ['tiktok-comments.csv', 'tiktok', 200],
    ['x-posts.csv', 'x', 900],
  ])('%s imports as one table with every row', async (f, platform, minPosts) => {
    const tables = await load('brightdata/full', f);
    expect(tables.length).toBe(1);
    expect(tables[0].rows.length).toBe(1000);
    const { dataset, report } = buildDataset(tables);
    expect(report.skipped).toEqual([]);
    expect(new Set(dataset.content.map((c) => c.platform))).toEqual(new Set([platform]));
    expect(dataset.content.length).toBeGreaterThan(minPosts);
  });
});

describe('scraper datasets in JSON, NDJSON and .gz', () => {
  it.each([
    ['brightdata-instagram-posts.json', 'instagram', 12],
    ['brightdata-tiktok-posts.ndjson', 'tiktok', 10],
    ['brightdata-linkedin-posts.json.gz', 'linkedin', 8],
    ['brightdata-youtube-videos.json', 'youtube', 6],
    ['brightdata-facebook-posts.json', 'facebook', 7],
    ['brightdata-reddit-posts.json', 'reddit', 5],
    ['apify-instagram.json', 'instagram', 9],
    ['apify-tiktok.json', 'tiktok', 8],
  ])('%s', async (f, platform, posts) => {
    const { dataset, report } = await imp('scrapers', f);
    expect(report.skipped).toEqual([]);
    expect(report.imported[0]).toMatchObject({ platform, source: 'platform_export' });
    expect(dataset.content.length).toBe(posts);
    expect(dataset.content.every((c) => c.platform === platform && c.published_at.startsWith('2026-1'))).toBe(true);
    const m = dataset.metrics;
    expect(m.every((r) => r.likes > 0 && r.comments > 0)).toBe(true);
    expect(m.every((r) => r.engagements >= r.likes + r.comments)).toBe(true);
  });
  it('reads play counts as views and the account name', async () => {
    const { dataset } = await imp('scrapers', 'brightdata-tiktok-posts.ndjson');
    expect(dataset.metrics.every((r) => r.video_views >= 15000)).toBe(true);
    expect(dataset.metrics.every((r) => r.saves > 0 && r.shares > 0)).toBe(true);
    expect(dataset.content[0].account).toBe('acme');
  });
  it('reads Facebook nested like counts', async () => {
    const { dataset } = await imp('scrapers', 'brightdata-facebook-posts.json');
    expect(dataset.metrics.map((r) => r.likes).sort((a, b) => a - b)[0]).toBe(70);
  });
  it('reads Apify Instagram camelCase fields from an items wrapper', async () => {
    const { dataset } = await imp('scrapers', 'apify-instagram.json');
    expect(dataset.metrics.find((r) => r.likes === 200)).toBeTruthy();
    expect(dataset.content.some((c) => c.title.includes('Apify post'))).toBe(true);
  });
});

describe('Parquet', () => {
  it('reads a Parquet file of posts', async () => {
    const { parquetWriteBuffer } = await import('hyparquet-writer');
    const n = 5;
    const buf = parquetWriteBuffer({ columnData: [
      { name: 'url', data: Array.from({ length: n }, (_, i) => `https://www.instagram.com/p/P${i}/`), type: 'STRING' },
      { name: 'date_posted', data: Array.from({ length: n }, (_, i) => `2026-12-0${i + 1}T10:00:00Z`), type: 'STRING' },
      { name: 'likes', data: Array.from({ length: n }, (_, i) => 100 + i), type: 'INT32' },
      { name: 'num_comments', data: Array.from({ length: n }, (_, i) => 5 + i), type: 'INT32' },
      { name: 'description', data: Array.from({ length: n }, (_, i) => `Parquet post ${i}`), type: 'STRING' },
    ] });
    const tables = await parseBytes('posts.parquet', new Uint8Array(buf), reader);
    const { dataset, report } = buildDataset(tables);
    expect(report.imported[0]).toMatchObject({ platform: 'instagram' });
    expect(dataset.content.length).toBe(n);
    expect(dataset.metrics.map((r) => r.likes).sort()).toEqual([100, 101, 102, 103, 104]);
  });
});

describe('scheduler tools and account files', () => {
  it('splits a Sprout-style report by its Network column', async () => {
    const { dataset, report } = await imp('scrapers', 'sprout-post-performance.csv');
    expect(new Set(report.imported.map((i) => i.platform))).toEqual(new Set(['instagram', 'linkedin', 'facebook', 'x', 'tiktok']));
    expect(dataset.content.length).toBe(20);
    expect(dataset.metrics.every((r) => r.impressions >= 3000)).toBe(true);
  });
  it('reads a TikTok followers file as follower growth', async () => {
    const { dataset, report } = await imp('scrapers', 'tiktok-total-followers.csv');
    expect(report.imported[0]).toMatchObject({ platform: 'tiktok' });
    expect(dataset.accounts!.length).toBe(29);
    expect(dataset.accounts!.at(-1)).toMatchObject({ platform: 'tiktok', followers: 6070 });
  });
});
