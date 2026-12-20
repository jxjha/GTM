/* eslint-disable */
// @ts-nocheck
/**
 * The approved prototype's interface, ported 1:1 (layout, charts, paging, saved reports, export, resizable panels),
 * and driven by the user's imported dataset instead of baked-in mock rows. Everything runs on this device.
 */
import { SHELL } from './shell';
import CSS_TEXT from '../styles/app.css?raw';

export interface ProtoData {
  content: { id: string; g: string; p: string; ch: string; f: string; t: string; d: string }[];
  m: (string | number)[][];
  comp: { c: string; p: string; t: string; f: string; d: string; i: number; e: number }[];
  leads: { id: string; d: string; src: string; p: string; ch: string; co: string; s: string; v: number }[];
  themeByGroup: Record<string, string>;
}
export interface ProtoOpts {
  data: ProtoData;
  sample: boolean;
  platLabels: Record<string, string>;
  order: string[];
  onData: () => void;
  onSettings: () => void;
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
const MAXD = DATA.m.reduce((a, r) => r[1] > a ? r[1] : a, '0000-00-00');
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const C = {}; DATA.content.forEach(c => C[c.id] = c);
const M = DATA.m.map(r => ({id:r[0], d:r[1], impr:r[2], reach:r[3], eng:r[4], likes:r[5], com:r[6], sh:r[7], saves:r[8], clicks:r[9], views:r[10], spend:r[11], conv:r[12]}));
const hueOf = g => { const n = /\d{3}$/.test(String(g)) ? parseInt(String(g).slice(-3)) : [...String(g)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 0); return (n * 47) % 360; };
const dayMinus = n => { const d = new Date(MAXD + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n + 1); return d.toISOString().slice(0,10); };
const pct = v => (v*100).toFixed(2) + '%';
const eur = v => '€' + Math.round(v).toLocaleString('en');
const fmt = (m, v) => (m==='er'||m==='ctr') ? (Number.isFinite(v) ? pct(v) : 'n/a') : m==='spend' ? eur(v) : Math.round(v).toLocaleString('en');
const col = p => `var(--c-${p})`;

/* ---------- state ---------- */
const MEDIA = {text:'Text', image:'Image', video:'Video'};
const ALLM = Object.keys(MEDIA);
const mediaOf = c => ({REEL:'video', VIDEO:'video', short:'video', video:'video', IMAGE:'image', CAROUSEL:'image', DOCUMENT:'image'}[c.f] || 'text');
const MKEYS = Object.keys(METRICS);
const MCOL = ['var(--m1)','var(--m2)','var(--m3)','var(--m4)'];
const mcol = j => MCOL[j % 4];
const PHEX = {instagram:'#A21CAF', linkedin:'#2867B2', youtube:'#E0352B', meta_ads:'#1877F2', x:'#52525B', tiktok:'#0D9488', facebook:'#B45309'};
const MHEX = ['#5B5BD6','#0E9F8E','#E0900B','#6BA32A'];
const trunc = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
const S = {tab:'ask', metrics:['er'], days:14, plats:new Set(PLATS), media:new Set(ALLM), channel:'all', view:'per', sort:'desc', sel:new Set(), page:0, msOpen:false,
  get metric(){ return this.metrics[0]; }, set metric(v){ this.metrics = [v]; }};
let ALLROWS = false;

/* ---------- question reader (rules in the prototype; Claude Haiku in the real app) ---------- */
const MRX = [['ctr', /click.?through|\bctr\b/], ['er', /engagement.?rate|\bengagement\b(?!s)|\ber\b/], ['impressions', /impression/], ['reach', /\breach\b/], ['engagements', /engagements\b(?!\s*rate)/], ['clicks', /\bclicks?\b(?!.?through)/], ['spend', /\bspend|\bcost/], ['conversions', /conversion/], ['saves', /\bsaves?\b/], ['likes', /\blikes?\b|\breactions?\b/], ['comments', /\bcomments?\b/], ['shares', /\bshares?\b|\breposts?\b|\bretweets?\b/], ['views', /\bviews?\b|\bvideo views\b/]];
const metricsIn = q => MRX.map(([k, r]) => [k, q.search(r)]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1]).map(x => x[0]);
function psIn(q){ const o = []; if (/instagram|\big\b/.test(q)) o.push('instagram'); if (/linkedin/.test(q)) o.push('linkedin'); if (/youtube|\byt\b/.test(q)) o.push('youtube'); if (/meta ads|paid ads|\bads\b/.test(q)) o.push('meta_ads'); if (/facebook|\bfb\b/.test(q)) o.push('facebook'); if (/tiktok/.test(q)) o.push('tiktok'); if (/twitter|\bx\b/.test(q)) o.push('x'); return o.filter(p => PLATS.includes(p)); }
function mediaIn(q){ const o = []; if (/\bvideos?\b|\breels?\b|\bshorts?\b/.test(q)) o.push('video'); if (/\bimages?\b|\bphotos?\b|\bcarousels?\b|\bpictures?\b/.test(q)) o.push('image'); if (/\btext\b|\barticles?\b|\bblogs?\b/.test(q)) o.push('text'); return o; }
function readQuestion(q){
  q = q.toLowerCase().trim();
  const fresh = /^(show me|show|compare|which|what|how|give me|new|reset|list|combined)\b/.test(q);
  const add = /^(add|also|plus|include|and)\b/.test(q), drop = /^(remove|drop|without|exclude)\b/.test(q);
  if (fresh){ S.days = 14; S.channel = 'all'; S.view = 'per'; S.sort = 'desc'; S.plats = new Set(PLATS); S.media = new Set(ALLM); S.metrics = ['er']; }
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
function agg(rows, keyFn){
  const m = new Map();
  rows.forEach(r => {
    const k = keyFn(r); let a = m.get(k);
    if (!a) m.set(k, a = {k, impr:0, reach:0, eng:0, clicks:0, spend:0, conv:0, saves:0, likes:0, com:0, sh:0, views:0, ids:new Set(), plats:new Set(), chs:new Set()});
    a.impr += r.impr; a.reach += r.reach; a.eng += r.eng; a.clicks += r.clicks; a.spend += r.spend; a.conv += r.conv; a.saves += r.saves; a.likes += r.likes; a.com += r.com; a.sh += r.sh; a.views += r.views;
    const c = C[r.id]; a.ids.add(r.id); a.plats.add(c.p); a.chs.add(c.ch); a.g = c.g; a.t = c.t; a.f = c.f;
  });
  return [...m.values()];
}
function val(a, m = S.metric){
  return m==='er' ? (a.impr ? a.eng/a.impr : 0) : m==='ctr' ? (a.impr ? a.clicks/a.impr : 0) : m==='impressions' ? a.impr : m==='reach' ? a.reach : m==='engagements' ? a.eng : m==='clicks' ? a.clicks : m==='spend' ? a.spend : m==='conversions' ? a.conv : m==='likes' ? a.likes : m==='comments' ? a.com : m==='shares' ? a.sh : m==='views' ? a.views : a.saves;
}
function scoped(){
  const from = dayMinus(S.days);
  return M.filter(r => { const c = C[r.id]; return r.d >= from && S.plats.has(c.p) && (S.channel==='all' || c.ch===S.channel) && S.media.has(mediaOf(c)); });
}
function prevScoped(){
  const to = dayMinus(S.days), from = dayMinus(S.days * 2);
  return M.filter(r => { const c = C[r.id]; return r.d >= from && r.d < to && S.plats.has(c.p) && (S.channel==='all' || c.ch===S.channel) && S.media.has(mediaOf(c)); });
}
const spark = (vals, color, w = 64, h = 18) => {
  if (vals.length < 2 || Math.max(...vals) === Math.min(...vals) && !vals[0]) return '';
  const mx = Math.max(...vals, 1e-9), mn = Math.min(...vals, 0), X = i => 1 + i/(vals.length - 1)*(w - 2), Y = v => h - 2 - (v - mn)/(mx - mn || 1)*(h - 4);
  return `<svg class="spk" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${vals.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ')}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
};
function dailyOf(rows, m){
  const by = new Map(); rows.forEach(r => { let a = by.get(r.d); if (!a) by.set(r.d, a = []); a.push(r); });
  const ds = [...by.keys()].sort();
  return ds.map(d => val(agg(by.get(d), () => 1)[0], m));
}
function run(){
  let view = S.view, note = '';
  const bad = S.metrics.filter(m => m==='reach' || m==='impressions');
  if (view==='combined' && bad.length){ view = 'per'; note = `${bad.map(m => METRICS[m]).join(' and ')} can't be added up across platforms (the same person is counted more than once), so this is shown per platform.`; }
  const base = scoped(), key = view==='combined' ? (r => C[r.id].g) : (r => r.id), dir = S.sort==='asc' ? 1 : -1;
  const list = agg(base, key).sort((a, b) => dir * (val(a) - val(b)));
  const rows = S.sel.size ? base.filter(r => S.sel.has(key(r))) : base;
  const listSel = S.sel.size ? list.filter(a => S.sel.has(a.k)) : list;
  return {view, note, base, rows, list, listSel, key};
}
const statsOf = v => v.length ? {best:Math.max(...v), avg:v.reduce((a, b) => a + b, 0)/v.length, least:Math.min(...v)} : null;
const REFS = [['best','var(--good)','Best'], ['avg','var(--muted)','Average'], ['least','var(--warn)','Least']];
const refLegend = (st, m) => st ? `<div class="rl">${REFS.map(([k, c, l]) => `<span><i style="--c:${c}"></i>${l} ${fmt(m, st[k])}</span>`).join('')}<span class="rm">on ${METRICS[m]}</span></div>` : '';
const mLegend = () => S.metrics.length > 1 ? `<div class="legend">${S.metrics.map((m, j) => `<span style="--c:${mcol(j)}"><i></i>${METRICS[m]}</span>`).join('')}</div>` : '';
const platBadges = a => [...a.plats].map(p => `<b>${PLAT[p]}</b>`).join('');
const dotOf = a => S.view==='combined' && a.plats.size > 1 ? 'var(--accent)' : col([...a.plats][0]);
const tipOf = (title, ms, get) => esc(title) + ms.map(m => '\n' + METRICS[m] + ': ' + fmt(m, get(m))).join('');
const refLines = (st, mx0, yOf, x1, x2) => st ? REFS.map(([k, c]) => { const y = yOf(st[k]/mx0); return `<line x1="${x1}" x2="${x2}" y1="${y}" y2="${y}" stroke="${c}" stroke-width="1.4" stroke-dasharray="3 3" pointer-events="none"/>`; }).join('') : '';

/* ---------- charts (SVG) ---------- */
function barsSVG(list){
  const ms = S.metrics, n = ms.length, W = 430, LW = 122, RW = 44, bh = n > 1 ? 8 : 11, rowH = n*bh + 9, H = Math.max(rowH*list.length, 20) + 2, bw = W - LW - RW;
  const mx = ms.map(m => Math.max(...list.map(a => val(a, m)), 1e-9)), st = statsOf(list.map(a => val(a, ms[0])));
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(ms.map(m => METRICS[m]).join(', '))} by post">`;
  list.forEach((a, i) => {
    const y0 = i*rowH + 2, mid = y0 + n*bh/2, dot = dotOf(a);
    s += `<circle cx="5" cy="${mid}" r="3.5" fill="${dot}"/><text x="14" y="${mid + 3.5}" font-size="10" fill="var(--ink)">${esc(trunc(a.t, 21))}</text>`;
    ms.forEach((m, j) => { const v = val(a, m), y = y0 + j*bh, w = Math.max(2, v/mx[j]*bw), c = n > 1 ? mcol(j) : dot, r = (bh - 2)/2;
      s += `<rect x="${LW}" y="${y}" width="${bw}" height="${bh - 2}" rx="${r}" fill="var(--line)"/><rect x="${LW}" y="${y}" width="${w}" height="${bh - 2}" rx="${r}" fill="${c}"/><text x="${LW + bw + 6}" y="${y + bh - 2.5}" font-size="${n > 1 ? 8.5 : 10}" fill="var(--muted)">${fmt(m, v)}</text>`; });
    s += `<rect data-tip="${tipOf(a.t + ' · ' + [...a.plats].map(x => PLAT[x]).join(', '), ms, m => val(a, m))}" x="0" y="${y0 - 2}" width="${W}" height="${rowH}" fill="transparent"/>`;
  });
  if (st) REFS.forEach(([k, c]) => { const x = LW + st[k]/mx[0]*bw; s += `<line x1="${x}" x2="${x}" y1="0" y2="${H}" stroke="${c}" stroke-width="1.4" stroke-dasharray="3 3" pointer-events="none"/>`; });
  return s + '</svg>';
}
function lineSVG(R){
  const ms = S.metrics, multi = ms.length > 1, merge = multi || R.view==='combined';
  const dates = []; for (let i = S.days - 1; i >= 0; i--){ const d = new Date(MAXD + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - i); dates.push(d.toISOString().slice(0, 10)); }
  const names = merge ? ['all'] : PLATS.filter(p => S.plats.has(p)), acc = () => ({impr:0, reach:0, eng:0, clicks:0, spend:0, conv:0, saves:0, likes:0, com:0, sh:0, views:0}), sd = {};
  names.forEach(n => sd[n] = dates.map(acc));
  R.rows.forEach(r => { const s = sd[merge ? 'all' : C[r.id].p]; if (!s) return; const i = dates.indexOf(r.d); if (i < 0) return; const o = s[i]; o.impr += r.impr; o.reach += r.reach; o.eng += r.eng; o.clicks += r.clicks; o.spend += r.spend; o.conv += r.conv; o.saves += r.saves; o.likes += r.likes; o.com += r.com; o.sh += r.sh; o.views += r.views; });
  const series = multi ? ms.map((m, j) => ({label:METRICS[m], color:mcol(j), m, v:sd.all.map(o => val(o, m))}))
    : names.map(n => ({label:n==='all' ? 'All platforms' : PLAT[n], color:n==='all' ? 'var(--accent)' : col(n), m:ms[0], v:sd[n].map(o => val(o, ms[0]))}));
  const g = Math.max(...series.flatMap(s => s.v), 1e-9), mxs = multi ? series.map(s => Math.max(...s.v, 1e-9)) : series.map(() => g);
  const st = statsOf(multi ? series[0].v : series.flatMap(s => s.v));
  const W = 430, H = 175, L = 38, T = 8, B = 20, iw = W - L - 6, ih = H - T - B;
  const X = i => L + (dates.length > 1 ? i/(dates.length - 1)*iw : 0), Yf = f => T + ih - Math.min(f/1.08, 1)*ih;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Trend per day">`;
  for (let k = 0; k <= 4; k++){ const f = k/4*1.0, y = Yf(f); s += `<line x1="${L}" x2="${W - 6}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${L - 6}" y="${y + 3.5}" text-anchor="end" font-size="9" fill="var(--muted)">${multi ? Math.round(f*100) + '%' : fmt(ms[0], g*f)}</text>`; }
  [0, Math.floor((dates.length - 1)/2), dates.length - 1].forEach(i => s += `<text x="${X(i)}" y="${H - 5}" text-anchor="${i===0 ? 'start' : i===dates.length - 1 ? 'end' : 'middle'}" font-size="9" fill="var(--muted)">${dates[i].slice(5).replace('-', '/')}</text>`);
  s += refLines(st, multi ? mxs[0] : g, Yf, L, W - 6);
  series.forEach((se, k) => {
    s += `<polyline points="${se.v.map((v, i) => X(i) + ',' + Yf(v/mxs[k])).join(' ')}" fill="none" stroke="${se.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
    se.v.forEach((v, i) => s += `<circle cx="${X(i)}" cy="${Yf(v/mxs[k])}" r="${i===dates.length - 1 ? 3.5 : 2}" fill="${se.color}"/><circle cx="${X(i)}" cy="${Yf(v/mxs[k])}" r="6" fill="transparent" data-tip="${esc(dates[i].slice(5).replace('-', '/') + '\n' + se.label + ': ' + fmt(se.m, v))}"/>`);
  });
  return {svg:s + '</svg>', st, series, multi};
}
function colsSVG(items){
  if (!items.length) return '<p class="sub">No data for these filters.</p>';
  const ms = S.metrics, n = ms.length, W = 430, H = 185, L = 6, T = 14, B = 30, iw = W - L - 4, ih = H - T - B;
  const mx = ms.map((m, j) => Math.max(...items.map(it => it.vals[j]), 1e-9)), st = statsOf(items.map(it => it.vals[0]));
  const gw = iw/items.length, bw = Math.min(28, gw*0.76/n), Yf = f => T + ih - f*ih*0.92;
  let s = `<svg viewBox="0 0 ${W} ${H}"><line x1="${L}" x2="${W - 4}" y1="${T + ih}" y2="${T + ih}" stroke="var(--line)"/>`;
  items.forEach((it, i) => {
    const cx = L + gw*i + gw/2;
    it.vals.forEach((v, j) => { const h = v/mx[j]*ih*0.92, x = cx - bw*n/2 + bw*j; s += `<rect x="${x}" y="${T + ih - h}" width="${bw - 1}" height="${h}" rx="3" fill="${n > 1 ? mcol(j) : it.color}"/>`; if (n===1 && items.length <= 8) s += `<text x="${x + bw/2}" y="${T + ih - h - 3}" font-size="8.5" text-anchor="middle" fill="var(--muted)">${fmt(ms[0], v)}</text>`; });
    s += `<text x="${cx}" y="${H - 12}" font-size="9" text-anchor="middle" fill="var(--muted)">${esc(trunc(it.label, 10))}</text><rect data-tip="${tipOf(it.label, ms, m => it.vals[ms.indexOf(m)])}" x="${L + gw*i}" y="${T}" width="${gw}" height="${ih + B}" fill="transparent"/>`;
  });
  return s + refLines(st, mx[0], Yf, L, W - 4) + '</svg>';
}
function scatterSVG(list){
  if (!list.length) return '<p class="sub">No data for these filters.</p>';
  const m = S.metrics[0], xm = m==='impressions' ? 'reach' : 'impressions', W = 430, H = 190, L = 40, T = 10, B = 24, iw = W - L - 10, ih = H - T - B;
  const xs = list.map(a => val(a, xm)), ys = list.map(a => val(a, m)), xmax = Math.max(...xs, 1)*1.08, ymax = Math.max(...ys, 1e-9)*1.12, emax = Math.max(...list.map(a => a.eng), 1);
  const X = v => L + v/xmax*iw, Y = v => T + ih - v/ymax*ih, st = statsOf(ys);
  let s = `<svg viewBox="0 0 ${W} ${H}">`;
  for (let k = 0; k <= 3; k++){ const v = ymax*k/3, y = Y(v); s += `<line x1="${L}" x2="${W - 10}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${L - 6}" y="${y + 3.5}" text-anchor="end" font-size="9" fill="var(--muted)">${fmt(m, v)}</text>`; }
  [0, 0.5, 1].forEach(f => s += `<text x="${L + f*iw}" y="${H - 6}" text-anchor="${f===0 ? 'start' : f===1 ? 'end' : 'middle'}" font-size="9" fill="var(--muted)">${Math.round(xmax*f/1.08).toLocaleString('en')}</text>`);
  s += `<text x="${W - 10}" y="${H - 16}" text-anchor="end" font-size="8.5" fill="var(--muted)">${METRICS[xm]}</text>`;
  s += refLines(st, ymax, v => Y(v*ymax), L, W - 10);
  list.forEach(a => { const p = [...a.plats][0], r = 3.5 + 6*Math.sqrt(a.eng/emax); s += `<circle cx="${X(val(a, xm))}" cy="${Y(val(a, m))}" r="${r}" fill="${dotOf(a)}" fill-opacity=".72" stroke="var(--surface)" stroke-width="1" data-tip="${tipOf(a.t + ' · ' + [...a.plats].map(x => PLAT[x]).join(', '), [m, xm], k => val(a, k))}"/>`; });
  return s + '</svg>';
}

/* ---------- paged tables ---------- */
const TP = {};
function pagedTable(id, navId, head, rows, per){
  per = ALLROWS ? 1e9 : per;
  const n = rows.length, pages = Math.max(1, Math.ceil(n / per)); let p = Math.min(TP[id] || 0, pages - 1); TP[id] = p;
  $('#' + id).innerHTML = `<thead><tr>${head}</tr></thead><tbody>${rows.slice(p*per, p*per + per).join('') || '<tr><td colspan="9">Nothing matches these filters.</td></tr>'}</tbody>`;
  $('#' + navId).innerHTML = n > per ? `<span class="num">${p*per + 1}-${Math.min(n, p*per + per)} of ${n}</span><button type="button" aria-label="Previous rows" ${p===0 ? 'disabled' : ''}>‹</button><button type="button" aria-label="Next rows" ${p >= pages - 1 ? 'disabled' : ''}>›</button>` : `<span class="num">${n} row${n===1 ? '' : 's'}</span>`;
  const b = $('#' + navId).querySelectorAll('button'); if (b[0]){ b[0].onclick = () => { TP[id]--; pagedTable(id, navId, head, rows, per); fit(); }; b[1].onclick = () => { TP[id]++; pagedTable(id, navId, head, rows, per); fit(); }; }
}
const mTh = () => S.metrics.map((m, j) => `<th><i class="td" style="background:${S.metrics.length > 1 ? mcol(j) : 'var(--accent)'}"></i>${METRICS[m]}</th>`).join('');
const extraM = () => ['impressions', 'engagements'].filter(m => !S.metrics.includes(m));

/* ---------- render: Ask ---------- */
function renderAsk(){
  const R = run(), m0 = S.metrics[0];
  $('#note').hidden = !R.note; $('#note').textContent = R.note;
  $('#localBadge').innerHTML = `<i></i><span>Computed on this device from ${R.base.length} rows. No rows leave this device.</span>`;
  /* headline tiles: value, change against the previous equal window, and a daily sparkline (the pattern Sprout, Metricool and Buffer use) */
  { const prev = prevScoped(), cur = agg(R.base, () => 1)[0], pa = agg(prev, () => 1)[0];
    $('#tiles').innerHTML = S.metrics.map((m, j) => {
      const v = cur ? val(cur, m) : 0, rate = m==='er' || m==='ctr', has = pa && pa.ids.size > 0, pv = has ? val(pa, m) : 0;
      let d = '<span class="dl">no earlier data</span>';
      if (has && (rate ? true : pv > 0)){ const diff = rate ? (v - pv)*100 : (v - pv)/pv*100, up = diff >= 0, big = !rate && Math.abs(diff) > 500; d = `<span class="dl ${up ? 'up' : 'dn'}">${up ? '▲' : '▼'} ${big ? '500%+' : Math.abs(diff).toFixed(rate ? 2 : 1) + (rate ? ' pts' : '%')} <small>vs previous ${S.days} days</small></span>`; }
      const color = S.metrics.length > 1 ? mcol(j) : 'var(--accent)';
      return `<div class="tile sq" style="--c:${color}"><small><i></i>${METRICS[m]}</small><strong class="num">${fmt(m, v)}</strong>${d}${spark(dailyOf(R.base, m), color, 88, 22)}</div>`;
    }).join(''); }
  /* thumbnails (all posts, scroll sideways) */
  $('#strip').innerHTML = R.list.slice(0, 30).map(a => {
    const c = C[[...a.ids][0]], extra = S.metrics.slice(1).map((m, j) => `<span style="--c:${mcol(j + 1)}"><i></i>${fmt(m, val(a, m))}</span>`).join('');
    return `<button class="pc sq" data-k="${esc(a.k)}" aria-pressed="${S.sel.has(a.k)}"><div class="thumb" style="--h:${hueOf(a.g)}"><div class="pl">${platBadges(a)}<b>${MEDIA[mediaOf(c)]}</b></div><em>${esc(a.t)}</em></div><div class="meta"><small>${METRICS[m0]}</small><strong class="num" ${S.metrics.length > 1 ? 'style="color:var(--m1)"' : ''}>${fmt(m0, val(a))}</strong>${extra ? `<div class="xm2">${extra}</div>` : ''}</div></button>`;
  }).join('') || '<p class="sub">No posts match these filters.</p>';
  document.querySelectorAll('.pc').forEach(b => b.onclick = () => { const k = b.dataset.k; S.sel.has(k) ? S.sel.delete(k) : S.sel.add(k); renderAsk(); });
  /* filter bar */
  const caret = '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>';
  $('#fbar').innerHTML = `
    <div class="ms"><button type="button" class="fsel sq" id="msb" aria-expanded="${S.msOpen}"><label>Metrics</label><span class="mdots">${S.metrics.map((m, j) => `<i style="background:${mcol(j)}"></i>`).join('')}</span><b>${METRICS[m0]}${S.metrics.length > 1 ? ' +' + (S.metrics.length - 1) : ''}</b>${caret}</button>
      <div class="pop sq" id="mpop" ${S.msOpen ? '' : 'hidden'}>${MKEYS.map(k => { const j = S.metrics.indexOf(k), on = j >= 0, dis = !on && S.metrics.length >= 4; return `<label class="mchk${dis ? ' dis' : ''}"><input type="checkbox" data-m="${k}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}><i style="background:${on ? mcol(j) : 'var(--line)'}"></i>${METRICS[k]}</label>`; }).join('')}<small>Pick up to 4. Each gets its own colour.</small></div></div>
    <div class="fsel sq"><label for="fd">Range</label><select id="fd">${RANGES.map(n => `<option value="${n}" ${n===S.days ? 'selected' : ''}>Last ${n} days</option>`).join('')}</select></div>
    <div class="fsel sq"><label for="fc">Type</label><select id="fc">${[['all', 'Organic + paid'], ['organic', 'Organic'], ['paid', 'Paid']].map(([k, v]) => `<option value="${k}" ${k===S.channel ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div class="pfx" role="group" aria-label="Media type">${ALLM.map(k => `<button class="pf mf sq" data-k="${k}" aria-pressed="${S.media.has(k)}">${MEDIA[k]}</button>`).join('')}</div>
    <div class="pfx" role="group" aria-label="Platforms">${PLATS.map(p => `<button class="pf sq" style="--c:${col(p)}" data-p="${p}" aria-pressed="${S.plats.has(p)}"><i></i>${PLAT[p]}</button>`).join('')}</div>
    <div class="seg sq" role="group" aria-label="Order"><button class="sq" data-s="desc" aria-pressed="${S.sort==='desc'}">Most to least</button><button class="sq" data-s="asc" aria-pressed="${S.sort==='asc'}">Least to most</button></div>
    <div class="seg sq" role="group" aria-label="View"><button class="sq" data-v="per" aria-pressed="${S.view==='per'}">Per platform</button><button class="sq" data-v="combined" aria-pressed="${S.view==='combined'}">Combined</button></div>`;
  $('#msb').onclick = e => { e.stopPropagation(); S.msOpen = !S.msOpen; renderAsk(); };
  document.querySelectorAll('#mpop input').forEach(i => i.onchange = () => { const k = i.dataset.m; S.metrics = i.checked ? [...S.metrics, k].slice(0, 4) : S.metrics.filter(x => x !== k); if (!S.metrics.length) S.metrics = [k]; renderAsk(); });
  $('#fd').onchange = e => { S.days = +e.target.value; renderAsk(); };
  $('#fc').onchange = e => { S.channel = e.target.value; renderAsk(); };
  document.querySelectorAll('.mf').forEach(b => b.onclick = () => { const k = b.dataset.k; S.media.has(k) ? (S.media.size > 1 && S.media.delete(k)) : S.media.add(k); S.sel.clear(); renderAsk(); });
  document.querySelectorAll('.pf[data-p]').forEach(b => b.onclick = () => {
    const p = b.dataset.p, had = S.plats.has(p);
    if (had){ if (S.plats.size > 1) S.plats.delete(p); } else S.plats.add(p);
    if (!had && S.plats.size >= 2) S.view = 'combined'; else if (had && S.plats.size === 1) S.view = 'per';
    S.sel.clear(); renderAsk();
  });
  document.querySelectorAll('.seg button[data-s]').forEach(b => b.onclick = () => { S.sort = b.dataset.s; renderAsk(); });
  document.querySelectorAll('.seg button[data-v]').forEach(b => b.onclick = () => { S.view = b.dataset.v; S.sel.clear(); renderAsk(); });

  /* overview charts */
  const bl = R.listSel.slice(0, 6), stB = statsOf(R.list.map(a => val(a, m0)));
  $('#barTitle').textContent = S.metrics.map(m => METRICS[m]).join(' + ') + ' by post';
  $('#barSub').textContent = (R.view==='combined' ? 'Same post on several platforms merged' : 'Each platform shown separately') + ' · top 6, all on page 3';
  $('#mleg').innerHTML = mLegend() + refLegend(stB, m0);
  $('#bars').innerHTML = bl.length ? barsSVG(bl) : '<p class="sub">No posts match these filters.</p>';
  const L = lineSVG(R);
  $('#lineTitle').textContent = L.multi ? 'Each metric per day' : METRICS[m0] + ' per day';
  $('#lineSub').textContent = L.multi ? "Each line on its own scale (100% = its best day)" : R.view==='combined' ? 'All selected platforms together' : 'One line per platform';
  $('#refLine').innerHTML = refLegend(L.st, m0);
  $('#legend').innerHTML = L.series.map(se => `<span style="--c:${se.color}"><i></i>${se.label}</span>`).join('');
  $('#chart').innerHTML = L.svg;

  /* charts page */
  const rowsAll = R.rows, pl = agg(rowsAll, r => C[r.id].p), md = agg(rowsAll, r => mediaOf(C[r.id])), th = agg(rowsAll, r => C[r.id].g).sort((a, b) => val(b) - val(a)).slice(0, 8);
  const mk = a => S.metrics.map(m => val(a, m)), card = (id, title, sub, st, body) => { $('#' + id).innerHTML = `<h3>${title}</h3><p class="sub">${sub}</p>${mLegend()}${refLegend(st, m0)}${body}`; };
  card('c1', 'By platform', 'All selected posts, grouped by platform', statsOf(pl.map(a => val(a))), colsSVG(PLATS.filter(p => S.plats.has(p)).map(p => pl.find(a => a.k === p)).filter(Boolean).map(a => ({label:PLAT[a.k], color:col(a.k), vals:mk(a)}))));
  card('c2', 'By media type', 'Text, image and video compared', statsOf(md.map(a => val(a))), colsSVG(ALLM.filter(k => S.media.has(k)).map(k => md.find(a => a.k === k)).filter(Boolean).map(a => ({label:MEDIA[a.k], color:'var(--accent)', vals:mk(a)}))));
  card('c3', 'By theme', 'Top 8 content themes', statsOf(th.map(a => val(a))), colsSVG(th.map(a => ({label:THEME[a.k] || a.k, color:'var(--accent)', vals:mk(a)}))));
  card('c4', 'Reach of each post', `${METRICS[m0]} against ${m0==='impressions' ? 'reach' : 'impressions'}; bubble size is engagements`, statsOf(R.listSel.map(a => val(a))), scatterSVG(R.listSel));

  /* tables */
  const fm = (a, m) => fmt(m, val(a, m));
  $('#postSub').textContent = `${R.list.length} ${R.view==='combined' ? 'posts (merged across platforms)' : 'post and platform pairs'}, ranked by ${METRICS[m0].toLowerCase()}${S.sort==='asc' ? ', least to most' : ''}`;
  const trendBy = new Map(); R.base.forEach(r => { const k = R.key(r); let a = trendBy.get(k); if (!a) trendBy.set(k, a = new Map()); const x = a.get(r.d) || []; x.push(r); a.set(r.d, x); });
  const trendOf = a => { const mp = trendBy.get(a.k); return mp ? spark([...mp.keys()].sort().map(d => val(agg(mp.get(d), () => 1)[0], m0)), 'var(--accent)') : ''; };
  pagedTable('postTbl', 'postNav', `<th>#</th><th>Post</th><th>Platform</th><th>Media</th>${mTh()}${extraM().map(m => `<th>${METRICS[m]}</th>`).join('')}<th>Trend</th>`,
    R.list.map((a, i) => `<tr><td class="num">${i + 1}</td><td>${esc(a.t)}</td><td>${[...a.plats].map(p => PLAT[p]).join(', ')}</td><td>${MEDIA[mediaOf(C[[...a.ids][0]])]}</td>${S.metrics.map(m => `<td class="num"><b>${fm(a, m)}</b></td>`).join('')}${extraM().map(m => `<td class="num">${fm(a, m)}</td>`).join('')}<td>${trendOf(a)}</td></tr>`), 13);
  const per = PLATS.filter(p => S.plats.has(p)).map(p => { const a = agg(R.base.filter(r => C[r.id].p === p), () => 1)[0]; return a ? `<tr><td><span style="color:${col(p)}">●</span> ${PLAT[p]}</td>${S.metrics.map(m => `<td class="num"><b>${fm(a, m)}</b></td>`).join('')}<td class="num">${a.ids.size}</td></tr>` : ''; }).join('');
  $('#platTbl').innerHTML = `<thead><tr><th>Platform</th>${mTh()}<th>Posts</th></tr></thead><tbody>${per || '<tr><td colspan="9">Nothing matches these filters.</td></tr>'}</tbody>`;

  /* takeaway */
  const asc = S.sort==='asc', ranked = asc ? R.list.slice().reverse() : R.list, t = ranked[0], lo = ranked[ranked.length - 1]; let msg = '';
  if (t){
    msg = `<b>${esc(t.t)}</b> leads on ${METRICS[m0].toLowerCase()} at <b>${fmt(m0, val(t))}</b>${R.view==='per' ? ' on ' + PLAT[[...t.plats][0]] : ''}. The average is <b>${fmt(m0, stB.avg)}</b> and the least is <b>${fmt(m0, stB.least)}</b> (${esc(lo.t)}).`;
    if (S.channel==='all' && (m0==='er' || m0==='ctr')){
      const org = agg(R.base.filter(r => C[r.id].ch==='organic'), () => 1)[0], pd = agg(R.base.filter(r => C[r.id].ch==='paid'), () => 1)[0];
      if (org && pd) msg += ` Organic posts averaged <b>${fmt(m0, val(org))}</b> against <b>${fmt(m0, val(pd))}</b> for paid.`;
    }
    if (S.sel.size) msg += ' Showing only the posts you selected. Tap a card again to clear it.';
  } else msg = 'Nothing matches these filters. Try widening the range or turning a platform back on.';
  $('#take').innerHTML = msg;
  syncReport();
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
    const cs = getComputedStyle(sc), pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom), avail = sc.clientHeight - pad - $('.rhead').offsetHeight - 30, need = P.offsetHeight;
    let z = 1;
    for (let i = 0; i < 4; i++){ const h = P.getBoundingClientRect().height; if (h <= avail + 1 || z <= 0.6) break; z = Math.max(0.6, z * avail / h * 0.995); P.style.zoom = z.toFixed(3); }
  });
}
const RO = new ResizeObserver(fit); RO.observe($('.scroll')); SIG.addEventListener('abort', () => RO.disconnect());

/* ---------- Planner ---------- */
const orgRows = M.filter(r => C[r.id].ch==='organic' && C[r.id].p!=='webflow');
const posts = agg(orgRows, r => r.id).map(a => { const c = C[[...a.ids][0]]; return {id:c.id, p:c.p, f:c.f, theme:THEME[c.g]||'Other', er:a.impr ? a.eng/a.impr : 0, eng:a.eng, impr:a.impr}; });
function themeScores(){ const m = {}; posts.forEach(x => { const o = m[x.theme] || (m[x.theme] = {eng:0, impr:0, n:0}); o.eng += x.eng; o.impr += x.impr; o.n++; }); return Object.entries(m).map(([t,o]) => ({t, er:o.eng/o.impr, n:o.n})).sort((a,b) => b.er - a.er); }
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
  let t = me===null ? `You haven't posted ${theme.toLowerCase()} content on ${PLAT[plat]} yet, so this range is a wide guess.` : me >= best.er*.9 ? `${theme} is one of your strongest themes on ${PLAT[plat]}.` : `${best.theme} did better on ${PLAT[plat]} (${pct(best.er)}). Consider giving this idea that angle.`;
  return t + ` Your best format there is ${bf[0].toLowerCase()} (${pct(bf[1])} on average).`;
}
const plans = (() => { try { const r = JSON.parse(localStorage.getItem('gtm-plans-v1')); if (Array.isArray(r)) return r; } catch(e){} return OPTS.sample ? [
  {t:'Customer story: Helios GmbH', theme:'Customer story', plat:'linkedin', d:'2026-12-21', st:'Drafting'},
  {t:'Build week recap', theme:'Behind the scenes', plat:'instagram', d:'2026-12-23', st:'Idea'},
  {t:'Year in GTM metrics (article)', theme:'Thought leadership', plat:'linkedin', d:'2026-12-27', st:'Idea'}] : []; })();
