/* eslint-disable */
// @ts-nocheck
/**
 * The approved prototype's interface, ported 1:1 (layout, charts, paging, saved reports, export, resizable panels),
 * and driven by the user's imported dataset instead of baked-in mock rows. Everything runs on this device.
 */
import { SHELL } from './shell';
import { autoTags, groupContent } from '../core/identity';
import { History } from '../core/undo';
import { isFollowUp, starterQuestions } from '../core/chat';
import CSS_TEXT from '../styles/app.css?raw';

export interface ProtoData {
  content: { id: string; g: string; p: string; ch: string; f: string; t: string; d: string; a?: number; h?: number | null; cap?: string; lt?: boolean; u?: string; dur?: number | null }[];
  m: (string | number)[][];
  comp: { c: string; p: string; t: string; f: string; d: string; i: number; e: number }[];
  leads: { id: string; d: string; src: string; p: string; ch: string; co: string; s: string; v: number }[];
  themeByGroup: Record<string, string>;
  /** follower counts per account and day: platform, account, date, followers (null if only the daily gain is known), gained */
  acc?: { p: string; a: string; d: string; f: number | null; g: number | null }[];
}
export interface ProtoOpts {
  data: ProtoData;
  sample: boolean;
  sampleLabel?: string;
  platLabels: Record<string, string>;
  order: string[];
  onData: () => void;
  onSettings: () => void;
  onGuide?: () => void;
  /** Optional model-backed reader; resolves to a partial state patch or null to fall back to the built-in rules. */
  readWithModel?: (q: string, maxDays: number) => Promise<any | null>;
}

export function mountProto(root: HTMLElement, OPTS: ProtoOpts): () => void {
  const ac = new AbortController();
  const SIG = ac.signal;
  root.innerHTML = SHELL;
  const DATA = OPTS.data;
  const THEME_BY_GROUP = DATA.themeByGroup;
  const PLAT_LABELS = OPTS.platLabels;
  const ORDER = OPTS.order;
  const HAS_IMPR = DATA.m.some((r) => (r[2] as number) > 0);
  const SPAN = (() => { const ds = DATA.m.map((r) => r[1] as string).sort(); if (!ds.length) return 14; return Math.round((Date.parse(ds[ds.length - 1]) - Date.parse(ds[0])) / 864e5) + 1; })();
  const MAXDAYS = Math.max(14, Math.min(90, SPAN));
  const RANGES = [7, 14, 30, 90].filter((n) => n <= Math.max(14, SPAN));
const PLAT = new Proxy(PLAT_LABELS, {get:(t, k) => t[k] || String(k).replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())});
const PLATS = ORDER.filter(p => DATA.m.some(r => DATA.content.find(c => c.id === r[0]) && DATA.content.find(c => c.id === r[0]).p === p) && p !== 'webflow');
const THEME = THEME_BY_GROUP;
const METRICS = {er:'Engagement rate', ctr:'Click-through rate', impressions:'Impressions', reach:'Reach', engagements:'Engagements', likes:'Likes', comments:'Comments', shares:'Shares', clicks:'Clicks', spend:'Spend', conversions:'Conversions', saves:'Saves', views:'Video views'};
/* which source fields each metric needs (bits in METRIC_FIELDS order: impressions, reach, engagements, likes, comments, shares, saves, clicks, video_views, spend, conversions) */
const B = {impr:1, reach:2, eng:4, likes:8, com:16, sh:32, saves:64, clicks:128, views:256, spend:512, conv:1024};
const NEED = {er:B.impr|B.eng, ctr:B.impr|B.clicks, impressions:B.impr, reach:B.reach, engagements:B.eng, likes:B.likes, comments:B.com, shares:B.sh, clicks:B.clicks, spend:B.spend, conversions:B.conv, saves:B.saves, views:B.views};
const DEF = {
  er:'Engagements divided by impressions, recomputed from the totals (never an average of averages).',
  ctr:'Clicks divided by impressions, recomputed from the totals.',
  impressions:'Times a post was shown. Where an export only has views (Instagram since 2025, YouTube, TikTok), views are used.',
  reach:'Unique people who saw a post. Never added up across platforms, because the same person is counted on each.',
  engagements:'Likes, comments, shares and saves (LinkedIn also counts clicks), unless the export gives its own total.',
  likes:'Likes or reactions.', comments:'Comments or replies.', shares:'Shares, reposts and quotes.', saves:'Saves or bookmarks.',
  clicks:'Link clicks where the export separates them, otherwise all clicks.', spend:'Amount spent on ads, in the export currency.',
  conversions:'Results, leads or key events, as the export reports them.', views:'Video views or plays.'};
const MAXD = DATA.m.reduce((a, r) => r[1] > a ? r[1] : a, '0000-00-00');
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const C = {}; DATA.content.forEach(c => C[c.id] = c);
/* Content identity: one post, every platform. Decisions the person made
   (merge, split, not the same, manual tags) live on this device only. */
const IDKEY = 'gtm-identity-v1';
const IDD = (() => { try { const r = JSON.parse(localStorage.getItem(IDKEY)); if (r && typeof r === 'object') return {merge:[], split:[], reject:[], tags:{}, ...r}; } catch(e){} return {merge:[], split:[], reject:[], tags:{}}; })();
const saveIDD = () => { try { localStorage.setItem(IDKEY, JSON.stringify(IDD)); } catch(e){} };
let REVIEW = [];
function applyIdentity(){
  const res = groupContent(DATA.content.map(c => ({id:c.id, platform:c.p, title:c.t, caption:c.cap, published_at:c.d, format:c.f, duration_sec:c.dur ?? null})), IDD);
  DATA.content.forEach(c => { c.g = res.groupOf.get(c.id) || c.id; });
  REVIEW = res.review;
}
applyIdentity();
const tagsOf = ids => { const out = new Set(); ids.forEach(id => { const c = C[id]; autoTags({title:c.t, caption:c.cap, format:c.f}).forEach(t => out.add(t)); (IDD.tags[id] || []).forEach(t => out.add(t)); }); return [...out].sort(); };
const ALLB = 2047;
const M = DATA.m.filter(r => C[r[0]]).map(r => ({id:r[0], d:r[1], impr:r[2], reach:r[3], eng:r[4], likes:r[5], com:r[6], sh:r[7], saves:r[8], clicks:r[9], views:r[10], spend:r[11], conv:r[12], a:(typeof r[13] === 'number' && r[13] >= 0 ? r[13] : (C[r[0]].a ?? ALLB))}));
/* which metrics each platform's files report, for tooltips and n/a reasons */
const AVP = {}; M.forEach(r => { const p = C[r.id].p; AVP[p] = (AVP[p] || 0) | r.a; });
const ANY_B = Object.values(AVP).reduce((a, b) => a | b, 0);
const hasM = m => (ANY_B & NEED[m]) === NEED[m];
const whoHas = m => { const y = [], n = []; Object.keys(AVP).forEach(p => ((AVP[p] & NEED[m]) === NEED[m] ? y : n).push(PLAT_LABELS[p] || p)); return {y, n}; };
const mtip = m => { const w = whoHas(m); return esc(METRICS[m] + ': ' + DEF[m] + (w.n.length ? '\nReported by: ' + (w.y.join(', ') || 'none of your files') + '\nNot in: ' + w.n.join(', ') + ' (shows n/a)' : '')); };
const hueOf = g => { const n = /\d{3}$/.test(String(g)) ? parseInt(String(g).slice(-3)) : [...String(g)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 0); return (n * 47) % 360; };
const dayMinus = n => { const d = new Date(MAXD + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n + 1); return d.toISOString().slice(0,10); };
const pct = v => (v*100).toFixed(2) + '%';
const eur = v => '€' + Math.round(v).toLocaleString('en');
const fmt = (m, v) => !Number.isFinite(v) ? 'n/a' : (m==='er'||m==='ctr') ? pct(v) : m==='spend' ? eur(v) : Math.round(v).toLocaleString('en');
const vz = v => Number.isFinite(v) ? v : 0;
const isRate = m => m==='er' || m==='ctr';
const col = p => `var(--c-${p})`;

/* ---------- state ---------- */
const MEDIA = {text:'Text', image:'Image', video:'Video'};
const ALLM = Object.keys(MEDIA);
const mediaOf = c => ({REEL:'video', VIDEO:'video', short:'video', video:'video', IMAGE:'image', CAROUSEL:'image', DOCUMENT:'image'}[c.f] || 'text');
const MKEYS = Object.keys(METRICS);
const MCOL = ['var(--m1)','var(--m2)','var(--m3)','var(--m4)'];
const mcol = j => MCOL[j % 4];
const PHEX = {instagram:'#A21CAF', linkedin:'#2867B2', youtube:'#E0352B', meta_ads:'#1877F2', x:'#52525B', tiktok:'#0D9488', facebook:'#B45309', website:'#4D7C0F', reddit:'#EA580C', pinterest:'#BE123C', threads:'#18181B'};
const MHEX = ['#5B5BD6','#0E9F8E','#E0900B','#6BA32A'];
const trunc = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
const S = {tab:'ask', metrics:['er'], days:14, plats:new Set(PLATS), media:new Set(ALLM), channel:'all', view:'combined', sort:'desc', sortBy:null, sel:new Set(), page:0, msOpen:false, prev:false, lineMode:'panels', q:'', hl:null,
  get metric(){ return this.metrics[0]; }, set metric(v){ this.metrics = [v]; }};
let ALLROWS = false;

/* ---------- question reader (rules in the prototype; Claude Haiku in the real app) ---------- */
const MRX = [['ctr', /click.?through|\bctr\b/], ['er', /engagement.?rate|\bengagement\b(?!s)|\ber\b/], ['impressions', /impression/], ['reach', /\breach\b/], ['engagements', /engagements\b(?!\s*rate)/], ['clicks', /\bclicks?\b(?!.?through)/], ['spend', /\bspend|\bcost/], ['conversions', /conversion/], ['saves', /\bsaves?\b/], ['likes', /\blikes?\b|\breactions?\b/], ['comments', /\bcomments?\b/], ['shares', /\bshares?\b|\breposts?\b|\bretweets?\b/], ['views', /\bviews?\b|\bvideo views\b/]];
const metricsIn = q => MRX.map(([k, r]) => [k, q.search(r)]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1]).map(x => x[0]);
function psIn(q){ const o = []; if (/instagram|\big\b/.test(q)) o.push('instagram'); if (/linkedin/.test(q)) o.push('linkedin'); if (/youtube|\byt\b/.test(q)) o.push('youtube'); if (/meta ads|paid ads|\bads\b/.test(q)) o.push('meta_ads'); if (/facebook|\bfb\b/.test(q)) o.push('facebook'); if (/tiktok/.test(q)) o.push('tiktok'); if (/twitter|\bx\b/.test(q)) o.push('x'); return o.filter(p => PLATS.includes(p)); }
function mediaIn(q){ const o = []; if (/\bvideos?\b|\breels?\b|\bshorts?\b/.test(q)) o.push('video'); if (/\bimages?\b|\bphotos?\b|\bcarousels?\b|\bpictures?\b/.test(q)) o.push('image'); if (/\btext\b|\barticles?\b|\bblogs?\b/.test(q)) o.push('text'); return o; }
function readQuestion(q){
  q = q.toLowerCase().trim();
  const fresh = !isFollowUp(q);
  const add = /^(add|also|plus|include|and)\b/.test(q), drop = /^(remove|drop|without|exclude)\b/.test(q);
  if (fresh){ S.days = 14; S.channel = 'all'; S.view = 'combined'; S.sort = 'desc'; S.sortBy = null; S.hl = null; S.plats = new Set(PLATS); S.media = new Set(ALLM); S.metrics = ['er']; }
  const n0 = S.plats.size;
  const mix = (cur, got) => add ? [...new Set([...cur, ...got])] : drop ? cur.filter(x => !got.includes(x)) : got;
  const ms = metricsIn(q); if (ms.length) S.metrics = mix(S.metrics, ms).slice(0, 4); if (!S.metrics.length) S.metrics = ['er'];
  const w = q.match(/(\d+)\s*(day|week)/);
  if (w) S.days = Math.min(MAXDAYS, +w[1] * (w[2]==='week' ? 7 : 1)); else if (/this week|last week|past week/.test(q)) S.days = 7; else if (/two weeks|fortnight/.test(q)) S.days = 14; else if (/month|30 days/.test(q)) S.days = Math.min(30, MAXDAYS);
  const ps = psIn(q); if (ps.length) S.plats = new Set(mix([...S.plats], ps)); if (/all platforms|every platform/.test(q) && !ps.length) S.plats = new Set(PLATS); if (!S.plats.size) S.plats = new Set(PLATS);
  const md = mediaIn(q); if (md.length) S.media = new Set(mix([...S.media], md)); if (/all media|all formats|any media|every format/.test(q) || !S.media.size) S.media = new Set(ALLM);
  if (/organic (and|\+|&) paid|both channels|all types/.test(q)) S.channel = 'all'; else if (/organic/.test(q)) S.channel = 'organic'; else if (/\bpaid\b|\bads\b/.test(q)) S.channel = 'paid';
  if (/combine|merged|together|overall|all platforms/.test(q)) S.view = 'combined'; else if (/each platform|per platform|by platform|separately/.test(q)) S.view = 'per'; else if (add && ps.length && S.plats.size > n0) S.view = 'combined';
  if (/least to most|lowest first|ascending|worst first|weakest/.test(q)) S.sort = 'asc'; else if (/most to least|highest first|descending|best first/.test(q)) S.sort = 'desc';
  S.sel.clear();
}

/* ---------- compute (this is the on-device step) ---------- */
const acc0 = () => ({impr:0, reach:0, eng:0, clicks:0, spend:0, conv:0, saves:0, likes:0, com:0, sh:0, views:0, has:0, engI:0, clicksI:0, n:0});
function addRow(a, r){
  a.impr += r.impr; a.reach += r.reach; a.eng += r.eng; a.clicks += r.clicks; a.spend += r.spend; a.conv += r.conv; a.saves += r.saves; a.likes += r.likes; a.com += r.com; a.sh += r.sh; a.views += r.views; a.has |= r.a; a.n++;
  // rates only use rows whose file reports impressions, so a comment export never drags a rate towards zero
  if (r.a & B.impr){ if (r.a & B.eng) a.engI += r.eng; if (r.a & B.clicks) a.clicksI += r.clicks; }
}
function agg(rows, keyFn){
  const m = new Map();
  rows.forEach(r => {
    const k = keyFn(r); let a = m.get(k);
    if (!a) m.set(k, a = {k, ...acc0(), ids:new Set(), plats:new Set(), chs:new Set()});
    addRow(a, r);
    const c = C[r.id]; a.ids.add(r.id); a.plats.add(c.p); a.chs.add(c.ch); a.g = c.g; a.t = c.t; a.f = c.f;
  });
  return [...m.values()];
}
/* NaN means "not in these files" and renders as n/a, never as a zero */
function val(a, m = S.metric){
  if ((a.has & NEED[m]) !== NEED[m]) return NaN;
  return m==='er' ? (a.impr ? a.engI/a.impr : NaN) : m==='ctr' ? (a.impr ? a.clicksI/a.impr : NaN) : m==='impressions' ? a.impr : m==='reach' ? a.reach : m==='engagements' ? a.eng : m==='clicks' ? a.clicks : m==='spend' ? a.spend : m==='conversions' ? a.conv : m==='likes' ? a.likes : m==='comments' ? a.com : m==='shares' ? a.sh : m==='views' ? a.views : a.saves;
}
/* sort helper: n/a always last */
const byVal = (m, dir) => (a, b) => { const x = val(a, m), y = val(b, m), fx = Number.isFinite(x), fy = Number.isFinite(y); return fx && fy ? dir*(x - y) : fx ? -1 : fy ? 1 : 0; };
const inScope = r => { const c = C[r.id]; return S.plats.has(c.p) && (S.channel==='all' || c.ch===S.channel) && S.media.has(mediaOf(c)); };
/* off = 0 is the selected range, off = 1 the equal-length period just before it */
const winOf = off => ({from:dayMinus(S.days*(off + 1)), to:dayMinus(S.days*off + 1)});
function scoped(off = 0){ const w = winOf(off); return M.filter(r => r.d >= w.from && r.d <= w.to && inScope(r)); }
const sortM = () => S.sortBy && METRICS[S.sortBy] ? S.sortBy : S.metrics[0];
function run(){
  let view = S.view, note = '';
  const bad = S.metrics.filter(m => m==='reach' || m==='impressions');
  if (view==='combined' && bad.length){ view = 'per'; note = `${bad.map(m => METRICS[m]).join(' and ')} cannot be added up across platforms (the same person is counted more than once), so this is shown per platform.`; }
  const base = scoped(), prev = scoped(1), key = view==='combined' ? (r => C[r.id].g) : (r => r.id), dir = S.sort==='asc' ? 1 : -1;
  const list = agg(base, key).sort(byVal(sortM(), dir));
  const rows = S.sel.size ? base.filter(r => S.sel.has(key(r))) : base;
  const prevRows = S.sel.size ? prev.filter(r => S.sel.has(key(r))) : prev;
  const listSel = S.sel.size ? list.filter(a => S.sel.has(a.k)) : list;
  return {view, note, base, prev, rows, prevRows, list, listSel, key};
}
const median = v => { const s = v.filter(Number.isFinite).sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1)/2] : (s[n/2 - 1] + s[n/2])/2) : NaN; };
const statsOf = v => { v = v.filter(Number.isFinite); return v.length ? {best:Math.max(...v), avg:v.reduce((a, b) => a + b, 0)/v.length, med:median(v), least:Math.min(...v), n:v.length} : null; };
const REFS = [['best','var(--good)','Best'], ['med','var(--muted)','Your median'], ['least','var(--warn)','Least']];
const refLegend = (st, m) => st ? `<div class="rl">${REFS.map(([k, c, l]) => `<span><i style="--c:${c}"></i>${l} ${fmt(m, st[k])}</span>`).join('')}<span class="rm" data-tip="${mtip(m)}">on ${METRICS[m]}</span></div>` : '';
const mLegend = () => S.metrics.length > 1 ? `<div class="legend">${S.metrics.map((m, j) => `<span style="--c:${mcol(j)}" data-tip="${mtip(m)}"><i></i>${METRICS[m]}</span>`).join('')}</div>` : '';
const platBadges = a => [...a.plats].map(p => `<b>${PLAT[p]}</b>`).join('');
const dotOf = a => S.view==='combined' && a.plats.size > 1 ? 'var(--accent)' : col([...a.plats][0]);
const tipOf = (title, ms, get) => esc(title) + ms.map(m => '\n' + METRICS[m] + ': ' + fmt(m, get(m))).join('');
const refLines = (st, mx0, yOf, x1, x2) => st ? REFS.map(([k, c]) => { const y = yOf(st[k]/mx0); return `<line x1="${x1}" x2="${x2}" y1="${y}" y2="${y}" stroke="${c}" stroke-width="1.4" stroke-dasharray="3 3" pointer-events="none"/>`; }).join('') : '';
const NA_MSG = m => `<p class="sub na">${METRICS[m]} is not in these files${whoHas(m).y.length ? ' (only ' + whoHas(m).y.join(', ') + ' report it)' : ''}. Pick another metric or add an export that has it.</p>`;

