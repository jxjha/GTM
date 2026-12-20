import { describe, expect, it } from 'vitest';
import { readFacebookAll } from '../src/connectors/facebook';
import { readGA4, readYouTube } from '../src/connectors/google';
import { bearerGet } from '../src/connectors/oauth';
import { buildDataset } from '../src/data/normalize';

const TODAY = new Date('2026-12-20T12:00:00Z');
type Route = [RegExp, unknown];
const router = (routes: Route[]) => async (url: string) => {
  for (const [re, body] of routes) if (re.test(url)) return typeof body === 'function' ? (body as (u: string) => unknown)(url) : body;
  throw new Error('unexpected ' + url);
};
const fakeFetch = (routes: Route[], seen: string[] = []): typeof fetch => (async (url: string, init?: RequestInit) => {
  seen.push(`${url} ${(init?.headers as Record<string, string>)?.authorization ?? ''}`);
  try { return new Response(JSON.stringify(await router(routes)(String(url))), { status: 200 }); }
  catch { return new Response(JSON.stringify({ error: { message: 'Unsupported metric', code: 100 } }), { status: 400 }); }
}) as typeof fetch;

describe('Google sign-in readers', () => {
  it('turns a YouTube channel into posts and subscriber growth', async () => {
    const get = router([
      [/youtube\/v3\/channels/, { items: [{ id: 'UC1', snippet: { title: 'Acme', publishedAt: '2020-01-01T00:00:00Z' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } }, statistics: { subscriberCount: '1200' } }] }],
      [/playlistItems/, { items: [{ contentDetails: { videoId: 'v1' } }, { contentDetails: { videoId: 'v2' } }] }],
      [/youtube\/v3\/videos/, { items: [
        { id: 'v1', snippet: { title: 'Launch demo', publishedAt: '2026-12-02T10:00:00Z' }, statistics: { viewCount: '5000', likeCount: '300', commentCount: '40' } },
        { id: 'v2', snippet: { title: 'How we price', publishedAt: '2026-12-10T15:00:00Z' }, statistics: { viewCount: '2100', likeCount: '120', commentCount: '9' } },
      ] }],
      [/dimensions=video/, { columnHeaders: [{ name: 'video' }, { name: 'shares' }], rows: [['v1', 25], ['v2', 4]] }],
      [/dimensions=day/, { columnHeaders: [{ name: 'day' }, { name: 'subscribersGained' }, { name: 'subscribersLost' }], rows: [['2026-12-18', 12, 2], ['2026-12-19', 8, 0], ['2026-12-20', 5, 1]] }],
    ]);
    const r = await readYouTube(get, 90, TODAY);
    const { dataset, report } = buildDataset(r.tables);
    expect(report.imported.map((i) => i.platform)).toEqual(['youtube', 'youtube']);
    expect(dataset.content.map((c) => c.title).sort()).toEqual(['How we price', 'Launch demo']);
    const m = dataset.metrics.find((x) => x.content_id.endsWith('v1'))!;
    expect(m).toMatchObject({ likes: 300, comments: 40, shares: 25, video_views: 5000 });
    expect(dataset.accounts!.map((a) => a.followers)).toEqual([1188, 1196, 1200]);
  });

  it('reads GA4 pages per day as website traffic', async () => {
    const get = router([[/accountSummaries/, { accountSummaries: [{ propertySummaries: [{ property: 'properties/1', displayName: 'acme.com' }] }] }]]);
    const post = async () => ({ rows: [
      { dimensionValues: [{ value: '20261218' }, { value: '/pricing' }, { value: 'Pricing' }], metricValues: [{ value: '420' }, { value: '300' }, { value: '6' }] },
      { dimensionValues: [{ value: '20261219' }, { value: '/pricing' }, { value: 'Pricing' }], metricValues: [{ value: '380' }, { value: '260' }, { value: '4' }] },
    ] });
    const r = await readGA4(get, post, 90);
    const { dataset, report } = buildDataset(r.tables);
    expect(report.imported[0]).toMatchObject({ platform: 'website' });
    expect(dataset.metrics.reduce((t, x) => t + x.impressions, 0)).toBe(800);
  });
});