const savePlans = () => { try { localStorage.setItem('gtm-plans-v1', JSON.stringify(plans)); } catch(e){} };
function bandText(b){ return `${pct(b.lo)} to ${pct(b.hi)}`; }
function renderPlanner(){
  const ts = themeScores(), mx = Math.max(...ts.map(x => x.er), 1e-9);
  const best = ts.find(x => x.n >= 2) || ts[0];
  $('#themes').innerHTML = ts.map((x,i) => `<div class="theme"><div class="t1">${esc(x.t)}${x===best?'<span class="star">Next best bet</span>':''}<small style="color:var(--muted)"> · ${x.n} post${x.n>1?'s':''}</small></div><div class="t2 num">${pct(x.er)}</div><div class="tk"><div class="tf" style="width:${x.er/mx*100}%"></div></div></div>`).join('');
  const sel = $('#iTheme'); if (!sel.options.length){ ts.forEach(x => sel.add(new Option(x.t, x.t))); sel.value = ts.find(x => x.t === 'How-to / education') ? 'How-to / education' : (ts[0] ? ts[0].t : ''); PLATS.slice(0,4).forEach(p => $('#iPlat').add(new Option(PLAT[p], p))); $('#iPlat').value = PLATS.includes('linkedin') ? 'linkedin' : (PLATS[0] || ''); }
  const show = () => { const b = predict(sel.value, $('#iPlat').value); $('#pred').innerHTML = `<small style="color:var(--muted)">Expected engagement rate</small><strong class="num">${bandText(b)}</strong><div style="margin:6px 0 10px;color:var(--muted);font-size:13px">Based on ${esc(b.basis)}. Confidence: ${b.conf}.</div>${esc(nudge(sel.value, $('#iPlat').value))}`; };
  sel.onchange = show; $('#iPlat').onchange = show; show();
  $('#plans').innerHTML = plans.slice().sort((a,b) => a.d.localeCompare(b.d)).map((p,i) => { const b = predict(p.theme, p.plat); return `<div class="plan"><div class="d num">${p.d.slice(5).replace('-','/')}</div><div class="ti">${esc(p.t)}<small>${esc(p.theme)} · ${PLAT[p.plat]}</small></div><div><select data-i="${i}" aria-label="Status">${['Idea','Drafting','Scheduled'].map(s => `<option ${s===p.st?'selected':''}>${s}</option>`).join('')}</select></div><div class="band num">${bandText(b)}</div><button class="x" data-r="${i}" aria-label="Remove">×</button></div>`; }).join('');
  document.querySelectorAll('#plans select').forEach(s => s.onchange = () => { sorted()[+s.dataset.i].st = s.value; savePlans(); });
  document.querySelectorAll('#plans .x').forEach(x => x.onclick = () => { plans.splice(plans.indexOf(sorted()[+x.dataset.r]), 1); savePlans(); renderPlanner(); });
}
const sorted = () => plans.slice().sort((a,b) => a.d.localeCompare(b.d));

