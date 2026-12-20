export type MetricId =
  | 'impressions' | 'reach' | 'engagements' | 'er' | 'likes' | 'comments' | 'shares' | 'saves'
  | 'clicks' | 'ctr' | 'video_views' | 'vtr' | 'spend' | 'cpc' | 'cpm' | 'conversions' | 'cpa';

export interface MetricDef {
  id: MetricId;
  label: string;
  /** SQL over SUM()s — rates are always recomputed from merged numerator/denominator, never averaged. */
  sql: string;
  unit: 'count' | 'percent' | 'currency';
  /** reach cannot be de-duplicated across platforms, so it is never summed in a combined view. */
  combinable: boolean;
  /** needs paid data to be meaningful */
  paidOnly?: boolean;
  higherIsBetter: boolean;
  aliases: string[];
}

const s = (c: string) => `SUM(m.${c})`;
const ratio = (n: string, d: string, k = 1) =>
  `CASE WHEN SUM(m.${d}) > 0 THEN ${k === 1 ? '' : `${k} * `}SUM(m.${n})::DOUBLE / SUM(m.${d}) ELSE NULL END`;

export const METRICS: Record<MetricId, MetricDef> = {
  impressions: { id: 'impressions', label: 'Impressions', sql: s('impressions'), unit: 'count', combinable: true, higherIsBetter: true, aliases: ['impressions', 'views', 'impr'] },
  reach: { id: 'reach', label: 'Reach', sql: s('reach'), unit: 'count', combinable: false, higherIsBetter: true, aliases: ['reach', 'unique reach'] },
  engagements: { id: 'engagements', label: 'Engagements', sql: s('engagements'), unit: 'count', combinable: true, higherIsBetter: true, aliases: ['engagements', 'engagement count', 'interactions'] },
  er: { id: 'er', label: 'Engagement rate', sql: ratio('engagements', 'impressions'), unit: 'percent', combinable: true, higherIsBetter: true, aliases: ['engagement rate', 'engagement', 'er', 'engaging'] },
  likes: { id: 'likes', label: 'Likes', sql: s('likes'), unit: 'count', combinable: true, higherIsBetter: true, aliases: ['likes', 'reactions'] },
  comments: { id: 'comments', label: 'Comments', sql: s('comments'), unit: 'count', combinable: true, higherIsBetter: true, aliases: ['comments'] },
  shares: { id: 'shares', label: 'Shares', sql: s('shares'), unit: 'count', combinable: true, higherIsBetter: true, aliases: ['shares', 'reposts'] },
  saves: { id: 'saves', label: 'Saves', sql: s('saves'), unit: 'count', combinable: true, higherIsBetter: true, aliases: ['saves', 'saved', 'bookmarks'] },
  clicks: { id: 'clicks', label: 'Clicks', sql: s('clicks'), unit: 'count', combinable: true, higherIsBetter: true, aliases: ['clicks', 'link clicks'] },
  ctr: { id: 'ctr', label: 'Click-through rate', sql: ratio('clicks', 'impressions'), unit: 'percent', combinable: true, higherIsBetter: true, aliases: ['ctr', 'click-through', 'click through', 'click rate'] },
  video_views: { id: 'video_views', label: 'Video views', sql: s('video_views'), unit: 'count', combinable: true, higherIsBetter: true, aliases: ['video views', 'plays', 'watch'] },
  vtr: { id: 'vtr', label: 'View rate', sql: ratio('video_views', 'impressions'), unit: 'percent', combinable: true, higherIsBetter: true, aliases: ['view rate', 'vtr', 'view-through'] },
  spend: { id: 'spend', label: 'Spend', sql: s('spend'), unit: 'currency', combinable: true, paidOnly: true, higherIsBetter: false, aliases: ['spend', 'cost', 'budget'] },
  cpc: { id: 'cpc', label: 'Cost per click', sql: ratio('spend', 'clicks'), unit: 'currency', combinable: true, paidOnly: true, higherIsBetter: false, aliases: ['cpc', 'cost per click'] },
  cpm: { id: 'cpm', label: 'CPM', sql: ratio('spend', 'impressions', 1000), unit: 'currency', combinable: true, paidOnly: true, higherIsBetter: false, aliases: ['cpm', 'cost per mille', 'cost per thousand'] },
  conversions: { id: 'conversions', label: 'Conversions', sql: s('conversions'), unit: 'count', combinable: true, higherIsBetter: true, aliases: ['conversions', 'leads', 'signups', 'sign-ups', 'form submissions'] },
  cpa: { id: 'cpa', label: 'Cost per conversion', sql: ratio('spend', 'conversions'), unit: 'currency', combinable: true, paidOnly: true, higherIsBetter: false, aliases: ['cpa', 'cost per conversion', 'cost per lead', 'cpl'] },
};

export const METRIC_IDS = Object.keys(METRICS) as MetricId[];

export function isMetricId(x: string): x is MetricId {
  return Object.prototype.hasOwnProperty.call(METRICS, x);
}

export function formatValue(id: MetricId, v: number | null | undefined, currency = 'EUR'): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  const m = METRICS[id];
  if (m.unit === 'percent') return `${(v * 100).toFixed(v < 0.1 ? 2 : 1)}%`;
  if (m.unit === 'currency') {
    try {
      return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: v < 10 ? 2 : 0 }).format(v);
    } catch {
      return v.toFixed(2);
    }
  }
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (Math.abs(v) >= 1e4) return `${(v / 1e3).toFixed(1)}k`;
  return Math.round(v).toLocaleString('en');
}
