import type { UnifiedDataset } from '../core/types';
import { themeOf } from '../core/themes';
import { METRIC_FIELDS } from '../core/types';

/** Bit per unified metric, in METRIC_FIELDS order. A post's mask says which metrics its source file reports. */
export const availBits = (avail?: string[]) => (avail ? avail.reduce((b, f) => b | (1 << METRIC_FIELDS.indexOf(f as never)), 0) & ((1 << METRIC_FIELDS.length) - 1) : (1 << METRIC_FIELDS.length) - 1);
import type { ProtoData } from './engine';

export const PLAT_LABELS: Record<string, string> = {
  instagram: 'Instagram', linkedin: 'LinkedIn', youtube: 'YouTube', meta_ads: 'Meta Ads', webflow: 'Webflow',
  facebook: 'Facebook', tiktok: 'TikTok', x: 'X', website: 'Website', reddit: 'Reddit', pinterest: 'Pinterest', threads: 'Threads',
};
export const PLAT_ORDER = ['instagram', 'linkedin', 'youtube', 'meta_ads', 'facebook', 'tiktok', 'x', 'threads', 'reddit', 'pinterest', 'website', 'webflow'];

/** Shape the unified dataset the way the interface reads it. Pure and synchronous, so it is easy to test. */
export function toProtoData(ds: UnifiedDataset): ProtoData {
  const content = ds.content.map((c) => ({ id: c.content_id, g: c.content_group_id || c.content_id, p: c.platform as string, ch: c.channel_type, f: c.format, t: c.title, d: c.published_at, a: availBits(c.avail), h: c.published_hour ?? null, cap: c.caption || c.title, lt: !!c.lifetime, u: c.permalink || '', dur: c.duration_sec ?? null }));
  const themeByGroup: Record<string, string> = {};
  for (const c of content) if (!(c.g in themeByGroup)) themeByGroup[c.g] = themeOf(c.t);
  const m = ds.metrics.map((r) => [r.content_id, r.date, r.impressions, r.reach, r.engagements, r.likes, r.comments, r.shares, r.saves, r.clicks, r.video_views, r.spend, r.conversions, r.avail ? availBits(r.avail) : -1]);
  const comp = (ds.competitors ?? []).map((x) => ({ c: x.competitor, p: x.platform, t: x.theme, f: x.format, d: x.published_at, i: x.impressions_est, e: x.engagements_est }));
  const leads = (ds.leads ?? []).map((l) => ({ id: l.lead_id, d: l.created_at, src: l.source_title, p: l.platform, ch: l.channel_type, co: l.company_domain, s: l.stage as string, v: l.est_value_eur }));
  const acc = (ds.accounts ?? []).map((a) => ({ p: a.platform as string, a: a.account, d: a.date, f: a.followers, g: a.gained }));
  return { content, m, comp, leads, themeByGroup, acc };
}