/* ---------- Competitors ---------- */
function renderComp(){
  const mine = {}; posts.forEach(x => { const o = mine[x.theme] || (mine[x.theme] = {e:0,i:0}); o.e += x.eng; o.i += x.impr; });
  const th = {}; DATA.comp.forEach(x => { const o = th[x.t] || (th[x.t] = {e:0,i:0,n:0}); o.e += x.e; o.i += x.i; o.n++; });
  const themes = [...new Set([...Object.keys(mine), ...Object.keys(th)])];
  const rows = themes.map(t => ({t, me:mine[t] ? mine[t].e/mine[t].i : null, them:th[t] ? th[t].e/th[t].i : null}));
  const mx = Math.max(...rows.flatMap(r => [r.me||0, r.them||0]));
  $('#cmpBars').innerHTML = rows.map(r => `<div class="cmp"><span>${esc(r.t)}</span><div class="tk" style="height:14px"><div class="a" style="width:${(r.me||0)/mx*100}%"></div><div class="b" style="width:${(r.them||0)/mx*100}%"></div></div><span class="v num">${r.me===null?'-':pct(r.me)}</span><span class="v num" style="color:var(--muted)">${r.them===null?'-':pct(r.them)}</span></div>`).join('');
  const gaps = rows.filter(r => r.them!==null && (r.me===null || r.them > r.me)).sort((a,b) => (b.them-(b.me||0)) - (a.them-(a.me||0)));
  const wins = rows.filter(r => r.me!==null && r.them!==null && r.me > r.them).sort((a,b) => (b.me-b.them) - (a.me-a.them));
  const ins = [];
  gaps.slice(0,2).forEach(g => ins.push(g.me===null ? `Competitors get about ${pct(g.them)} on <b>${esc(g.t.toLowerCase())}</b> and you haven't posted any. Worth a test.` : `Competitors beat you on <b>${esc(g.t.toLowerCase())}</b>: ${pct(g.them)} against ${pct(g.me)}.`));
  if (wins[0]) ins.push(`You lead on <b>${esc(wins[0].t.toLowerCase())}</b> (${pct(wins[0].me)} against ${pct(wins[0].them)}). Keep it in the plan.`);
  $('#cmpIns').innerHTML = ins.map(t => `<div class="sq">${t}</div>`).join('');
  const myAvg = posts.reduce((s,x)=>s+x.eng,0)/posts.reduce((s,x)=>s+x.impr,0);
  pagedTable('cmpTbl', 'cmpNav', '<th>Competitor</th><th>Platform</th><th>Theme</th><th>Format</th><th>Est. rate</th><th>vs your average</th>', DATA.comp.slice().sort((a,b) => b.e/b.i - a.e/a.i).map(x => { const r = x.e/x.i, d = r - myAvg; return `<tr><td>${esc(x.c)}</td><td>${PLAT[x.p]}</td><td>${esc(x.t)}</td><td>${esc(x.f)}</td><td class="num">${pct(r)}</td><td><span class="pill ${d>=0?'up':'dn'} num">${d>=0?'+':''}${(d*100).toFixed(1)} pts</span></td></tr>`; }), 13);
}

