import type { AccountRow, CompetitorPost, ContentRow, Lead, LeadStage, MetricRow, Platform, UnifiedDataset } from '../core/types';
import { CONTENT_COLUMNS, LEAD_STAGES, METRIC_COLUMNS, PLATFORMS } from '../core/types';
import type { RawTable } from './tables';
import { readExports, type ExportResult } from './exports';
import { groupContent } from '../core/identity';

export type SourceKind = 'instagram' | 'meta_ads' | 'linkedin' | 'youtube' | 'x_posts' | 'instagram_comments' | 'facebook_comments' | 'tiktok_comments' | 'unified_content' | 'unified_metrics' | 'post_mapping' | 'competitors' | 'leads' | 'platform_export' | 'sample_dupe' | 'unsupported';

const has = (t: RawTable, ...cols: string[]) => cols.every((c) => t.columns.includes(c));

export function detectSource(t: RawTable): SourceKind {
  // Bright Data style exports (public social media dataset samples): post-level X, and comment-level Instagram / Facebook / TikTok
  if (has(t, 'user_posted', 'date_posted', 'likes', 'views')) return 'x_posts';
  if (has(t, 'commenter_user_name', 'comment_text', 'post_id')) return 'tiktok_comments';
  if (has(t, 'comment_user', 'comment', 'post_id')) return 'instagram_comments';
  if (has(t, 'comment_text', 'post_id', 'comment_id')) return 'facebook_comments';
  // GA4 Data API sheets in the sample workbook describe the same pages as its Webflow sheets; reading both would count them twice
  if (has(t, 'pagePath', 'screenPageViews', 'sessionSource')) return 'sample_dupe';
  if (has(t, 'pagePath', 'collectionName', 'form_submissions')) return 'sample_dupe';
  if (has(t, 'competitor', 'post_id', 'theme')) return 'competitors';
  if (has(t, 'lead_id', 'stage')) return 'leads';
  if (has(t, 'content_id', 'engagements', 'impressions')) return 'unified_metrics';
  if (has(t, 'content_id', 'title', 'platform')) return 'unified_content';
  if (has(t, 'content_group_id', 'native_id', 'platform')) return 'post_mapping';
  if (has(t, 'ad_id', 'spend', 'impressions')) return 'meta_ads';
  if (has(t, 'activity', 'impressionCount')) return 'linkedin';
  if (has(t, 'videoId', 'views')) return 'youtube';
  if (has(t, 'media_type', 'impressions', 'reach') && (t.columns.includes('saved') || t.columns.includes('reactions'))) return 'instagram';
  return 'unsupported';
}

const num = (v: unknown): number => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') {
    const n = Number(v.replace(/[, €$£]/g, ''));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
};
const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v).trim().replace(/^"+|"+$/g, '').trim());
const nullish = (v: unknown): boolean => ['', 'null', '[]', '{}', 'undefined'].includes(str(v));
const day = (v: unknown): string => {
  const s = str(v);
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
};
const hourOf = (v: unknown): number | null => { const m = str(v).match(/[T ](\d{2}):\d{2}/); return m ? +m[1] : null; };

export interface ImportedTable {
  table: string;
  source: SourceKind;
  rows: number;
  /** Receipt for the person who dropped the file: what was found and what it unlocks. */
  platform?: string;
  why?: string;
  posts?: number;
  from?: string;
  to?: string;
  metrics?: string[];
  notes?: string[];
}
export interface ImportReport {
  imported: ImportedTable[];
  skipped: { table: string; reason: string }[];
  warnings: string[];
}

type Partial2 = { content: Map<string, ContentRow>; metrics: Map<string, MetricRow> };

function emptyMetric(content_id: string, date: string, platform: Platform, channel: 'organic' | 'paid', currency = 'EUR'): MetricRow {
  return { content_id, date, platform, channel_type: channel, impressions: 0, reach: 0, engagements: 0, likes: 0, comments: 0, shares: 0, saves: 0, clicks: 0, video_views: 0, spend: 0, conversions: 0, currency };
}

