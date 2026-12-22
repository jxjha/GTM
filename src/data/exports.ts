/**
 * Reads the analytics exports people actually download (Meta Business Suite, Instagram, Facebook, LinkedIn page and
 * personal analytics, LinkedIn Campaign Manager, YouTube Studio, TikTok Studio, X analytics, Meta Ads Manager, GA4)
 * into the unified schema. Columns are matched by name with synonyms, so renamed or reordered columns still work.
 */
import type { AccountRow, ContentRow, MetricField, MetricRow, Platform } from '../core/types';
import { METRIC_FIELDS } from '../core/types';
import type { RawTable } from './tables';

/* ---------- headers ---------- */
export const normHeader = (h: string) => h.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replace(/\(([^)]*)\)/g, ' $1 ').replace(/[^a-z0-9]+/g, ' ').trim();

type Role = 'id' | 'url' | 'title' | 'published' | 'rowDate' | 'format' | 'currency' | 'duration' | 'views' | 'account' | 'followers' | 'gained' | 'network' | MetricField;
/* Header synonyms. Platform exports (Meta Business Suite, LinkedIn, YouTube Studio, TikTok, X, Meta Ads, GA4),
   scraper datasets (Bright Data snake_case, Apify camelCase) and scheduler tools (Sprout, Hootsuite, Buffer, Metricool)
   all land here; headers are normalised first ("num_comments", "commentsCount" -> "num comments", "comments count"). */
const ALIASES: [Role, RegExp[]][] = [
  ['id', [/^(post|tweet|media|video|content|ad|campaign|creative|pin|aweme) id$/, /^video$/, /^content$/, /^id$/, /^short ?code$/, /^pk$/]],
  ['url', [/^(url|post url|link|permalink|post permalink|web video url|share url|input url)$/, /^(post|video|tweet|media|content|pin) (link|url|permalink)$/, /permalink$/]],
  ['title', [/^post title$/, /^video title$/, /^(post|tweet|update|full) text$/, /^title$/, /^description$/, /^caption$/, /^message$/, /^commentary$/, /^content title$/, /^content$/, /^text$/, /^post$/, /^post content text$/, /^ad name$/, /^anzeigenname$/, /^nom de la publicit[eé]$/, /^campaign name$/, /^kampagnenname$/, /^page title( and screen (name|class))?$/, /^page path( and screen class)?( query string)?$/, /^landing page( query string)?$/]],
  ['published', [/^publish(ed)? (time|date|at|on)$/, /^post (time|publish date|date|created|created at)$/, /^video publish time$/, /^created( date| time| at| on)?$/, /^create (time|date)( iso)?$/, /^created at iso$/, /^date (posted|published|created|sent)$/, /^posted( at| on| date)?$/, /^time$/, /^timestamp$/, /^taken at( timestamp)?$/, /^upload (date|time)$/, /^post date$/, /^sent (time|date)$/]],
  ['rowDate', [/^date$/, /^day$/, /^reporting starts$/, /^berichtsbeginn$/, /^d[eé]but des rapports$/, /^datum$/, /^start date( in utc)?$/, /^date range start$/]],
  ['format', [/^(post|content|media|creative|video|product|pin) type$/, /^format$/, /^type$/]],
  ['currency', [/^currency$/]],
  ['duration', [/^duration( sec| seconds)?$/, /^video (duration|length)$/, /^videos? duration$/]],
  ['account', [/^(user posted|youtuber|profile username|owner username|owner full name|author meta name|author name|author username|page name|profile( name)?|account( name| username)?|user name|username|screen name|handle name|channel( name)?)$/]],
  ['network', [/^(network|social network|social media|platform|social platform|network type|profile network)$/]],
  ['impressions', [/^impressions?$/, /^total impressions$/, /^impressions total$/, /^impressions? count$/, /^organic impressions$/, /^post impressions$/]],
  ['views', [/^(total )?views$/, /^video views$/, /^views excluding off site video views$/, /^plays$/, /^(video )?(view|play)s? count$/, /^num (views|plays)$/, /^video (view|play) count$/]],
  ['reach', [/^reach$/, /^accounts reached$/, /^unique (impressions|views|viewers|visitors)$/, /^(total |active )?users$/, /^organic reach$/]],
  ['likes', [/^(total )?likes$/, /^reactions$/, /^likes? count$/, /^num likes( type num)?$/, /^likes and reactions$/, /^digg count$/, /^(num )?upvotes$/, /^num upvotes$/, /^favou?rites?( count)?$/, /^reactions? count$/, /^hearts$/]],
  ['comments', [/^(total )?comments( added)?$/, /^replies$/, /^(num|reply|replies) comments$/, /^num comments$/, /^comments? count$/, /^repl(y|ies) count$/]],
  ['shares', [/^(total )?shares$/, /^reposts$/, /^retweets$/, /^quotes$/, /^num shares$/, /^shares? count$/, /^(retweet|repost|quote) count$/, /^repins?( count)?$/]],
  ['saves', [/^saves?$/, /^saved$/, /^bookmarks$/, /^collect count$/, /^(save|bookmark)s? count$/]],
  ['clicks', [/^link clicks$/, /^url clicks$/, /^clicks$/, /^total clicks$/, /^clicks all$/, /^post link clicks$/, /^outbound clicks$/]],
  ['engagements', [/^(total )?engagements$/, /^post engagements?$/, /^reactions comments and shares$/, /^interactions$/, /^engaged sessions$/]],
  ['spend', [/^amount spent/, /^ausgegebener betrag/, /^montant d[eé]pens[eé]/, /^total spent$/, /^spend$/, /^cost( [a-z]{3})?$/]],
  ['conversions', [/^conversions$/, /^results$/, /^ergebnisse$/, /^r[eé]sultats$/, /^key events$/, /^leads$/, /^purchases$/]],
  ['followers', [/^(total )?followers( count)?$/, /^follower count$/, /^followers total$/, /^subscribers$/, /^page (likes|followers)$/, /^audience$/]],
  ['gained', [/^(new|gained|net( new)?) (followers|subscribers)$/, /^followers? gained$/, /^subscribers gained$/]],
];
/** Fields where several columns add up (X: shares + reposts + quotes). */
const SUMMED: Role[] = ['shares'];

