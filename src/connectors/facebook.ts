/**
 * "Continue with Facebook": Instagram professional accounts, Facebook pages and Meta ad accounts, read-only.
 * Facebook Login for the web returns a user token to the browser; page tokens come from /me/accounts. No server.
 */
import { fetchMetaAds } from './meta';
import { bearerGet, daysAgo, isoDay, loadScript, table, type ConnectResult, type Get } from './oauth';

export const META_SCOPES = ['pages_show_list', 'pages_read_engagement', 'read_insights', 'instagram_basic', 'instagram_manage_insights', 'ads_read'];
const GRAPH = 'https://graph.facebook.com/v21.0';

type FBSdk = {
  init: (o: Record<string, unknown>) => void;
  login: (cb: (r: { authResponse?: { accessToken: string; grantedScopes?: string }; status?: string }) => void, o: Record<string, unknown>) => void;
  logout: (cb?: () => void) => void;
};
let inited = '';
export async function facebookSignIn(appId: string): Promise<{ token: string; scopes: string }> {
  await loadScript('https://connect.facebook.net/en_US/sdk.js');
  const FB = (window as unknown as { FB: FBSdk }).FB;
  if (inited !== appId) { FB.init({ appId, version: 'v21.0', cookie: false, xfbml: false, status: false }); inited = appId; }
  return new Promise((res, rej) => FB.login((r) => {
    if (r.authResponse?.accessToken) res({ token: r.authResponse.accessToken, scopes: r.authResponse.grantedScopes ?? '' });
    else rej(new Error('The Facebook window was closed before signing in.'));
  }, { scope: META_SCOPES.join(','), return_scopes: true, auth_type: 'rerequest' }));
}
export function facebookSignOut() {
  (window as unknown as { FB?: FBSdk }).FB?.logout();
}

type Paged<T> = { data?: T[]; paging?: { next?: string } };
async function all<T>(get: Get, url: string, max = 3): Promise<T[]> {
  const out: T[] = [];
  let next: string | undefined = url;
  for (let i = 0; next && i < max; i++) {
    const r = (await get(next)) as Paged<T>;
    out.push(...(r.data ?? []));
    next = r.paging?.next && new URL(r.paging.next).protocol === 'https:' && new URL(r.paging.next).hostname === 'graph.facebook.com' ? r.paging.next : undefined;
  }
  return out;
}

type Page = { id: string; name: string; access_token?: string; instagram_business_account?: { id: string; username?: string; followers_count?: number } };
type Media = { id: string; caption?: string; media_type?: string; media_product_type?: string; permalink?: string; timestamp?: string; like_count?: number; comments_count?: number };

/** Posts of one Instagram professional account, in Meta Business Suite export columns, plus daily follower totals. */
export async function readInstagram(get: Get, ig: NonNullable<Page['instagram_business_account']>, days = 90, today = new Date(), maxPosts = 60): Promise<ConnectResult> {
  const user = ig.username ? `@${ig.username}` : ig.id;
  const media = (await all<Media>(get, `${GRAPH}/${ig.id}/media?fields=id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count&limit=50`, 2)).slice(0, maxPosts);
  const rows: Record<string, unknown>[] = [];
  for (const m of media) {
    const ins: Record<string, number> = {};
    for (const metrics of ['reach,saved,shares,views,total_interactions', 'reach,saved']) {
      try {
        const r = (await get(`${GRAPH}/${m.id}/insights?metric=${metrics}`)) as { data?: { name: string; values?: { value: number }[] }[] };
        for (const d of r.data ?? []) ins[d.name] = Number(d.values?.[0]?.value) || 0;
        break;
      } catch { /* some metrics do not exist for every media type: try the smaller set */ }
    }
    const type = m.media_product_type === 'REELS' ? 'IG reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'IG carousel' : m.media_type === 'VIDEO' ? 'IG video' : 'IG image';
    rows.push({
      'Post ID': m.id, 'Account username': ig.username ?? '', Description: m.caption ?? '', 'Publish time': m.timestamp ?? '', Permalink: m.permalink ?? '', 'Post type': type,
      Views: ins.views ?? '', Reach: ins.reach ?? '', Likes: m.like_count ?? 0, Comments: m.comments_count ?? 0, Shares: ins.shares ?? '', Saves: ins.saved ?? '',
    });
  }
  const tables = rows.length ? [table(`Instagram ${user}`, ['Post ID', 'Account username', 'Description', 'Publish time', 'Permalink', 'Post type', 'Views', 'Reach', 'Likes', 'Comments', 'Shares', 'Saves'], rows)] : [];
  const notes: string[] = [];
  // follower_count is daily new followers for the last 30 days; walk back from today's total
  if (Number.isFinite(ig.followers_count)) {
    try {
      const since = Math.floor(Date.parse(daysAgo(Math.min(days, 30), today)) / 1000), until = Math.floor(today.getTime() / 1000);
      const r = (await get(`${GRAPH}/${ig.id}/insights?metric=follower_count&period=day&since=${since}&until=${until}`)) as { data?: { values?: { value: number; end_time: string }[] }[] };
      const vals = (r.data?.[0]?.values ?? []).map((v) => ({ d: v.end_time.slice(0, 10), n: Number(v.value) || 0 })).sort((a, b) => (a.d < b.d ? -1 : 1));
      let run = ig.followers_count!;
      const acc: Record<string, unknown>[] = [];
      for (let i = vals.length - 1; i >= 0; i--) { acc.unshift({ Date: vals[i].d, Account: user, Followers: run }); run -= vals[i].n; }
      if (!acc.length) acc.push({ Date: isoDay(today), Account: user, Followers: ig.followers_count });
      tables.push(table(`Instagram followers ${user}`, ['Date', 'Account', 'Followers'], acc));
    } catch { notes.push(`${user}: Instagram did not share daily follower numbers.`); }
  }
  return { tables, notes };
}