function put(acc: Partial2, c: Omit<ContentRow, 'content_group_id' | 'permalink' | 'thumbnail_url'> & Partial<ContentRow>, m: MetricRow) {
  const prev = acc.content.get(c.content_id);
  if (!prev) {
    acc.content.set(c.content_id, { content_group_id: '', permalink: '', thumbnail_url: '', ...c });
  } else if (c.published_at && (!prev.published_at || c.published_at < prev.published_at)) {
    prev.published_at = c.published_at;
  }
  // one row per content per day: sum duplicates (e.g. repeated export rows)
  const k = `${m.content_id}|${m.date}`;
  const ex = acc.metrics.get(k);
  if (!ex) acc.metrics.set(k, m);
  else {
    for (const f of ['impressions', 'reach', 'engagements', 'likes', 'comments', 'shares', 'saves', 'clicks', 'video_views', 'spend', 'conversions'] as const) ex[f] += m[f];
    ex.avail = ex.avail && m.avail ? [...new Set([...ex.avail, ...m.avail])] : undefined;
  }
}

function fromInstagram(t: RawTable, acc: Partial2) {
  for (const r of t.rows) {
    const id = str(r.id);
    const date = day(r.date ?? r.timestamp);
    if (!id || !date) continue;
    const cid = `instagram:${id}`;
    const m = emptyMetric(cid, date, 'instagram', 'organic');
    m.impressions = num(r.impressions);
    m.reach = num(r.reach);
    m.likes = num(r.reactions ?? r.likes);
    m.comments = num(r.comments);
    m.shares = num(r.shares);
    m.saves = num(r.saved ?? r.saves);
    m.engagements = m.likes + m.comments + m.shares + m.saves;
    m.video_views = num(r.video_views);
    put(acc, { avail: ['impressions', 'reach', 'likes', 'comments', 'shares', 'saves', 'engagements', 'video_views'],  content_id: cid, platform: 'instagram', channel_type: 'organic', format: str(r.media_type) || 'POST', title: str(r.caption) || cid, caption: str(r.caption), permalink: str(r.permalink), published_at: day(r.timestamp) || date, published_hour: hourOf(r.timestamp) }, m);
  }
}

function fromMetaAds(t: RawTable, acc: Partial2) {
  for (const r of t.rows) {
    const id = str(r.ad_id);
    const date = day(r.date_start ?? r.date);
    if (!id || !date) continue;
    const cid = `meta_ads:${id}`;
    const m = emptyMetric(cid, date, 'meta_ads', 'paid', str(r.currency) || 'EUR');
    m.impressions = num(r.impressions);
    m.reach = num(r.reach);
    m.clicks = num(r.inline_link_clicks ?? r.clicks);
    m.engagements = m.clicks; // ads exports carry no social actions here; link clicks are the engagement signal
    m.spend = num(r.spend);
    m.conversions = num(r.actions);
    m.video_views = num(r.video_views);
    put(acc, { avail: ['impressions', 'reach', 'clicks', 'engagements', 'spend', 'conversions', 'video_views'],  content_id: cid, platform: 'meta_ads', channel_type: 'paid', format: str(r.media_type) || 'AD', title: str(r.campaign_name) || cid, published_at: date }, m);
  }
}

function fromLinkedIn(t: RawTable, acc: Partial2) {
  for (const r of t.rows) {
    const id = str(r.activity);
    const date = day(r.date ?? r['created.time']);
    if (!id || !date) continue;
    const cid = `linkedin:${id}`;
    const m = emptyMetric(cid, date, 'linkedin', 'organic');
    m.impressions = num(r.impressionCount);
    m.reach = num(r.uniqueImpressionsCount);
    m.likes = num(r.likeCount);
    m.comments = num(r.commentCount);
    m.shares = num(r.shareCount);
    m.clicks = num(r.clickCount);
    m.engagements = num(r.engagement) || m.likes + m.comments + m.shares + m.clicks;
    m.video_views = num(r.videoViews);
    put(acc, { avail: ['impressions', 'reach', 'likes', 'comments', 'shares', 'clicks', 'engagements', 'video_views'],  content_id: cid, platform: 'linkedin', channel_type: 'organic', format: str(r['content.mediaType']) || 'POST', title: str(r.commentary) || cid, published_at: day(r['created.time']) || date }, m);
  }
}