describe('Facebook sign-in reader', () => {
  const routes: Route[] = [
    [/\/me\/accounts/, { data: [{ id: 'p1', name: 'Acme', access_token: 'PAGE', instagram_business_account: { id: 'ig1', username: 'acme', followers_count: 5000 } }] }],
    [/\/p1\/posts/, { data: [{ id: 'p1_1', message: 'Event recap', created_time: '2026-12-05T09:00:00+0000', permalink_url: 'https://www.facebook.com/acme/posts/1', shares: { count: 3 }, reactions: { summary: { total_count: 40 } }, comments: { summary: { total_count: 6 } } }] }],
    [/\/ig1\/media/, { data: [
      { id: 'm1', caption: 'Reel #launch', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/A/', timestamp: '2026-12-08T18:00:00+0000', like_count: 210, comments_count: 14 },
      { id: 'm2', caption: 'Carousel', media_type: 'CAROUSEL_ALBUM', permalink: 'https://www.instagram.com/p/B/', timestamp: '2026-12-12T08:00:00+0000', like_count: 90, comments_count: 5 },
    ] }],
    [/\/m1\/insights\?metric=reach,saved,shares,views/, { data: [{ name: 'reach', values: [{ value: 3000 }] }, { name: 'saved', values: [{ value: 20 }] }, { name: 'shares', values: [{ value: 11 }] }, { name: 'views', values: [{ value: 5200 }] }] }],
    [/\/m2\/insights\?metric=reach,saved$/, { data: [{ name: 'reach', values: [{ value: 1500 }] }, { name: 'saved', values: [{ value: 7 }] }] }],
    [/\/ig1\/insights\?metric=follower_count/, { data: [{ values: [{ value: 10, end_time: '2026-12-19T08:00:00+0000' }, { value: 15, end_time: '2026-12-20T08:00:00+0000' }] }] }],
    [/\/me\/adaccounts/, { data: [] }],
  ];

  it('reads pages, Instagram posts with insights, and follower growth', async () => {
    const seen: string[] = [];
    const r = await readFacebookAll('USER', '', 90, fakeFetch(routes, seen), TODAY);
    const { dataset, report } = buildDataset(r.tables);
    expect(new Set(report.imported.map((i) => i.platform))).toEqual(new Set(['facebook', 'instagram']));
    const reel = dataset.metrics.find((x) => x.content_id.endsWith('m1'))!;
    expect(reel).toMatchObject({ likes: 210, comments: 14, saves: 20, shares: 11, reach: 3000 });
    expect(reel.impressions).toBe(5200);
    const carousel = dataset.metrics.find((x) => x.content_id.endsWith('m2'))!;
    expect(carousel.saves).toBe(7); // fell back to the smaller metric set
    expect(dataset.accounts!.map((a) => a.followers)).toEqual([4985, 5000]);
    // the page's own token is used for page posts, the user token elsewhere
    expect(seen.find((s) => s.includes('/p1/posts'))).toMatch(/Bearer PAGE$/);
    expect(seen.find((s) => s.includes('/ig1/media'))).toMatch(/Bearer USER$/);
  });

  it('only asks for what was granted', async () => {
    const seen: string[] = [];
    await readFacebookAll('USER', 'pages_show_list,pages_read_engagement', 90, fakeFetch(routes, seen), TODAY);
    expect(seen.some((s) => s.includes('/ig1/'))).toBe(false);
    expect(seen.some((s) => s.includes('adaccounts'))).toBe(false);
  });
});

describe('token safety', () => {
  it('never sends a token to another host', async () => {
    const get = bearerGet('T', ['graph.facebook.com'], (async () => new Response('{}')) as typeof fetch);
    await expect(get('https://evil.example.com/x')).rejects.toThrow(/another site/);
  });
});