/** Posts of one Facebook page with reactions, comments and shares. */
export async function readPage(get: Get, page: Page, maxPosts = 100): Promise<ConnectResult> {
  type Post = { id: string; message?: string; created_time?: string; permalink_url?: string; shares?: { count?: number }; reactions?: { summary?: { total_count?: number } }; comments?: { summary?: { total_count?: number } } };
  const posts = (await all<Post>(get, `${GRAPH}/${page.id}/posts?fields=id,message,created_time,permalink_url,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)&limit=50`, 2)).slice(0, maxPosts);
  const rows = posts.map((p) => ({
    'Post ID': p.id, 'Page name': page.name, Title: (p.message ?? '').slice(0, 300), 'Publish time': p.created_time ?? '', Permalink: p.permalink_url ?? '', 'Post type': 'Facebook post',
    Reactions: p.reactions?.summary?.total_count ?? 0, Comments: p.comments?.summary?.total_count ?? 0, Shares: p.shares?.count ?? 0,
  }));
  return { tables: rows.length ? [table(`Facebook ${page.name}`, ['Post ID', 'Page name', 'Title', 'Publish time', 'Permalink', 'Post type', 'Reactions', 'Comments', 'Shares'], rows)] : [], notes: [] };
}

export async function connectFacebook(appId: string, days = 90, fetchImpl: typeof fetch = fetch): Promise<ConnectResult> {
  const { token, scopes } = await facebookSignIn(appId);
  return readFacebookAll(token, scopes, days, fetchImpl);
}

export async function readFacebookAll(token: string, scopes: string, days = 90, fetchImpl: typeof fetch = fetch, today = new Date()): Promise<ConnectResult> {
  const has = (s: string) => !scopes || scopes.split(',').includes(s);
  const get = bearerGet(token, ['graph.facebook.com'], fetchImpl);
  const out: ConnectResult = { tables: [], notes: [] };
  const step = async (label: string, fn: () => Promise<ConnectResult>) => {
    try { const r = await fn(); out.tables.push(...r.tables); out.notes.push(...r.notes); } catch (e) { out.notes.push(`${label}: ${e instanceof Error ? e.message : String(e)}`); }
  };
  let pages: Page[] = [];
  if (has('pages_show_list')) {
    try { pages = await all<Page>(get, `${GRAPH}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username,followers_count}&limit=50`); }
    catch (e) { out.notes.push(`Pages: ${e instanceof Error ? e.message : String(e)}`); }
  }
  if (has('pages_show_list') && !pages.length) out.notes.push('No Facebook page was shared. Instagram professional accounts are reached through the page they are linked to.');
  for (const p of pages.slice(0, 5)) {
    const pget = p.access_token ? bearerGet(p.access_token, ['graph.facebook.com'], fetchImpl) : get;
    if (has('pages_read_engagement')) await step(`Facebook ${p.name}`, () => readPage(pget, p));
    if (p.instagram_business_account && has('instagram_basic')) await step(`Instagram of ${p.name}`, () => readInstagram(get, p.instagram_business_account!, days, today));
  }
  if (has('ads_read')) {
    await step('Meta Ads', async () => {
      const accts = await all<{ account_id: string; name?: string }>(get, `${GRAPH}/me/adaccounts?fields=account_id,name&limit=50`, 1);
      const tables = [];
      for (const a of accts.slice(0, 3)) {
        const t = await fetchMetaAds({ accountId: a.account_id, token, since: daysAgo(days, today), until: isoDay(today), fetchImpl });
        if (t.rows.length) tables.push({ ...t, name: `Meta Ads ${a.name ?? a.account_id}` });
      }
      return { tables, notes: [] };
    });
  }
  return out;
}
