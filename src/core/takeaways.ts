import type { FilterSet } from './filters';
import { METRICS, formatValue, type MetricId } from './metrics';
import type { Row } from '../data/engine';

export interface AnswerData {
  filters: FilterSet;
  metrics: MetricId[];
  asOf: string;
  currency: string;
  summary: Row[]; // period (+platform) rows
  breakdown: Row[]; // by platform/format/…
  breakdownBy: string;
  top: Row[];
  notes: string[];
}

const pct = (cur: number, prev: number) => (prev > 0 ? (cur - prev) / prev : null);
const sgn = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}%`;

/** Templated, deterministic takeaways: the whole no-API mode. */
export function templatedTakeaways(d: AnswerData): string[] {
  const out: string[] = [];
  const m = d.metrics[0];
  const def = METRICS[m];
  const fmt = (v: number | null) => formatValue(m, v, d.currency);

  const cur = d.summary.filter((r) => r.period === 'current');
  const prev = d.summary.filter((r) => r.period === 'previous');
  if (cur.length) {
    // For a single combined row: headline with period-over-period change.
    if (cur.length === 1) {
      const c = Number(cur[0][m]);
      const p = prev.length ? Number(prev[0][m]) : NaN;
      const ch = Number.isFinite(p) ? pct(c, p) : null;
      const good = ch === null ? null : def.higherIsBetter ? ch >= 0 : ch <= 0;
      out.push(`${def.label} was ${fmt(c)} over the last ${d.filters.days} days${ch === null ? '' : `, ${sgn(ch)} vs the previous ${d.filters.days} days${good ? ' (better)' : ' (worse)'}`}.`);
    } else {
      // per-platform: biggest mover
      const moves = cur
        .map((r) => {
          const p = prev.find((x) => x.platform === r.platform);
          return { platform: String(r.platform), c: Number(r[m]), ch: p ? pct(Number(r[m]), Number(p[m])) : null };
        })
        .filter((x) => x.ch !== null) as { platform: string; c: number; ch: number }[];
      if (moves.length) {
        const best = [...moves].sort((a, b) => (def.higherIsBetter ? b.ch - a.ch : a.ch - b.ch))[0];
        const worst = [...moves].sort((a, b) => (def.higherIsBetter ? a.ch - b.ch : b.ch - a.ch))[0];
        out.push(`${def.label}: biggest improvement on ${best.platform} (${sgn(best.ch)}, now ${fmt(best.c)}).`);
        if (worst.platform !== best.platform) out.push(`Weakest trend on ${worst.platform} (${sgn(worst.ch)}, now ${fmt(worst.c)}).`);
      }
    }
  }

  if (d.breakdown.length >= 2) {
    const key = d.breakdownBy;
    const rows = d.breakdown.filter((r) => r[m] !== null);
    if (rows.length >= 2) {
      const lead = rows[0];
      const tail = rows[rows.length - 1];
      const a = Number(lead[m]);
      const b = Number(tail[m]);
      out.push(`By ${key}: ${String(lead[key])} leads at ${fmt(a)}; ${String(tail[key])} is last at ${fmt(b)}${b > 0 && a / b >= 1.5 ? ` (${(a / b).toFixed(1)}× gap)` : ''}.`);
    }
  }

  if (d.top.length) {
    const t = d.top[0];
    out.push(`Top item: "${String(t.title).slice(0, 70)}" on ${String(t.platform)} (${String(t.format)}) with ${fmt(Number(t[m]))}.`);
  }

  if (d.metrics.includes('cpa') || d.metrics.includes('cpc')) out.push('Cost metrics only reflect paid rows; organic content has no spend.');
  for (const n of d.notes) out.push(`Note: ${n}`);
  if (out.length === 0) out.push('No data matched these filters. Try widening the date range or platforms.');
  return out;
}