/* ---------- highlight: click a platform, media type, theme or post in any chart and the others follow ---------- */
function hlOn(a){
  if (!S.hl) return true;
  const {k, v} = S.hl, ids = [...a.ids];
  return k==='plat' ? a.plats.has(v) : k==='media' ? ids.some(id => mediaOf(C[id])===v) : k==='theme' ? ids.some(id => (THEME[C[id].g] || 'Other')===v) : ids.some(id => id===v || C[id].g===v);
}
const hlAttr = (k, v) => `data-hl="${k}|${esc(v)}" style="cursor:pointer"`;
const dim = on => on ? '' : ' opacity=".22"';
const HLN = {plat:'platform', media:'media type', theme:'theme', post:'post'};
const hlLabel = () => !S.hl ? '' : S.hl.k==='plat' ? PLAT[S.hl.v] : S.hl.k==='media' ? MEDIA[S.hl.v] : S.hl.k==='theme' ? S.hl.v : (C[S.hl.v] ? C[S.hl.v].t : (DATA.content.find(c => c.g===S.hl.v) || {t:S.hl.v}).t);

/* ---------- charts (SVG) ---------- */
function barsSVG(list){
  const ms = S.metrics, n = ms.length, W = 430, LW = 122, RW = 44, bh = n > 1 ? 8 : 11, rowH = n*bh + 9, H = Math.max(rowH*list.length, 20) + 2, bw = W - LW - RW;
  const mx = ms.map(m => Math.max(...list.map(a => vz(val(a, m))), 1e-9)), st = statsOf(list.map(a => val(a, ms[0])));
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(ms.map(m => METRICS[m]).join(', '))} by post">`;
  list.forEach((a, i) => {
    const y0 = i*rowH + 2, mid = y0 + n*bh/2, dot = dotOf(a);
    s += `<g ${hlAttr('post', a.k)}${dim(hlOn(a))}><circle cx="5" cy="${mid}" r="3.5" fill="${dot}"/><text x="14" y="${mid + 3.5}" font-size="10" fill="var(--ink)">${esc(trunc(a.t, 21))}</text>`;
    ms.forEach((m, j) => { const v = val(a, m), y = y0 + j*bh, w = Number.isFinite(v) ? Math.max(2, v/mx[j]*bw) : 0, c = n > 1 ? mcol(j) : dot, r = (bh - 2)/2;
      s += `<rect x="${LW}" y="${y}" width="${bw}" height="${bh - 2}" rx="${r}" fill="var(--line)"/>${w ? `<rect x="${LW}" y="${y}" width="${w}" height="${bh - 2}" rx="${r}" fill="${c}"/>` : ''}<text x="${LW + bw + 6}" y="${y + bh - 2.5}" font-size="${n > 1 ? 8.5 : 10}" fill="var(--muted)">${fmt(m, v)}</text>`; });
    s += `<rect data-tip="${tipOf(a.t + ' · ' + [...a.plats].map(x => PLAT[x]).join(', '), ms, m => val(a, m))}" x="0" y="${y0 - 2}" width="${W}" height="${rowH}" fill="transparent"/></g>`;
  });
  if (st) REFS.forEach(([k, c]) => { const x = LW + st[k]/mx[0]*bw; s += `<line x1="${x}" x2="${x}" y1="0" y2="${H}" stroke="${c}" stroke-width="1.4" stroke-dasharray="3 3" pointer-events="none"/>`; });
  return s + '</svg>';
}
/* days of a window, oldest first */
function winDates(off){ const out = []; for (let i = S.days - 1; i >= 0; i--){ const d = new Date(MAXD + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - i - off*S.days); out.push(d.toISOString().slice(0, 10)); } return out; }
/* posts whose engagements are lifetime totals but whose views arrive per day (YouTube Studio): a per-day rate would divide
   a lifetime count by one day of views, so these posts stay out of per-day rate lines (their per-post rate is unaffected) */
