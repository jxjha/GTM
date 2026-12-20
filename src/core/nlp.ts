import { DEFAULT_FILTERS, sanitize, type FilterSet, type QueryShape } from './filters';
import { METRICS, METRIC_IDS, type MetricId } from './metrics';
import type { Channel, Platform } from './types';

export interface ParsedQuestion {
  filters: FilterSet;
  shape: QueryShape;
  /** Plain-language list of what was understood, shown as chips so the user can verify. */
  understood: string[];
  /** Phrases that could not be mapped. */
  unknown: string[];
  source: 'rules' | 'llm';
}

const PLATFORM_WORDS: [RegExp, Platform][] = [
  [/\b(meta ads?|facebook ads?|fb ads?|paid social)\b/, 'meta_ads'],
  [/\b(instagram|insta|ig)\b/, 'instagram'],
  [/\blinkedin\b/, 'linkedin'],
  [/\b(youtube|yt)\b/, 'youtube'],
  [/\b(webflow|website|web site|landing pages?)\b/, 'webflow'],
];

const FORMAT_WORDS: [RegExp, string[]][] = [
  [/\breels?\b/, ['REEL']],
  [/\bshorts?\b/, ['short']],
  [/\bvideos?\b/, ['VIDEO', 'video']],
  [/\bcarousels?\b/, ['CAROUSEL', 'CAROUSEL_ALBUM']],
  [/\b(images?|photos?)\b/, ['IMAGE']],
  [/\b(text posts?|articles?)\b/, ['TEXT', 'ARTICLE']],
];

const WORD_NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fourteen: 14 };

function parseDays(q: string): number | null {
  if (/\byesterday|today\b/.test(q)) return 1;
  const m = q.match(/\b(?:last|past|previous)\s+(\d+|[a-z]+)\s*(day|week|month|quarter)s?\b/);
  if (m) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : WORD_NUM[m[1]];
    if (n) return n * ({ day: 1, week: 7, month: 30, quarter: 90 } as const)[m[2] as 'day'];
  }
  if (/\b(this|last|past)\s+week\b/.test(q)) return 7;
  if (/\b(this|last|past)\s+month\b/.test(q)) return 30;
  if (/\b(this|last|past)\s+quarter\b/.test(q)) return 90;
  const d = q.match(/\b(\d+)\s*(?:d|days?)\b/);
  return d ? Number(d[1]) : null;
}

export function parseQuestionRules(raw: string, base: FilterSet = DEFAULT_FILTERS): ParsedQuestion {
  const q = ` ${raw.toLowerCase().replace(/[?!.,]/g, ' ')} `.replace(/\s+/g, ' ');
  const understood: string[] = [];
  const f: FilterSet = { ...DEFAULT_FILTERS, ...base, metrics: [...base.metrics], platforms: [...base.platforms], formats: [...base.formats] };

  // metrics: longest alias first so "cost per click" beats "click"
  const aliases = METRIC_IDS.flatMap((id) => METRICS[id].aliases.map((a) => [a, id] as const)).sort((a, b) => b[0].length - a[0].length);
  let rest = q;
  const hits: { id: MetricId; at: number }[] = [];
  for (const [a, id] of aliases) {
    const re = new RegExp(`\\b${a.replace(/[-\s]/g, '[-\\s]')}s?\\b`);
    const m = re.exec(rest);
    if (m) {
      if (!hits.some((h) => h.id === id)) hits.push({ id, at: m.index });
      rest = rest.replace(re, ' '.repeat(m[0].length)); // keep offsets stable
    }
  }
  const metrics = hits.sort((a, b) => a.at - b.at).map((h) => h.id);
  if (metrics.length) {
    f.metrics = metrics.slice(0, 4);
    understood.push(`Metric: ${f.metrics.map((m) => METRICS[m].label).join(', ')}`);
  }

  const days = parseDays(q);
  if (days) {
    f.days = days;
    understood.push(`Last ${days} day${days === 1 ? '' : 's'}`);
  }

  const plats = PLATFORM_WORDS.filter(([re]) => re.test(q)).map(([, p]) => p);
  if (plats.length) {
    f.platforms = [...new Set(plats)];
    understood.push(`Platforms: ${f.platforms.join(', ')}`);
  }

  const formats = FORMAT_WORDS.filter(([re]) => re.test(q)).flatMap(([, v]) => v);
  if (formats.length) {
    f.formats = [...new Set(formats)];
    understood.push(`Format: ${f.formats.join(', ')}`);
  }

  let channel: Channel | null = null;
  if (/\b(paid|ads?|spend|cpc|cpm|cpa)\b/.test(q) && !/\borganic\b/.test(q)) channel = 'paid';
  if (/\borganic\b/.test(q) && !/\b(paid|ads?)\b/.test(q)) channel = 'organic';
  if (channel) {
    f.channel = channel;
    understood.push(`Channel: ${channel}`);
  }

  if (/\b(combined|overall|total|altogether|all platforms together|in total)\b/.test(q)) {
    f.view = 'combined';
    understood.push('Combined view');
  } else if (/\b(per platform|by platform|each platform|across platforms|compare|versus|vs)\b/.test(q)) {
    f.view = 'per';
    understood.push('Per-platform view');
  }

  if (/\b(worst|lowest|bottom|least|weakest|underperform\w*)\b/.test(q)) {
    f.sort = 'asc';
    understood.push('Lowest first');
  } else if (/\b(best|top|highest|most|strongest|winning|winners?)\b/.test(q)) {
    f.sort = 'desc';
  }

  let shape: QueryShape;
  if (/\b(trend|over time|daily|day by day|timeline|growth|growing)\b/.test(q)) shape = { kind: 'timeseries' };
  else if (/\b(by|per|which|what)\s+(media|format|content type)\b|\bformats?\b/.test(q)) shape = { kind: 'breakdown', by: 'format' };
  else if (/\b(posts?|content|creatives?|videos?|reels?|which)\b/.test(q) && !/\bplatforms?\b/.test(q)) shape = { kind: 'top', limit: /\btop\s+(\d+)/.test(q) ? Number(q.match(/\btop\s+(\d+)/)![1]) : 8 };
  else if (/\b(channel|organic vs paid|paid vs organic)\b/.test(q)) shape = { kind: 'breakdown', by: 'channel' };
  else shape = { kind: 'breakdown', by: 'platform' };

  // words we could not place (just surfaced, never blocks the answer)
  const unknown: string[] = [];
  if (!metrics.length && !days && !plats.length && raw.trim().split(/\s+/).length > 2 && understood.length === 0) unknown.push(raw.trim());

  return { filters: sanitize(f).fs, shape, understood, unknown, source: 'rules' };
}