/* ---------- Leads ---------- */
const STAGES = ['New','Contacted','Qualified','Won','Lost'];
const LSTG = (() => { try { return JSON.parse(localStorage.getItem('gtm-leadstage-v1')) || {}; } catch(e){ return {}; } })();
const leads = DATA.leads.map(l => ({...l, s:LSTG[l.id] || l.s}));
const LP = Object.fromEntries(STAGES.map(s => [s, 0]));
function renderLeads(){
  STAGES.forEach(s => { const n = leads.filter(l => l.s===s).length; LP[s] = Math.max(0, Math.min(LP[s], Math.ceil(n/9) - 1)); });
  $('#board').innerHTML = STAGES.map(s => { const L = leads.filter(l => l.s===s); return `<div class="col sq"><h4><span>${s}</span><span class="num">${L.length}</span></h4>${L.slice(LP[s]*9, LP[s]*9+9).map(l => `<div class="lead sq" title="${esc(l.src)} · ${PLAT[l.p]} · ${l.ch} · ${l.d.slice(5).replace('-','/')}"><div class="l1"><b>${esc(l.co)}</b><span class="mv"><button data-id="${l.id}" data-dir="-1" ${STAGES.indexOf(l.s)===0?'disabled':''} aria-label="Move back">‹</button><button data-id="${l.id}" data-dir="1" ${STAGES.indexOf(l.s)===STAGES.length-1?'disabled':''} aria-label="Move forward">›</button></span></div><div class="l2"><small>${esc(l.src)}</small>${l.v ? `<span class="val num">${eur(l.v)}</span>` : ''}</div></div>`).join('')}${L.length > 9 ? `<div class="cpg"><button type="button" data-s="${s}" data-d="-1" ${LP[s]===0?'disabled':''} aria-label="Previous cards">‹</button><span class="num">${LP[s]+1}/${Math.ceil(L.length/9)}</span><button type="button" data-s="${s}" data-d="1" ${(LP[s]+1)*9>=L.length?'disabled':''} aria-label="Next cards">›</button></div>` : ''}</div>`; }).join('');
  document.querySelectorAll('.cpg button').forEach(b => b.onclick = () => { LP[b.dataset.s] += +b.dataset.d; renderLeads(); });
  document.querySelectorAll('.mv button').forEach(b => b.onclick = () => { const l = leads.find(x => x.id===b.dataset.id); l.s = STAGES[STAGES.indexOf(l.s) + +b.dataset.dir]; LSTG[l.id] = l.s; try { localStorage.setItem('gtm-leadstage-v1', JSON.stringify(LSTG)); } catch(e){} renderLeads(); });
  const m = {}; leads.forEach(l => { const o = m[l.src] || (m[l.src] = {n:0, q:0, w:0, v:0}); o.n++; if (['Qualified','Won'].includes(l.s)) o.q++; if (l.s==='Won') { o.w++; o.v += l.v; } });
  $('#srcs').innerHTML = `<div class="src h"><span>Content</span><span>Leads</span><span>Won</span><span>Won value</span></div>` + Object.entries(m).sort((a,b) => b[1].n - a[1].n).map(([k,o]) => `<div class="src"><span>${esc(k)}</span><span class="num">${o.n}</span><span class="num">${o.w}</span><span class="num">${o.v ? eur(o.v) : '-'}</span></div>`).join('');
}