const MIXED = (() => { const e = new Set(), v = new Set(); M.forEach(r => { if (r.a & B.eng) e.add(r.id); else if (r.a & B.impr) v.add(r.id); }); return new Set([...e].filter(id => v.has(id))); })();
const rateRows = rows => MIXED.size ? rows.filter(r => !MIXED.has(r.id)) : rows;
function daily(rows, off, split){
  const dates = winDates(off), idx = new Map(dates.map((d, i) => [d, i])), out = {};
  rows.forEach(r => { const i = idx.get(r.d); if (i === undefined) return; const n = split ? split(r) : 'all'; (out[n] || (out[n] = dates.map(acc0))); addRow(out[n][i], r); });
  return {dates, out};
}
/* a day with no posts is 0 for counts the files report; rates on such days are gaps, not zeros */
const seriesOf = (arr, m) => { const has = arr.reduce((a, o) => a | o.has, 0), ok = (has & NEED[m]) === NEED[m]; return arr.map(o => { const v = val(o, m); return Number.isFinite(v) ? v : ok && !isRate(m) ? 0 : NaN; }); };
const pathOf = (vals, X, Y) => { let d = '', pen = false; vals.forEach((v, i) => { if (!Number.isFinite(v)){ pen = false; return; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true; }); return d; };
function lineData(R){
  const ms = S.metrics, multi = ms.length > 1, merge = multi || R.view==='combined';
  const names = merge ? ['all'] : PLATS.filter(p => S.plats.has(p)), split = merge ? null : (r => C[r.id].p);
  const blank = d => d.dates.map(acc0), mk = (rows, off, rate) => daily(rate ? rateRows(rows) : rows, off, split);
  const D = rate => ({cur:mk(R.rows, 0, rate), prv:S.prev ? mk(R.prevRows, 1, rate) : null}), DC = D(false), DR = MIXED.size ? D(true) : DC, pick = m => isRate(m) ? DR : DC, cur = DC.cur;
  const series = multi ? ms.map((m, j) => { const {cur, prv} = pick(m); return {label:METRICS[m], color:mcol(j), m, key:'all', v:seriesOf(cur.out.all || blank(cur), m), pv:prv ? seriesOf(prv.out.all || blank(prv), m) : null}; })
    : names.map(n => { const {cur, prv} = pick(ms[0]); return {label:n==='all' ? 'All platforms' : PLAT[n], color:n==='all' ? 'var(--accent)' : col(n), m:ms[0], key:n, v:seriesOf(cur.out[n] || blank(cur), ms[0]), pv:prv ? seriesOf(prv.out[n] || blank(prv), ms[0]) : null}; });
  return {dates:cur.dates, series, multi};
}
const dLabel = d => d.slice(5).replace('-', '/');
function lineSVG(R){
  const L = lineData(R), {dates, series, multi} = L, ms = S.metrics;
  const fin = a => a.filter(Number.isFinite);
  if (!series.some(se => fin(se.v).length)) return {svg:NA_MSG(ms[0]), st:null, series, multi};
  const W = 430, L0 = 38, X = i => L0 + (dates.length > 1 ? i/(dates.length - 1)*(W - L0 - 6) : 0);
  const prevTip = (se, i) => se.pv ? '\nPrevious period: ' + fmt(se.m, se.pv[i]) : '';
  if (multi && S.lineMode !== 'overlay'){
    /* small multiples: one panel per metric, shared time axis, each on its own scale */
    const ph = 58, gap = 10, T = 4, H = series.length*(ph + gap) + 16;
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Each metric per day">`;
    series.forEach((se, k) => {
      const top = T + k*(ph + gap), mx = Math.max(...fin(se.v), ...(se.pv ? fin(se.pv) : []), 1e-9), Y = v => top + ph - 4 - v/mx*(ph - 14);
      s += `<line x1="${L0}" x2="${W - 6}" y1="${top + ph - 4}" y2="${top + ph - 4}" stroke="var(--line)"/><text x="${L0}" y="${top + 7}" font-size="9" fill="${se.color}" font-weight="600">${esc(se.label)}</text><text x="${W - 6}" y="${top + 7}" text-anchor="end" font-size="8.5" fill="var(--muted)">max ${fmt(se.m, mx)}</text>`;
      if (se.pv) s += `<path d="${pathOf(se.pv, X, Y)}" fill="none" stroke="${se.color}" stroke-width="1.4" stroke-dasharray="4 3" opacity=".45"/>`;
      s += `<path d="${pathOf(se.v, X, Y)}" fill="none" stroke="${se.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      se.v.forEach((v, i) => { if (Number.isFinite(v)) s += `<circle cx="${X(i)}" cy="${Y(v)}" r="5" fill="transparent" data-tip="${esc(dLabel(dates[i]) + '\n' + se.label + ': ' + fmt(se.m, v) + prevTip(se, i))}"/>`; });
    });
    [0, Math.floor((dates.length - 1)/2), dates.length - 1].forEach(i => s += `<text x="${X(i)}" y="${H - 3}" text-anchor="${i===0 ? 'start' : i===dates.length - 1 ? 'end' : 'middle'}" font-size="9" fill="var(--muted)">${dLabel(dates[i])}</text>`);
    return {svg:s + '</svg>', st:statsOf(series[0].v), series, multi};
  }
  const g = Math.max(...series.flatMap(se => [...fin(se.v), ...(se.pv ? fin(se.pv) : [])]), 1e-9);
  const mxs = multi ? series.map(se => Math.max(...fin(se.v), ...(se.pv ? fin(se.pv) : []), 1e-9)) : series.map(() => g);
  const st = statsOf(multi ? series[0].v : series.flatMap(se => se.v));
  const H = 175, T = 8, Bm = 20, ih = H - T - Bm, Yf = f => T + ih - Math.min(f/1.08, 1)*ih;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Trend per day">`;
  for (let k = 0; k <= 4; k++){ const f = k/4, y = Yf(f); s += `<line x1="${L0}" x2="${W - 6}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${L0 - 6}" y="${y + 3.5}" text-anchor="end" font-size="9" fill="var(--muted)">${multi ? Math.round(f*100) + '%' : fmt(ms[0], g*f)}</text>`; }
  [0, Math.floor((dates.length - 1)/2), dates.length - 1].forEach(i => s += `<text x="${X(i)}" y="${H - 5}" text-anchor="${i===0 ? 'start' : i===dates.length - 1 ? 'end' : 'middle'}" font-size="9" fill="var(--muted)">${dLabel(dates[i])}</text>`);
  s += refLines(st, multi ? mxs[0] : g, Yf, L0, W - 6);
  series.forEach((se, k) => {
    const Y = v => Yf(v/mxs[k]), on = !S.hl || S.hl.k !== 'plat' || se.key===S.hl.v || se.key==='all';
    s += `<g${dim(on)} ${se.key !== 'all' ? hlAttr('plat', se.key) : ''}>`;
    if (se.pv) s += `<path d="${pathOf(se.pv, X, Y)}" fill="none" stroke="${se.color}" stroke-width="1.5" stroke-dasharray="4 3" opacity=".45"/>`;
    s += `<path d="${pathOf(se.v, X, Y)}" fill="none" stroke="${se.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
    se.v.forEach((v, i) => { if (Number.isFinite(v)) s += `<circle cx="${X(i)}" cy="${Y(v)}" r="${i===dates.length - 1 ? 3.5 : 2}" fill="${se.color}"/><circle cx="${X(i)}" cy="${Y(v)}" r="6" fill="transparent" data-tip="${esc(dLabel(dates[i]) + '\n' + se.label + ': ' + fmt(se.m, v) + prevTip(se, i))}"/>`; });
    s += '</g>';
  });
  return {svg:s + '</svg>', st, series, multi};
}
function sparkSVG(vals, color, w = 84, h = 22){
  const f = vals.filter(Number.isFinite); if (f.length < 2) return '';
  const mx = Math.max(...f), mn = Math.min(...f), X = i => i/(vals.length - 1)*(w - 2) + 1, Y = v => h - 2 - (mx > mn ? (v - mn)/(mx - mn) : .5)*(h - 4);
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${pathOf(vals, X, Y)}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
function colsSVG(items){
  if (!items.length) return '<p class="sub">No data for these filters.</p>';
  const ms = S.metrics, n = ms.length;
  if (!ms.some((m, j) => items.some(it => Number.isFinite(it.vals[j])))) return NA_MSG(ms[0]);
  const W = 430, H = 185, L = 6, T = 14, Bm = 30, iw = W - L - 4, ih = H - T - Bm;
  const mx = ms.map((m, j) => Math.max(...items.map(it => vz(it.vals[j])), 1e-9)), st = statsOf(items.map(it => it.vals[0]));
  const gw = iw/items.length, bw = Math.min(28, gw*0.76/n), Yf = f => T + ih - f*ih*0.92;
  let s = `<svg viewBox="0 0 ${W} ${H}"><line x1="${L}" x2="${W - 4}" y1="${T + ih}" y2="${T + ih}" stroke="var(--line)"/>`;
  items.forEach((it, i) => {
    const cx = L + gw*i + gw/2;
    s += `<g${dim(it.on !== false)} ${it.hl ? hlAttr(it.hl[0], it.hl[1]) : ''}>`;
    it.vals.forEach((v, j) => { const h = vz(v)/mx[j]*ih*0.92, x = cx - bw*n/2 + bw*j; s += `<rect x="${x}" y="${T + ih - h}" width="${bw - 1}" height="${h}" rx="3" fill="${n > 1 ? mcol(j) : it.color}"/>`; if (n===1 && items.length <= 8) s += `<text x="${x + bw/2}" y="${T + ih - h - 3}" font-size="8.5" text-anchor="middle" fill="var(--muted)">${fmt(ms[0], v)}</text>`; });
    s += `<text x="${cx}" y="${H - 12}" font-size="9" text-anchor="middle" fill="var(--muted)">${esc(trunc(it.label, 10))}</text><rect data-tip="${tipOf(it.label, ms, m => it.vals[ms.indexOf(m)])}" x="${L + gw*i}" y="${T}" width="${gw}" height="${ih + Bm}" fill="transparent"/></g>`;
  });
  return s + refLines(st, mx[0], Yf, L, W - 4) + '</svg>';
}
function scatterSVG(list){
  if (!list.length) return '<p class="sub">No data for these filters.</p>';
  const m = S.metrics[0], xm = m==='impressions' ? (hasM('reach') ? 'reach' : 'engagements') : hasM('impressions') ? 'impressions' : 'engagements';
  if (!list.some(a => Number.isFinite(val(a, m)))) return NA_MSG(m);
  const W = 430, H = 190, L = 40, T = 10, Bm = 24, iw = W - L - 10, ih = H - T - Bm;
  const xs = list.map(a => vz(val(a, xm))), ys = list.map(a => vz(val(a, m))), xmax = Math.max(...xs, 1)*1.08, ymax = Math.max(...ys, 1e-9)*1.12, emax = Math.max(...list.map(a => a.eng), 1);
  const X = v => L + v/xmax*iw, Y = v => T + ih - v/ymax*ih, st = statsOf(list.map(a => val(a, m)));
  let s = `<svg viewBox="0 0 ${W} ${H}">`;
  for (let k = 0; k <= 3; k++){ const v = ymax*k/3, y = Y(v); s += `<line x1="${L}" x2="${W - 10}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${L - 6}" y="${y + 3.5}" text-anchor="end" font-size="9" fill="var(--muted)">${fmt(m, v)}</text>`; }
  [0, 0.5, 1].forEach(f => s += `<text x="${L + f*iw}" y="${H - 6}" text-anchor="${f===0 ? 'start' : f===1 ? 'end' : 'middle'}" font-size="9" fill="var(--muted)">${Math.round(xmax*f/1.08).toLocaleString('en')}</text>`);
  s += `<text x="${W - 10}" y="${H - 16}" text-anchor="end" font-size="8.5" fill="var(--muted)">${METRICS[xm]}</text>`;
  s += refLines(st, ymax, v => Y(v*ymax), L, W - 10);
  list.forEach(a => { if (!Number.isFinite(val(a, m))) return; const r = 3.5 + 6*Math.sqrt(a.eng/emax), on = hlOn(a); s += `<circle ${hlAttr('post', a.k)} cx="${X(vz(val(a, xm)))}" cy="${Y(val(a, m))}" r="${r}" fill="${dotOf(a)}" fill-opacity="${on ? .72 : .12}" stroke="var(--surface)" stroke-width="1" data-tip="${tipOf(a.t + ' · ' + [...a.plats].map(x => PLAT[x]).join(', '), [m, xm], k => val(a, k))}"/>`; });
  return s + '</svg>';
}

/* ---------- Insights: best time, format mix, hashtags, organic vs paid ---------- */
const DOW = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const dowOf = d => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7;
const sumAggs = L => L.reduce((o, a) => { for (const k of ['impr','reach','eng','clicks','spend','conv','saves','likes','com','sh','views','engI','clicksI','n']) o[k] += a[k]; o.has |= a.has; a.ids.forEach(i => o.ids.add(i)); a.plats.forEach(p => o.plats.add(p)); return o; }, {...acc0(), ids:new Set(), plats:new Set()});
function perPost(rows){ return agg(rows, r => r.id).filter(hlOn); }
function bestTimeHTML(posts, m){
  const withH = posts.filter(a => { const c = C[[...a.ids][0]]; return c.h !== null && c.h !== undefined && Number.isFinite(val(a, m)); });
  if (withH.length < 3) return `<p class="sub na">This needs at least 3 posts with a publish time${posts.length ? '' : ' in this range'}. Meta Business Suite (Instagram, Facebook) and X exports include the time; ${withH.length ? 'only ' + withH.length + ' of these posts ' + (withH.length===1 ? 'has' : 'have') + ' one' : 'none of these posts has one'}.</p>`;
  const BL = [[0,'0-6h'],[6,'6-9h'],[9,'9-12h'],[12,'12-15h'],[15,'15-18h'],[18,'18-21h'],[21,'21-24h']], blk = h => BL.reduce((b, x, i) => h >= x[0] ? i : b, 0);
  const cell = {}; withH.forEach(a => { const c = C[[...a.ids][0]], k = dowOf(c.d) + ':' + blk(c.h); (cell[k] = cell[k] || []).push(val(a, m)); });
  const meds = Object.entries(cell).filter(([, v]) => v.length >= 3).map(([k, v]) => [k, median(v), v.length]), mx = Math.max(...meds.map(x => x[1]), 1e-9);
  let h = `<div class="heat" style="--cols:${BL.length}"><span></span>${BL.map(b => `<span class="hh">${b[1]}</span>`).join('')}`;
  DOW.forEach((d, di) => { h += `<span class="hd">${d}</span>`; BL.forEach((b, bi) => { const v = cell[di + ':' + bi] || [], md = median(v), ok = v.length >= 3; h += `<span class="hc${ok ? '' : ' lo'}" style="--a:${ok ? (0.12 + 0.88*md/mx).toFixed(2) : 0}" data-tip="${esc(d + ' ' + b[1] + '\n' + v.length + ' post' + (v.length===1 ? '' : 's') + (v.length ? '\nMedian ' + METRICS[m].toLowerCase() + ': ' + fmt(m, md) : '') + (ok ? '' : '\nFewer than 3 posts, so not ranked'))}">${v.length || ''}</span>`; }); });
  const top = meds.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v, n]) => { const [di, bi] = k.split(':').map(Number); return `<b>${DOW[di]} ${BL[bi][1]}</b> ${fmt(m, v)} <small>(${n} posts)</small>`; });
  return h + `</div><p class="sub tight">${top.length ? 'Best slots by median ' + METRICS[m].toLowerCase() + ': ' + top.join(' · ') : 'No slot has 3 or more posts yet, so nothing is ranked.'} Times are as written in your exports.</p>`;
}
function formatMixHTML(posts, m){
  const by = {}; posts.forEach(a => { const f = fmtName(C[[...a.ids][0]].f); (by[f] = by[f] || []).push(a); });
  const rows = Object.entries(by).map(([f, L]) => ({f, n:L.length, md:median(L.map(a => val(a, m)))})).sort((a, b) => b.n - a.n);
  if (!rows.length) return '<p class="sub">No posts for these filters.</p>';
  const tot = posts.length, mx = Math.max(...rows.map(r => vz(r.md)), 1e-9);
  return `<div class="fmix"><div class="fh"><span>Format</span><span>Share of posts</span><span>Median ${esc(METRICS[m].toLowerCase())} per post</span></div>${rows.map(r => `<div class="fr"><span>${esc(r.f)} <small>${r.n}</small></span><span class="fb"><i style="width:${(r.n/tot*100).toFixed(1)}%"></i><em>${Math.round(r.n/tot*100)}%</em></span><span class="fb alt"><i style="width:${(vz(r.md)/mx*100).toFixed(1)}%"></i><em>${fmt(m, r.md)}</em></span></div>`).join('')}</div>`;
}
const fmtName = f => ({REEL:'Reel', VIDEO:'Video', short:'Short', video:'Video', IMAGE:'Image', CAROUSEL:'Carousel', DOCUMENT:'Document', TEXT:'Text', POST:'Post', AD:'Ad', PAGE:'Web page', ARTICLE:'Article'})[f] || String(f || 'Post').replace(/^./, c => c.toUpperCase());
const STOP = new Set('the a an and or for to of in on at by with from is are was be this that it its our your you we my how why what when who new more just not all can will about into out up get one two'.split(' '));
function tagsHTML(posts, m){
  const tg = {}, kw = {};
  posts.forEach(a => { const c = C[[...a.ids][0]], txt = String(c.cap || c.t || ''), seen = new Set();
    (txt.match(/#[\p{L}\p{N}_]+/gu) || []).forEach(h => { h = h.toLowerCase(); if (seen.has(h)) return; seen.add(h); (tg[h] = tg[h] || []).push(a); });
    txt.replace(/#[\p{L}\p{N}_]+/gu, ' ').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 3 && !STOP.has(w) && !/^\d+$/.test(w)).forEach(w => { if (seen.has(w)) return; seen.add(w); (kw[w] = kw[w] || []).push(a); }); });
  const useTags = Object.keys(tg).length > 0, src = useTags ? tg : kw, minN = useTags ? 1 : 3;
  const rows = Object.entries(src).filter(([, L]) => L.length >= minN).map(([k, L]) => ({k, n:L.length, a:sumAggs(L)})).sort((x, y) => y.n - x.n || vz(val(y.a, m)) - vz(val(x.a, m))).slice(0, 8);
  if (!rows.length) return '<p class="sub na">No captions with hashtags or repeated keywords in these files. Exports with a caption, description or post text column fill this in.</p>';
  return `<p class="sub tight">${useTags ? 'Hashtags' : 'Caption keywords used in 3 or more posts'}, organic and paid together</p><table class="tbl"><thead><tr><th>${useTags ? 'Hashtag' : 'Keyword'}</th><th>Posts</th><th data-tip="${mtip(m)}">${METRICS[m]}</th><th data-tip="${mtip(hasM('reach') ? 'reach' : 'impressions')}">${hasM('reach') ? 'Avg reach' : 'Avg impressions'}</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.k)}</td><td class="num">${r.n}</td><td class="num"><b>${fmt(m, val(r.a, m))}</b></td><td class="num">${fmt('reach', val(r.a, hasM('reach') ? 'reach' : 'impressions')/r.n)}</td></tr>`).join('')}</tbody></table>`;
}
function paidSplitHTML(rows, m){
  const paid = rows.filter(r => C[r.id].ch==='paid');
  if (!paid.length) return `<p class="sub na">No paid rows in this range. Meta Ads Manager, LinkedIn Campaign Manager or boosted posts add the paid side.</p>`;
  const ps = PLATS.filter(p => S.plats.has(p)), items = ps.map(p => { const o = agg(rows.filter(r => C[r.id].p===p && C[r.id].ch==='organic'), () => 1)[0], q = agg(rows.filter(r => C[r.id].p===p && C[r.id].ch==='paid'), () => 1)[0]; return {p, o:o ? val(o, m) : NaN, q:q ? val(q, m) : NaN}; }).filter(x => Number.isFinite(x.o) || Number.isFinite(x.q));
  const rate = isRate(m), mx = Math.max(...items.map(x => rate ? Math.max(vz(x.o), vz(x.q)) : vz(x.o) + vz(x.q)), 1e-9);
  return `<div class="cl"><span><i style="background:var(--accent)"></i>Organic</span><span><i style="background:var(--m3)"></i>Paid</span></div>${items.map(x => `<div class="split" ${hlAttr('plat', x.p)}><span><span style="color:${col(x.p)}">●</span> ${PLAT[x.p]}</span>${rate
    ? `<div class="sb2"><div class="tk"><i style="width:${vz(x.o)/mx*100}%;background:var(--accent)"></i></div><div class="tk"><i style="width:${vz(x.q)/mx*100}%;background:var(--m3)"></i></div></div>`
    : `<div class="tk"><i style="width:${vz(x.o)/mx*100}%;background:var(--accent)"></i><i style="width:${vz(x.q)/mx*100}%;background:var(--m3)"></i></div>`}<span class="v num" data-tip="${esc('Organic: ' + fmt(m, x.o) + '\nPaid: ' + fmt(m, x.q))}">${fmt(m, x.o)} · ${fmt(m, x.q)}</span></div>`).join('')}<p class="sub tight">${rate ? 'Rates side by side' : 'Organic and paid stacked'}, ${METRICS[m].toLowerCase()}.</p>`;
}

/* ---------- paged tables ---------- */
const TP = {};
function pagedTable(id, navId, head, rows, per, foot = ''){
  per = ALLROWS ? 1e9 : per;
  const n = rows.length, pages = Math.max(1, Math.ceil(n / per)); let p = Math.min(TP[id] || 0, pages - 1); TP[id] = p;
  $('#' + id).innerHTML = `<thead><tr>${head}</tr></thead><tbody>${rows.slice(p*per, p*per + per).join('') || '<tr><td colspan="12">Nothing matches these filters.</td></tr>'}</tbody>${foot}`;
  $('#' + navId).innerHTML = n > per ? `<span class="num">${p*per + 1}-${Math.min(n, p*per + per)} of ${n}</span><button type="button" aria-label="Previous rows" ${p===0 ? 'disabled' : ''}>‹</button><button type="button" aria-label="Next rows" ${p >= pages - 1 ? 'disabled' : ''}>›</button>` : `<span class="num">${n} row${n===1 ? '' : 's'}</span>`;
  const b = $('#' + navId).querySelectorAll('button'); if (b[0]){ b[0].onclick = () => { TP[id]--; pagedTable(id, navId, head, rows, per, foot); fit(); }; b[1].onclick = () => { TP[id]++; pagedTable(id, navId, head, rows, per, foot); fit(); }; }
}
const mTh = () => S.metrics.map((m, j) => `<th data-tip="${mtip(m)}"><i class="td" style="background:${S.metrics.length > 1 ? mcol(j) : 'var(--accent)'}"></i>${METRICS[m]}</th>`).join('');
const extraM = () => ['impressions', 'engagements'].filter(m => !S.metrics.includes(m) && hasM(m));
const tileMs = () => { const o = [...S.metrics]; ['er', 'impressions', 'engagements', 'clicks', 'likes', 'comments', 'views'].forEach(m => { if (o.length < 4 && !o.includes(m) && hasM(m)) o.push(m); }); return o.slice(0, 4); };
/* change versus the previous equal-length period; rates move in points, counts in percent */
function delta(m, v, p){
  if (!Number.isFinite(v) || !Number.isFinite(p) || (!isRate(m) && p === 0)) return {txt:NOPREV ? '' : 'n/a', cls:'', tip:`No ${METRICS[m].toLowerCase()} in the ${S.days} days before, so there is nothing to compare with.`};
  const d = isRate(m) ? (v - p)*100 : (v - p)/p*100, up = d >= 0, txt = (up ? '+' : '') + (isRate(m) ? d.toFixed(2) + ' pts' : (Math.abs(d) >= 100 ? Math.round(d) : d.toFixed(1)) + '%');
  return {txt, cls:Math.abs(d) < 0.005 ? '' : up ? 'up' : 'dn', tip:`Previous ${S.days} days: ${fmt(m, p)}`};
}
const sumOf = rows => agg(rows, () => 1)[0];
const reachBlocked = m => m==='reach' && new Set(scoped().map(r => C[r.id].p)).size > 1;

/* ---------- render: Ask ---------- */
let NOPREV = false;
/* ---------- follower growth (account-level files) ---------- */
const ACC = (DATA.acc || []).slice().sort((a, b) => a.d < b.d ? -1 : 1);
const ACCK = [...new Set(ACC.map(r => r.p + '|' + r.a))];
/** Followers per account over the selected range. A file that ends before the range is read over its own last days, and says so. */
function folRows(){
  const w = winOf(0);
  return ACCK.map(k => {
    const all = ACC.filter(r => r.p + '|' + r.a === k), p = all[0].p, last = all[all.length - 1].d;
    const to = last < w.from ? last : w.to, from = last < w.from ? (() => { const d = new Date(last + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - S.days + 1); return d.toISOString().slice(0, 10); })() : w.from;
    const inW = all.filter(r => r.d >= from && r.d <= to), before = all.filter(r => r.d < from && r.f != null).pop();
    if (!inW.length) return null;
    const fs = inW.filter(r => r.f != null), end = fs.length ? fs[fs.length - 1].f : null;
    const startF = before ? before.f : fs.length ? fs[0].f : null;
    const counts = (before ? 1 : 0) + fs.length, gained = counts >= 2 && end != null && startF != null ? end - startF : inW.some(r => r.g != null) ? inW.reduce((t, r) => t + (r.g || 0), 0) : NaN;
    const base = end != null && Number.isFinite(gained) ? end - gained : NaN;
    const series = fs.length > 1 ? fs.map(r => r.f) : (() => { let c = 0; return inW.map(r => (c += r.g || 0)); })();
    return {k, p, a:all[0].a, end, gained, pct:base > 0 ? gained/base*100 : NaN, series, to, own:to !== w.to};
  }).filter(Boolean);
}
function renderFollowers(){
  const card = $('#folCard'); if (!card) return;
  if (!ACC.length){ card.hidden = true; return; }
  card.hidden = false;
  const rows = folRows().filter(r => !PLATS.includes(r.p) || S.plats.has(r.p)), sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v)).toLocaleString('en-US');
  $('#folSub').textContent = `Change over the last ${S.days} days, from your account-level files. Each account is counted on its own; followers are not added across platforms, because one person can follow you on several.`;
  $('#folTbl').innerHTML = `<thead><tr><th>Account</th><th>Platform</th><th data-tip="The latest count in the range">Followers</th><th data-tip="Net new followers in the range">Change</th><th>Change %</th><th>Trend</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.a || PLAT[r.p])}${r.own ? ` <small class="muted" data-tip="This file ends before the selected range, so its own last ${S.days} days are shown">to ${r.to.slice(5).replace('-', '/')}</small>` : ''}</td><td><span style="color:${col(r.p)}">●</span> ${PLAT[r.p]}</td><td class="num"><b>${r.end != null ? Math.round(r.end).toLocaleString('en-US') : 'n/a'}</b></td><td class="num ${r.gained > 0 ? 'up' : r.gained < 0 ? 'dn' : ''}">${Number.isFinite(r.gained) ? sgn(r.gained) : 'n/a'}</td><td class="num">${Number.isFinite(r.pct) ? (r.pct >= 0 ? '+' : '−') + Math.abs(r.pct).toFixed(1) + '%' : 'n/a'}</td><td>${sparkSVG(r.series, col(r.p), 84, 20)}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">No follower counts for the selected platforms.</td></tr>`}</tbody>`;
}
function renderAsk(){
  const R = run(), m0 = S.metrics[0], sm = sortM(); NOPREV = !R.prevRows.length;
  $('#note').hidden = !R.note; $('#note').textContent = R.note;
  $('#localBadge').innerHTML = `<i></i><span>Computed on this device from ${R.base.length} rows. No rows leave this device.</span>`;
  const stL = statsOf(R.list.map(a => val(a, m0))), ranked = R.list.filter(a => Number.isFinite(val(a, m0))).map(a => val(a, m0)).sort((a, b) => b - a), NP = ranked.length;
  const pctl = v => { if (NP < 20 || !Number.isFinite(v)) return ''; const r = ranked.findIndex(x => x <= v); const top = Math.max(1, Math.ceil((r + 1)/NP*100)); return top <= 10 ? 'Top 10%' : top <= 25 ? 'Top 25%' : top > 75 ? 'Bottom 25%' : ''; };
  const vsMed = v => { if (!stL || !Number.isFinite(v) || !stL.med) return ''; const d = (v - stL.med)/stL.med*100; return (d >= 0 ? '+' : '') + Math.round(d) + '% vs median'; };
  /* thumbnails (all posts, scroll sideways) */
  $('#strip').innerHTML = R.list.slice(0, 30).map(a => {
    const c = C[[...a.ids][0]], extra = S.metrics.slice(1).map((m, j) => `<span style="--c:${mcol(j + 1)}"><i></i>${fmt(m, val(a, m))}</span>`).join(''), v = val(a), vm = vsMed(v).replace(' vs median', ' vs med.'), pc = pctl(v);
    return `<button class="pc sq${hlOn(a) ? '' : ' dimmed'}" data-k="${esc(a.k)}" aria-pressed="${S.sel.has(a.k)}"><div class="thumb" style="--h:${hueOf(a.g)}"><div class="pl">${platBadges(a)}<b>${MEDIA[mediaOf(c)]}</b></div><em>${esc(a.t)}</em></div><div class="meta"><small>${METRICS[m0]}</small><strong class="num" ${S.metrics.length > 1 ? 'style="color:var(--m1)"' : ''}>${fmt(m0, v)}</strong>${vm || pc ? `<span class="vb ${v >= stL.med ? 'up' : 'dn'}" data-tip="Against your median post in this view; Top 10% is its rank in your own history">${vm}${pc ? ` <span class="pctl in">${pc}</span>` : ''}</span>` : ''}${extra ? `<div class="xm2">${extra}</div>` : ''}</div></button>`;
  }).join('') || '<p class="sub">No posts match these filters.</p>';
  document.querySelectorAll('.pc').forEach(b => b.onclick = () => { const k = b.dataset.k; S.sel.has(k) ? S.sel.delete(k) : S.sel.add(k); renderAsk(); });
  /* filter bar */
  const caret = '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>';
  $('#fbar').innerHTML = `
    <div class="ms"><button type="button" class="fsel sq" id="msb" aria-expanded="${S.msOpen}"><label>Metrics</label><span class="mdots">${S.metrics.map((m, j) => `<i style="background:${mcol(j)}"></i>`).join('')}</span><b>${METRICS[m0]}${S.metrics.length > 1 ? ' +' + (S.metrics.length - 1) : ''}</b>${caret}</button>
      <div class="pop sq" id="mpop" ${S.msOpen ? '' : 'hidden'}>${MKEYS.map(k => { const j = S.metrics.indexOf(k), on = j >= 0, dis = !on && S.metrics.length >= 4, na = !hasM(k); return `<label class="mchk${dis ? ' dis' : ''}${na ? ' na' : ''}" data-tip="${mtip(k)}"><input type="checkbox" data-m="${k}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}><i style="background:${on ? mcol(j) : 'var(--line)'}"></i>${METRICS[k]}${na ? '<small>not in your files</small>' : ''}</label>`; }).join('')}<small>Pick up to 4. Each gets its own colour. Hover a name for what it means.</small></div></div>
    <div class="fsel sq"><label for="fd">Range</label><select id="fd">${RANGES.map(n => `<option value="${n}" ${n===S.days ? 'selected' : ''}>Last ${n} days</option>`).join('')}</select></div>
    <div class="fsel sq"><label for="fc">Type</label><select id="fc">${[['all', 'Organic + paid'], ['organic', 'Organic'], ['paid', 'Paid']].map(([k, v]) => `<option value="${k}" ${k===S.channel ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div class="fsel sq"><label for="fs">Sort by</label><select id="fs">${MKEYS.filter(k => hasM(k) || k===sm).map(k => `<option value="${k}" ${k===sm ? 'selected' : ''}>${METRICS[k]}</option>`).join('')}</select></div>
    <div class="pfx" role="group" aria-label="Media type">${ALLM.map(k => `<button class="pf mf sq" data-k="${k}" aria-pressed="${S.media.has(k)}">${MEDIA[k]}</button>`).join('')}</div>
    <div class="pfx" role="group" aria-label="Platforms">${PLATS.map(p => `<button class="pf sq" style="--c:${col(p)}" data-p="${p}" aria-pressed="${S.plats.has(p)}"><i></i>${PLAT[p]}</button>`).join('')}</div>
    <div class="seg sq" role="group" aria-label="Order"><button class="sq" data-s="desc" aria-pressed="${S.sort==='desc'}">Most to least</button><button class="sq" data-s="asc" aria-pressed="${S.sort==='asc'}">Least to most</button></div>
    <div class="seg sq" role="group" aria-label="View"><button class="sq" data-v="per" aria-pressed="${S.view==='per'}">Per platform</button><button class="sq" data-v="combined" aria-pressed="${S.view==='combined'}">Combined</button></div>
    ${S.hl ? `<button type="button" class="hlchip sq" data-hlx title="Clear highlight">Highlighting ${HLN[S.hl.k]}: <b>${esc(trunc(hlLabel(), 28))}</b> ✕</button>` : ''}`;
  $('#msb').onclick = e => { e.stopPropagation(); S.msOpen = !S.msOpen; renderAsk(); };
  document.querySelectorAll('#mpop input').forEach(i => i.onchange = () => { pushHistory('filter change'); const k = i.dataset.m; S.metrics = i.checked ? [...S.metrics, k].slice(0, 4) : S.metrics.filter(x => x !== k); if (!S.metrics.length) S.metrics = [k]; renderAsk(); });
  $('#fd').onchange = e => { pushHistory('filter change'); S.days = +e.target.value; renderAsk(); };
  $('#fc').onchange = e => { pushHistory('filter change'); S.channel = e.target.value; renderAsk(); };
  $('#fs').onchange = e => { S.sortBy = e.target.value === S.metrics[0] ? null : e.target.value; renderAsk(); };
  document.querySelectorAll('.mf').forEach(b => b.onclick = () => { pushHistory('filter change'); const k = b.dataset.k; S.media.has(k) ? (S.media.size > 1 && S.media.delete(k)) : S.media.add(k); S.sel.clear(); renderAsk(); });
  document.querySelectorAll('.pf[data-p]').forEach(b => b.onclick = () => {
    pushHistory('filter change'); const p = b.dataset.p, had = S.plats.has(p);
    if (had){ if (S.plats.size > 1) S.plats.delete(p); } else S.plats.add(p);
    if (!had && S.plats.size >= 2) S.view = 'combined'; else if (had && S.plats.size === 1) S.view = 'per';
    S.sel.clear(); renderAsk();
  });
  document.querySelectorAll('.seg button[data-s]').forEach(b => b.onclick = () => { pushHistory('filter change'); S.sort = b.dataset.s; renderAsk(); });
  document.querySelectorAll('.seg button[data-v]').forEach(b => b.onclick = () => { pushHistory('filter change'); S.view = b.dataset.v; S.sel.clear(); renderAsk(); });

  /* KPI tiles: value, change against the previous period of the same length, daily sparkline */
  const cur = sumOf(R.rows), prv = sumOf(R.prevRows), dd = daily(R.rows, 0, null), ddR = MIXED.size ? daily(rateRows(R.rows), 0, null) : dd, dblank = dd.dates.map(acc0);
  $('#tiles').innerHTML = tileMs().map((m, j) => {
    const blocked = reachBlocked(m), v = blocked || !cur ? NaN : val(cur, m), p = blocked || !prv ? NaN : val(prv, m), d = delta(m, v, p), c = S.metrics.includes(m) && S.metrics.length > 1 ? mcol(S.metrics.indexOf(m)) : 'var(--accent)';
    const why = blocked ? 'Reach cannot be added across platforms. Pick one platform to see it.' : !hasM(m) ? 'Not in your files.' : '';
    return `<div class="tile sq"><div class="tl" data-tip="${mtip(m)}">${METRICS[m]}</div><div class="tv num"${why ? ` data-tip="${esc(why)}"` : ''}>${fmt(m, v)}</div><div class="tf"><span class="dl ${d.cls}" data-tip="${esc(d.tip)}">${d.txt}</span>${blocked ? '' : sparkSVG(seriesOf((isRate(m) ? ddR : dd).out.all || dblank, m), c)}</div></div>`;
  }).join('') + `<div class="tcap">${R.prevRows.length ? 'Change vs the previous ' + S.days + ' days' : 'Change vs the previous ' + S.days + ' days: n/a, your files have no earlier dates. Pick a shorter range to compare.'}</div>`;

  /* overview charts */
  const bl = R.listSel.slice(0, 6);
  $('#barTitle').textContent = S.metrics.map(m => METRICS[m]).join(' + ') + ' by post';
  $('#barSub').textContent = (R.view==='combined' ? 'Same post on several platforms merged' : 'Each platform shown separately') + ' · top 6 by ' + METRICS[sm].toLowerCase() + ', all on the All posts page';
  $('#mleg').innerHTML = mLegend() + refLegend(stL, m0);
  $('#bars').innerHTML = !bl.length ? '<p class="sub">No posts match these filters.</p>' : bl.every(a => !Number.isFinite(val(a, m0))) && S.metrics.length === 1 ? NA_MSG(m0) : barsSVG(bl);
  const L = lineSVG(R);
  $('#lineTitle').textContent = L.multi ? 'Each metric per day' : METRICS[m0] + ' per day';
  $('#lineSub').textContent = (L.multi ? (S.lineMode==='overlay' ? 'Each line on its own scale (100% = its best day)' : 'One panel per metric, each on its own scale') : R.view==='combined' ? 'All selected platforms together' : 'One line per platform') + (S.prev ? ' · dashed: previous ' + S.days + ' days' : '');
  $('#ltools').innerHTML = `<button type="button" class="tchip sq" id="tPrev" aria-pressed="${S.prev}" data-tip="Overlay the ${S.days} days before as a dashed line">Previous period</button>${L.multi ? `<div class="seg sq mini" role="group" aria-label="Chart layout"><button class="sq" data-lm="panels" aria-pressed="${S.lineMode!=='overlay'}">Panels</button><button class="sq" data-lm="overlay" aria-pressed="${S.lineMode==='overlay'}">Overlay</button></div>` : ''}`;
  $('#tPrev').onclick = () => { S.prev = !S.prev; renderAsk(); };
  document.querySelectorAll('[data-lm]').forEach(b => b.onclick = () => { S.lineMode = b.dataset.lm; renderAsk(); });
  $('#refLine').innerHTML = L.multi && S.lineMode!=='overlay' ? '' : refLegend(L.st, m0);
  $('#legend').innerHTML = L.series.map(se => `<span style="--c:${se.color}" ${se.key !== 'all' ? hlAttr('plat', se.key) : ''}><i></i>${se.label}</span>`).join('');
  $('#chart').innerHTML = L.svg;
  $('#ltNote').innerHTML = [R.rows.some(r => C[r.id].lt) ? 'Some files hold lifetime totals per post, counted on the day each post went out, so publish days stand out.' : '', S.metrics.some(isRate) && R.rows.some(r => MIXED.has(r.id)) ? 'YouTube posts are left out of per-day rates: their likes are lifetime totals while views come per day.' : ''].filter(Boolean).join(' ');

  /* charts page */
  const rowsAll = R.rows, pl = agg(rowsAll, r => C[r.id].p), md = agg(rowsAll, r => mediaOf(C[r.id])), th = agg(rowsAll, r => THEME[C[r.id].g] || 'Other').sort(byVal(m0, -1)).slice(0, 8);
  const mk = a => S.metrics.map(m => val(a, m)), card = (id, title, sub, st, body) => { $('#' + id).innerHTML = `<h3>${title}</h3><p class="sub">${sub}</p>${mLegend()}${refLegend(st, m0)}${body}`; };
  const hlG = (kind, a) => !S.hl || (S.hl.k===kind ? a.k===S.hl.v : hlOn(a));
  card('c1', 'By platform', 'All selected posts, grouped by platform. Click a bar to highlight it everywhere.', statsOf(pl.map(a => val(a))), colsSVG(PLATS.filter(p => S.plats.has(p)).map(p => pl.find(a => a.k === p)).filter(Boolean).map(a => ({label:PLAT[a.k], color:col(a.k), vals:mk(a), hl:['plat', a.k], on:hlG('plat', a)}))));
  card('c2', 'By media type', 'Text, image and video compared', statsOf(md.map(a => val(a))), colsSVG(ALLM.filter(k => S.media.has(k)).map(k => md.find(a => a.k === k)).filter(Boolean).map(a => ({label:MEDIA[a.k], color:'var(--accent)', vals:mk(a), hl:['media', a.k], on:hlG('media', a)}))));
  card('c3', 'By theme', 'Top 8 content themes', statsOf(th.map(a => val(a))), colsSVG(th.map(a => ({label:a.k, color:'var(--accent)', vals:mk(a), hl:['theme', a.k], on:hlG('theme', a)}))));
  card('c4', 'Reach of each post', `${METRICS[m0]} against ${m0==='impressions' ? 'reach' : 'impressions'}; bubble size is engagements`, statsOf(R.listSel.map(a => val(a))), scatterSVG(R.listSel));

  /* insights page */
  const posts = perPost(R.rows);
  const onlyHl = S.hl ? ` <button type="button" class="hlchip sq" data-hlx title="Clear highlight">Only ${esc(trunc(hlLabel(), 24))} ✕</button>` : '';
  $('#c5').innerHTML = `<h3>Best time to post${onlyHl}</h3><p class="sub">Median ${METRICS[m0].toLowerCase()} per post by weekday and publish time. Slots with fewer than 3 posts are grey.</p>${bestTimeHTML(posts, m0)}`;
  $('#c6').innerHTML = `<h3>Format mix${onlyHl}</h3><p class="sub">How often you use each format, next to how each one performs</p>${formatMixHTML(posts, m0)}`;
  $('#c7').innerHTML = `<h3>Hashtags and keywords${onlyHl}</h3>${tagsHTML(posts, m0)}`;
  $('#c8').innerHTML = `<h3>Organic vs paid</h3><p class="sub">Same filters, split by channel per platform</p>${paidSplitHTML(R.base.filter(r => S.plats.has(C[r.id].p)), m0)}`;

  /* platforms page: side by side, with change and a sparkline per cell */
  const tm = tileMs(), ps = PLATS.filter(p => S.plats.has(p)), dsp = daily(R.rows, 0, r => C[r.id].p);
  const cellOf = (rowsNow, rowsPrev, m, spark, blocked) => { if (blocked) return `<td class="num muted" data-tip="Reach cannot be added across platforms">—</td>`; const a = sumOf(rowsNow), b = sumOf(rowsPrev), v = a ? val(a, m) : NaN, d = delta(m, v, b ? val(b, m) : NaN); return `<td class="num"><b>${fmt(m, v)}</b> <span class="dl ${d.cls}" data-tip="${esc(d.tip)}">${d.txt}</span>${spark || ''}</td>`; };
  $('#cmpPlat').innerHTML = `<thead><tr><th>Platform</th>${tm.map(m => `<th data-tip="${mtip(m)}">${METRICS[m]}</th>`).join('')}<th>Posts</th></tr></thead><tbody>${ps.map(p => { const now = R.rows.filter(r => C[r.id].p===p), before = R.prevRows.filter(r => C[r.id].p===p); if (!now.length && !before.length) return ''; return `<tr ${hlAttr('plat', p)}${S.hl && S.hl.k==='plat' && S.hl.v!==p ? ' class="dimmed"' : ''}><td><span style="color:${col(p)}">●</span> ${PLAT[p]}</td>${tm.map(m => cellOf(now, before, m, sparkSVG(seriesOf(dsp.out[p] || dsp.dates.map(acc0), m), col(p), 64, 18))).join('')}<td class="num">${new Set(now.map(r => r.id)).size}</td></tr>`; }).join('')}</tbody><tfoot><tr><td><b>All selected</b></td>${tm.map(m => cellOf(R.rows, R.prevRows, m, '', reachBlocked(m))).join('')}<td class="num">${new Set(R.rows.map(r => r.id)).size}</td></tr></tfoot>`;

  renderFollowers();

  /* all posts: search, sort, totals, percentile */
  const q = (S.q || '').toLowerCase().trim(), shown = q ? R.list.filter(a => (a.t + ' ' + [...a.ids].map(id => C[id].cap || '').join(' ')).toLowerCase().includes(q)) : R.list;
  $('#postSub').textContent = `${shown.length} ${R.view==='combined' ? 'posts (merged across platforms)' : 'post and platform pairs'}, ranked by ${METRICS[sm].toLowerCase()}${S.sort==='asc' ? ', least to most' : ''}${q ? ', matching "' + S.q + '"' : ''}`;
  $('#ptools').innerHTML = `<input class="pq sq" id="pq" type="search" placeholder="Filter by keyword or #hashtag" value="${esc(S.q || '')}" aria-label="Filter posts"><div class="fsel sq"><label for="ps2">Sort by</label><select id="ps2">${MKEYS.filter(k => hasM(k) || k===sm).map(k => `<option value="${k}" ${k===sm ? 'selected' : ''}>${METRICS[k]}</option>`).join('')}</select></div><button type="button" class="tchip sq" id="pdir">${S.sort==='asc' ? 'Least first' : 'Most first'}</button>${S.hl ? `<button type="button" class="hlchip sq" data-hlx title="Clear highlight">Highlighting ${HLN[S.hl.k]}: <b>${esc(trunc(hlLabel(), 28))}</b> ✕</button>` : ''}`;
  document.querySelectorAll('[data-hlx]').forEach(b => b.onclick = () => { S.hl = null; renderAsk(); });
  $('#pq').oninput = e => { S.q = e.target.value; const pos = e.target.selectionStart; renderAsk(); const i = $('#pq'); if (i){ i.focus(); i.setSelectionRange(pos, pos); } };
  $('#ps2').onchange = e => { S.sortBy = e.target.value === S.metrics[0] ? null : e.target.value; renderAsk(); };
  $('#pdir').onclick = () => { S.sort = S.sort==='asc' ? 'desc' : 'asc'; renderAsk(); };
  const fm = (a, m) => fmt(m, val(a, m)), cols = [...S.metrics, ...extraM()], tot = agg(R.rows.filter(r => shown.some(a => a.ids.has(r.id))), () => 1)[0], totPrev = sumOf(R.prevRows);
  const foot = tot ? `<tfoot><tr><td></td><td><b>Total</b> <small class="muted">${shown.length} posts</small></td><td></td><td></td>${cols.map(m => { const blocked = m==='reach' && tot.plats.size > 1, v = blocked ? NaN : val(tot, m), d = q ? {txt:'', cls:'', tip:''} : delta(m, v, totPrev ? val(totPrev, m) : NaN); return `<td class="num" ${blocked ? 'data-tip="Reach cannot be added across platforms"' : ''}><b>${blocked ? '—' : fmt(m, v)}</b>${d.txt ? ` <span class="dl ${d.cls}" data-tip="${esc(d.tip)}">${d.txt}</span>` : ''}</td>`; }).join('')}<td></td></tr></tfoot>` : '';
  pagedTable('postTbl', 'postNav', `<th>#</th><th>Post</th><th>Platform</th><th>Media</th>${mTh()}${extraM().map(m => `<th data-tip="${mtip(m)}">${METRICS[m]}</th>`).join('')}<th data-tip="${esc('Where each post sits among your own posts on ' + METRICS[m0].toLowerCase() + '. Shown once there are 20 posts with this metric (now ' + NP + ').')}">vs your posts</th>`,
    shown.map((a, i) => { const v = val(a, m0), pc = pctl(v), vm = vsMed(v); return `<tr ${hlAttr('post', a.k)}${hlOn(a) ? '' : ' class="dimmed"'}><td class="num">${i + 1}</td><td>${[...a.ids].map(id => C[id].u).find(Boolean) ? `<a href="${esc([...a.ids].map(id => C[id].u).find(Boolean))}" target="_blank" rel="noopener noreferrer">${esc(a.t)}</a>` : esc(a.t)}</td><td>${[...a.plats].map(p => PLAT[p]).join(', ')}</td><td>${MEDIA[mediaOf(C[[...a.ids][0]])]}</td>${S.metrics.map(m => `<td class="num"><b>${fm(a, m)}</b></td>`).join('')}${extraM().map(m => `<td class="num">${fm(a, m)}</td>`).join('')}<td>${pc ? `<span class="pctl in">${pc}</span> ` : ''}${vm ? `<small class="${v >= stL.med ? 'up' : 'dn'}">${vm}</small>` : ''}</td></tr>`; }), 12, foot);
  const per = PLATS.filter(p => S.plats.has(p)).map(p => { const a = agg(R.base.filter(r => C[r.id].p === p), () => 1)[0]; return a ? `<tr><td><span style="color:${col(p)}">●</span> ${PLAT[p]}</td>${S.metrics.map(m => `<td class="num"><b>${fm(a, m)}</b></td>`).join('')}<td class="num">${a.ids.size}</td></tr>` : ''; }).join('');
  $('#platTbl').innerHTML = `<thead><tr><th>Platform</th>${mTh()}<th>Posts</th></tr></thead><tbody>${per || '<tr><td colspan="9">Nothing matches these filters.</td></tr>'}</tbody>`;

  /* takeaway */
  const asc = S.sort==='asc', rk = R.list.filter(a => Number.isFinite(val(a))), rr = asc ? rk.slice().reverse() : rk, t = rr[0], lo = rr[rr.length - 1]; let msg = '';
  if (t){
    msg = `<b>${esc(t.t)}</b> leads on ${METRICS[m0].toLowerCase()} at <b>${fmt(m0, val(t))}</b>${R.view==='per' ? ' on ' + PLAT[[...t.plats][0]] : ''}. Your median is <b>${fmt(m0, stL.med)}</b> and the least is <b>${fmt(m0, stL.least)}</b> (${esc(lo.t)}).`;
    const d = delta(m0, cur ? val(cur, m0) : NaN, prv ? val(prv, m0) : NaN); if (d.txt && d.txt !== 'n/a') msg += ` Overall ${METRICS[m0].toLowerCase()} is <b>${fmt(m0, val(cur, m0))}</b>, ${d.txt} against the previous ${S.days} days.`;
    if (S.channel==='all' && isRate(m0)){
      const org = agg(R.base.filter(r => C[r.id].ch==='organic'), () => 1)[0], pd = agg(R.base.filter(r => C[r.id].ch==='paid'), () => 1)[0];
      if (org && pd && Number.isFinite(val(org)) && Number.isFinite(val(pd))) msg += ` Organic posts averaged <b>${fmt(m0, val(org))}</b> against <b>${fmt(m0, val(pd))}</b> for paid.`;
    }
    if (S.sel.size) msg += ' Showing only the posts you selected. Tap a card again to clear it.';
  } else msg = R.list.length ? `${METRICS[m0]} is not in the files for this selection. Pick another metric, such as ${['engagements', 'likes', 'comments', 'impressions'].filter(hasM).map(m => METRICS[m].toLowerCase()).slice(0, 2).join(' or ')}.` : 'Nothing matches these filters. Try widening the range or turning a platform back on.';
  $('#take').innerHTML = msg;
  $('#about').innerHTML = aboutNotes(R);
  syncReport();
}
/* "why these numbers differ" (F8): written from what is actually in the files */
function aboutNotes(R){
  const ps = [...new Set(R.base.map(r => C[r.id].p))], o = [];
  const lt = ps.filter(p => R.base.some(r => C[r.id].p===p && C[r.id].lt)), dy = ps.filter(p => !lt.includes(p));
  if (lt.length) o.push(`<b>Lifetime vs per day.</b> ${lt.map(p => PLAT[p]).join(', ')} files give one lifetime total per post, counted on the publish day.${dy.length ? ' ' + dy.map(p => PLAT[p]).join(', ') + ' are per day, so a post keeps adding numbers on later days.' : ''} A range that starts after a post went out leaves out its lifetime total.`);
  const miss = MKEYS.filter(m => S.metrics.includes(m) || m==='er').map(m => [m, whoHas(m)]).filter(([, w]) => w.n.length && w.y.length);
  if (miss.length) o.push(`<b>Missing metrics show n/a.</b> ${miss.map(([m, w]) => `${METRICS[m]} is not in ${w.n.join(', ')}`).join('. ')}. Rates only use posts whose files report impressions.`);
  const vi = ps.filter(p => ['youtube', 'tiktok', 'instagram'].includes(p));
  if (vi.length) o.push(`<b>Views as impressions.</b> For ${vi.map(p => PLAT[p]).join(', ')}, views stand in for impressions where the export has no impressions column (Meta renamed impressions to views in 2025).`);
  o.push('<b>Reach is never added up</b> across platforms, because the same person is counted once on each. Totals and combined views leave it out.');
  o.push(`<b>Change</b> is always against the previous ${S.days} days, so a 14-day view compares with the 14 days before it (n/a when your files start later). <b>Your median</b> is the middle post, so one viral post does not move it.`);
  return o.map(x => `<p>${x}</p>`).join('');
}

/* ---------- tooltips (shared with exported reports) ---------- */
function tipInit(d){
  let t = d.getElementById('gtip'); if (!t){ t = d.createElement('div'); t.id = 'gtip'; d.body.appendChild(t); }
  d.addEventListener('pointermove', e => {
    const el = e.target.closest && e.target.closest('[data-tip]'); if (!el){ t.style.opacity = 0; return; }
    t.innerHTML = el.getAttribute('data-tip').split('\n').map(s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')).join('<br>'); t.style.opacity = 1;
    const w = t.offsetWidth, h = t.offsetHeight; let x = e.clientX + 12, y = e.clientY - h - 10; if (x + w > innerWidth - 8) x = e.clientX - w - 12; if (y < 4) y = e.clientY + 14; t.style.left = x + 'px'; t.style.top = y + 'px';
  });
}
if (!document.getElementById('gtip')) tipInit(document);

/* ---------- fit each page to the window, so nothing needs scrolling ---------- */
let fitT; function fit(){ clearTimeout(fitT); fitT = setTimeout(fit1, 140); fit1(); }
function fit1(){
  requestAnimationFrame(() => {
    const P = pgs()[S.page || 0], sc = $('.scroll'); if (!P) return; P.style.zoom = '';
    if (innerWidth <= 700) return;
    const cs = getComputedStyle(sc), pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom), avail = sc.clientHeight - pad - $('.rhead').offsetHeight - $('#sbanner').offsetHeight - 30, need = P.offsetHeight;
    let z = 1;
    for (let i = 0; i < 4; i++){ const h = P.getBoundingClientRect().height; if (h <= avail + 1 || z <= 0.6) break; z = Math.max(0.6, z * avail / h * 0.995); P.style.zoom = z.toFixed(3); }
    addZoom(P);
  });
}
const RO = new ResizeObserver(fit); RO.observe($('.scroll')); SIG.addEventListener('abort', () => RO.disconnect());

$('#main').addEventListener('click', e => {
  const el = e.target.closest('[data-hl]'); if (!el || e.target.closest('a,button,input,select')) return;
  const [k, ...rest] = el.dataset.hl.split('|'), v = rest.join('|');
  S.hl = S.hl && S.hl.k===k && S.hl.v===v ? null : {k, v};
  if (S.tab==='ask') renderAsk();
}, {signal:SIG});

/* ---------- Planner ---------- */
const orgRows = M.filter(r => C[r.id].ch==='organic' && C[r.id].p!=='webflow');
const posts0 = agg(orgRows, r => r.id).map(a => { const c = C[[...a.ids][0]]; return {id:c.id, p:c.p, f:c.f, theme:THEME[c.g]||'Other', eng:a.eng, impr:(a.has & B.impr) ? a.impr : 0}; });
/* the planner scores by engagement rate when the files have impressions, otherwise by engagements per post */
const PSC = posts0.some(x => x.impr > 0);
const posts = posts0.filter(x => !PSC || x.impr > 0).map(x => ({...x, er:PSC ? x.eng/x.impr : x.eng}));
const pv = v => !Number.isFinite(v) ? 'n/a' : PSC ? pct(v) : Math.round(v).toLocaleString('en') + ' eng.';
const PLAB = PSC ? 'engagement rate' : 'engagements per post';
$('#thSub').textContent = 'Organic ' + PLAB + ', all imported dates';
function themeScores(){ const m = {}; posts.forEach(x => { const o = m[x.theme] || (m[x.theme] = {eng:0, impr:0, n:0}); o.eng += x.eng; o.impr += x.impr; o.n++; }); return Object.entries(m).map(([t,o]) => ({t, er:PSC ? o.eng/o.impr : o.eng/o.n, n:o.n})).sort((a,b) => b.er - a.er); }
function predict(theme, plat){
  const exact = posts.filter(x => x.theme===theme && x.p===plat), byTheme = posts.filter(x => x.theme===theme), byPlat = posts.filter(x => x.p===plat);
  const mean = a => a.reduce((s,x) => s + x.er, 0)/a.length;
  if (exact.length >= 2) return {lo:Math.min(...exact.map(x => x.er)), hi:Math.max(...exact.map(x => x.er)), n:exact.length, basis:`${exact.length} past ${theme.toLowerCase()} posts on ${PLAT[plat]}`, conf:'Medium'};
  if (exact.length === 1) return {lo:exact[0].er*.8, hi:exact[0].er*1.2, n:1, basis:`1 past ${theme.toLowerCase()} post on ${PLAT[plat]}`, conf:'Low'};
  if (byTheme.length) { const m = mean(byTheme); return {lo:m*.7, hi:m*1.3, n:byTheme.length, basis:`${byTheme.length} ${theme.toLowerCase()} post(s) on other platforms`, conf:'Low'}; }
  const m = mean(byPlat.length ? byPlat : posts); return {lo:m*.6, hi:m*1.4, n:0, basis:`your average on ${PLAT[plat]||'all platforms'}`, conf:'Low'};
}
function nudge(theme, plat){
  const onPlat = posts.filter(x => x.p===plat); if (!onPlat.length) return '';
  const best = onPlat.slice().sort((a,b) => b.er - a.er)[0], fm = {}; onPlat.forEach(x => (fm[x.f] = fm[x.f]||[]).push(x.er));
  const bf = Object.entries(fm).map(([f,a]) => [f, a.reduce((s,v)=>s+v,0)/a.length]).sort((a,b) => b[1]-a[1])[0];
  const mine = onPlat.filter(x => x.theme===theme), me = mine.length ? mine.reduce((s,x)=>s+x.er,0)/mine.length : null;
  let t = me===null ? `You haven't posted ${theme.toLowerCase()} content on ${PLAT[plat]} yet, so this range is a wide guess.` : me >= best.er*.9 ? `${theme} is one of your strongest themes on ${PLAT[plat]}.` : `${best.theme} did better on ${PLAT[plat]} (${pv(best.er)}). Consider giving this idea that angle.`;
  return t + ` Your best format there is ${fmtName(bf[0]).toLowerCase()} (${pv(bf[1])} on average).`;
}
const plans = (() => { try { const r = JSON.parse(localStorage.getItem('gtm-plans-v1')); if (Array.isArray(r)) return r.filter(p => p && typeof p.t === 'string' && typeof p.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.d)).map(p => ({theme:'', plat:PLATS[0] || 'linkedin', st:'Idea', ...p})); } catch(e){} return OPTS.sample ? [
  {t:'Customer story: Helios GmbH', theme:'Customer story', plat:'linkedin', d:'2026-12-21', st:'Drafting'},
  {t:'Build week recap', theme:'Behind the scenes', plat:'instagram', d:'2026-12-23', st:'Idea'},
  {t:'Year in GTM metrics (article)', theme:'Thought leadership', plat:'linkedin', d:'2026-12-27', st:'Idea'}] : []; })();
const savePlans = () => { try { localStorage.setItem('gtm-plans-v1', JSON.stringify(plans)); } catch(e){} };
function bandText(b){ return `${pv(b.lo)} to ${pv(b.hi)}`; }
function renderPlanner(){
  const ts = themeScores(), mx = Math.max(...ts.map(x => x.er), 1e-9);
  const best = ts.find(x => x.n >= 2) || ts[0];
  $('#themes').innerHTML = ts.map((x,i) => `<div class="theme"><div class="t1">${esc(x.t)}${x===best?'<span class="star">Next best bet</span>':''}<small style="color:var(--muted)"> · ${x.n} post${x.n>1?'s':''}</small></div><div class="t2 num">${pv(x.er)}</div><div class="tk"><div class="tf" style="width:${x.er/mx*100}%"></div></div></div>`).join('');
  const sel = $('#iTheme'); if (!sel.options.length){ ts.forEach(x => sel.add(new Option(x.t, x.t))); sel.value = ts.find(x => x.t === 'How-to / education') ? 'How-to / education' : (ts[0] ? ts[0].t : ''); PLATS.slice(0,4).forEach(p => $('#iPlat').add(new Option(PLAT[p], p))); $('#iPlat').value = PLATS.includes('linkedin') ? 'linkedin' : (PLATS[0] || ''); }
  const show = () => { const b = predict(sel.value, $('#iPlat').value); $('#pred').innerHTML = `<small style="color:var(--muted)">Expected ${PLAB}</small><strong class="num">${bandText(b)}</strong><div style="margin:6px 0 10px;color:var(--muted);font-size:13px">Based on ${esc(b.basis)}. Confidence: ${b.conf}.</div>${esc(nudge(sel.value, $('#iPlat').value))}`; };
  sel.onchange = show; $('#iPlat').onchange = show; show();
  $('#plans').innerHTML = plans.slice().sort((a,b) => a.d.localeCompare(b.d)).map((p,i) => { const b = predict(p.theme, p.plat); return `<div class="plan"><div class="d num">${p.d.slice(5).replace('-','/')}</div><div class="ti">${esc(p.t)}<small>${esc(p.theme)} · ${PLAT[p.plat]}</small></div><div><select data-i="${i}" aria-label="Status">${['Idea','Drafting','Scheduled'].map(s => `<option ${s===p.st?'selected':''}>${s}</option>`).join('')}</select></div><div class="band num">${bandText(b)}</div><button class="nb sq${p.n ? ' has' : ''}" data-nt="${i}" aria-expanded="${!!OPENN[i]}" title="Notes">Notes${p.n ? ' ●' : ''}</button><button class="x" data-r="${i}" aria-label="Remove">×</button></div>${OPENN[i] ? `<div class="pnote"><textarea data-n="${i}" rows="3" placeholder="Angle, hook, assets, who reviews it…" aria-label="Notes for ${esc(p.t)}">${esc(p.n || '')}</textarea></div>` : (p.n ? `<div class="pnote ro">${esc(p.n)}</div>` : '')}`; }).join('') || '<p class="sub">No posts planned yet. Add an idea on the previous page.</p>';
  document.querySelectorAll('#plans [data-nt]').forEach(b => b.onclick = () => { const i = +b.dataset.nt; OPENN[i] = !OPENN[i]; renderPlanner(); const t = $(`#plans textarea[data-n="${i}"]`); if (t) t.focus(); });
  document.querySelectorAll('#plans textarea').forEach(t => t.oninput = () => { sorted()[+t.dataset.n].n = t.value; savePlans(); });
  document.querySelectorAll('#plans select').forEach(s => s.onchange = () => { pushHistory('change a plan status'); sorted()[+s.dataset.i].st = s.value; savePlans(); });
  document.querySelectorAll('#plans .x').forEach(x => x.onclick = () => { pushHistory('delete a plan idea'); plans.splice(plans.indexOf(sorted()[+x.dataset.r]), 1); savePlans(); renderPlanner(); });
}
const sorted = () => plans.slice().sort((a,b) => a.d.localeCompare(b.d));
const OPENN = {};

/* ---------- Competitors ---------- */
const COMP_TEMPLATE = 'competitor,platform,post_id,theme,format,published_at,caption,impressions_est,engagements_est,data_basis\nRival Co,linkedin,rv-001,Customer story,IMAGE,2026-12-10,"How Acme cut CAC by 30%",8200,240,public\n';
function renderComp(){
  if (!DATA.comp.length){
    $('#cmpBars').innerHTML = `<div class="empty sq"><b>No competitor file yet.</b><p>Add a CSV or Excel sheet with one row per competitor post (estimates from public data are fine). Columns: competitor, platform, post_id, theme, format, published_at, impressions_est, engagements_est.</p><button type="button" class="sbtn sq" id="cmpTpl">Download a template</button> <button type="button" class="sbtn sq" id="cmpAdd">Add it in Data &amp; import</button></div>`;
    $('#cmpTpl').onclick = () => dl(new Blob([COMP_TEMPLATE], {type:'text/csv'}), 'competitors-template.csv'); $('#cmpAdd').onclick = () => OPTS.onData();
    $('#cmpIns').innerHTML = '<div class="sq">Once the file is in, this lists the themes where competitors beat you and where you lead.</div>';
    pagedTable('cmpTbl', 'cmpNav', '<th>Competitor</th>', [], 13); $('#cmpSide').innerHTML = ''; return;
  }
  const mine = {}; posts.forEach(x => { const o = mine[x.theme] || (mine[x.theme] = {e:0,i:0}); o.e += x.eng; o.i += x.impr; });
  const th = {}; DATA.comp.forEach(x => { const o = th[x.t] || (th[x.t] = {e:0,i:0,n:0}); o.e += x.e; o.i += x.i; o.n++; });
  const themes = [...new Set([...Object.keys(mine), ...Object.keys(th)])];
  const rows = themes.map(t => ({t, me:PSC && mine[t] && mine[t].i ? mine[t].e/mine[t].i : null, them:th[t] && th[t].i ? th[t].e/th[t].i : null}));
  const mx = Math.max(...rows.flatMap(r => [r.me||0, r.them||0]), 1e-9);
  $('#cmpBars').innerHTML = rows.map(r => `<div class="cmp"><span>${esc(r.t)}</span><div class="tk" style="height:14px"><div class="a" style="width:${(r.me||0)/mx*100}%"></div><div class="b" style="width:${(r.them||0)/mx*100}%"></div></div><span class="v num">${r.me===null?'-':pct(r.me)}</span><span class="v num" style="color:var(--muted)">${r.them===null?'-':pct(r.them)}</span></div>`).join('') + (PSC ? '' : '<p class="sub na">Your files have no impressions, so your own rate is not shown. Competitor rates are estimates.</p>');
  const gaps = rows.filter(r => r.them!==null && (r.me===null || r.them > r.me)).sort((a,b) => (b.them-(b.me||0)) - (a.them-(a.me||0)));
  const wins = rows.filter(r => r.me!==null && r.them!==null && r.me > r.them).sort((a,b) => (b.me-b.them) - (a.me-a.them));
  const ins = [];
  gaps.slice(0,2).forEach(g => ins.push(g.me===null ? `Competitors get about ${pct(g.them)} on <b>${esc(g.t.toLowerCase())}</b> and you ${PSC ? "haven't posted any" : 'have no rate to compare'}. Worth a test.` : `Competitors beat you on <b>${esc(g.t.toLowerCase())}</b>: ${pct(g.them)} against ${pct(g.me)}.`));
  if (wins[0]) ins.push(`You lead on <b>${esc(wins[0].t.toLowerCase())}</b> (${pct(wins[0].me)} against ${pct(wins[0].them)}). Keep it in the plan.`);
  $('#cmpIns').innerHTML = ins.map(t => `<div class="sq">${t}</div>`).join('');
  const myI = posts.reduce((s,x)=>s+x.impr,0), myAvg = PSC && myI ? posts.reduce((s,x)=>s+x.eng,0)/myI : NaN;
  pagedTable('cmpTbl', 'cmpNav', '<th>Competitor</th><th>Platform</th><th>Theme</th><th>Format</th><th>Est. rate</th><th>vs your average</th>', DATA.comp.slice().sort((a,b) => b.e/b.i - a.e/a.i).map(x => { const r = x.i ? x.e/x.i : NaN, d = r - myAvg; return `<tr><td>${esc(x.c)}</td><td>${PLAT[x.p]}</td><td>${esc(x.t)}</td><td>${esc(x.f)}</td><td class="num">${fmt('er', r)}</td><td>${Number.isFinite(d) ? `<span class="pill ${d>=0?'up':'dn'} num">${d>=0?'+':''}${(d*100).toFixed(1)} pts</span>` : '<span class="muted">n/a</span>'}</td></tr>`; }), 13);
  /* side by side (F7): posting frequency, estimated rate, favourite theme and format; follower growth is not in these files */
  const wk = ds => { const s = ds.filter(Boolean).sort(); return s.length ? s.length / Math.max(1, (Date.parse(s[s.length - 1]) - Date.parse(s[0]))/6048e5 + 1/7) : NaN; };
  const top = (L, k) => { const c = {}; L.forEach(x => c[x[k]] = (c[x[k]] || 0) + 1); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || '-'; };
  const by = {}; DATA.comp.forEach(x => (by[x.c] = by[x.c] || []).push(x));
  const me = {c:'You (organic)', n:posts.length, w:wk(posts.map(x => C[x.id].d)), r:myAvg, t:top(posts, 'theme'), f:fmtName(top(posts, 'f'))};
  const them = Object.entries(by).map(([c, L]) => { const i = L.reduce((a, x) => a + x.i, 0); return {c, n:L.length, w:wk(L.map(x => x.d)), r:i ? L.reduce((a, x) => a + x.e, 0)/i : NaN, t:top(L, 't'), f:top(L, 'f')}; }).sort((a, b) => vz(b.r) - vz(a.r));
  const fr = ACC.length ? folRows().filter(r => Number.isFinite(r.gained)) : [], FOLME = fr.length ? fr.map(r => `${r.gained >= 0 ? '+' : '−'}${Math.abs(Math.round(r.gained)).toLocaleString('en-US')} <small class="muted">${PLAT[r.p]}</small>`).join('<br>') : '';
  $('#cmpSide').innerHTML = `<thead><tr><th>Account</th><th>Posts</th><th data-tip="Posts per week across the dates in the file">Posts / week</th><th data-tip="Engagements divided by impressions. Competitor figures are estimates from public data.">Rate (est.)</th><th>Top theme</th><th>Top format</th><th data-tip="Yours comes from your account-level follower files over the selected range. Competitor files carry no follower counts.">Follower growth</th></tr></thead><tbody>${[me, ...them].map((x, i) => `<tr${i===0 ? ' class="me"' : ''}><td>${i===0 ? '<b>' + esc(x.c) + '</b>' : esc(x.c)}</td><td class="num">${x.n}</td><td class="num">${Number.isFinite(x.w) ? x.w.toFixed(1) : 'n/a'}</td><td class="num">${fmt('er', x.r)}${i ? ' <small class="muted">est.</small>' : ''}</td><td>${esc(x.t)}</td><td>${esc(x.f)}</td>${i===0 && FOLME ? `<td class="num">${FOLME}</td>` : '<td class="muted">n/a</td>'}</tr>`).join('')}</tbody>`;
}

/* ---------- Leads ---------- */
const STAGES = ['New','Contacted','Qualified','Won','Lost'];
const LSTG = (() => { try { return JSON.parse(localStorage.getItem('gtm-leadstage-v1')) || {}; } catch(e){ return {}; } })();
const leads = DATA.leads.map(l => ({...l, s:LSTG[l.id] || l.s}));
const LP = Object.fromEntries(STAGES.map(s => [s, 0]));
const LEAD_TEMPLATE = 'company,source_content,platform,channel,date,stage,value\nHelios GmbH,Customer story: Helios,linkedin,organic,2026-12-02,Qualified,12000\n';
function renderLeads(){
  if (!leads.length){ const e = `<div class="empty sq"><h3>No leads in your files yet</h3><p>Leads come from a CRM or form export with one row per lead: company, the post or page that brought them in, platform, date, stage and value. Drop that file in Data &amp; import and each lead is tied to the content that created it.</p><div class="eb"><button type="button" class="sbtn sq" data-tpl>Download a template</button><button type="button" class="sbtn pri sq" data-imp>Add it in Data &amp; import</button></div></div>`; $('#board').innerHTML = e; $('#srcs').innerHTML = '<p class="muted">Lead sources appear here once a lead file is imported.</p>'; document.querySelectorAll('#board [data-tpl]').forEach(b => b.onclick = () => dl(new Blob([LEAD_TEMPLATE], {type:'text/csv'}), 'leads-template.csv')); document.querySelectorAll('#board [data-imp]').forEach(b => b.onclick = () => OPTS.onData()); return; }
  STAGES.forEach(s => { const n = leads.filter(l => l.s===s).length; LP[s] = Math.max(0, Math.min(LP[s], Math.ceil(n/9) - 1)); });
  $('#board').innerHTML = STAGES.map(s => { const L = leads.filter(l => l.s===s); return `<div class="col sq"><h4><span>${s}</span><span class="num">${L.length}</span></h4>${L.slice(LP[s]*9, LP[s]*9+9).map(l => `<div class="lead sq" title="${esc(l.src)} · ${PLAT[l.p]} · ${l.ch} · ${l.d.slice(5).replace('-','/')}"><div class="l1"><b>${esc(l.co)}</b><span class="mv"><button data-id="${l.id}" data-dir="-1" ${STAGES.indexOf(l.s)===0?'disabled':''} aria-label="Move back">‹</button><button data-id="${l.id}" data-dir="1" ${STAGES.indexOf(l.s)===STAGES.length-1?'disabled':''} aria-label="Move forward">›</button></span></div><div class="l2"><small>${esc(l.src)}</small>${l.v ? `<span class="val num">${eur(l.v)}</span>` : ''}</div></div>`).join('')}${L.length > 9 ? `<div class="cpg"><button type="button" data-s="${s}" data-d="-1" ${LP[s]===0?'disabled':''} aria-label="Previous cards">‹</button><span class="num">${LP[s]+1}/${Math.ceil(L.length/9)}</span><button type="button" data-s="${s}" data-d="1" ${(LP[s]+1)*9>=L.length?'disabled':''} aria-label="Next cards">›</button></div>` : ''}</div>`; }).join('');
  document.querySelectorAll('.cpg button').forEach(b => b.onclick = () => { LP[b.dataset.s] += +b.dataset.d; renderLeads(); });
  document.querySelectorAll('.mv button').forEach(b => b.onclick = () => { const l = leads.find(x => x.id===b.dataset.id); pushHistory('move lead ' + l.co); l.s = STAGES[STAGES.indexOf(l.s) + +b.dataset.dir]; LSTG[l.id] = l.s; try { localStorage.setItem('gtm-leadstage-v1', JSON.stringify(LSTG)); } catch(e){} renderLeads(); });
  const m = {}; leads.forEach(l => { const o = m[l.src] || (m[l.src] = {n:0, q:0, w:0, v:0}); o.n++; if (['Qualified','Won'].includes(l.s)) o.q++; if (l.s==='Won') { o.w++; o.v += l.v; } });
  $('#srcs').innerHTML = `<div class="src h"><span>Content</span><span>Leads</span><span>Won</span><span>Won value</span></div>` + Object.entries(m).sort((a,b) => b[1].n - a[1].n).map(([k,o]) => `<div class="src"><span>${esc(k)}</span><span class="num">${o.n}</span><span class="num">${o.w}</span><span class="num">${o.v ? eur(o.v) : '-'}</span></div>`).join('');
}


/* ---------- content identity + tags ---------- */
function contentGroups(){
  const rows = scoped();
  const byGroup = agg(rows, r => C[r.id].g);
  return byGroup.map(a => {
    const ids = [...a.ids];
    const sources = ids.map(id => {
      const sa = agg(rows.filter(r => r.id === id), () => 1)[0];
      return {id, c:C[id], a:sa};
    }).filter(x => x.a).sort((x, y) => vz(val(y.a, 'engagements')) - vz(val(x.a, 'engagements')));
    return {a, ids, sources, best:sources[0], tags:tagsOf(ids)};
  }).sort((x, y) => vz(val(y.a, 'engagements')) - vz(val(x.a, 'engagements')));
}
function renderContent(){
  const groups = contentGroups();
  const multi = groups.filter(g => g.sources.length > 1).length;
  $('#contentSub').textContent = groups.length + ' content items in the last ' + S.days + ' days, ' + multi + ' of them on more than one platform. Ranked by combined engagements.';
  const rq = $('#reviewQ');
  if (REVIEW.length){
    rq.innerHTML = '<div class="card sq reviewq"><h3>Same content?</h3><p class="sub">These look alike but not alike enough to merge on their own. Your answer is remembered on this device.</p>' +
      REVIEW.slice(0, 6).map((p, i) => { const a = C[p.a], b = C[p.b]; if (!a || !b) return '';
        return '<div class="rqrow"><div><b>' + esc(a.t) + '</b><small>' + PLAT[a.p] + ' · ' + a.d + '</small></div><span class="rqscore num">' + Math.round(p.score * 100) + '% match</span><div><b>' + esc(b.t) + '</b><small>' + PLAT[b.p] + ' · ' + b.d + '</small></div><div class="rqbtns"><button type="button" class="sbtn pri sq" data-merge="' + i + '">Same post</button><button type="button" class="sbtn sq" data-reject="' + i + '">Different</button></div></div>'; }).join('') + '</div>';
    rq.querySelectorAll('[data-merge]').forEach(btn => btn.onclick = () => { const p = REVIEW[+btn.dataset.merge]; pushHistory('merge two posts into one item'); IDD.merge.push([p.a, p.b]); IDD.split = IDD.split.filter(id => id !== p.a && id !== p.b); saveIDD(); applyIdentity(); renderContent(); toast('Merged into one content item'); });
    rq.querySelectorAll('[data-reject]').forEach(btn => btn.onclick = () => { const p = REVIEW[+btn.dataset.reject]; pushHistory('mark two posts as different'); IDD.reject.push([p.a, p.b]); saveIDD(); applyIdentity(); renderContent(); toast('Marked as different posts'); });
  } else rq.innerHTML = '';
  $('#contentList').innerHTML = groups.slice(0, 40).map((g, gi) => {
    const best = g.best;
    const srcRows = g.sources.map(x => '<tr' + (best && x.id === best.id && g.sources.length > 1 ? ' class="bestsrc"' : '') + '><td><span style="color:' + col(x.c.p) + '">●</span> ' + PLAT[x.c.p] + (best && x.id === best.id && g.sources.length > 1 ? ' <b class="besttag">best</b>' : '') + '</td><td class="num">' + fmt('engagements', val(x.a, 'engagements')) + '</td><td class="num">' + fmt('er', val(x.a, 'er')) + '</td><td class="num">' + fmt('impressions', val(x.a, 'impressions')) + '</td><td class="num">' + fmt('reach', val(x.a, 'reach')) + '</td><td>' + (g.sources.length > 1 ? '<button type="button" class="lnk" data-split="' + esc(x.id) + '">Split out</button>' : '') + '</td></tr>').join('');
    return '<details class="citem sq"' + (gi === 0 ? ' open' : '') + '><summary><span class="ct"><b>' + esc(g.a.t) + '</b><small>' + g.sources.map(x => PLAT[x.c.p]).join(' · ') + '</small></span><span class="cnum num"><b>' + fmt('engagements', val(g.a, 'engagements')) + '</b><small>combined engagements</small></span>' +
      (best && g.sources.length > 1 ? '<span class="cbest">Best on <b>' + PLAT[best.c.p] + '</b></span>' : '') + '</summary>' +
      '<div class="cbody"><div class="tagrow">' + g.tags.map(t => { const manual = g.ids.some(id => (IDD.tags[id] || []).includes(t)); return '<span class="tagchip sq">' + esc(t) + (manual ? ' <button type="button" class="tagx" data-untag="' + esc(t) + '" data-g="' + gi + '" aria-label="Remove tag ' + esc(t) + '" title="Remove this tag">×</button>' : '') + '</span>'; }).join('') + '</div>' +
      '<form class="tagform" data-g="' + gi + '"><input name="tag" placeholder="Add a tag, e.g. launch-week" aria-label="Add a tag" maxlength="40"><button type="submit" class="sbtn sq">Add tag</button></form>' +
      '<div class="tblw"><table class="tbl"><thead><tr><th>Source</th><th>Engagements</th><th>Engagement rate</th><th>Impressions</th><th>Reach</th><th></th></tr></thead><tbody>' + srcRows + '</tbody></table></div>' +
      '<p class="sub tight">Reach and impressions are per platform only. They are never added up, because the same person can see the post twice.</p></div></details>';
  }).join('') || '<p class="sub">No content in this range.</p>';
  document.querySelectorAll('[data-split]').forEach(btn => btn.onclick = () => { pushHistory('split a source out'); if (!IDD.split.includes(btn.dataset.split)) IDD.split.push(btn.dataset.split); saveIDD(); applyIdentity(); renderContent(); toast('Split into its own item. Merge it back from the review queue if that was wrong.'); });
  document.querySelectorAll('[data-untag]').forEach(btn => btn.onclick = () => { const g = groups[+btn.dataset.g]; const tag = btn.dataset.untag; pushHistory('remove tag ' + tag); g.ids.forEach(id => { if (IDD.tags[id]) IDD.tags[id] = IDD.tags[id].filter(t => t !== tag); }); saveIDD(); renderContent(); toast('Tag removed: ' + tag); });
  document.querySelectorAll('.tagform').forEach(f => f.onsubmit = e => { e.preventDefault(); const tag = f.tag.value.trim().toLowerCase().replace(/\s+/g, '-'); if (!tag) return; const g = groups[+f.dataset.g]; pushHistory('add tag ' + tag); g.ids.forEach(id => { IDD.tags[id] = [...new Set([...(IDD.tags[id] || []), tag])]; }); saveIDD(); renderContent(); toast('Tag added: ' + tag); });
  /* tag performance across platforms */
  const byTag = {};
  groups.forEach(g => g.tags.forEach(t => { (byTag[t] = byTag[t] || []).push(g); }));
  const tagRows = Object.entries(byTag).map(([t, gs]) => ({t, n:gs.length, eng:gs.reduce((s, g) => s + vz(val(g.a, 'engagements')), 0), er:median(gs.map(g => val(g.a, 'er'))), plats:new Set(gs.flatMap(g => g.sources.map(x => x.c.p))).size}))
    .sort((x, y) => y.eng - x.eng).slice(0, 20);
  $('#tagTbl').innerHTML = '<thead><tr><th>Tag</th><th>Content items</th><th>Platforms</th><th>Combined engagements</th><th>Median engagement rate</th></tr></thead><tbody>' +
    (tagRows.map(r => '<tr><td>' + esc(r.t) + '</td><td class="num">' + r.n + '</td><td class="num">' + r.plats + '</td><td class="num"><b>' + fmt('engagements', r.eng) + '</b></td><td class="num">' + fmt('er', r.er) + '</td></tr>').join('') || '<tr><td colspan="5">No tags yet.</td></tr>') + '</tbody>';
}

/* ---------- shell ---------- */
const SUGG0 = starterQuestions({platforms: PLATS.map(p => PLAT[p]), sample: !!OPTS.sample, hasImpressions: HAS_IMPR, hasPaid: DATA.content.some(c => c.ch === 'paid'), hasVideo: DATA.content.some(c => mediaOf(c) === 'video')});
setSuggest(SUGG0, 'Try asking');
$('#sugg').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; ask(b.textContent); };
$('#askForm').onsubmit = e => { e.preventDefault(); const v = $('#q').value; $('#q').value = ''; ask(v); };
$('#ideaForm').onsubmit = e => { e.preventDefault(); pushHistory('add a plan idea'); plans.push({t:$('#iTitle').value || 'Untitled', theme:$('#iTheme').value, plat:$('#iPlat').value, d:$('#iDate').value, st:'Idea', n:$('#iNote').value.trim()}); $('#iNote').value = ''; savePlans(); renderPlanner(); };
const TABS = ['ask','content','planner','competitors','leads'];
const draw = {ask:renderAsk, content:renderContent, planner:renderPlanner, competitors:renderComp, leads:renderLeads};
function go(){
  const h = location.hash.slice(1); S.tab = TABS.includes(h) ? h : 'ask';
  TABS.forEach(t => { $('#tab-' + t).hidden = t !== S.tab; });
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === S.tab));
  S.page = 0; draw[S.tab](); showPage(); syncReport();
}
function pgs(){ return [...document.querySelectorAll('#tab-' + S.tab + ' > .pg')]; }
function showPage(){
  const P = pgs(); S.page = Math.max(0, Math.min(S.page || 0, P.length - 1));
  /* direction for the page slide: forward from the right, back from the left */
  const pi = P.findIndex(e => !e.hidden); if (pi >= 0 && pi !== S.page) root.dataset.dir = S.page > pi ? 'f' : 'b'; else delete root.dataset.dir;
  P.forEach((e, i) => { e.hidden = i !== S.page; });
  const n = P.length;
  $('#pager').hidden = n < 2;
  $('#pager').innerHTML = `<button class="pa" type="button" id="pPrev" aria-label="Previous page" ${S.page===0?'disabled':''}>‹</button><div class="pdots" role="tablist">${P.map((e, i) => `<button type="button" role="tab" data-i="${i}" aria-current="${i===S.page}">${i+1} · ${esc(e.dataset.t)}</button>`).join('')}</div><button class="pa" type="button" id="pNext" aria-label="Next page" ${S.page>=n-1?'disabled':''}>›</button>`;
  $('#pPrev').onclick = () => { S.page--; showPage(); }; $('#pNext').onclick = () => { S.page++; showPage(); };
  document.querySelectorAll('.pdots button').forEach(b => b.onclick = () => { S.page = +b.dataset.i; showPage(); });
  $('.scroll').scrollTop = 0; fit();
}
addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return; if (e.key === 'ArrowRight' && S.page < pgs().length - 1) { S.page++; showPage(); } if (e.key === 'ArrowLeft' && S.page > 0) { S.page--; showPage(); } }, {signal:SIG});
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { location.hash = b.dataset.tab; });
addEventListener('hashchange', go, {signal:SIG});

