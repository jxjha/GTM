import { themeOf, type Theme } from './themes';
import type { ContentRow, MetricRow, Platform } from './types';

export interface PlanItem {
  id: string;
  title: string;
  platform: Platform;
  format: string;
  theme: Theme;
  owner: string;
  status: 'Idea' | 'Drafting' | 'Scheduled' | 'Published';
  date: string;
}
export const PLAN_STATUSES: PlanItem['status'][] = ['Idea', 'Drafting', 'Scheduled', 'Published'];

export interface Perf {
  key: string;
  posts: number;
  impressions: number;
  engagements: number;
  conversions: number;
  er: number | null;
}

interface PostAgg {
  content: ContentRow;
  theme: Theme;
  impressions: number;
  engagements: number;
  conversions: number;
}

/** Organic posts only: paid ER is a different animal and would bias the plan. */
export function aggregatePosts(content: ContentRow[], metrics: MetricRow[]): PostAgg[] {
  const byId = new Map<string, PostAgg>();
  for (const c of content) if (c.channel_type === 'organic') byId.set(c.content_id, { content: c, theme: themeOf(c.title), impressions: 0, engagements: 0, conversions: 0 });
  for (const m of metrics) {
    const p = byId.get(m.content_id);
    if (!p) continue;
    p.impressions += m.impressions;
    p.engagements += m.engagements;
    p.conversions += m.conversions;
  }
  return [...byId.values()].filter((p) => p.impressions > 0);
}

function rollup(posts: PostAgg[], key: (p: PostAgg) => string): Perf[] {
  const m = new Map<string, Perf>();
  for (const p of posts) {
    const k = key(p);
    const r = m.get(k) ?? { key: k, posts: 0, impressions: 0, engagements: 0, conversions: 0, er: null };
    r.posts += 1;
    r.impressions += p.impressions;
    r.engagements += p.engagements;
    r.conversions += p.conversions;
    m.set(k, r);
  }
  // rate recomputed from sums, never averaged
  return [...m.values()].map((r) => ({ ...r, er: r.impressions > 0 ? r.engagements / r.impressions : null })).sort((a, b) => (b.er ?? -1) - (a.er ?? -1));
}

export const scoreThemes = (c: ContentRow[], m: MetricRow[]) => rollup(aggregatePosts(c, m), (p) => p.theme);
export const scoreFormats = (c: ContentRow[], m: MetricRow[]) => rollup(aggregatePosts(c, m), (p) => `${p.content.platform} · ${p.content.format}`);

const quantile = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (pos - lo);
};

export interface Band {
  low: number;
  high: number;
  basis: number;
  scope: string;
}

/**
 * Expected engagement-rate band (p25..p75 of past posts), never a single number.
 * Widens scope (theme+format+platform → format+platform → platform) until there are at least 3 posts; null if still too thin.
 */
export function predictBand(content: ContentRow[], metrics: MetricRow[], q: { platform: Platform; format: string; theme: Theme }): Band | null {
  const posts = aggregatePosts(content, metrics);
  const scopes: [string, (p: PostAgg) => boolean][] = [
    [`${q.theme} on ${q.platform} ${q.format}`, (p) => p.theme === q.theme && p.content.platform === q.platform && p.content.format === q.format],
    [`${q.platform} ${q.format}`, (p) => p.content.platform === q.platform && p.content.format === q.format],
    [`all ${q.platform} posts`, (p) => p.content.platform === q.platform],
  ];
  for (const [scope, f] of scopes) {
    const ers = posts.filter(f).map((p) => p.engagements / p.impressions);
    if (ers.length >= 3) return { low: quantile(ers, 0.25), high: quantile(ers, 0.75), basis: ers.length, scope };
  }
  return null;
}

/** A suggestion, never autopilot: the best-performing format for the platform (needs >=2 posts of evidence). */
export function nudge(content: ContentRow[], metrics: MetricRow[], platform: Platform, currentFormat: string): string | null {
  const rows = scoreFormats(content, metrics).filter((r) => r.key.startsWith(`${platform} · `) && r.posts >= 2 && r.er !== null);
  const best = rows[0];
  if (!best) return null;
  const bestFormat = best.key.split(' · ')[1];
  if (bestFormat === currentFormat) return null;
  const cur = rows.find((r) => r.key === `${platform} · ${currentFormat}`);
  if (cur && cur.er !== null && best.er! <= cur.er * 1.1) return null;
  return `${bestFormat} has performed better on ${platform} (${(best.er! * 100).toFixed(1)}% over ${best.posts} posts)${cur ? ` than ${currentFormat} (${(cur.er! * 100).toFixed(1)}%)` : ''}. Consider it, based on past results only.`;
}