/* ---------- shell ---------- */
const SUGG0 = ['Show me last 2 weeks engagement rate by post from each platform', 'Combined engagement rate and clicks, organic only, last 7 days', 'Which paid ads got the most clicks this week', 'Show video posts, least to most engagement rate'];
setSuggest(SUGG0, 'Try asking');
$('#sugg').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; const q = $('#q'); q.value = b.textContent; q.focus(); q.setSelectionRange(q.value.length, q.value.length); };
$('#askForm').onsubmit = e => { e.preventDefault(); const v = $('#q').value; $('#q').value = ''; ask(v); };
$('#ideaForm').onsubmit = e => { e.preventDefault(); plans.push({t:$('#iTitle').value || 'Untitled', theme:$('#iTheme').value, plat:$('#iPlat').value, d:$('#iDate').value, st:'Idea'}); savePlans(); renderPlanner(); };
const TABS = ['ask','planner','competitors','leads'];
const draw = {ask:renderAsk, planner:renderPlanner, competitors:renderComp, leads:renderLeads};
function go(){
  const h = location.hash.slice(1); S.tab = TABS.includes(h) ? h : 'ask';
  TABS.forEach(t => { $('#tab-' + t).hidden = t !== S.tab; });
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === S.tab));
  S.page = 0; draw[S.tab](); showPage(); syncReport();
}
function pgs(){ return [...document.querySelectorAll('#tab-' + S.tab + ' > .pg')]; }
function showPage(){
  const P = pgs(); S.page = Math.max(0, Math.min(S.page || 0, P.length - 1));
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
const snap = () => ({tab:S.tab, metrics:[...S.metrics], days:S.days, plats:[...S.plats].sort(), media:[...S.media].sort(), channel:S.channel, view:S.view, sort:S.sort});
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const base = o => ({tab:'ask', metrics:['er'], days:14, plats:ALLP, media:[...ALLM].sort(), channel:'all', view:'per', sort:'desc', ...o});
const uid = () => 'r' + Math.random().toString(36).slice(2, 8);
function seedReports(){ return [
  {id:uid(), name:'Engagement by post, 2 weeks', s:base({})},
  {id:uid(), name:'Organic vs paid, combined', s:base({view:'combined'})},
  {id:uid(), name:'Paid ad clicks this week', s:base({metrics:['clicks'], days:7, plats:['meta_ads'], channel:'paid'})},
  {id:uid(), name:'Rate vs reach, organic', s:base({metrics:['er','clicks'], channel:'organic'})},
  {id:uid(), name:'Video posts, weakest first', s:base({media:['video'], sort:'asc'})},
  {id:uid(), name:'December content plan', s:base({tab:'planner'})},
  {id:uid(), name:'Competitor gaps', s:base({tab:'competitors'})},
  {id:uid(), name:'Lead sources', s:base({tab:'leads'})}]; }
function loadReports(){ try { const r = JSON.parse(localStorage.getItem('gtm-reports-v3')); if (Array.isArray(r) && r.length) return r; } catch(e){} return seedReports(); }
function persist(){ try { localStorage.setItem('gtm-reports-v3', JSON.stringify(reports)); } catch(e){} }
let reports = loadReports(), activeId = reports[0].id;
const cur = () => reports.find(r => r.id === activeId) || reports[0];
const MODE = {ask:'Ask', planner:'Plan', competitors:'Compare', leads:'Leads'};
$('.brand span').textContent = OPTS.sample ? 'Sample data · ' + dayMinus(14).slice(5).replace('-', '/') + '–' + MAXD.slice(5).replace('-', '/') : (DATA.content.length + ' posts · to ' + MAXD);
if (OPTS.sample){ $('.sfoot').innerHTML = 'You are looking at <b>sample data</b>. <button type="button" class="lnk" id="useMine">Use my own files</button>'; $('#useMine').onclick = () => OPTS.onData(); }
$('#btnData').onclick = () => OPTS.onData(); $('#btnSet').onclick = () => OPTS.onSettings();
function toast(m){ const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 1600); }
function renderSide(){
  const d = !same(snap(), cur().s);
  $('#rlist').innerHTML = reports.map(r => `<button class="ri sq" data-id="${r.id}" aria-current="${r.id===activeId}"><span class="nm">${esc(r.name)}</span>${r.id===activeId && d ? '<span class="dot" title="Unsaved changes"></span>' : `<span class="md">${MODE[r.s.tab]||'Ask'}</span>`}<span class="rm" data-rm="${r.id}" role="button" aria-label="Delete report">×</span></button>`).join('');
  document.querySelectorAll('.ri').forEach(b => b.onclick = e => {
    if (e.target.dataset.rm){ reports = reports.filter(r => r.id !== e.target.dataset.rm); if (!reports.length) reports = seedReports(); if (!reports.find(r => r.id === activeId)) { activeId = reports[0].id; open(cur().s); } persist(); renderSide(); return; }
    activeId = b.dataset.id; open(cur().s); closeDrawers(); });
}
function open(s){
  S.metrics = (s.metrics || [s.metric]).slice(); S.days = s.days; S.plats = new Set(s.plats); S.media = new Set(s.media || ALLM); S.channel = s.channel; S.view = s.view; S.sort = s.sort || 'desc'; S.sel.clear();
  if (location.hash.slice(1) === s.tab) go(); else location.hash = s.tab;
}
function syncReport(){
  const r = cur(), d = !same(snap(), r.s), ti = $('#rtitle');
  if (document.activeElement !== ti) ti.value = r.name;
  $('#rstat').textContent = d ? 'Unsaved changes' : 'Saved'; $('#rstat').className = 'rs' + (d ? ' dirty' : '');
  $('#btnSave').disabled = !d; renderSide(); fit();
}
$('#rtitle').oninput = e => { cur().name = e.target.value || 'Untitled report'; persist(); renderSide(); };
$('#btnSave').onclick = () => { cur().s = snap(); persist(); syncReport(); toast('Report saved'); };
$('#btnSaveAs').onclick = () => { const n = {id:uid(), name:cur().name + ' (copy)', s:snap()}; reports.unshift(n); activeId = n.id; persist(); syncReport(); toast('Saved as a new report'); };
$('#newR').onclick = () => { const n = {id:uid(), name:'Untitled report', s:base({})}; reports.unshift(n); activeId = n.id; persist(); open(n.s); closeDrawers(); $('#rtitle').focus(); };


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

