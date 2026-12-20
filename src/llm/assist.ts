import { DEFAULT_FILTERS, sanitize, type FilterSet, type QueryShape } from '../core/filters';
import { METRIC_IDS, METRICS, isMetricId } from '../core/metrics';
import type { ParsedQuestion } from '../core/nlp';
import type { AnswerData } from '../core/takeaways';
import { PLATFORMS } from '../core/types';
import type { LlmProvider } from './types';

const PARSE_SYSTEM = `You translate a marketing analytics question into a JSON filter object. You never see any data.
Reply with ONLY JSON: {"metrics":[ids],"days":int,"platforms":[ids],"formats":[strings],"channel":"all|organic|paid","view":"per|combined","sort":"asc|desc","shape":"timeseries|breakdown_platform|breakdown_format|breakdown_channel|top"}
metric ids: ${METRIC_IDS.join(', ')}
platform ids: ${PLATFORMS.join(', ')}
Omit anything the question does not specify.`;

export function extractJson(text: string): unknown {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('No JSON in model reply');
  return JSON.parse(m[0]);
}

/** Validate untrusted model output into a safe FilterSet. Anything unknown is dropped. */
export function coerceParsed(raw: unknown, base: FilterSet = DEFAULT_FILTERS): ParsedQuestion {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const f: FilterSet = { ...base, metrics: [...base.metrics], platforms: [...base.platforms], formats: [...base.formats] };
  if (Array.isArray(o.metrics)) f.metrics = o.metrics.filter((x): x is string => typeof x === 'string').filter(isMetricId).slice(0, 4);
  if (typeof o.days === 'number' && o.days >= 1 && o.days <= 365) f.days = Math.floor(o.days);
  if (Array.isArray(o.platforms)) f.platforms = o.platforms.filter((p): p is never => (PLATFORMS as readonly unknown[]).includes(p));
  if (Array.isArray(o.formats)) f.formats = o.formats.filter((x): x is string => typeof x === 'string' && x.length < 30).slice(0, 8);
  if (o.channel === 'all' || o.channel === 'organic' || o.channel === 'paid') f.channel = o.channel;
  if (o.view === 'per' || o.view === 'combined') f.view = o.view;
  if (o.sort === 'asc' || o.sort === 'desc') f.sort = o.sort;
  const shapes: Record<string, QueryShape> = {
    timeseries: { kind: 'timeseries' },
    breakdown_platform: { kind: 'breakdown', by: 'platform' },
    breakdown_format: { kind: 'breakdown', by: 'format' },
    breakdown_channel: { kind: 'breakdown', by: 'channel' },
    top: { kind: 'top', limit: 8 },
  };
  const shape = typeof o.shape === 'string' && shapes[o.shape] ? shapes[o.shape] : ({ kind: 'breakdown', by: 'platform' } as QueryShape);
  const clean = sanitize(f).fs;
  return { filters: clean, shape, understood: [`Interpreted by model`, `Metric: ${clean.metrics.map((m) => METRICS[m].label).join(', ')}`], unknown: [], source: 'llm' };
}

export async function parseWithLlm(p: LlmProvider, question: string, base: FilterSet, signal?: AbortSignal): Promise<ParsedQuestion> {
  const text = await p.complete({ system: PARSE_SYSTEM, user: question.slice(0, 500), json: true, signal });
  return coerceParsed(extractJson(text), base);
}

/**
 * The ONLY payload that ever leaves the device in LLM mode: aggregated numbers.
 * No raw rows, no content ids, no URLs, no post titles (items are labelled by rank).
 */
export function buildAggregatePayload(d: AnswerData) {
  const keep = (r: Record<string, unknown>, extra: string[]) => {
    const o: Record<string, unknown> = {};
    for (const k of [...extra, ...d.metrics]) if (k in r) o[k] = typeof r[k] === 'number' ? Math.round((r[k] as number) * 10000) / 10000 : r[k];
    return o;
  };
  return {
    window_days: d.filters.days,
    view: d.filters.view,
    channel: d.filters.channel,
    metrics: d.metrics.map((m) => ({ id: m, label: METRICS[m].label, higher_is_better: METRICS[m].higherIsBetter })),
    current_vs_previous: d.summary.map((r) => keep(r, ['period', 'platform'])),
    breakdown: { by: d.breakdownBy, rows: d.breakdown.map((r) => keep(r, [d.breakdownBy])) },
    top_items: d.top.map((r, i) => ({ item: `#${i + 1}`, platform: r.platform, format: r.format, ...keep(r, []) })),
    caveats: d.notes,
  };
}

const TAKEAWAY_SYSTEM = `You are a marketing analyst. Given ONLY the aggregated numbers provided, write 3 to 5 short takeaways (one sentence each, plain text, one per line, no markdown). Use only numbers in the data. Rates are already correct; never average them. If something is not in the data, say you can't tell.`;

export async function takeawaysWithLlm(p: LlmProvider, d: AnswerData, signal?: AbortSignal): Promise<string[]> {
  const text = await p.complete({ system: TAKEAWAY_SYSTEM, user: JSON.stringify(buildAggregatePayload(d)), signal });
  return text.split('\n').map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim()).filter(Boolean).slice(0, 6);
}
