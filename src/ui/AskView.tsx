import { METRICS, METRIC_IDS, formatValue, type MetricId } from '../core/metrics';
import { PLATFORMS, PLATFORM_LABEL, type Channel } from '../core/types';
import type { AppApi } from '../state';
import { BarChart, LineChart, labelOf, platformColor, toSeries } from './charts';

const FORMAT_ICON: Record<string, string> = { REEL: '▶', VIDEO: '▶', short: '▶', IMAGE: '◼', CAROUSEL: '❏', CAROUSEL_ALBUM: '❏', AD: '◎', TEXT: '¶', ARTICLE: '¶' };

export function AskView({ app }: { app: AppApi }) {
  const { answer, filters, applyFilters, formats, currency, dataset } = app;

  if (!dataset.metrics.length)
    return (
      <div className="canvas">
        <div className="empty">
          <h2 className="h1">No data yet</h2>
          <p>Import a CSV or Excel export, or try the sample workbook. Everything stays on this device.</p>
          <button className="btn pri" onClick={() => app.setTab('data')}>Go to Data</button>
        </div>
      </div>
    );
  if (!answer) return <div className="canvas"><p className="muted"><i className="spinner" /> Loading…</p></div>;

  const m = answer.metrics[0];
  const per = filters.view === 'per';
  const set = (p: Partial<typeof filters>) => applyFilters({ ...filters, ...p });
  const togglePlatform = (p: (typeof PLATFORMS)[number]) => {
    const has = filters.platforms.includes(p);
    const next = has ? filters.platforms.filter((x) => x !== p) : [...filters.platforms, p];
    if (next.length) set({ platforms: next });
  };
  const series = toSeries(answer.series, m, per);
  const rank = answer.top;

  return (
    <div className="canvas">
      <h1 className="h1">{answer.metrics.map((x) => METRICS[x].label).join(' · ')}</h1>
      <div className="row" style={{ justifyContent: 'space-between', margin: '0 0 20px' }}>
        <p className="sub" style={{ margin: 0 }}>Last {answer.filters.days} days to {answer.asOf} · {per ? 'per platform' : 'combined'} · computed on this device</p>
        <button className="btn" onClick={() => { const n = prompt('Name this report', answer.metrics.map((x) => METRICS[x].label).join(' · ')); if (n) app.saveReport(n); }}>Save view</button>
      </div>

      <div className="chips" aria-label="Filters">
        <label className="chip sq" style={{ ['--r' as string]: '10px' }}>
          <span className="muted">Metric</span>
          <select value={m} onChange={(e) => set({ metrics: [e.target.value as MetricId, ...filters.metrics.filter((x) => x !== e.target.value)].slice(0, 1) })}>
            {METRIC_IDS.map((id) => <option key={id} value={id}>{METRICS[id].label}</option>)}
          </select>
        </label>
        <label className="chip sq">
          <span className="muted">Window</span>
          <select value={filters.days} onChange={(e) => set({ days: Number(e.target.value) })}>
            {[...new Set([7, 14, 30, 90, filters.days])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{d} days</option>)}
          </select>
        </label>
        <label className="chip sq">
          <span className="muted">Channel</span>
          <select value={filters.channel} onChange={(e) => set({ channel: e.target.value as Channel })}>
            <option value="all">All</option><option value="organic">Organic</option><option value="paid">Paid</option>
          </select>
        </label>
        <label className="chip sq">
          <span className="muted">Format</span>
          <select value={filters.formats[0] ?? ''} onChange={(e) => set({ formats: e.target.value ? [e.target.value] : [] })}>
            <option value="">All</option>
            {formats.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
        <div className="seg" role="group" aria-label="View">
          <button aria-pressed={per} onClick={() => set({ view: 'per' })}>Per platform</button>
          <button aria-pressed={!per} onClick={() => set({ view: 'combined' })}>Combined</button>
        </div>
      </div>
      <div className="chips">
        {PLATFORMS.map((p) => (
          <button key={p} className="chip sq on" aria-pressed={filters.platforms.includes(p)} onClick={() => togglePlatform(p)}>
            <i className="dot" style={{ background: platformColor(p) }} />{PLATFORM_LABEL[p]}
          </button>
        ))}
      </div>
      {(filters.content?.length ?? 0) > 0 && <div className="note" role="status" style={{ color: 'var(--ink)', background: 'var(--accent-soft)' }}>Charts are focused on {filters.content!.length} selected post{filters.content!.length > 1 ? 's' : ''}. <button className="btn" style={{ padding: '2px 10px', marginLeft: 8 }} onClick={() => set({ content: [] })}>Clear</button></div>}
      {answer.notes.map((n) => <div className="note" key={n} role="status">{n}</div>)}

      <section className="card sq" aria-label="Top content">
        <h3>{filters.sort === 'asc' ? 'Lowest' : 'Top'} content by {METRICS[m].label.toLowerCase()}</h3>
        <p className="cs">{per ? 'Click a card to focus the charts on that post.' : 'Cross-posts are merged into one card; additive metrics are summed, rates recomputed.'} Thumbnails are generated locally.</p>
        {rank.length === 0 ? <p className="muted small">No content matches these filters.</p> : (
          <div className="strip">
            {rank.map((r, i) => {
              const id = String(r.content_id);
              const on = (filters.content ?? []).includes(id);
              const plats = String(r.platform).split(',');
              const first = plats[0];
              return (
                <button type="button" className="thumb sq" key={id} aria-pressed={on} onClick={() => app.selectContent(id)} title="Click to focus the charts on this post">
                  <div className="art" style={{ background: `linear-gradient(135deg, ${platformColor(first)}, color-mix(in srgb, ${platformColor(first)} 55%, #000))` }}>
                    <span className="rank">#{i + 1}</span>{FORMAT_ICON[String(r.format)] ?? '●'}
                    {plats.length > 1 && <span className="merged">{plats.length} platforms</span>}
                  </div>
                  <div className="meta">
                    <div className="t">{String(r.title)}</div>
                    <div className="v num">{formatValue(m, r[m] === null ? null : Number(r[m]), currency)}</div>
                    <div className="p">{plats.map(labelOf).join(' + ')} · {String(r.format)}</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid2">
        <section className="card sq" aria-label="Trend">
          <h3>Trend</h3><p className="cs">{METRICS[m].label} per day</p>
          <LineChart series={series} metric={m} currency={currency} />
        </section>
        <section className="card sq" aria-label="Breakdown">
          <h3>By {answer.breakdownBy}</h3><p className="cs">{filters.sort === 'asc' ? 'Lowest' : 'Highest'} first</p>
          <BarChart rows={answer.breakdown} by={answer.breakdownBy} metric={m} currency={currency} />
        </section>
      </div>

      <section className="card sq" style={{ marginTop: 14 }} aria-label="Takeaways">
        <h3>Takeaways <span className="badge">· {answer.mode === 'llm' ? 'written by your model from aggregated numbers' : 'rule-based, no AI'}</span></h3>
        <ul className="take" style={{ marginTop: 10 }}>{answer.takeaways.map((t) => <li key={t}>{t}</li>)}</ul>
      </section>
    </div>
  );
}