/* ---------- chat (right panel) ---------- */
function bubble(cls, html){ const d = document.createElement('div'); d.className = 'msg ' + cls; d.innerHTML = html; $('#thread').appendChild(d); $('#thread').scrollTop = 1e9; return d; }
function filterText(){
  const p = [S.metrics.map(m => METRICS[m]).join(' + '), `last ${S.days} days`, S.plats.size===4 ? 'all platforms' : [...S.plats].map(x => PLAT[x]).join(', '), S.channel==='all' ? 'organic + paid' : S.channel];
  if (S.media.size < 3) p.push([...S.media].map(x => MEDIA[x].toLowerCase()).join(' + ') + ' only');
  p.push(S.view==='per' ? 'per platform' : 'combined'); if (S.sort==='asc') p.push('least to most'); return p.join(' · ');
}
function followUps(){
  const f = [];
  if (S.plats.size > 1) f.push(S.view==='per' ? 'Combine the platforms' : 'Show each platform separately');
  f.push(S.sort==='desc' ? 'Rank from least to most' : 'Rank from most to least');
  f.push(S.media.size===3 ? 'Only video posts' : 'All media types');
  const nx = ['reach', 'clicks', 'impressions', 'engagements'].find(m => !S.metrics.includes(m)); if (S.metrics.length < 4 && nx) f.push('Add ' + METRICS[nx].toLowerCase());
  if (S.plats.size > 1) f.push('Only LinkedIn');
  f.push(S.days===14 ? 'Last 7 days' : 'Last 14 days');
  f.push(S.channel==='all' ? 'Organic only' : 'Organic and paid');
  return f.slice(0, 6);
}
function setSuggest(list, label){ $('#suggLabel').textContent = label; $('#sugg').innerHTML = list.map(s => `<button class="chip sq" type="button">${esc(s)}</button>`).join(''); }
async function ask(q){
  q = (q || '').trim(); if (!q) return;
  bubble('u', esc(q));
  const t0 = performance.now(); let usedModel = false;
  if (OPTS.readWithModel){ try { const p = await OPTS.readWithModel(q, MAXDAYS); if (p && Object.keys(p).length){ if (p.metrics) S.metrics = p.metrics; if (p.days) S.days = p.days; if (p.plats) S.plats = new Set(p.plats.filter(x => PLATS.includes(x))); if (!S.plats.size) S.plats = new Set(PLATS); if (p.media) S.media = new Set(p.media); if (p.channel) S.channel = p.channel; if (p.view) S.view = p.view; if (p.sort) S.sort = p.sort; S.sel.clear(); usedModel = true; } } catch(e){ /* falls back to the built-in reader */ } }
  if (!usedModel) readQuestion(q);
  location.hash = 'ask'; go();
  const ms = Math.max(1, Math.round(performance.now() - t0));
  bubble('a', `<div class="steps sq"><div class="step"><i>✓</i><div>${usedModel ? 'Read your question (your model)' : 'Read your question'}<br><span>${esc(filterText())}</span></div></div><div class="step"><i>✓</i><div>Ran on this device<br><span>${scoped().length} rows · ${ms} ms · ${usedModel ? 'only your question text left this device' : 'no data left this device'}</span></div></div></div>${$('#note').hidden ? '' : '<p style="color:var(--warn);margin:0 0 8px">' + esc($('#note').textContent) + '</p>'}<div>${$('#take').innerHTML}</div>`);
  setSuggest(followUps(), 'Refine this report');
  if (innerWidth <= 1180) setTimeout(closeDrawers, 900);
}
function closeDrawers(){ $('#side').classList.remove('open'); $('#chat').classList.remove('open'); $('#scrim').classList.remove('on'); }
function openDrawer(id){ closeDrawers(); $(id).classList.add('open'); $('#scrim').classList.add('on'); }
$('#btnSide').onclick = () => openDrawer('#side'); $('#btnChat').onclick = () => openDrawer('#chat'); $('#scrim').onclick = closeDrawers;