export function mapColumns(columns: string[], rows: Record<string, unknown>[] = []): Partial<Record<Role, string[]>> {
  const out: Partial<Record<Role, string[]>> = {};
  const used = new Set<string>();
  // a column that is empty in every row (Facebook's "Title") should not win over one that has text ("Description")
  const empty = (c: string) => rows.length > 0 && rows.every((r) => r[c] === null || r[c] === undefined || String(r[c]).trim() === '');
  for (const [role, res] of ALIASES) {
    const hits: string[] = [];
    for (const re of res) for (const c of columns) if (!used.has(c) && re.test(normHeader(c)) && !hits.includes(c) && !((role === 'title' || role === 'id' || role === 'url') && empty(c))) hits.push(c);
    if (!hits.length) continue;
    const take = SUMMED.includes(role) ? hits : [hits[0]];
    take.forEach((h) => used.add(h));
    out[role] = take;
  }
  return out;
}

/* ---------- values ---------- */
export function parseNum(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean' || v === null || v === undefined) return null;
  let s = String(v).trim().replace(/[\u00a0\s]/g, '');
  if (!s || /^(-|--|n\/?a|null|none|—)$/i.test(s)) return null;
  s = s.replace(/^[^\d\-.,]+|[^\d.,%kKmMbB]+$/g, '').replace(/[€$£¥₹]/g, '');
  let mult = 1;
  const suf = s.match(/([kKmMbB])$/);
  if (suf) { mult = { k: 1e3, m: 1e6, b: 1e9 }[suf[1].toLowerCase() as 'k' | 'm' | 'b']; s = s.slice(0, -1); }
  s = s.replace(/%$/, '');
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n * mult : null;
}

const MON: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n: number) => String(n).padStart(2, '0');
export interface When { date: string; hour: number | null }

