/**
 * "Continue with Google": YouTube channel (videos and subscribers) and Google Analytics 4 (pages), read-only.
 * Uses Google Identity Services' token client, which signs in from the browser alone: no server, no client secret.
 */
import { bearerGet, daysAgo, isoDay, loadScript, table, timeoutSignal, type ConnectResult, type Get } from './oauth';

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
  'https://www.googleapis.com/auth/analytics.readonly',
];
const HOSTS = ['www.googleapis.com', 'youtubeanalytics.googleapis.com', 'analyticsadmin.googleapis.com', 'analyticsdata.googleapis.com'];

type TokenResp = { access_token?: string; error?: string; error_description?: string; scope?: string };
type GIS = { accounts: { oauth2: { initTokenClient: (o: Record<string, unknown>) => { requestAccessToken: (o?: Record<string, unknown>) => void }; revoke: (t: string, cb?: () => void) => void } } };

export async function googleSignIn(clientId: string): Promise<{ token: string; scopes: string }> {
  await loadScript('https://accounts.google.com/gsi/client');
  const g = (window as unknown as { google: GIS }).google;
  return new Promise((res, rej) => {
    const client = g.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_SCOPES.join(' '),
      include_granted_scopes: true,
      callback: (r: TokenResp) => (r.access_token ? res({ token: r.access_token, scopes: r.scope ?? '' }) : rej(new Error(r.error_description || r.error || 'Google sign-in failed.'))),
      error_callback: (e: { type?: string; message?: string }) => rej(new Error(e.type === 'popup_closed' ? 'The Google window was closed before signing in.' : e.message || 'Google sign-in failed.')),
    });
    client.requestAccessToken({ prompt: '' });
  });
}
/** Forget the grant on Google's side too. */
export function googleSignOut(token: string) {
  const g = (window as unknown as { google?: GIS }).google;
  g?.accounts.oauth2.revoke(token);
}

type Channel = { id: string; snippet?: { title?: string; publishedAt?: string }; contentDetails?: { relatedPlaylists?: { uploads?: string } }; statistics?: { subscriberCount?: string } };
type Report = { columnHeaders?: { name: string }[]; rows?: (string | number)[][] };
const cols = (r: Report) => Object.fromEntries((r.columnHeaders ?? []).map((h, i) => [h.name, i]));

/** Videos with lifetime counts (dated by publish day, like the YouTube Studio export) and daily subscriber totals. */
export async function readYouTube(get: Get, days = 90, today = new Date()): Promise<ConnectResult> {
  const ch = ((await get('https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&mine=true')) as { items?: Channel[] }).items?.[0];
  if (!ch) return { tables: [], notes: ['This Google account has no YouTube channel.'] };
  const name = ch.snippet?.title || 'YouTube channel';
  const uploads = ch.contentDetails?.relatedPlaylists?.uploads;
  const ids: string[] = [];
  let page = '';
  for (let i = 0; uploads && i < 6; i++) {
    const r = (await get(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId=${encodeURIComponent(uploads)}${page ? `&pageToken=${page}` : ''}`)) as { items?: { contentDetails?: { videoId?: string } }[]; nextPageToken?: string };
    for (const it of r.items ?? []) if (it.contentDetails?.videoId) ids.push(it.contentDetails.videoId);
    if (!r.nextPageToken) break;
    page = r.nextPageToken;
  }
  type Video = { id: string; snippet?: { title?: string; publishedAt?: string }; statistics?: { viewCount?: string; likeCount?: string; commentCount?: string }; contentDetails?: { duration?: string } };
  const videos: Video[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const r = (await get(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${ids.slice(i, i + 50).join(',')}`)) as { items?: Video[] };
    videos.push(...(r.items ?? []));
  }
  // shares only come from YouTube Analytics; lifetime totals per video
  const shares: Record<string, number> = {};
  try {
    const start = (ch.snippet?.publishedAt ?? '2005-04-23').slice(0, 10);
    const r = (await get(`https://youtubeanalytics.googleapis.com/v2/reports?ids=channel==MINE&startDate=${start}&endDate=${isoDay(today)}&metrics=shares&dimensions=video&sort=-shares&maxResults=200`)) as Report;
    const c = cols(r);
    for (const row of r.rows ?? []) shares[String(row[c.video])] = Number(row[c.shares]) || 0;
  } catch { /* the channel may not have Analytics access; counts still work */ }
  const rows = videos.map((v) => ({
    'Video ID': v.id, URL: `https://www.youtube.com/watch?v=${v.id}`, 'Video title': v.snippet?.title ?? '', 'Video publish time': v.snippet?.publishedAt ?? '', Channel: name,
    Views: Number(v.statistics?.viewCount) || 0, Likes: Number(v.statistics?.likeCount) || 0, Comments: Number(v.statistics?.commentCount) || 0, Shares: shares[v.id] ?? '',
  }));
  const tables = rows.length ? [table(`YouTube · ${name}`, ['Video ID', 'URL', 'Video title', 'Video publish time', 'Channel', 'Views', 'Likes', 'Comments', 'Shares'], rows)] : [];
  const notes: string[] = [];
  if (!rows.length) notes.push(`${name} has no public uploads yet.`);

  // subscribers per day: today's total, walked back with the daily gains and losses
  const now = Number(ch.statistics?.subscriberCount);
  try {
    const r = (await get(`https://youtubeanalytics.googleapis.com/v2/reports?ids=channel==MINE&startDate=${daysAgo(days, today)}&endDate=${isoDay(today)}&metrics=subscribersGained,subscribersLost&dimensions=day&sort=day`)) as Report;
    const c = cols(r), daily = (r.rows ?? []).map((x) => ({ d: String(x[c.day]), n: (Number(x[c.subscribersGained]) || 0) - (Number(x[c.subscribersLost]) || 0) }));
    if (daily.length && Number.isFinite(now)) {
      let run = now;
      const acc: Record<string, unknown>[] = [];
      for (let i = daily.length - 1; i >= 0; i--) { acc.unshift({ Date: daily[i].d, Account: name, Subscribers: run }); run -= daily[i].n; }
      tables.push(table(`YouTube subscribers · ${name}`, ['Date', 'Account', 'Subscribers'], acc));
    }
  } catch { notes.push('YouTube did not share daily subscriber numbers, so follower growth is not shown for this channel.'); }
  return { tables, notes };
}