/* ---------- export: Excel, PDF, interactive report ---------- */
const mkind = m => (m==='er' || m==='ctr') ? 'p' : m==='spend' ? 'e' : 'n';
const fmtK = (k, v) => k==='p' ? pct(v) : k==='e' ? eur(v) : k==='n' ? Math.round(v).toLocaleString('en') : String(v);
const fileBase = () => (cur().name.replace(/[^\p{L}\p{N} _.-]+/gu, '').trim().replace(/\s+/g, '-') || 'report');
function subtitle(){ return S.tab==='ask' ? filterText() : ({planner:'Content plan', competitors:'Competitor comparison', leads:'Leads from content'})[S.tab]; }
function exportModel(){
  const title = cur().name, T = [], R = run(), ms = S.metrics;
  if (S.tab==='ask'){
    const mc = ms.map(m => ({h:METRICS[m], k:mkind(m)})), ex = extraM().map(m => ({h:METRICS[m], k:'n', m}));
    T.push({name:'Posts', cols:[{h:'#', k:'n'}, {h:'Post', k:'t'}, {h:'Platform', k:'t'}, {h:'Media', k:'t'}, ...mc, ...ex], rows:R.list.map((a, i) => [i + 1, a.t, [...a.plats].map(p => PLAT[p]).join(', '), MEDIA[mediaOf(C[[...a.ids][0]])], ...ms.map(m => val(a, m)), ...ex.map(e => val(a, e.m))])});
    T.push({name:'By platform', cols:[{h:'Platform', k:'t'}, ...mc, {h:'Posts', k:'n'}], rows:PLATS.filter(p => S.plats.has(p)).map(p => { const a = agg(R.base.filter(r => C[r.id].p === p), () => 1)[0]; return a ? [PLAT[p], ...ms.map(m => val(a, m)), a.ids.size] : null; }).filter(Boolean)});
    T.push({name:'By media', cols:[{h:'Media', k:'t'}, ...mc], rows:ALLM.filter(k => S.media.has(k)).map(k => { const a = agg(R.base.filter(r => mediaOf(C[r.id]) === k), () => 1)[0]; return a ? [MEDIA[k], ...ms.map(m => val(a, m))] : null; }).filter(Boolean)});
    const dates = [...new Set(R.rows.map(r => r.d))].sort();
    T.push({name:'Daily', cols:[{h:'Date', k:'t'}, ...mc], rows:dates.map(d => { const a = agg(R.rows.filter(r => r.d === d), () => 1)[0]; return [d, ...ms.map(m => val(a, m))]; })});
  } else if (S.tab==='planner'){
    T.push({name:'Themes', cols:[{h:'Theme', k:'t'}, {h:'Engagement rate', k:'p'}, {h:'Posts', k:'n'}], rows:themeScores().map(x => [x.t, x.er, x.n])});
    T.push({name:'Calendar', cols:[{h:'Date', k:'t'}, {h:'Title', k:'t'}, {h:'Theme', k:'t'}, {h:'Platform', k:'t'}, {h:'Status', k:'t'}, {h:'Expected rate', k:'t'}], rows:sorted().map(p => [p.d, p.t, p.theme, PLAT[p.plat], p.st, bandText(predict(p.theme, p.plat))])});
  } else if (S.tab==='competitors'){
    T.push({name:'Competitor posts', cols:[{h:'Competitor', k:'t'}, {h:'Platform', k:'t'}, {h:'Theme', k:'t'}, {h:'Format', k:'t'}, {h:'Est. rate', k:'p'}], rows:DATA.comp.slice().sort((a, b) => b.e/b.i - a.e/a.i).map(x => [x.c, PLAT[x.p], x.t, x.f, x.e/x.i])});
  } else {
    T.push({name:'Leads', cols:[{h:'Company', k:'t'}, {h:'Source content', k:'t'}, {h:'Platform', k:'t'}, {h:'Channel', k:'t'}, {h:'Date', k:'t'}, {h:'Stage', k:'t'}, {h:'Value', k:'e'}], rows:leads.map(l => [l.co, l.src, PLAT[l.p], l.ch, l.d, l.s, l.v])});
  }
  return {title, sub:subtitle(), tables:T, R};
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
  const sx = sh => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${sh.cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.k==='t' ? 30 : 16}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${sh.cols.map((c, i) => `<c r="${col(i)}1" s="1" t="inlineStr"><is><t>${X(c.h)}</t></is></c>`).join('')}</row>${sh.rows.map((r, ri) => `<row r="${ri + 2}">${r.map((v, i) => { const k = sh.cols[i].k, ref = col(i) + (ri + 2); return k==='t' || typeof v !== 'number' ? `<c r="${ref}" t="inlineStr"><is><t>${X(v)}</t></is></c>` : `<c r="${ref}" s="${style[k] || 0}"><v>${v}</v></c>`; }).join('')}</row>`).join('')}</sheetData></worksheet>`;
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
  T(M, y + 6, 'Generated ' + new Date().toISOString().slice(0, 10) + ' · sample data · GTM Analytics Copilot', 8, false, '#6E6E73'); y += 24;
  if (S.tab==='ask' && mod.R.listSel.length){
    const m = S.metrics[0], items = mod.R.listSel.slice(0, 8), mx = Math.max(...items.map(a => val(a, m)), 1e-9), st = statsOf(mod.R.list.map(a => val(a, m))), x0 = M + 210, bw = 420, rh = 17, top = y + 14;
    T(M, y + 6, METRICS[m] + ' by post (top 8)', 11, true);
    [['Best', '#2E9E6B', st.best], ['Average', '#6E6E73', st.avg], ['Least', '#C77D1A', st.least]].forEach(([l, c, v], i) => { Ln(M + 270 + i*150, y + 4, M + 286 + i*150, y + 4, c, true); T(M + 292 + i*150, y + 7, l + ' ' + fmt(m, v), 8, false, '#6E6E73'); });
    items.forEach((a, i) => { const yy = top + i*rh, w = Math.max(2, val(a, m)/mx*bw); T(M, yy + 11, trunc(a.t, 36) + ' · ' + [...a.plats].map(p => PLAT[p]).join('/'), 8.5); Rc(x0, yy + 2, bw, 9, '#E8E8ED'); Rc(x0, yy + 2, w, 9, PHEX[[...a.plats][0]] || '#5B5BD6'); T(x0 + bw + 8, yy + 11, fmt(m, val(a, m)), 8.5); });
    [['best', '#2E9E6B'], ['avg', '#6E6E73'], ['least', '#C77D1A']].forEach(([k, c]) => { const x = x0 + st[k]/mx*bw; Ln(x, top, x, top + items.length*rh, c, true); });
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
  const slides = pgs().map(p => { const c = p.cloneNode(true); c.removeAttribute('hidden'); c.style.zoom = ''; return c.outerHTML; });
  ALLROWS = false; draw[S.tab](); showPage();
  const css = CSS_TEXT, th = document.documentElement.getAttribute('data-theme'), name = cur().name;
  const nav = "const P=[...document.querySelectorAll('.pg')];let i=0;const d=document.getElementById('xd');function show(n){i=Math.max(0,Math.min(n,P.length-1));P.forEach((e,k)=>e.classList.toggle('on',k===i));d.innerHTML=P.map((e,k)=>'<button type=\"button\" aria-current=\"'+(k===i)+'\" data-i=\"'+k+'\">'+(k+1)+' · '+e.dataset.t+'</button>').join('');}d.onclick=e=>{const b=e.target.closest('button');if(b)show(+b.dataset.i)};document.getElementById('xp').onclick=()=>show(i-1);document.getElementById('xn').onclick=()=>show(i+1);addEventListener('keydown',e=>{if(e.key==='ArrowRight')show(i+1);if(e.key==='ArrowLeft')show(i-1)});show(0);";
  const html = `<!doctype html><html lang="en"${th ? ` data-theme="${th}"` : ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)}</title><style>${css}