function fromYouTube(t: RawTable, acc: Partial2) {
  for (const r of t.rows) {
    const id = str(r.videoId);
    const date = day(r.day ?? r.date);
    if (!id || !date) continue;
    const cid = `youtube:${id}`;
    const m = emptyMetric(cid, date, 'youtube', 'organic');
    m.impressions = num(r.views); // views is the impression-equivalent
    m.video_views = num(r.views);
    m.likes = num(r.likes);
    m.comments = num(r.comments);
    m.shares = num(r.shares);
    m.engagements = m.likes + m.comments + m.shares;
    put(acc, { avail: ['impressions', 'video_views', 'likes', 'comments', 'shares', 'engagements'],  content_id: cid, platform: 'youtube', channel_type: 'organic', format: /short/i.test(id) ? 'short' : 'video', title: str(r.title) || cid, published_at: day(r.publishedAt) || date }, m);
  }
}


const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** One post per row, as exported from X (Twitter). Account names and avatars are never imported. */
function fromX(t: RawTable, acc: Partial2) {
  for (const r of t.rows) {
    const id = str(r.id);
    const date = day(r.date_posted);
    if (!id || !date) continue;
    const cid = `x:${id}`;
    const m = emptyMetric(cid, date, 'x', 'organic');
    m.impressions = num(r.views);
    m.likes = num(r.likes);
    m.comments = num(r.replies);
    m.shares = num(r.reposts) + num(r.quotes);
    m.saves = num(r.bookmarks);
    m.engagements = m.likes + m.comments + m.shares + m.saves;
    const format = !nullish(r.videos) ? 'VIDEO' : !nullish(r.photos) ? 'IMAGE' : 'TEXT';
    put(acc, { avail: ['impressions', 'likes', 'comments', 'shares', 'saves', 'engagements'], lifetime: true,  content_id: cid, platform: 'x', channel_type: 'organic', format, title: clip(str(r.description) || `X post ${id}`, 80), caption: str(r.description), permalink: str(r.url), published_at: date, published_hour: hourOf(r.date_posted) }, m);
  }
}

/**
 * Comment-level exports (one row per comment) become one post per post_id with one metric row per day.
 * Impressions are not in these files, so rates are unavailable; each comment counts as one engagement, plus its likes.
 */