/* ---------- saved reports (left panel) ---------- */
const DEFAULT_Q = HAS_IMPR ? 'Show me last 2 weeks engagement rate by post from each platform' : 'Show me last 2 weeks engagements by post from each platform';
const ALLP = [...PLATS].sort();
const snap = () => ({tab:S.tab, metrics:[...S.metrics], days:S.days, plats:[...S.plats].sort(), media:[...S.media].sort(), channel:S.channel, view:S.view, sort:S.sort, sortBy:S.sortBy || null});
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const base = o => ({tab:'ask', metrics:['er'], days:14, plats:ALLP, media:[...ALLM].sort(), channel:'all', view:'combined', sort:'desc', sortBy:null, ...o});
const uid = () => 'r' + Math.random().toString(36).slice(2, 8);
function seedReports(){ return [
  {id:uid(), name:'Engagement by post, 2 weeks', s:base({})},
  {id:uid(), name:'Organic vs paid, combined', s:base({view:'combined'})},
  {id:uid(), name:'Paid ad clicks this week', s:base({metrics:['clicks'], days:7, plats:['meta_ads'], channel:'paid'})},
  {id:uid(), name:'Rate vs reach, organic', s:base({metrics:['er','clicks'], channel:'organic'})},
  {id:uid(), name:'Video posts, weakest first', s:base({media:['video'], sort:'asc'})},
  {id:uid(), name:'One post, every platform', s:base({tab:'content', view:'combined'})},
  {id:uid(), name:'December content plan', s:base({tab:'planner'})},
  {id:uid(), name:'Competitor gaps', s:base({tab:'competitors'})},
  {id:uid(), name:'Lead sources', s:base({tab:'leads'})}]; }