/** Page views, users and key events per page per day, for each GA4 property the account can read (up to 3). */
export async function readGA4(get: Get, post: (url: string, body: unknown) => Promise<unknown>, days = 90): Promise<ConnectResult> {
  const sums = ((await get('https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=50')) as { accountSummaries?: { propertySummaries?: { property: string; displayName?: string }[] }[] }).accountSummaries ?? [];
  const props = sums.flatMap((a) => a.propertySummaries ?? []).slice(0, 3);
  if (!props.length) return { tables: [], notes: ['No Google Analytics 4 property on this account.'] };
  const tables = [];
  for (const p of props) {
    const r = (await post(`https://analyticsdata.googleapis.com/v1beta/${p.property}:runReport`, {
      dateRanges: [{ startDate: `${days}daysAgo`, endDate: 'today' }],
      dimensions: [{ name: 'date' }, { name: 'pagePath' }, { name: 'pageTitle' }],
      metrics: [{ name: 'screenPageViews' }, { name: 'totalUsers' }, { name: 'keyEvents' }],
      limit: 25000,
    })) as { rows?: { dimensionValues: { value: string }[]; metricValues: { value: string }[] }[] };
    const rows = (r.rows ?? []).map((x) => ({ Date: x.dimensionValues[0].value, 'Page path': x.dimensionValues[1].value, 'Page title': x.dimensionValues[2].value, Views: Number(x.metricValues[0].value) || 0, 'Total users': Number(x.metricValues[1].value) || 0, 'Key events': Number(x.metricValues[2].value) || 0 }));
    if (rows.length) tables.push(table(`GA4 · ${p.displayName || p.property}`, ['Date', 'Page path', 'Page title', 'Views', 'Total users', 'Key events'], rows));
  }
  return { tables, notes: tables.length ? [] : ['Google Analytics returned no page views for the last ' + days + ' days.'] };
}

/** Sign in, then read every Google source the person granted. Partial results are kept; failures become notes. */
export async function connectGoogle(clientId: string, days = 90, fetchImpl: typeof fetch = fetch): Promise<ConnectResult & { token: string }> {
  const { token, scopes } = await googleSignIn(clientId);
  const get = bearerGet(token, HOSTS, fetchImpl);
  const post = async (url: string, body: unknown) => {
    const u = new URL(url); if (u.protocol !== 'https:' || !HOSTS.includes(u.hostname)) throw new Error('Refused to send your sign-in to another site.');
    const res = await fetchImpl(url, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer', signal: timeoutSignal() });
    const b = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    if (!res.ok || b.error) throw new Error((b.error?.message ?? `request failed (${res.status})`).slice(0, 180));
    return b;
  };
  const out: ConnectResult = { tables: [], notes: [] };
  const granted = (s: string) => !scopes || scopes.includes(s);
  for (const [label, ok, fn] of [
    ['YouTube', granted('youtube.readonly'), () => readYouTube(get, days)],
    ['Google Analytics', granted('analytics.readonly'), () => readGA4(get, post, days)],
  ] as const) {
    if (!ok) { out.notes.push(`${label} was not allowed in the Google window, so it was skipped.`); continue; }
    try { const r = await fn(); out.tables.push(...r.tables); out.notes.push(...r.notes); } catch (e) { out.notes.push(`${label}: ${e instanceof Error ? e.message : String(e)}`); }
  }
  return { ...out, token };
}
