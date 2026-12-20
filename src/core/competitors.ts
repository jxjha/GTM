import { scoreThemes } from './planner';
import { themeOf } from './themes';
import type { CompetitorPost, ContentRow, MetricRow } from './types';

export interface Compare {
  key: string;
  own: number | null;
  ownPosts: number;
  theirs: number | null;
  theirPosts: number;
}

/** Rate from sums of estimated engagements / impressions (never an average of rates). Always an estimate. */
function rate(ps: CompetitorPost[]): number | null {
  const i = ps.reduce((a, p) => a + p.impressions_est, 0);
  return i > 0 ? ps.reduce((a, p) => a + p.engagements_est, 0) / i : null;
}

export function compareBy(own: { content: ContentRow[]; metrics: MetricRow[] }, comp: CompetitorPost[], dim: 'theme' | 'format' | 'platform'): Compare[] {
  const ownThemes = new Map(scoreThemes(own.content, own.metrics).map((r) => [r.key, r]));
  const keys = new Set<string>();
  const ownByKey = new Map<string, { i: number; e: number; n: number }>();
  const organic = new Map(own.content.filter((c) => c.channel_type === 'organic').map((c) => [c.content_id, c]));
  for (const m of own.metrics) {
    const c = organic.get(m.content_id);
    if (!c) continue;
    const k = dim === 'theme' ? themeOf(c.title) : dim === 'format' ? c.format.toUpperCase() : c.platform;
    const a = ownByKey.get(k) ?? { i: 0, e: 0, n: 0 };
    a.i += m.impressions;
    a.e += m.engagements;
    ownByKey.set(k, a);
    keys.add(k);
  }
  for (const c of organic.values()) {
    const k = dim === 'theme' ? themeOf(c.title) : dim === 'format' ? c.format.toUpperCase() : c.platform;
    const a = ownByKey.get(k);
    if (a) a.n += 1;
  }
  const theirKey = (p: CompetitorPost) => (dim === 'theme' ? p.theme : dim === 'format' ? p.format.toUpperCase() : p.platform);
  for (const p of comp) keys.add(theirKey(p));
  void ownThemes;
  return [...keys].map((k) => {
    const o = ownByKey.get(k);
    const t = comp.filter((p) => theirKey(p) === k);
    return { key: k, own: o && o.i > 0 ? o.e / o.i : null, ownPosts: o?.n ?? 0, theirs: rate(t), theirPosts: t.length };
  }).sort((a, b) => (b.theirs ?? -1) - (a.theirs ?? -1));
}

export type Gap = { kind: 'they-win' | 'you-win' | 'untapped'; text: string };

/** Honest framing: competitor numbers are public-data estimates, and thin samples are called out. */
export function gaps(rows: Compare[], dim: string): Gap[] {
  const out: Gap[] = [];
  for (const r of rows) {
    if (r.theirs === null) continue;
    if (r.own === null || r.ownPosts === 0) out.push({ kind: 'untapped', text: `You haven't posted ${dim} "${r.key}"; competitors average ~${(r.theirs * 100).toFixed(1)}% (est., ${r.theirPosts} posts).` });
    else if (r.theirs > r.own * 1.2 && r.theirPosts >= 2) out.push({ kind: 'they-win', text: `Competitors beat you on ${dim} "${r.key}": ~${(r.theirs * 100).toFixed(1)}% (est.) vs your ${(r.own * 100).toFixed(1)}%.` });
    else if (r.own > r.theirs * 1.2) out.push({ kind: 'you-win', text: `You beat competitors on ${dim} "${r.key}": ${(r.own * 100).toFixed(1)}% vs ~${(r.theirs * 100).toFixed(1)}% (est.).` });
  }
  return out;
}