function loadReports(){ try { const r = JSON.parse(localStorage.getItem('gtm-reports-v3')); if (Array.isArray(r) && r.length){ const ok = r.filter(x => x && typeof x.id === 'string' && typeof x.name === 'string' && x.s && typeof x.s === 'object').map(x => ({...x, s:base({sortBy:null, ...x.s})})); if (ok.length) return ok; } } catch(e){} return seedReports(); }
function persist(){ try { localStorage.setItem('gtm-reports-v3', JSON.stringify(reports)); } catch(e){} }
let reports = loadReports(), activeId = reports[0].id;
const cur = () => reports.find(r => r.id === activeId) || reports[0];
const MODE = {ask:'Ask', content:'Content', planner:'Plan', competitors:'Compare', leads:'Leads'};
$('.brand span').textContent = OPTS.sample ? 'Sample data · ' + dayMinus(14).slice(5).replace('-', '/') + '–' + MAXD.slice(5).replace('-', '/') : (DATA.content.length + ' posts · to ' + MAXD);
if (OPTS.sample){ const sb = $('#sbanner'); sb.hidden = false; sb.innerHTML = `<div class="sbt"><b>You are looking at ${esc(OPTS.sampleLabel || 'sample data')}.</b> Not a real account. Drop your own exports from Instagram, Facebook, LinkedIn, YouTube, TikTok, X, Meta Ads or GA4 to see your numbers. Files are read on this device and never uploaded.</div><button type="button" class="sbtn pri sq" id="sbUse">Use my own files</button><button type="button" class="sbx" id="sbX" aria-label="Hide this message">×</button>`; $('#sbUse').onclick = () => OPTS.onData(); $('#sbX').onclick = () => { sb.hidden = true; fit(); }; }
if (OPTS.sample){ $('.sfoot').innerHTML = 'You are looking at <b>sample data</b>. <button type="button" class="lnk" id="useMine">Use my own files</button>'; $('#useMine').onclick = () => OPTS.onData(); }
$('#btnData').onclick = () => OPTS.onData(); $('#btnSet').onclick = () => OPTS.onSettings(); const bg = $('#btnGuide'); if (bg) bg.onclick = () => OPTS.onGuide && OPTS.onGuide();
function toast(m){ const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2200); }