/** Parse one date the many ways exports write them. `dmy` decides 03/04 (day first) for the whole column. */
export function parseWhen(v: unknown, dmy = false, ref = new Date()): When | null {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : { date: v.toISOString().slice(0, 10), hour: v.getUTCHours() };
  if (typeof v === 'number') {
    if (v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return { date: d.toISOString().slice(0, 10), hour: v % 1 ? d.getUTCHours() : null }; }
    if (v > 19000000 && v < 21000000) v = String(v);
    else return null;
  }
  let s = String(v).trim();
  if (!s || /^(lifetime|total|totals|all time)$/i.test(s)) return null;
  const tm = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?(?:\.\d+)?\s*([ap]\.?m\.?)?/i);
  let hour: number | null = tm ? +tm[1] % 24 : null;
  if (tm && tm[3] && hour !== null) { const pm = /p/i.test(tm[3]); if (pm && hour < 12) hour += 12; if (!pm && hour === 12) hour = 0; }
  let y = 0, m = 0, d = 0, r: RegExpMatchArray | null;
  if ((r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = s.match(/^(\d{4})(\d{2})(\d{2})$/))) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/))) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) {
    const a = +r[1], b = +r[2]; y = +r[3] < 100 ? 2000 + +r[3] : +r[3];
    const dayFirst = dmy || s.includes('.') || a > 12;
    [m, d] = dayFirst && b <= 12 ? [b, a] : [a, b];
  } else {
    s = s.replace(/^[A-Za-z]+,\s*/, ''); // weekday
    const md = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?/), dm = s.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s*(\d{4})?/);
    const hit = md ? { mo: md[1], dd: md[2], yy: md[3] } : dm ? { mo: dm[2], dd: dm[1], yy: dm[3] } : null;
    if (!hit || !MON[hit.mo.slice(0, 3).toLowerCase()]) {
      const t = new Date(s);
      return Number.isNaN(t.getTime()) ? null : { date: t.toISOString().slice(0, 10), hour };
    }
    m = MON[hit.mo.slice(0, 3).toLowerCase()]; d = +hit.dd;
    if (hit.yy) y = +hit.yy;
    else { y = ref.getUTCFullYear(); if (Date.UTC(y, m - 1, d) > ref.getTime() + 864e5) y--; } // TikTok writes "December 18"
  }
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  if (d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null; // 31 February is a broken export row, not a date
  return { date: `${y}-${pad(m)}-${pad(d)}`, hour };
}

/** Day-first if any value in the column can only be read that way. */
export const columnIsDmy = (vals: unknown[]) => vals.some((v) => { const r = String(v ?? '').match(/^(\d{1,2})[/-](\d{1,2})[/-]\d{2,4}/); return !!r && +r[1] > 12; });

