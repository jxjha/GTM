import { useState } from 'react';
import { METRICS, formatValue, type MetricId } from '../core/metrics';
import { PLATFORM_LABEL, type Platform } from '../core/types';
import type { Row } from '../data/engine';

const METRIC_LABEL = Object.fromEntries(Object.entries(METRICS).map(([k, v]) => [k, v.label])) as Record<MetricId, string>;
export const platformColor = (p: string) => `var(--c-${p}, var(--accent))`;
export const labelOf = (k: string) => PLATFORM_LABEL[k as Platform] ?? k;

interface Series {
  key: string;
  label: string;
  color: string;
  points: { x: string; y: number | null }[];
}

/** Pivot timeseries rows (date[, platform], metric) into one series per platform (or one combined series). */
export function toSeries(rows: Row[], metric: MetricId, per: boolean): Series[] {
  const keys = per ? [...new Set(rows.map((r) => String(r.platform)))] : ['all'];
  const dates = [...new Set(rows.map((r) => String(r.date)))].sort();
  return keys.map((k) => ({
    key: k,
    label: per ? labelOf(k) : 'All platforms',
    color: per ? platformColor(k) : 'var(--accent)',
    points: dates.map((d) => {
      const r = rows.find((x) => String(x.date) === d && (!per || String(x.platform) === k));
      const v = r ? r[metric] : null;
      return { x: d, y: v === null || v === undefined ? null : Number(v) };
    }),
  }));
}

export function LineChart({ series, metric, currency }: { series: Series[]; metric: MetricId; currency: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 440, H = 210, L = 52, R = 12, T = 12, B = 26;
  const xs = series[0]?.points.map((p) => p.x) ?? [];
  const all = series.flatMap((s) => s.points.map((p) => p.y).filter((y): y is number => y !== null));
  if (!xs.length || !all.length) return <p className="muted small">No data in this window.</p>;
  const max = Math.max(...all) * 1.08 || 1;
  const min = 0;
  const px = (i: number) => L + (xs.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (xs.length - 1));
  const py = (v: number) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => min + t * (max - min));
  const path = (s: Series) => {
    let d = '';
    let pen = false;
    s.points.forEach((p, i) => {
      if (p.y === null) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${px(i).toFixed(1)},${py(p.y).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const label = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const every = Math.ceil(xs.length / 7);
  return (
    <div style={{ position: 'relative' }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${series.map((s) => s.label).join(', ')} over time`}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * W;
          setHover(Math.max(0, Math.min(xs.length - 1, Math.round(((x - L) / (W - L - R)) * (xs.length - 1)))));
        }}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={L} x2={W - R} y1={py(t)} y2={py(t)} />
            <text x={L - 8} y={py(t) + 4} textAnchor="end">{formatValue(metric, t, currency)}</text>
          </g>
        ))}
        {xs.map((x, i) => (i % every === 0 ? <text key={x} x={px(i)} y={H - 6} textAnchor="middle">{label(x)}</text> : null))}
        {series.map((s) => <path key={s.key} d={path(s)} fill="none" stroke={s.color} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />)}
        {hover !== null && (
          <g>
            <line className="grid" x1={px(hover)} x2={px(hover)} y1={T} y2={H - B} style={{ stroke: 'var(--muted)' }} />
            {series.map((s) => (s.points[hover].y !== null ? <circle key={s.key} cx={px(hover)} cy={py(s.points[hover].y!)} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} /> : null))}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className="tip" style={{ left: `${(px(hover) / W) * 100}%`, top: 24 }}>
          {label(xs[hover])}: {series.map((s) => `${series.length > 1 ? s.label + ' ' : ''}${formatValue(metric, s.points[hover].y, currency)}`).join(' · ')}
        </div>
      )}
      {series.length > 1 && <div className="legend">{series.map((s) => <span key={s.key}><i className="dot" style={{ background: s.color }} />{s.label}</span>)}</div>}
    </div>
  );
}

export function BarChart({ rows, by, metric, currency }: { rows: Row[]; by: string; metric: MetricId; currency: string }) {
  const vals = rows.map((r) => (r[metric] === null ? null : Number(r[metric])));
  const max = Math.max(1e-9, ...vals.filter((v): v is number => v !== null));
  if (!rows.length) return <p className="muted small">No data in this window.</p>;
  return (
    <div className="bars" role="list">
      {rows.map((r, i) => (
        <div className="bar" key={String(r[by])} role="listitem">
          <span className="lbl" title={labelOf(String(r[by]))}>{labelOf(String(r[by]))}</span>
          <span className="trk"><span className="fill" style={{ width: `${vals[i] === null ? 0 : Math.max(2, (vals[i]! / max) * 100)}%`, background: by === 'platform' ? platformColor(String(r[by])) : 'var(--accent)', display: 'block' }} /></span>
          <span className="val">{formatValue(metric, vals[i], currency)}</span>
        </div>
      ))}
    </div>
  );
}

export const METRIC_COLORS = ['var(--m1)', 'var(--m2)', 'var(--m3)', 'var(--m4)'];

/** One block per breakdown row, one thin bar per selected metric (each scaled to its own max since units differ). */
export function GroupedBars({ rows, by, metrics, currency }: { rows: Row[]; by: string; metrics: MetricId[]; currency: string }) {
  if (!rows.length) return <p className="muted small">No data in this window.</p>;
  const max = metrics.map((m) => Math.max(1e-9, ...rows.map((r) => (r[m] === null ? 0 : Number(r[m])))));
  return (
    <div>
      {metrics.length > 1 && <div className="legend" style={{ marginTop: 0, marginBottom: 10 }}>{metrics.map((m, j) => <span key={m}><i className="dot" style={{ background: METRIC_COLORS[j % 4] }} />{METRIC_LABEL[m]}</span>)}</div>}
      <div className="bars" role="list">
        {rows.map((r) => (
          <div key={String(r[by])} role="listitem" style={{ display: 'grid', gap: 4 }}>
            <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', fontSize: 13 }}>
              <span className="lbl" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{by === 'platform' && <i className="dot" style={{ background: platformColor(String(r[by])) }} />}{labelOf(String(r[by]))}</span>
              <span className="num" style={{ fontWeight: 600 }}>{metrics.map((m) => formatValue(m, r[m] === null ? null : Number(r[m]), currency)).join(' · ')}</span>
            </div>
            {metrics.map((m, j) => (
              <span className="trk" key={m} style={{ height: 8, background: 'var(--line)', borderRadius: 99, overflow: 'hidden', display: 'block' }}>
                <span style={{ display: 'block', height: '100%', borderRadius: 99, width: `${r[m] === null ? 0 : Math.max(2, (Number(r[m]) / max[j]) * 100)}%`, background: metrics.length > 1 ? METRIC_COLORS[j % 4] : by === 'platform' ? platformColor(String(r[by])) : 'var(--accent)' }} />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