/* ---------- undo / redo ----------
   Labelled snapshots of everything a person can change in the app:
   identity decisions and tags, lead stages, plans, saved reports and
   the current filters. Persisted on this device, so it survives reloads
   and imports. Import itself has its own undo in Data & import. */
const HISTKEY = 'gtm-undo-v1';
const hist = (() => { try { return History.fromJSON(JSON.parse(localStorage.getItem(HISTKEY))); } catch(e){ return new History(); } })();
const cloneState = v => JSON.parse(JSON.stringify(v));
function captureState(){
  return cloneState({
    idd: IDD, leadStages: LSTG, plans, reports, activeId,
    s: {tab:S.tab, metrics:S.metrics, days:S.days, plats:[...S.plats], media:[...S.media], channel:S.channel, view:S.view, sort:S.sort, sortBy:S.sortBy},
  });
}
function restoreState(st){
  if (!st || typeof st !== 'object') return;
  if (st.idd){ IDD.merge = st.idd.merge || []; IDD.split = st.idd.split || []; IDD.reject = st.idd.reject || []; IDD.tags = st.idd.tags || {}; saveIDD(); applyIdentity(); }
  if (st.leadStages){ Object.keys(LSTG).forEach(k => delete LSTG[k]); Object.assign(LSTG, st.leadStages);
    leads.forEach(l => { const orig = DATA.leads.find(x => x.id === l.id); l.s = LSTG[l.id] || (orig && orig.s) || l.s; });
    try { localStorage.setItem('gtm-leadstage-v1', JSON.stringify(LSTG)); } catch(e){} }
  if (Array.isArray(st.plans)){ plans.splice(0, plans.length, ...st.plans); savePlans(); }
  if (Array.isArray(st.reports) && st.reports.length){ reports = st.reports; activeId = reports.some(r => r.id === st.activeId) ? st.activeId : reports[0].id; persist(); }
  if (st.s){ S.metrics = st.s.metrics || ['er']; S.days = st.s.days || 14; S.plats = new Set((st.s.plats || PLATS).filter(x => PLATS.includes(x))); if (!S.plats.size) S.plats = new Set(PLATS);
    S.media = new Set(st.s.media || ALLM); S.channel = st.s.channel || 'all'; S.view = st.s.view || 'combined'; S.sort = st.s.sort || 'desc'; S.sortBy = st.s.sortBy || null; S.hl = null; S.sel.clear();
    if (st.s.tab && location.hash.slice(1) !== st.s.tab) location.hash = st.s.tab; }
  go(); syncReport(); syncUndo();
}
function syncUndo(){
  const u = $('#btnUndo'), r = $('#btnRedo'); if (!u || !r) return;
  u.disabled = !hist.canUndo; r.disabled = !hist.canRedo;
  u.textContent = hist.canUndo ? 'Undo' : 'Undo';
  u.title = hist.canUndo ? 'Undo: ' + hist.undoLabel + ' (Ctrl+Z)' : 'Nothing to undo';
  u.setAttribute('aria-label', u.title);
  r.title = hist.canRedo ? 'Redo: ' + hist.redoLabel + ' (Ctrl+Shift+Z)' : 'Nothing to redo';
  r.setAttribute('aria-label', r.title);
  try { localStorage.setItem(HISTKEY, JSON.stringify(hist.toJSON())); } catch(e){}
}
/** Call before changing state. The label names the action for the button and toast. */
function pushHistory(label){ try { hist.push(label, captureState()); } catch(e){} syncUndo(); }
function doUndo(){ const step = hist.undo(captureState()); if (!step) return; restoreState(step.state); toast('Undid: ' + step.label); }
function doRedo(){ const step = hist.redo(captureState()); if (!step) return; restoreState(step.state); toast('Redid: ' + step.label); }
$('#btnUndo').onclick = doUndo; $('#btnRedo').onclick = doRedo;
addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return; // text fields keep their own undo
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey){ e.preventDefault(); doUndo(); }
  else if ((k === 'z' && e.shiftKey) || k === 'y'){ e.preventDefault(); doRedo(); }
}, {signal:SIG});
syncUndo();
function renderSide(){
  const d = !same(snap(), cur().s);
  $('#rlist').innerHTML = reports.map(r => `<button class="ri sq" data-id="${r.id}" aria-current="${r.id===activeId}"><span class="nm">${esc(r.name)}</span>${r.id===activeId && d ? '<span class="dot" title="Unsaved changes"></span>' : `<span class="md">${MODE[r.s.tab]||'Ask'}</span>`}<span class="rm" data-rm="${r.id}" role="button" aria-label="Delete report">×</span></button>`).join('');
  document.querySelectorAll('.ri').forEach(b => b.onclick = e => {
    if (e.target.dataset.rm){ pushHistory('delete a saved report'); reports = reports.filter(r => r.id !== e.target.dataset.rm); if (!reports.length) reports = seedReports(); if (!reports.find(r => r.id === activeId)) { activeId = reports[0].id; open(cur().s); } persist(); renderSide(); return; }
    const changed = activeId !== b.dataset.id; if (changed) pushHistory('open a different report'); activeId = b.dataset.id; open(cur().s); closeDrawers(); });
}
function open(s){
  S.metrics = (s.metrics || [s.metric]).slice(); S.days = s.days; S.plats = new Set(s.plats); S.media = new Set(s.media || ALLM); S.channel = s.channel; S.view = s.view; S.sort = s.sort || 'desc'; S.sortBy = s.sortBy || null; S.hl = null; S.sel.clear();
  if (location.hash.slice(1) === s.tab) go(); else location.hash = s.tab;
}
function syncReport(){
  const r = cur(), d = !same(snap(), r.s), ti = $('#rtitle');
  if (document.activeElement !== ti) ti.value = r.name;
  $('#rstat').textContent = d ? 'Unsaved changes' : 'Saved'; $('#rstat').className = 'rs' + (d ? ' dirty' : '');
  $('#btnSave').disabled = !d; renderSide(); fit();
}
$('#rtitle').oninput = e => { cur().name = e.target.value || 'Untitled report'; persist(); renderSide(); };
$('#btnSave').onclick = () => { pushHistory('save report changes'); cur().s = snap(); persist(); syncReport(); toast('Report saved'); };
$('#btnSaveAs').onclick = () => { pushHistory('save as a new report'); const n = {id:uid(), name:cur().name + ' (copy)', s:snap()}; reports.unshift(n); activeId = n.id; persist(); syncReport(); toast('Saved as a new report'); };
$('#newR').onclick = () => { pushHistory('start a new report'); const n = {id:uid(), name:'Untitled report', s:base({})}; reports.unshift(n); activeId = n.id; persist(); open(n.s); closeDrawers(); $('#rtitle').focus(); };