/* ---------- platforms ---------- */
const DOMAIN: [RegExp, Platform][] = [[/instagram\.com/, 'instagram'], [/(facebook\.com|fb\.watch|fb\.com)/, 'facebook'], [/linkedin\.com/, 'linkedin'], [/tiktok\.com/, 'tiktok'], [/(youtube\.com|youtu\.be)/, 'youtube'], [/(twitter\.com|x\.com)\//, 'x'], [/reddit\.com/, 'reddit'], [/(pinterest\.[a-z.]+|pin\.it)\//, 'pinterest'], [/threads\.(net|com)/, 'threads']];
const NAME: [RegExp, Platform][] = [[/instagram|\big\b/, 'instagram'], [/facebook|\bfb\b/, 'facebook'], [/linkedin/, 'linkedin'], [/tiktok/, 'tiktok'], [/youtube|yt studio/, 'youtube'], [/tweet|twitter|\bx\b|account_analytics_content/, 'x'], [/ga4|google analytics|analytics.google/, 'website'], [/reddit/, 'reddit'], [/pinterest/, 'pinterest'], [/threads/, 'threads']];

export interface Detected { platform: Platform; paid: boolean; why: string }

export function detectPlatform(t: RawTable, cols: Partial<Record<Role, string[]>>): Detected | null {
  const H = new Set(t.columns.map(normHeader));
  const hasH = (...h: string[]) => h.every((x) => H.has(x));
  const anyH = (re: RegExp) => [...H].some((h) => re.test(h));
  const spendCol = !!cols.spend;
  // signature columns first: these name the source without doubt
  if (!!cols.spend && /^(amount spent|ausgegebener betrag|montant)/.test(normHeader(cols.spend[0])) && (anyH(/^(ad|ad set|campaign) name$/) || anyH(/^(anzeigenname|kampagnenname|reporting starts|berichtsbeginn)$/))) return { platform: 'meta_ads', paid: true, why: 'Meta Ads Manager columns' };
  if (hasH('total spent') && (hasH('campaign name') || hasH('campaign group name'))) return { platform: 'linkedin', paid: true, why: 'LinkedIn Campaign Manager columns' };
  if (anyH(/^tweet (id|permalink|text)$/)) return { platform: 'x', paid: false, why: 'X (Twitter) analytics columns' };
  if (hasH('post id') && hasH('bookmarks') && anyH(/^(post text|post link)$/)) return { platform: 'x', paid: false, why: 'X analytics columns' };
  if (hasH('video publish time') || (hasH('content') && hasH('video title'))) return { platform: 'youtube', paid: false, why: 'YouTube Studio columns' };
  if (anyH(/^page path/) || anyH(/^landing page/) || (anyH(/^page title/) && anyH(/users$/))) return { platform: 'website', paid: false, why: 'GA4 page report columns' };
  if (hasH('account username') || hasH('instagram account')) return { platform: 'instagram', paid: false, why: 'Meta Business Suite Instagram columns' };
  if (hasH('page id') || hasH('page name')) return { platform: 'facebook', paid: spendCol, why: 'Meta Business Suite Facebook columns' };
  // link values say which network a post lives on
  const urlCol = cols.url?.[0];
  if (urlCol) {
    const sample = t.rows.slice(0, 40).map((r) => String(r[urlCol] ?? '')).join(' ');
    for (const [re, p] of DOMAIN) if (re.test(sample)) return { platform: p, paid: spendCol, why: `links point to ${p === 'x' ? 'x.com' : p + '.com'}` };
  }
  if (hasH('total likes') && hasH('total views')) return { platform: 'tiktok', paid: false, why: 'TikTok Studio columns' };
  const nm = `${t.file ?? ''} ${t.name}`.toLowerCase().replace(/[_-]+/g, ' ');
  for (const [re, p] of NAME) if (re.test(nm)) return { platform: p, paid: spendCol, why: 'the file name' };
  if (t.meta?.some((l) => /property|ga4|google analytics/i.test(l))) return { platform: 'website', paid: false, why: 'GA4 header' };
  return null;
}

/* ---------- formats ---------- */
export function normFormat(v: unknown, platform: Platform, duration: number | null): string {
  const s = String(v ?? '').toLowerCase();
  if (platform === 'website') return 'PAGE';
  if (/reel/.test(s)) return 'REEL';
  if (/short/.test(s) || (platform === 'youtube' && duration !== null && duration > 0 && duration <= 60)) return 'short';
  if (/video|clip|live/.test(s) || platform === 'tiktok' || platform === 'youtube') return 'VIDEO';
  if (/carousel|album|multi/.test(s)) return 'CAROUSEL';
  if (/document|pdf/.test(s)) return 'DOCUMENT';
  if (/image|photo|picture|post$|^ig post/.test(s)) return 'IMAGE';
  if (/article|text|status|link|poll/.test(s)) return 'TEXT';
  return platform === 'meta_ads' ? 'AD' : 'POST';
}

/* ---------- side-by-side tables (LinkedIn creator "TOP POSTS") ---------- */
function joinSideBySide(t: RawTable): RawTable {
  const second = t.columns.filter((c) => / \(2\)$/.test(c));
  if (!second.length) return t;
  const firstUrl = t.columns.find((c) => /^(post url|post link|url)$/i.test(c));
  const secondUrl = second.find((c) => /^(post url|post link|url) \(2\)$/i.test(c));
  if (!firstUrl || !secondUrl) return t;
  const byUrl = new Map<string, Record<string, unknown>>();
  const left = t.columns.filter((c) => !second.includes(c)), right = second;
  for (const r of t.rows) {
    const a = String(r[firstUrl] ?? '').trim(), b = String(r[secondUrl] ?? '').trim();
    if (a) { const o = byUrl.get(a) ?? {}; left.forEach((c) => { if (r[c] !== null && r[c] !== '') o[c] = r[c]; }); byUrl.set(a, o); }
    if (b) { const o = byUrl.get(b) ?? {}; right.forEach((c) => { const k = c.replace(/ \(2\)$/, ''); if (r[c] !== null && r[c] !== '' && (o[k] === undefined || o[k] === null)) o[k] = r[c]; }); o[firstUrl] ??= b; byUrl.set(b, o); }
  }
  const cols = [...new Set([...left, ...right.map((c) => c.replace(/ \(2\)$/, ''))])];
  return { ...t, columns: cols, rows: [...byUrl.values()] };
}

/* ---------- the mapper ---------- */
export interface ExportResult {
  platform: Platform;
  channel: 'organic' | 'paid';
  why: string;
  content: ContentRow[];
  metrics: MetricRow[];
  avail: MetricField[];
  lifetime: boolean;
  notes: string[];
  accounts?: AccountRow[];
}
export interface ExportSkip { skip: string }

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const LABEL: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', tiktok: 'TikTok', youtube: 'YouTube', x: 'X', meta_ads: 'Meta Ads', website: 'Website', reddit: 'Reddit', pinterest: 'Pinterest', threads: 'Threads' };

/** A network name as scheduler tools write it ("Instagram Business", "Twitter", "LinkedIn Page"). */
export function platformOfName(v: unknown): Platform | null {
  const s = String(v ?? '').toLowerCase();
  if (!s.trim()) return null;
  for (const [re, p] of [[/instagram|\big\b/, 'instagram'], [/facebook|\bfb\b|meta(?! ads)/, 'facebook'], [/linked ?in/, 'linkedin'], [/tik ?tok/, 'tiktok'], [/youtube/, 'youtube'], [/twitter|^x$|^x[ (]/, 'x'], [/threads/, 'threads'], [/pinterest/, 'pinterest'], [/reddit/, 'reddit'], [/google analytics|website|web/, 'website']] as [RegExp, Platform][]) if (re.test(s)) return p;
  return null;
}

export function readPlatformExport(t0: RawTable, ref = new Date(), forced?: Platform): ExportResult | ExportSkip {
  const t = joinSideBySide(t0);
  const cols = mapColumns(t.columns, t.rows);
  const one = (r: Record<string, unknown>, role: Role) => (cols[role] ? r[cols[role]![0]] : undefined);
  const metricCols = METRIC_FIELDS.filter((f) => cols[f]).length + (cols.views ? 1 : 0);
  if (!metricCols && !cols.followers && !cols.gained) return { skip: 'No metric columns found (impressions, views, likes, clicks, spend…).' };
  const det = forced ? { platform: forced, paid: !!cols.spend, why: 'scheduler export' } : detectPlatform(t, cols);
  if (!det) return { skip: 'Could not tell which platform this file is from. Rename it to include the platform (for example "instagram-posts.csv") and drop it again.' };
  const { platform } = det;
  const hasPost = !!(cols.id || cols.url || (cols.title && platform !== 'website') || (platform === 'website' && cols.title));
  if (!hasPost && (cols.followers || cols.gained) && cols.rowDate) return accountRows(t, cols, det, ref);
  if (!hasPost || !metricCols) return { skip: `Account-level daily totals from ${LABEL[platform] ?? platform}, not per post. Use the per-post export (posts, content or videos) instead; it is usually in the same download.` };

  const pubVals = cols.published ? t.rows.map((r) => one(r, 'published')) : [];
  const rowVals = cols.rowDate ? t.rows.map((r) => one(r, 'rowDate')) : [];
  const pubDmy = columnIsDmy(pubVals), rowDmy = columnIsDmy(rowVals);
  // GA4 without a Date dimension: the whole range is one period, dated by its end date
  const metaEnd = t.meta?.map((l) => l.match(/end date:\s*(\d{8})/i)?.[1]).find(Boolean);
  const fallbackDate = metaEnd ? parseWhen(metaEnd, false, ref)?.date ?? '' : '';
  const views = cols.views?.[0];
  const viewsAsImpr = !cols.impressions && !!views;
  const isVideoPlat = platform === 'youtube' || platform === 'tiktok';
  const avail = new Set<MetricField>(METRIC_FIELDS.filter((f) => cols[f]));
  if (viewsAsImpr) avail.add('impressions');
  if (views && (isVideoPlat || /video|plays/.test(normHeader(views)))) avail.add('video_views');
  if (!cols.engagements && (cols.likes || cols.comments || cols.shares || cols.saves)) avail.add('engagements');
  if (platform === 'meta_ads' && !cols.engagements && cols.clicks) avail.add('engagements');
  const currency = cols.spend ? (cols.spend[0].match(/\(([A-Z]{3})\)/)?.[1] ?? '') : '';

  const content = new Map<string, ContentRow>();
  const metrics = new Map<string, MetricRow>();
  let lifetime = false, noDate = 0, totals = 0;
  for (const r of t.rows) {
    const rawId = String(one(r, 'id') ?? '').trim(), url = String(one(r, 'url') ?? '').trim(), title = String(one(r, 'title') ?? '').trim();
    if (/^(total|totals|grand total|summary)$/i.test(rawId) || /^(total|totals)$/i.test(title)) { totals++; continue; }
    const native = rawId || url || title;
    if (!native) continue;
    const pub = cols.published ? parseWhen(one(r, 'published'), pubDmy, ref) : null;
    const rowD = cols.rowDate ? parseWhen(one(r, 'rowDate'), rowDmy, ref) : null;
    const date = rowD?.date || pub?.date || fallbackDate;
    if (!date) { noDate++; continue; }
    if (!rowD) lifetime = true;
    const isPaid = det.paid || /sponsored|boosted|promoted|paid/i.test(String(one(r, 'format') ?? ''));
    const cid = `${platform}:${native.replace(/^https?:\/\/(www\.)?/, '').slice(0, 120)}`;
    const n = (role: Role) => (cols[role] ? cols[role]!.reduce((a, c) => a + (parseNum(r[c]) ?? 0), 0) : 0);
    const m: MetricRow = {
      content_id: cid, date, platform, channel_type: isPaid ? 'paid' : 'organic',
      impressions: viewsAsImpr ? n('views') : n('impressions'), reach: n('reach'), engagements: 0, likes: n('likes'), comments: n('comments'), shares: n('shares'), saves: n('saves'),
      clicks: n('clicks'), video_views: avail.has('video_views') ? n('views') : 0, spend: n('spend'), conversions: n('conversions'),
      currency: currency || String(one(r, 'currency') ?? '') || 'EUR',
    };
    m.engagements = cols.engagements ? n('engagements') : platform === 'meta_ads' ? m.clicks : m.likes + m.comments + m.shares + m.saves + (platform === 'linkedin' ? m.clicks : 0);
    // a cell left empty (an image post has no views) is "not reported" for that row, not 0
    const filled = (role: Role) => !!cols[role] && cols[role]!.some((c) => parseNum(r[c]) !== null);
    const rowAvail = [...avail].filter((f) => f === 'impressions' ? (viewsAsImpr ? filled('views') : filled('impressions')) : f === 'video_views' ? filled('views') : f === 'engagements' ? (cols.engagements ? filled('engagements') : ['likes', 'comments', 'shares', 'saves', 'clicks'].some((x) => filled(x as Role))) : filled(f));
    m.avail = rowAvail;
    const k = `${cid}|${date}`, ex = metrics.get(k);
    if (ex) { for (const f of METRIC_FIELDS) ex[f] += m[f]; ex.avail = [...new Set([...(ex.avail ?? []), ...rowAvail])]; }
    else metrics.set(k, m);
    if (!content.has(cid)) {
      const fmtRaw = one(r, 'format'), dur = cols.duration ? parseNum(one(r, 'duration')) : null;
      const tail = (native.replace(/\/$/, '').split(/[/:]/).pop() ?? '').slice(-6);
      const shown = platform === 'website' ? title || rawId : title || `${LABEL[platform]} post, ${pub?.date || date} #${tail}`;
      content.set(cid, {
        content_id: cid, content_group_id: '', platform, channel_type: m.channel_type, format: normFormat(/^(organic|sponsored|boosted|promoted|paid)$/i.test(String(fmtRaw ?? '')) ? '' : fmtRaw, platform, dur),
        title: clip(shown.replace(/\s+/g, ' '), 90), caption: clip(title, 600), permalink: /^https?:/.test(url) ? url : '', thumbnail_url: '', published_at: pub?.date || date,
        published_hour: pub?.hour ?? null, duration_sec: dur, avail: [...avail], lifetime: !rowD, account: cols.account ? String(one(r, 'account') ?? '').trim() || undefined : undefined,
      });
    } else {
      const c = content.get(cid)!;
      if (pub?.date && pub.date < c.published_at) c.published_at = pub.date;
    }
  }
  if (!content.size) return { skip: noDate ? 'Rows have no readable dates. Keep the date or publish-time column in the export.' : 'No rows with a post id, link or title.' };
  const notes: string[] = [];
  if (lifetime) notes.push('Lifetime totals per post, counted on the day each post was published.');
  if (!avail.has('impressions')) notes.push('No impressions or views in this file, so engagement rate and click-through rate show n/a.');
  if (viewsAsImpr && platform === 'website') notes.push('Page views are used as impressions and users as reach.');
  else if (viewsAsImpr && platform !== 'youtube' && platform !== 'tiktok') notes.push('"Views" is used as impressions (Meta renamed impressions to views in 2025).');
  if (platform === 'youtube' || platform === 'tiktok') notes.push('Views are used as impressions, so engagement rate is engagements per view.');
  if (totals) notes.push('The "Total" row was skipped so nothing is counted twice.');
  if (noDate) notes.push(`${noDate} row${noDate === 1 ? '' : 's'} had no readable date and were skipped.`);
  return { platform, channel: det.paid ? 'paid' : 'organic', why: det.why, content: [...content.values()], metrics: [...metrics.values()], avail: [...avail], lifetime, notes };
}

/** Account-level files with a follower column (TikTok "Total Followers", LinkedIn followers, Sprout profile reports). */
function accountRows(t: RawTable, cols: Partial<Record<Role, string[]>>, det: Detected, ref: Date): ExportResult | ExportSkip {
  const dates = t.rows.map((r) => r[cols.rowDate![0]]);
  const dmy = columnIsDmy(dates);
  const out: AccountRow[] = [];
  for (const r of t.rows) {
    const d = parseWhen(r[cols.rowDate![0]], dmy, ref)?.date;
    if (!d) continue;
    const f = cols.followers ? parseNum(r[cols.followers[0]]) : null, g = cols.gained ? parseNum(r[cols.gained[0]]) : null;
    if (f === null && g === null) continue;
    out.push({ platform: det.platform, account: cols.account ? String(r[cols.account[0]] ?? '').trim() : '', date: d, followers: f, gained: g });
  }
  if (!out.length) return { skip: 'Account-level file without readable follower numbers.' };
  return { platform: det.platform, channel: 'organic', why: `${det.why}, follower counts`, content: [], metrics: [], avail: [], lifetime: false, notes: ['Follower counts per day, used for follower growth.'], accounts: out };
}

/** Scheduler tools (Sprout, Hootsuite, Buffer, Metricool, Later) put every network in one file with a Network column:
 *  split it into one table per network and read each on its own. */
export function readExports(t: RawTable, ref = new Date()): { name: string; res: ExportResult | ExportSkip }[] {
  const mc = mapColumns(t.columns, t.rows), net = mc.network?.[0];
  // Meta Ads Manager's "Platform" breakdown (Facebook / Instagram placements) is paid, not separate networks
  if (net && !mc.spend) {
    const groups = new Map<Platform, Record<string, unknown>[]>();
    for (const r of t.rows) { const p = platformOfName(r[net]); if (p) (groups.get(p) ?? groups.set(p, []).get(p)!).push(r); }
    if (groups.size) {
      return [...groups].map(([p, rows]) => {
        const sub: RawTable = { ...t, name: `${t.name} · ${LABEL[p]}`, rows, file: `${p} ${t.file ?? ''}` };
        const res = readPlatformExport(sub, ref, p);
        if (!('skip' in res)) res.why = `${res.why}; rows marked ${LABEL[p]} in the "${net}" column`;
        return { name: sub.name, res };
      });
    }
  }
  return [{ name: t.name, res: readPlatformExport(t, ref) }];
}
