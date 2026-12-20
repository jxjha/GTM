import type { LlmProvider } from '../llm/types';

/** What the interface can change from a question. Anything else the model says is dropped. */
export interface StatePatch {
  metrics?: string[];
  days?: number;
  plats?: string[];
  media?: string[];
  channel?: 'all' | 'organic' | 'paid';
  view?: 'per' | 'combined';
  sort?: 'asc' | 'desc';
}

const SYSTEM = `You translate a marketing analytics question into a JSON object. You never see any data.
Reply with ONLY JSON: {"metrics":[ids],"days":int,"platforms":[ids],"media":["text"|"image"|"video"],"channel":"all|organic|paid","view":"per|combined","sort":"asc|desc"}
metric ids: er, ctr, impressions, reach, engagements, likes, comments, shares, clicks, spend, conversions, saves, views
platform ids: instagram, linkedin, youtube, meta_ads, facebook, tiktok, x
Omit anything the question does not specify.`;

const METRIC_IDS = ['er', 'ctr', 'impressions', 'reach', 'engagements', 'likes', 'comments', 'shares', 'clicks', 'spend', 'conversions', 'saves', 'views'];
const PLATS = ['instagram', 'linkedin', 'youtube', 'meta_ads', 'facebook', 'tiktok', 'x'];

export function extractJson(text: string): unknown {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('No JSON in model reply');
  return JSON.parse(m[0]);
}

/** Validate untrusted model output. Unknown ids, odd types and out-of-range numbers are dropped. */
export function coercePatch(raw: unknown, maxDays = 90): StatePatch {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const strs = (v: unknown, allowed: string[]) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && allowed.includes(x)))] : undefined);
  const p: StatePatch = {};
  const metrics = strs(o.metrics, METRIC_IDS);
  if (metrics?.length) p.metrics = metrics.slice(0, 4);
  if (typeof o.days === 'number' && Number.isFinite(o.days) && o.days >= 1) p.days = Math.min(Math.floor(o.days), maxDays);
  const plats = strs(o.platforms, PLATS);
  if (plats?.length) p.plats = plats;
  const media = strs(o.media, ['text', 'image', 'video']);
  if (media?.length) p.media = media;
  if (o.channel === 'all' || o.channel === 'organic' || o.channel === 'paid') p.channel = o.channel;
  if (o.view === 'per' || o.view === 'combined') p.view = o.view;
  if (o.sort === 'asc' || o.sort === 'desc') p.sort = o.sort;
  return p;
}

/** Sends only the question text. No rows, titles or numbers ever leave the device here. */
export async function readWithModel(provider: LlmProvider, question: string, maxDays: number, signal?: AbortSignal): Promise<StatePatch> {
  const text = await provider.complete({ system: SYSTEM, user: question.slice(0, 500), json: true, signal });
  return coercePatch(extractJson(text), maxDays);
}