/* ---------- theme toggle ---------- */
function applyTheme(m){
  const r = document.documentElement;
  if (m === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', m);
  document.querySelectorAll('.tg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.th === m));
  try { localStorage.setItem('gtm-theme', m); } catch(e){}
}
document.querySelectorAll('.tg button').forEach(b => b.onclick = () => applyTheme(b.dataset.th));
let _th = 'auto'; try { _th = localStorage.getItem('gtm-theme') || 'auto'; } catch(e){}
applyTheme(_th);
/* interface size: S/M/L/XL, remembered on this device */
function applySize(z){
  document.documentElement.dataset.uiSize = z;
  document.querySelectorAll('.uisize button').forEach(b => b.setAttribute('aria-pressed', b.dataset.size === z));
  try { localStorage.setItem('gtm-ui-size', z); } catch(e){}
}
document.querySelectorAll('.uisize button').forEach(b => b.onclick = () => applySize(b.dataset.size));
let _sz = 'm'; try { _sz = localStorage.getItem('gtm-ui-size') || 'm'; } catch(e){}
applySize(['s','m','l','xl'].includes(_sz) ? _sz : 'm');

/* ---------- chat (right panel) ----------
   Conversation history lives on this device. Questions are read by the
   existing Ask engine: the rule-based reader offline, or the optional
   bring-your-own-key model, which only ever sees the question text. */
const CHATKEY = 'gtm-chat-v1';
let chatLog = (() => { try { const r = JSON.parse(localStorage.getItem(CHATKEY)); if (Array.isArray(r)) return r.filter(m => m && (m.role === 'u' || m.role === 'a') && typeof m.html === 'string').slice(-60); } catch(e){} return []; })();
const saveChat = () => { try { localStorage.setItem(CHATKEY, JSON.stringify(chatLog.slice(-60))); } catch(e){} };
function greet(){ bubble('a', 'Hi. Ask me about your ' + PLATS.map(p => PLAT[p]).join(', ') + ' results. Follow-ups keep context: try "only LinkedIn", then "and last month?".' + (OPTS.sample ? ' This is sample data for a fictional company. Choose Data & import to drop in your own exports; no account or key is needed.' : '') + (HAS_IMPR ? '' : ' This data has no impressions, so rates show n/a; counts like comments and likes work.')); }
function resetChat(){ chatLog = []; saveChat(); $('#thread').innerHTML = ''; greet(); setSuggest(SUGG0, 'Try asking'); $('#q').value = ''; }
function bubble(cls, html, save = true){
  const d = document.createElement('div'); d.className = 'msg ' + cls; d.innerHTML = html;
  $('#thread').appendChild(d); $('#thread').scrollTop = 1e9;
  if (save){ chatLog.push({role: cls, html}); saveChat(); }
  return d;
}
function restoreChat(){
  if (!chatLog.length) return false;
  chatLog.forEach(m => bubble(m.role, m.html, false));
  setSuggest(followUps(), 'Refine this report');
  return true;
}
$('#btnClearChat').onclick = () => { resetChat(); toast('Chat cleared'); };
$('#thread').addEventListener('click', e => {
  if (!e.target.closest('[data-open-report]')) return;
  location.hash = 'ask'; go(); S.page = 0; showPage();
  if (innerWidth <= 1180) closeDrawers();
});
function filterText(){
  const p = [S.metrics.map(m => METRICS[m]).join(' + '), `last ${S.days} days`, S.plats.size===PLATS.length ? 'all platforms' : [...S.plats].map(x => PLAT[x]).join(', '), S.channel==='all' ? 'organic + paid' : S.channel];
  if (S.media.size < 3) p.push([...S.media].map(x => MEDIA[x].toLowerCase()).join(' + ') + ' only');
  p.push(S.view==='per' ? 'per platform' : 'combined'); if (S.sort==='asc') p.push('least to most'); return p.join(' · ');
}
function followUps(){
  const f = [];
  if (S.plats.size > 1) f.push(S.view==='per' ? 'Combine the platforms' : 'Show each platform separately');
  f.push(S.sort==='desc' ? 'Rank from least to most' : 'Rank from most to least');
  f.push(S.media.size===3 ? 'Only video posts' : 'All media types');
  const nx = ['reach', 'clicks', 'impressions', 'engagements'].find(m => !S.metrics.includes(m)); if (S.metrics.length < 4 && nx) f.push('Add ' + METRICS[nx].toLowerCase());
  const other = PLATS.find(p => !S.plats.has(p)) || PLATS[0]; if (PLATS.length > 1) f.push('Only ' + PLAT[other]);
  f.push(S.days===30 ? 'Last 14 days' : 'And last month?');
  f.push(S.channel==='all' ? 'Organic only' : 'Organic and paid');
  return f.slice(0, 6);
}
function setSuggest(list, label){ $('#suggLabel').textContent = label; $('#sugg').innerHTML = list.map(s => `<button class="chip sq" type="button">${esc(s)}</button>`).join(''); }
/** Key numbers and a mini chart for the chat answer, from the same run as the report. */
function answerCard(){
  const R = run(), m = S.metrics[0];
  const rows = scoped();
  const total = agg(rows, () => 1)[0];
  const top = R.list.filter(a => Number.isFinite(val(a, m))).slice(0, 5);
  const mx = Math.max(...top.map(a => Math.abs(val(a, m))), 1e-9);
  const bars = top.map(a => '<div class="chbar"><span class="chbar-t" title="' + esc(a.t) + '">' + esc(trunc(a.t, 34)) + '</span><span class="chbar-track"><i style="width:' + Math.max(2, Math.abs(val(a, m)) / mx * 100).toFixed(1) + '%"></i></span><b class="num">' + fmt(m, val(a, m)) + '</b></div>').join('');
  return '<div class="chans sq">' +
    (OPTS.sample ? '<div class="chans-sample">Sample data, fictional company</div>' : '') +
    '<div class="chans-nums"><span><b class="num">' + (total ? fmt(m, val(total, m)) : 'n/a') + '</b><small>' + esc(METRICS[m]) + ', last ' + S.days + ' days</small></span>' +
    '<span><b class="num">' + R.list.length + '</b><small>posts in scope</small></span>' +
    '<span><b class="num">' + (top[0] ? fmt(m, val(top[0], m)) : 'n/a') + '</b><small>best post</small></span></div>' +
    (bars ? '<div class="chbars">' + bars + '</div>' : '<p class="sub">' + esc(METRICS[m]) + ' is n/a for this data. Pick another metric.</p>') +
    '<p class="chans-note">Reach and impressions stay per platform, never added up. Missing metrics show n/a, never 0.</p>' +
    '<button type="button" class="sbtn pri sq" data-open-report>Open full report</button></div>';
}
let asking = false;
async function ask(q, opts = {}){
  q = (q || '').trim(); if (!q || asking) return;
  asking = true; const sendBtn = document.querySelector('#askForm .send'); if (sendBtn) sendBtn.disabled = true;
  try { await askInner(q, opts); } finally { asking = false; if (sendBtn) sendBtn.disabled = false; }
}
async function askInner(q, opts = {}){
  if (!opts.noHistory) pushHistory('chat question');
  bubble('u', esc(q));
  const typing = bubble('a typing', 'Reading your question…', false);
  const t0 = performance.now(); let usedModel = false, modelFailed = false;
  try {
    if (OPTS.readWithModel){ try { const p = await OPTS.readWithModel(q, MAXDAYS); if (p && Object.keys(p).length && !isFollowUp(q)){ S.days = 14; S.channel = 'all'; S.view = 'combined'; S.sort = 'desc'; S.sortBy = null; S.hl = null; S.plats = new Set(PLATS); S.media = new Set(ALLM); S.metrics = ['er']; } if (p && Object.keys(p).length){ if (p.metrics) S.metrics = p.metrics; if (p.days) S.days = p.days; if (p.plats) S.plats = new Set(p.plats.filter(x => PLATS.includes(x))); if (!S.plats.size) S.plats = new Set(PLATS); if (p.media) S.media = new Set(p.media); if (p.channel) S.channel = p.channel; if (p.view) S.view = p.view; if (p.sort) S.sort = p.sort; S.sel.clear(); usedModel = true; } } catch(e){ modelFailed = true; } }
    if (!usedModel) readQuestion(q);
    location.hash = 'ask'; go();
    const ms = Math.max(1, Math.round(performance.now() - t0));
    typing.remove();
    bubble('a', `<div class="steps sq"><div class="step"><i>✓</i><div>${usedModel ? 'Read your question (your model)' : 'Read your question'}<br><span>${esc(filterText())}</span></div></div><div class="step"><i>✓</i><div>Ran on this device<br><span>${scoped().length} rows · ${ms} ms · ${usedModel ? 'only your question text left this device' : modelFailed ? 'your model did not answer, so the built-in reader was used and no data left this device' : 'no data left this device'}</span></div></div></div>${$('#note').hidden ? '' : '<p style="color:var(--warn);margin:0 0 8px">' + esc($('#note').textContent) + '</p>'}<div>${$('#take').innerHTML}</div>` + answerCard());
    setSuggest(followUps(), 'Refine this report');
  } catch(e){ typing.remove(); bubble('a', 'That question did not run. Try a metric and a range, for example "engagement rate, last 14 days".'); }
}
function closeDrawers(){ $('#side').classList.remove('open'); $('#chat').classList.remove('open'); $('#scrim').classList.remove('on'); }
function openDrawer(id){ closeDrawers(); $(id).classList.add('open'); $('#scrim').classList.add('on'); }
$('#btnSide').onclick = () => openDrawer('#side'); $('#btnChat').onclick = () => openDrawer('#chat'); $('#scrim').onclick = closeDrawers;

/* ---------- export: Excel, PDF, interactive report ---------- */
const mkind = m => (m==='er' || m==='ctr') ? 'p' : m==='spend' ? 'e' : 'n';
const fmtK = (k, v) => typeof v === 'number' && !Number.isFinite(v) ? 'n/a' : k==='p' ? pct(v) : k==='e' ? eur(v) : k==='n' ? Math.round(v).toLocaleString('en') : String(v);
const fileBase = () => (cur().name.replace(/[^\p{L}\p{N} _.-]+/gu, '').trim().replace(/\s+/g, '-') || 'report');
function subtitle(){ return S.tab==='ask' ? filterText() : ({content:'One post, every platform', planner:'Content plan', competitors:'Competitor comparison', leads:'Leads from content'})[S.tab]; }
function exportModel(allPages){
  const title = cur().name, T = [], R = run(), ms = S.metrics;
  if (S.tab==='ask'){
    const mc = ms.map(m => ({h:METRICS[m], k:mkind(m)})), ex = extraM().map(m => ({h:METRICS[m], k:'n', m}));
    T.push({name:'Posts', page:'All posts', cols:[{h:'#', k:'n'}, {h:'Post', k:'t'}, {h:'Platform', k:'t'}, {h:'Media', k:'t'}, ...mc, ...ex], rows:R.list.map((a, i) => [i + 1, a.t, [...a.plats].map(p => PLAT[p]).join(', '), MEDIA[mediaOf(C[[...a.ids][0]])], ...ms.map(m => val(a, m)), ...ex.map(e => val(a, e.m))])});
    T.push({name:'By platform', page:'Platforms', cols:[{h:'Platform', k:'t'}, ...mc, {h:'Posts', k:'n'}], rows:PLATS.filter(p => S.plats.has(p)).map(p => { const a = agg(R.base.filter(r => C[r.id].p === p), () => 1)[0]; return a ? [PLAT[p], ...ms.map(m => val(a, m)), a.ids.size] : null; }).filter(Boolean)});
    T.push({name:'By media', page:'Charts', cols:[{h:'Media', k:'t'}, ...mc], rows:ALLM.filter(k => S.media.has(k)).map(k => { const a = agg(R.base.filter(r => mediaOf(C[r.id]) === k), () => 1)[0]; return a ? [MEDIA[k], ...ms.map(m => val(a, m))] : null; }).filter(Boolean)});
    const dates = [...new Set(R.rows.map(r => r.d))].sort();
    T.push({name:'Daily', page:'Charts', cols:[{h:'Date', k:'t'}, ...mc], rows:dates.map(d => { const a = agg(R.rows.filter(r => r.d === d), () => 1)[0]; return [d, ...ms.map(m => val(a, m))]; })});
  } else if (S.tab==='planner'){
    T.push({name:'Themes', page:'Themes and ideas', cols:[{h:'Theme', k:'t'}, {h:PSC ? 'Engagement rate' : 'Engagements per post', k:PSC ? 'p' : 'n'}, {h:'Posts', k:'n'}], rows:themeScores().map(x => [x.t, x.er, x.n])});
    T.push({name:'Calendar', page:'Calendar', cols:[{h:'Date', k:'t'}, {h:'Title', k:'t'}, {h:'Theme', k:'t'}, {h:'Platform', k:'t'}, {h:'Status', k:'t'}, {h:'Expected ' + PLAB, k:'t'}, {h:'Notes', k:'t'}], rows:sorted().map(p => [p.d, p.t, p.theme, PLAT[p.plat], p.st, bandText(predict(p.theme, p.plat)), p.n || ''])});
  } else if (S.tab==='competitors'){
    T.push({name:'Competitor posts', page:'Competitor posts', cols:[{h:'Competitor', k:'t'}, {h:'Platform', k:'t'}, {h:'Theme', k:'t'}, {h:'Format', k:'t'}, {h:'Est. rate', k:'p'}], rows:DATA.comp.slice().sort((a, b) => b.e/b.i - a.e/a.i).map(x => [x.c, PLAT[x.p], x.t, x.f, x.e/x.i])});
  } else {
    T.push({name:'Leads', page:'Pipeline', cols:[{h:'Company', k:'t'}, {h:'Source content', k:'t'}, {h:'Platform', k:'t'}, {h:'Channel', k:'t'}, {h:'Date', k:'t'}, {h:'Stage', k:'t'}, {h:'Value', k:'e'}], rows:leads.map(l => [l.co, l.src, PLAT[l.p], l.ch, l.d, l.s, l.v])});
  }
  const want = allPages || !XS.pages ? null : XS.pages;
  return {title, sub:subtitle(), tables:want ? T.filter(t => want.has(t.page)) : T, R, chart:!want || want.has('Overview')};
}
let DLC = null;
async function dl(blob, name){
  if (DLC){ try { await DLC.save({filename:name, data:blob}); toast('Saved ' + name); } catch(e){ if (e && e.code==='declined') toast('Download cancelled'); else if (e && e.code==='host_unavailable') toast('Open this in a browser or on a computer to save files'); else toast('Could not save ' + name); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Downloaded ' + name);
}

/* --- xlsx (hand-built zip, no library) --- */
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipStore(files){
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  files.forEach(f => {
    const nm = enc.encode(f.name), d = enc.encode(f.data), crc = crc32(d);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(h.buffer), nm, d);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    cen.push(new Uint8Array(c.buffer), nm); off += 30 + nm.length + d.length;
  });
  const cs = cen.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, new Uint8Array(e.buffer)], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function expXLSX(){
  const X = s => String(s).replace(/[&<>]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;'}[c])), col = i => { let s = ''; i++; while (i > 0){ const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1)/26); } return s; };
  const mod = exportModel(), sheets = [{name:'Report', cols:[{h:'Report', k:'t'}, {h:'Filters', k:'t'}, {h:'Generated', k:'t'}], rows:[[mod.title, mod.sub, new Date().toISOString().slice(0, 10)]]}, ...mod.tables];
  const style = {p:2, e:3, n:4};
  const sx = sh => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${sh.cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.k==='t' ? 30 : 16}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${sh.cols.map((c, i) => `<c r="${col(i)}1" s="1" t="inlineStr"><is><t>${X(c.h)}</t></is></c>`).join('')}</row>${sh.rows.map((r, ri) => `<row r="${ri + 2}">${r.map((v, i) => { const k = sh.cols[i].k, ref = col(i) + (ri + 2); return k==='t' || typeof v !== 'number' || !Number.isFinite(v) ? `<c r="${ref}" t="inlineStr"><is><t>${X(typeof v === 'number' ? 'n/a' : v)}</t></is></c>` : `<c r="${ref}" s="${style[k] || 0}"><v>${v}</v></c>`; }).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const files = [
    {name:'[Content_Types].xml', data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`},
    {name:'_rels/.rels', data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
    {name:'xl/workbook.xml', data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${X(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`},
    {name:'xl/_rels/workbook.xml.rels', data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`},
    {name:'xl/styles.xml', data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;€&quot;#,##0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>'},
    ...sheets.map((s, i) => ({name:`xl/worksheets/sheet${i + 1}.xml`, data:sx(s)}))];
  dl(zipStore(files), fileBase() + '.xlsx');
}

/* --- pdf (hand-built, vector charts, no library) --- */
function expPDF(){
  const mod = exportModel(), W = 842, H = 595, M = 40, pages = []; let ops, y;
  const hx = c => { c = c.replace('#', ''); return [0, 2, 4].map(i => (parseInt(c.substr(i, 2), 16)/255).toFixed(3)).join(' '); };
  const esc = s => { let o = ''; for (const ch of String(s)){ const c = ch.charCodeAt(0); o += ch==='\\' ? '\\\\' : ch==='(' ? '\\(' : ch===')' ? '\\)' : c >= 32 && c < 127 ? ch : ch==='€' ? '\\200' : ch==='·' ? '\\267' : (c >= 160 && c < 256) ? '\\' + c.toString(8) : ch==='\n' ? ' ' : '?'; } return o; };
  const T = (x, yy, s, sz = 9, b = false, c = '#1D1D1F') => ops.push(`BT /F${b ? 2 : 1} ${sz} Tf ${hx(c)} rg ${x.toFixed(1)} ${(H - yy).toFixed(1)} Td (${esc(s)}) Tj ET`);
  const Rc = (x, yy, w, h, c) => ops.push(`${hx(c)} rg ${x.toFixed(1)} ${(H - yy - h).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`);
  const Ln = (x1, y1, x2, y2, c, d) => ops.push(`${d ? '[3 3] 0 d' : '[] 0 d'} ${hx(c)} RG 1 w ${x1.toFixed(1)} ${(H - y1).toFixed(1)} m ${x2.toFixed(1)} ${(H - y2).toFixed(1)} l S`);
  const np = () => { ops = []; pages.push(ops); y = M; };
  np(); T(M, y + 16, mod.title, 20, true); y += 30;
  const wrap = (s, n) => { const o = []; let l = ''; s.split(' ').forEach(w => { if ((l + ' ' + w).length > n){ o.push(l); l = w; } else l = l ? l + ' ' + w : w; }); if (l) o.push(l); return o; };
  wrap(mod.sub, 150).forEach(l => { T(M, y + 6, l, 9, false, '#6E6E73'); y += 12; });
  T(M, y + 6, 'Generated ' + new Date().toISOString().slice(0, 10) + (OPTS.sample ? ' · sample data' : '') + ' · GTM Analytics Copilot', 8, false, '#6E6E73'); y += 24;
  if (S.tab==='ask' && mod.chart && mod.R.listSel.length){
    const m = S.metrics[0], items = mod.R.listSel.slice(0, 8), mx = Math.max(...items.map(a => vz(val(a, m))), 1e-9), st = statsOf(mod.R.list.map(a => val(a, m))) || {best:0, avg:0, med:0, least:0}, x0 = M + 210, bw = 420, rh = 17, top = y + 14;
    T(M, y + 6, METRICS[m] + ' by post (top 8)', 11, true);
    [['Best', '#2E9E6B', st.best], ['Median', '#6E6E73', st.med], ['Least', '#C77D1A', st.least]].forEach(([l, c, v], i) => { Ln(M + 270 + i*150, y + 4, M + 286 + i*150, y + 4, c, true); T(M + 292 + i*150, y + 7, l + ' ' + fmt(m, v), 8, false, '#6E6E73'); });
    items.forEach((a, i) => { const yy = top + i*rh, w = Math.max(2, val(a, m)/mx*bw); T(M, yy + 11, trunc(a.t, 36) + ' · ' + [...a.plats].map(p => PLAT[p]).join('/'), 8.5); Rc(x0, yy + 2, bw, 9, '#E8E8ED'); Rc(x0, yy + 2, w, 9, PHEX[[...a.plats][0]] || '#5B5BD6'); T(x0 + bw + 8, yy + 11, fmt(m, val(a, m)), 8.5); });
    [['best', '#2E9E6B'], ['med', '#6E6E73'], ['least', '#C77D1A']].forEach(([k, c]) => { const x = x0 + st[k]/mx*bw; Ln(x, top, x, top + items.length*rh, c, true); });
    y = top + items.length*rh + 22;
  }
  mod.tables.forEach(t => {
    if (y > H - 90) np(); T(M, y + 10, t.name, 11, true); y += 20;
    const wts = t.cols.map(c => c.k==='t' ? 2.2 : 1), tw = wts.reduce((a, b) => a + b, 0), cw = wts.map(w => w/tw*(W - 2*M)); let x;
    const head = () => { Rc(M, y - 2, W - 2*M, 15, '#F2F2F5'); x = M + 4; t.cols.forEach((c, i) => { T(x, y + 9, c.h, 8, true, '#6E6E73'); x += cw[i]; }); y += 16; };
    head();
    t.rows.forEach(r => { if (y > H - 50){ np(); head(); } x = M + 4; r.forEach((v, i) => { const s = fmtK(t.cols[i].k, v); T(x, y + 8, trunc(s, Math.floor(cw[i]/4.2)), 8); x += cw[i]; }); Ln(M, y + 12, W - M, y + 12, '#E8E8ED'); y += 14; });
    y += 14;
  });
  pages.forEach((p, i) => { ops = p; T(M, H - 22, 'GTM Analytics Copilot · ' + mod.title, 7.5, false, '#6E6E73'); T(W - M - 40, H - 22, 'Page ' + (i + 1) + ' of ' + pages.length, 7.5, false, '#6E6E73'); });
  const objs = [null, '<< /Type /Catalog /Pages 2 0 R >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'], kids = [];
  pages.forEach(p => { const st = p.join('\n'), pid = objs.length, cid = pid + 1; kids.push(pid + ' 0 R'); objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cid} 0 R >>`, `<< /Length ${st.length} >>\nstream\n${st}\nendstream`); });
  objs[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n'; const offs = [];
  for (let i = 1; i < objs.length; i++){ offs[i] = out.length; out += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
  const xr = out.length; out += `xref\n0 ${objs.length}\n0000000000 65535 f \n` + offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`;
  dl(new Blob([out], {type:'application/pdf'}), fileBase() + '.pdf');
}

/* --- interactive report (slide-style web page) --- */
function expHTML(){
  ALLROWS = true; draw[S.tab]();
  const slides = pgs().filter(p => !XS.pages || XS.pages.has(p.dataset.t)).map(p => { const c = p.cloneNode(true); c.removeAttribute('hidden'); c.style.zoom = ''; c.querySelectorAll('.zbtn').forEach(x => x.remove()); return c.outerHTML; });
  ALLROWS = false; draw[S.tab](); showPage();
  const css = CSS_TEXT, th = document.documentElement.getAttribute('data-theme'), name = cur().name;
  const nav = "const P=[...document.querySelectorAll('.pg')];let i=0;const d=document.getElementById('xd');function show(n){i=Math.max(0,Math.min(n,P.length-1));P.forEach((e,k)=>e.classList.toggle('on',k===i));d.innerHTML=P.map((e,k)=>'<button type=\"button\" aria-current=\"'+(k===i)+'\" data-i=\"'+k+'\">'+(k+1)+' · '+e.dataset.t+'</button>').join('');}d.onclick=e=>{const b=e.target.closest('button');if(b)show(+b.dataset.i)};document.getElementById('xp').onclick=()=>show(i-1);document.getElementById('xn').onclick=()=>show(i+1);addEventListener('keydown',e=>{if(e.key==='ArrowRight')show(i+1);if(e.key==='ArrowLeft')show(i-1)});show(0);";
  const html = `<!doctype html><html lang="en"${th ? ` data-theme="${th}"` : ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)}</title><style>${css}
html,body{height:auto;overflow:auto}body{padding:24px 16px 90px}.xwrap{max-width:1040px;margin:0 auto}.xh h1{font-size:22px}.xh p{margin:2px 0 18px;color:var(--muted);font-size:12.5px}.pg{display:none;animation:none}.pg.on{display:block;animation:pgin .22s ease}.xnav{position:fixed;left:0;right:0;bottom:14px;display:flex;justify-content:center;gap:8px;align-items:center}.tnav{display:none}</style></head><body><div class="xwrap"><div class="xh"><h1>${esc(name)}</h1><p>${esc(subtitle())} · generated ${new Date().toISOString().slice(0, 10)} · hover charts for values, arrow keys to move between pages</p></div><main>${slides.join('')}</main></div><div class="xnav"><button class="pa" id="xp" type="button" aria-label="Previous page">‹</button><div class="pdots" id="xd"></div><button class="pa" id="xn" type="button" aria-label="Next page">›</button></div><script>(${tipInit.toString()})(document);${nav}<\/script></body></html>`;
  dl(new Blob([html], {type:'text/html'}), fileBase() + '.html');
}
/* --- export dialog: format, pages, CSV columns --- */
const XS = {fmt:'pdf', pages:null, tbl:0, cols:null};
function expCSV(){
  const mod = exportModel(true), t = mod.tables[XS.tbl] || mod.tables[0]; if (!t) { toast('Nothing to export'); return; }
  const keep = t.cols.map((c, i) => !XS.cols || XS.cols.has(c.h) ? i : -1).filter(i => i >= 0);
  if (!keep.length){ toast('Pick at least one column'); return; }
  const q = v => { let s = typeof v === 'number' ? (Number.isFinite(v) ? String(Math.round(v*1e6)/1e6) : '') : String(v == null ? '' : v); if (typeof v !== 'number' && /^[=+@\t\r-]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const out = [keep.map(i => q(t.cols[i].h)).join(','), ...t.rows.map(r => keep.map(i => q(r[i])).join(','))].join('\r\n');
  dl(new Blob(['\ufeff' + out], {type:'text/csv;charset=utf-8'}), fileBase() + '-' + t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.csv');
}
function renderXSel(){
  document.querySelectorAll('#expPop .xfmt button').forEach(b => b.setAttribute('aria-pressed', b.dataset.x === XS.fmt));
  const box = $('#xSel');
  if (XS.fmt === 'csv'){
    const T = exportModel(true).tables; XS.tbl = Math.min(XS.tbl, T.length - 1); const t = T[XS.tbl];
    if (!t){ box.innerHTML = '<p class="muted">Nothing to export on this tab.</p>'; return; }
    if (!XS.cols || ![...XS.cols].some(h => t.cols.find(c => c.h === h))) XS.cols = new Set(t.cols.map(c => c.h));
    box.innerHTML = `<label class="xl">Table<select id="xTbl">${T.map((x, i) => `<option value="${i}" ${i===XS.tbl?'selected':''}>${esc(x.name)} (${x.rows.length} rows)</option>`).join('')}</select></label><div class="xl">Columns <button type="button" class="lnk" id="xAll">all</button> · <button type="button" class="lnk" id="xNone">none</button></div><div class="xchk">${t.cols.map(c => `<label><input type="checkbox" data-c="${esc(c.h)}" ${XS.cols.has(c.h)?'checked':''}> ${esc(c.h)}</label>`).join('')}</div>`;
    $('#xTbl').onchange = e => { XS.tbl = +e.target.value; XS.cols = null; renderXSel(); };
    $('#xAll').onclick = () => { XS.cols = new Set(t.cols.map(c => c.h)); renderXSel(); };
    $('#xNone').onclick = () => { XS.cols = new Set(); renderXSel(); };
    box.querySelectorAll('input[data-c]').forEach(i => i.onchange = () => { i.checked ? XS.cols.add(i.dataset.c) : XS.cols.delete(i.dataset.c); });
    return;
  }
  const names = pgs().map(p => p.dataset.t); if (!XS.pages || ![...XS.pages].some(n => names.includes(n))) XS.pages = new Set(names);
  box.innerHTML = `<div class="xl">Pages to include <button type="button" class="lnk" id="xAll">all</button> · <button type="button" class="lnk" id="xNone">none</button></div><div class="xchk">${names.map(n => `<label><input type="checkbox" data-p="${esc(n)}" ${XS.pages.has(n)?'checked':''}> ${esc(n)}</label>`).join('')}</div>`;
  $('#xAll').onclick = () => { XS.pages = new Set(names); renderXSel(); };
  $('#xNone').onclick = () => { XS.pages = new Set(); renderXSel(); };
  box.querySelectorAll('input[data-p]').forEach(i => i.onchange = () => { i.checked ? XS.pages.add(i.dataset.p) : XS.pages.delete(i.dataset.p); });
}
$('#btnExp').onclick = e => { e.stopPropagation(); const p = $('#expPop'); p.hidden = !p.hidden; if (!p.hidden){ XS.pages = null; XS.cols = null; renderXSel(); } };
$('#expPop').onclick = e => { e.stopPropagation(); const b = e.target.closest('.xfmt button'); if (b){ XS.fmt = b.dataset.x; renderXSel(); } };
$('#xGo').onclick = e => {
  e.stopPropagation();
  if (XS.fmt !== 'csv' && XS.pages && !XS.pages.size){ toast('Pick at least one page'); return; }
  $('#expPop').hidden = true; ({pdf:expPDF, xlsx:expXLSX, html:expHTML, csv:expCSV})[XS.fmt]();
};

/* --- enlarge a chart or table --- */
function addZoom(P){
  P.querySelectorAll('.card').forEach(c => { if (c.querySelector(':scope > .zbtn') || !c.querySelector('svg, table')) return; const b = document.createElement('button'); b.type = 'button'; b.className = 'zbtn'; b.dataset.zoom = '1'; b.setAttribute('aria-label', 'Enlarge'); b.title = 'Enlarge'; b.textContent = '⤢'; c.prepend(b); });
}
let zoomFrom = null;
function closeZoom(){ const z = $('#zoomv'); if (z.hidden) return; z.hidden = true; $('#zbody').innerHTML = ''; if (zoomFrom) zoomFrom.focus(); zoomFrom = null; }
$('#main').addEventListener('click', e => {
  const b = e.target.closest('.zbtn'); if (!b) return; e.stopPropagation();
  const c = b.closest('.card').cloneNode(true); c.querySelectorAll('.zbtn, .tnav, .ptools, .ltools').forEach(x => x.remove()); c.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); c.removeAttribute('id'); c.style.zoom = '';
  $('#zbody').innerHTML = ''; $('#zbody').appendChild(c); zoomFrom = b; $('#zoomv').hidden = false; $('#zx').focus();
});
$('#zx').onclick = closeZoom;
$('#zoomv').onclick = e => { if (e.target.id === 'zoomv') closeZoom(); };
addEventListener('keydown', e => { if (e.key === 'Escape') closeZoom(); }, {signal:SIG});
addEventListener('click', e => {
  if (!e.target.closest('.xm')) $('#expPop').hidden = true;
  if (S.msOpen && !e.target.closest('.ms')){ S.msOpen = false; const p = $('#mpop'); if (p){ p.hidden = true; $('#msb').setAttribute('aria-expanded', 'false'); } }
}, {signal:SIG});

/* ---------- resizable panels ---------- */
(function(){
  const app = $('.app'); let w = {l:236, r:364}; try { Object.assign(w, JSON.parse(localStorage.getItem('gtm-w') || '{}')); } catch(e){}
  const apply = () => { app.style.setProperty('--wl', w.l + 'px'); app.style.setProperty('--wr', w.r + 'px'); fit(); };
  const room = key => app.clientWidth - 36 - 440 - (key==='l' ? w.r : w.l);
  const save = () => { try { localStorage.setItem('gtm-w', JSON.stringify(w)); } catch(e){} };
  const wire = (el, key, dir, min, max) => {
    el.onpointerdown = e => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('on'); const x0 = e.clientX, w0 = w[key];
      el.onpointermove = ev => { w[key] = Math.max(min, Math.min(max, room(key), w0 + dir*(ev.clientX - x0))); apply(); };
      el.onpointerup = () => { el.onpointermove = null; el.classList.remove('on'); save(); }; };
    el.ondblclick = () => { w[key] = key==='l' ? 236 : 364; apply(); save(); };
    el.onkeydown = e => { if (e.key==='ArrowLeft' || e.key==='ArrowRight'){ e.preventDefault(); w[key] = Math.max(min, Math.min(max, w[key] + dir*(e.key==='ArrowRight' ? 16 : -16))); apply(); save(); } };
  };
  wire($('#rzl'), 'l', 1, 170, 420); wire($('#rzr'), 'r', -1, 280, 640); apply();
})();

{ const d = new Date(Date.now() + 7*864e5); const el = $('#iDate'); if (el) el.value = d.toISOString().slice(0,10); }
readQuestion(DEFAULT_Q); if (!HAS_IMPR) S.metrics = ['engagements']; go();
if (!restoreChat()){ greet(); ask(DEFAULT_Q, {noHistory: true}); }
if (innerWidth > 1180) closeDrawers();
  return () => { ac.abort(); const g = document.getElementById('gtip'); if (g) g.remove(); root.innerHTML = ''; };
}