html,body{height:auto;overflow:auto}body{padding:24px 16px 90px}.xwrap{max-width:1040px;margin:0 auto}.xh h1{font-size:22px}.xh p{margin:2px 0 18px;color:var(--muted);font-size:12.5px}.pg{display:none;animation:none}.pg.on{display:block;animation:pgin .22s ease}.xnav{position:fixed;left:0;right:0;bottom:14px;display:flex;justify-content:center;gap:8px;align-items:center}.tnav{display:none}</style></head><body><div class="xwrap"><div class="xh"><h1>${esc(name)}</h1><p>${esc(subtitle())} · generated ${new Date().toISOString().slice(0, 10)} · hover charts for values, arrow keys to move between pages</p></div><main>${slides.join('')}</main></div><div class="xnav"><button class="pa" id="xp" type="button" aria-label="Previous page">‹</button><div class="pdots" id="xd"></div><button class="pa" id="xn" type="button" aria-label="Next page">›</button></div><script>(${tipInit.toString()})(document);${nav}<\/script></body></html>`;
  dl(new Blob([html], {type:'text/html'}), fileBase() + '.html');
}
$('#btnExp').onclick = e => { e.stopPropagation(); const p = $('#expPop'); p.hidden = !p.hidden; };
$('#expPop').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('#expPop').hidden = true; ({pdf:expPDF, xlsx:expXLSX, html:expHTML})[b.dataset.x](); };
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

readQuestion(DEFAULT_Q); if (!HAS_IMPR) S.metrics = ['engagements']; go();
bubble('a', 'Hi. Ask me about your ' + PLATS.map(p => PLAT[p]).join(', ') + ' results, or open a saved report on the left.' + (OPTS.sample ? ' This is sample data. Choose Data & import in the sidebar to drop in your own exports; no account or key is needed.' : '') + (HAS_IMPR ? '' : ' This data has no impressions, so rates show n/a; counts like comments and likes work.'));
ask(DEFAULT_Q);
if (innerWidth > 1180) closeDrawers();
  return () => { ac.abort(); const g = document.getElementById('gtip'); if (g) g.remove(); root.innerHTML = ''; };
}