function fromComments(t: RawTable, acc: Partial2, platform: 'instagram' | 'facebook' | 'tiktok') {
  const seen = new Set<string>();
  for (const r of t.rows) {
    const postId = str(r.post_id);
    const date = day(r.comment_date ?? r.date_created);
    if (!postId || !date) continue;
    const commentId = str(r.comment_id);
    if (commentId) {
      if (seen.has(commentId)) continue; // exports repeat comments across pages
      seen.add(commentId);
    }
    const postUrl = str(r.post_url) || str(r.url);
    const handle = platform === 'instagram' ? str(r.post_user) : (postUrl.match(platform === 'tiktok' ? /@([^/?#]+)/ : /facebook\.com\/(?!(?:reel|reels|watch|videos|share|permalink\.php|photo|photo\.php|story\.php)\b)([^/?#]+)/)?.[1] ?? '');
    const cid = `${platform}:${postId}`;
    const m = emptyMetric(cid, date, platform, 'organic');
    m.comments = 1;
    m.likes = num(r.likes_number ?? r.num_likes);
    m.engagements = 1 + m.likes;
    const format = platform === 'tiktok' ? 'VIDEO' : /\/(reel|reels|videos|watch)\b/.test(postUrl) ? 'REEL' : 'POST';
    const label = platform === 'tiktok' ? 'TikTok' : platform === 'facebook' ? 'Facebook' : 'Instagram';
    put(acc, { avail: ['comments', 'likes', 'engagements'],  content_id: cid, platform, channel_type: 'organic', format, title: `${label} post${handle ? ` by ${handle}` : ''} #${postId.slice(-6)}`, permalink: postUrl, published_at: day(r.post_date_created) || date }, m);
  }
}

function fromUnified(contentT: RawTable[], metricT: RawTable[], acc: Partial2) {
  for (const t of contentT)
    for (const r of t.rows) {
      const id = str(r.content_id);
      const p = str(r.platform) as Platform;
      if (!id || !PLATFORMS.includes(p)) continue;
      acc.content.set(id, {
        content_id: id, content_group_id: str(r.content_group_id), platform: p,
        channel_type: str(r.channel_type) === 'paid' ? 'paid' : 'organic', format: str(r.format) || 'POST', title: str(r.title) || id,
        permalink: str(r.permalink), thumbnail_url: str(r.thumbnail_url), published_at: day(r.published_at),
      });
    }
  for (const t of metricT)
    for (const r of t.rows) {
      const id = str(r.content_id);
      const p = str(r.platform) as Platform;
      const date = day(r.date);
      if (!id || !date || !PLATFORMS.includes(p)) continue;
      const m = emptyMetric(id, date, p, str(r.channel_type) === 'paid' ? 'paid' : 'organic', str(r.currency) || 'EUR');
      for (const f of ['impressions', 'reach', 'engagements', 'likes', 'comments', 'shares', 'saves', 'clicks', 'video_views', 'spend', 'conversions'] as const) m[f] = num(r[f]);
      acc.metrics.set(`${id}|${date}`, m);
      if (!acc.content.has(id)) acc.content.set(id, { content_id: id, content_group_id: '', platform: p, channel_type: m.channel_type, format: 'POST', title: id, permalink: '', thumbnail_url: '', published_at: date });
    }
}

/**
 * A per-post lifetime file and a per-day file for the same posts (YouTube "Table data" and "Chart data") would count
 * the same views twice. Where a daily file has a metric for a post, that metric is dropped from the lifetime rows.
 */
function settleExports(results: ExportResult[], acc: Partial2) {
  const daily = new Map<string, Set<string>>();
  for (const r of results) if (!r.lifetime) for (const m of r.metrics) { const s = daily.get(m.content_id) ?? new Set<string>(); r.avail.forEach((f) => s.add(f)); daily.set(m.content_id, s); }
  for (const r of results) {
    for (const c of r.content) {
      const prev = acc.content.get(c.content_id);
      if (!prev) acc.content.set(c.content_id, { ...c, avail: [...new Set([...(c.avail ?? []), ...(daily.get(c.content_id) ?? [])])] });
      else {
        prev.avail = prev.avail && c.avail ? [...new Set([...prev.avail, ...c.avail])] : undefined;
        if (!prev.caption && c.caption) prev.caption = c.caption;
        if ((prev.published_hour === null || prev.published_hour === undefined) && c.published_hour !== undefined) prev.published_hour = c.published_hour;
        if (/ post, \d{4}/.test(prev.title) && !/ post, \d{4}/.test(c.title)) prev.title = c.title;
      }
    }
    for (const m of r.metrics) {
      const d = r.lifetime ? daily.get(m.content_id) : undefined;
      if (d) for (const f of d) (m as unknown as Record<string, number>)[f] = 0;
      const base = m.avail ?? r.avail;
      m.avail = d ? base.filter((f) => !d.has(f as never)) : [...base];
      put(acc, acc.content.get(m.content_id)!, m);
    }
  }
}

const KIND_PLATFORM: Partial<Record<SourceKind, string>> = { instagram: 'instagram', meta_ads: 'meta_ads', linkedin: 'linkedin', youtube: 'youtube', x_posts: 'x', instagram_comments: 'instagram', facebook_comments: 'facebook', tiktok_comments: 'tiktok' };
function receipt(t: RawTable, kind: SourceKind, acc: Partial2, before: Set<string>): ImportedTable {
  const added = [...acc.metrics.keys()].filter((k) => !before.has(k)).map((k) => acc.metrics.get(k)!);
  const ds = added.map((m) => m.date).sort();
  const ids = new Set(added.map((m) => m.content_id));
  const first = acc.content.get([...ids][0] ?? '');
  return { table: t.name, source: kind, rows: t.rows.length, platform: KIND_PLATFORM[kind], posts: ids.size || undefined, from: ds[0], to: ds[ds.length - 1], metrics: first?.avail };
}

/** Build the unified dataset from any mix of recognised tables. Nothing leaves the device here. */
export function buildDataset(tables: RawTable[]): { dataset: UnifiedDataset; report: ImportReport } {
  const report: ImportReport = { imported: [], skipped: [], warnings: [] };
  const acc: Partial2 = { content: new Map(), metrics: new Map() };
  const uc: RawTable[] = [];
  const um: RawTable[] = [];
  const mapping = new Map<string, string>();
  const competitors: CompetitorPost[] = [];
  const leads: Lead[] = [];
  const pending: ExportResult[] = [];
  const accounts: AccountRow[] = [];

  for (const t of tables) {
    if (/^readme$/i.test(t.name)) continue;
    const kind = detectSource(t);
    const before = new Set(acc.metrics.keys());
    switch (kind) {
      case 'instagram': fromInstagram(t, acc); break;
      case 'meta_ads': fromMetaAds(t, acc); break;
      case 'linkedin': fromLinkedIn(t, acc); break;
      case 'youtube': fromYouTube(t, acc); break;
      case 'x_posts': fromX(t, acc); break;
      case 'instagram_comments': fromComments(t, acc, 'instagram'); report.warnings.push(`${t.name}: a comment-level export has no impressions, so engagement rate shows n/a (counts like comments and likes work). Each comment counts as one engagement plus its likes.`); break;
      case 'facebook_comments': fromComments(t, acc, 'facebook'); report.warnings.push(`${t.name}: a comment-level export has no impressions, so engagement rate shows n/a (counts like comments and likes work). Each comment counts as one engagement plus its likes.`); break;
      case 'tiktok_comments': fromComments(t, acc, 'tiktok'); report.warnings.push(`${t.name}: a comment-level export has no impressions, so engagement rate shows n/a (counts like comments and likes work). Each comment counts as one engagement plus its likes.`); break;
      case 'unified_content': uc.push(t); break;
      case 'unified_metrics': um.push(t); break;
      case 'competitors':
        for (const r of t.rows) {
          if (!str(r.competitor) || !str(r.post_id)) continue;
          competitors.push({ competitor: str(r.competitor), platform: str(r.platform), post_id: str(r.post_id), theme: str(r.theme) || 'Other', format: str(r.format), published_at: day(r.published_at), caption: str(r.caption), impressions_est: num(r.impressions_est), engagements_est: num(r.engagements_est), engagement_rate_est: num(r.engagement_rate_est), data_basis: str(r.data_basis) || 'public' });
        }
        break;
      case 'leads':
        for (const r of t.rows) {
          if (!str(r.lead_id)) continue;
          const stage = (LEAD_STAGES as readonly string[]).includes(str(r.stage)) ? (str(r.stage) as LeadStage) : 'New';
          leads.push({ lead_id: str(r.lead_id), created_at: day(r.created_at), source_content_id: str(r.source_content_id), source_title: str(r.source_title), platform: str(r.platform), channel_type: str(r.channel_type), utm_campaign: str(r.utm_campaign), company_domain: str(r.company_domain), stage, est_value_eur: num(r.est_value_eur) });
        }
        break;
      case 'sample_dupe':
        report.skipped.push({ table: t.name, reason: 'Page-level web analytics that repeat the Webflow pages already in this workbook, so they are not counted twice.' });
        continue;
      case 'post_mapping':
        for (const r of t.rows) mapping.set(`${str(r.platform)}:${str(r.native_id)}`, str(r.content_group_id));
        break;
      default: {
        for (const { name, res } of readExports(t)) {
          if ('skip' in res) { report.skipped.push({ table: name, reason: res.skip }); continue; }
          pending.push(res);
          if (res.accounts) accounts.push(...res.accounts);
          const ds = (res.metrics.length ? res.metrics.map((m) => m.date) : (res.accounts ?? []).map((a) => a.date)).sort();
          report.imported.push({ table: name, source: 'platform_export', rows: res.metrics.length || (res.accounts ?? []).length, platform: res.platform, why: res.why, posts: res.content.length || undefined, from: ds[0], to: ds[ds.length - 1], metrics: res.avail, notes: res.notes });
        }
        continue;
      }
    }
    report.imported.push(receipt(t, kind, acc, before));
  }
  settleExports(pending, acc);
  fromUnified(uc, um, acc);

  // Content identity: explicit mapping first, else deterministic matching
  // (title/caption similarity, publish window, duration). See core/identity.ts.
  const rows = [...acc.content.values()];
  const { groupOf } = groupContent(rows.map((c) => ({
    id: c.content_id, platform: c.platform, title: c.title, caption: c.caption,
    published_at: c.published_at, format: c.format, duration_sec: c.duration_sec,
  })));
  for (const c of rows) {
    const native = c.content_id.slice(c.content_id.indexOf(':') + 1);
    c.content_group_id = mapping.get(`${c.platform}:${native}`) || (c.content_group_id && !c.content_group_id.startsWith('CG-') ? c.content_group_id : '') || groupOf.get(c.content_id) || c.content_id;
  }
  // drop metric rows whose content is missing
  const metrics = [...acc.metrics.values()].filter((m) => acc.content.has(m.content_id));
  if (metrics.length === 0) report.warnings.push('No usable metric rows were found.');
  return { dataset: { content: [...acc.content.values()], metrics, competitors, leads, accounts }, report };
}

export function emptyDataset(): UnifiedDataset {
  return { content: [], metrics: [] };
}

export function mergeDatasets(a: UnifiedDataset, b: UnifiedDataset): UnifiedDataset {
  const content = new Map(a.content.map((c) => [c.content_id, c]));
  for (const c of b.content) content.set(c.content_id, c);
  const metrics = new Map(a.metrics.map((m) => [`${m.content_id}|${m.date}`, m]));
  for (const m of b.metrics) metrics.set(`${m.content_id}|${m.date}`, m);
  const byKey = <T,>(xs: T[], k: (x: T) => string) => new Map(xs.map((x) => [k(x), x]));
  const comp = byKey([...(a.competitors ?? []), ...(b.competitors ?? [])], (x) => `${x.competitor}|${x.platform}|${x.post_id}`);
  // leads: a stage edited by the user in `a` wins over a re-import of the same lead_id
  const leads = byKey([...(b.leads ?? []), ...(a.leads ?? [])], (x) => x.lead_id);
  const acct = byKey([...(a.accounts ?? []), ...(b.accounts ?? [])], (x) => `${x.platform}|${x.account}|${x.date}`);
  const merged = [...content.values()];
  const { groupOf } = groupContent(merged.map((c) => ({
    id: c.content_id, platform: c.platform, title: c.title, caption: c.caption,
    published_at: c.published_at, format: c.format, duration_sec: c.duration_sec,
  })));
  for (const c of merged) {
    if (!c.content_group_id || c.content_group_id.startsWith('CG-')) c.content_group_id = groupOf.get(c.content_id) || c.content_id;
  }
  return { content: merged, metrics: [...metrics.values()], competitors: [...comp.values()], leads: [...leads.values()], accounts: [...acct.values()] };
}

export { CONTENT_COLUMNS, METRIC_COLUMNS };
