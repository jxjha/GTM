import { useState } from 'react';
import { exportHtml, exportTables, type ExportInput } from '../core/export';
import { METRICS, METRIC_IDS, formatValue, type MetricId } from '../core/metrics';
import { ALL_MEDIA, MEDIA_LABEL, activeMedia, toggleMedia } from '../core/media';
import { PLATFORMS, PLATFORM_LABEL, type Channel } from '../core/types';
import type { AppApi } from '../state';
import { BarChart, GroupedBars, LineChart, METRIC_COLORS, labelOf, platformColor, toSeries } from './charts';

const FORMAT_ICON: Record<string, string> = { REEL: '▶', VIDEO: '▶', short: '▶', IMAGE: '◼', CAROUSEL: '❏', CAROUSEL_ALBUM: '❏', AD: '◎', TEXT: '¶', ARTICLE: '¶' };
const PAGES = ['Overview', 'Charts', 'All posts', 'Summary'] as const;
const PAGE_SIZE = 10;

function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AskView({ app }: { app: AppApi }) {
  const { answer, filters, applyFilters, formats, currency, dataset, report } = app;
  const [page, setPage] = useState<(typeof PAGES)[number]>('Overview');
  const [postPage, setPostPage] = useState(0);
  const [exportOpen, setExportOpen] = useState(false);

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

  const metrics = answer.metrics;
  const m = metrics[0];
  const per = filters.view === 'per';
  const set = (p: Partial<typeof filters>) => applyFilters({ ...filters, ...p });
  const togglePlatform = (p: (typeof PLATFORMS)[number]) => {
    const has = filters.platforms.includes(p);
    const next = has ? filters.platforms.filter((x) => x !== p) : [...filters.platforms, p];
    if (next.length) set({ platforms: next });
  };
  const media = activeMedia(filters.formats, formats);
  const saved = app.reports.find((r) => r.id === report.id);
  const dirty = !saved || JSON.stringify({ f: saved.filters, s: saved.shape }) !== JSON.stringify({ f: filters, s: answer.shape });
  const title = report.name || metrics.map((x) => METRICS[x].label).join(' · ');

  const exportInput = (): ExportInput => ({ title, asOf: answer.asOf, days: filters.days, currency, metrics, breakdownBy: answer.breakdownBy, breakdown: answer.breakdown, posts: answer.posts, series: answer.series, takeaways: answer.takeaways, notes: answer.notes });
  const doExport = async (kind: 'pdf' | 'xlsx' | 'html') => {
    setExportOpen(false);
    const safe = title.replace(/[^\w.-]+/g, '_').slice(0, 40) || 'report';
    if (kind === 'pdf') return window.print();
    if (kind === 'html') return download(`${safe}.html`, new Blob([exportHtml(exportInput())], { type: 'text/html' }));
    const { default: writeXlsx } = await import('write-excel-file/browser');
    const sheets = exportTables(exportInput()).map((t) => ({ sheet: t.name, data: [t.header.map((h) => ({ value: h, fontWeight: 'bold' as const })), ...t.rows.map((r) => r.map((c) => (c === null ? null : c)))] }));
    download(`${safe}.xlsx`, await writeXlsx(sheets as never).toBlob());
  };

  const series = toSeries(answer.series, m, per);
  const tile = (id: MetricId) => {
    const cur = answer.tiles.find((r) => r.period === 'current');
    const prev = answer.tiles.find((r) => r.period === 'previous');
    if (!cur || cur[id] === undefined) return { v: null as number | null, d: null as number | null, only: true };
    const v = cur[id] === null ? null : Number(cur[id]);
    const p = prev && prev[id] !== null && prev[id] !== undefined ? Number(prev[id]) : null;
    return { v, d: v !== null && p ? (v - p) / p : null, only: false };
  };

  const strip = (
    <section className="card sq" aria-label="Top content">
      <h3>{filters.sort === 'asc' ? 'Lowest' : 'Top'} content by {METRICS[m].label.toLowerCase()}</h3>
      <p className="cs">{per ? 'Click a card to focus the charts on that post.' : 'Cross-posts are merged into one card; additive metrics are summed, rates recomputed.'} Thumbnails are generated locally.</p>
      {answer.top.length === 0 ? <p className="muted small">No content matches these filters.</p> : (
        <div className="strip">
          {answer.top.map((r, i) => {
            const id = String(r.content_id);
            const on = (filters.content ?? []).includes(id);
            const plats = String(r.platform).split(',');
            return (
              <button type="button" className="thumb sq" key={id} aria-pressed={on} onClick={() => app.selectContent(id)} title="Click to focus the charts on this post">
                <div className="art" style={{ background: `linear-gradient(135deg, ${platformColor(plats[0])}, color-mix(in srgb, ${platformColor(plats[0])} 55%, #000))` }}>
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
  );

  const pages: Record<(typeof PAGES)[number], React.ReactNode> = {
    Overview: (
      <>
        <div className="tiles" aria-label="Headline numbers">
          {metrics.map((id, j) => {
            const t = tile(id);
            const good = t.d === null ? null : METRICS[id].higherIsBetter ? t.d >= 0 : t.d <= 0;
            return (
              <div className="tile sq" key={id}>
                <span className="muted small"><i className="dot" style={{ background: METRIC_COLORS[j % 4] }} /> {METRICS[id].label}</span>
                {t.only ? <div className="tv small muted" style={{ fontSize: 14 }}>per-platform only</div> : <div className="tv num">{formatValue(id, t.v, currency)}</div>}
                {t.d !== null && <span className="small num" style={{ color: good ? 'var(--good)' : 'var(--bad)' }}>{t.d >= 0 ? '▲' : '▼'} {Math.abs(t.d * 100).toFixed(1)}% vs previous {filters.days}d</span>}
              </div>
            );
          })}
        </div>
        {strip}
        <div className="grid2">
          <section className="card sq" aria-label="Breakdown"><h3>By {answer.breakdownBy}</h3><p className="cs">{filters.sort === 'asc' ? 'Lowest' : 'Highest'} first</p><GroupedBars rows={answer.breakdown} by={answer.breakdownBy} metrics={metrics} currency={currency} /></section>
          <section className="card sq" aria-label="Trend"><h3>Trend</h3><p className="cs">{METRICS[m].label} per day</p><LineChart series={series} metric={m} currency={currency} /></section>
        </div>
      </>
    ),
    Charts: (
      <div className="grid2">
        {metrics.map((id, j) => (
          <section className="card sq" key={id} aria-label={METRICS[id].label}>
            <h3><i className="dot" style={{ background: METRIC_COLORS[j % 4] }} /> {METRICS[id].label}</h3><p className="cs">Trend and by {answer.breakdownBy}</p>
            <LineChart series={toSeries(answer.series, id, per)} metric={id} currency={currency} />
            <div style={{ height: 16 }} />
            <BarChart rows={answer.breakdown} by={answer.breakdownBy} metric={id} currency={currency} />
          </section>
        ))}
      </div>
    ),
    'All posts': (
      <section className="card sq">
        <div className="row" style={{ justifyContent: 'space-between' }}><div><h3>All posts in scope</h3><p className="cs">{answer.posts.length} {per ? 'posts' : 'creatives'} · click a row to focus the charts</p></div>
          <div className="row"><button className="btn" disabled={postPage === 0} onClick={() => setPostPage(postPage - 1)}>‹</button><span className="small muted num">{postPage + 1} / {Math.max(1, Math.ceil(answer.posts.length / PAGE_SIZE))}</span><button className="btn" disabled={(postPage + 1) * PAGE_SIZE >= answer.posts.length} onClick={() => setPostPage(postPage + 1)}>›</button></div></div>
        <div style={{ overflowX: 'auto' }}>
          <table className="t"><thead><tr><th>Post</th><th>Platform</th><th>Format</th>{metrics.map((id) => <th key={id}>{METRICS[id].label}</th>)}</tr></thead>
            <tbody>{answer.posts.slice(postPage * PAGE_SIZE, (postPage + 1) * PAGE_SIZE).map((r) => {
              const id = String(r.content_id);
              return <tr key={id} className="click" aria-selected={(filters.content ?? []).includes(id)} tabIndex={0} onClick={() => app.selectContent(id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') app.selectContent(id); }}><td>{String(r.title)}</td><td>{String(r.platform).split(',').map(labelOf).join(' + ')}</td><td>{String(r.format)}</td>{metrics.map((x) => <td className="num" key={x}>{formatValue(x, r[x] === null ? null : Number(r[x]), currency)}</td>)}</tr>;
            })}</tbody></table>
        </div>
      </section>
    ),
    Summary: (
      <div className="grid2">
        <section className="card sq"><h3>By platform</h3><p className="cs">Same filters, one row per platform</p>
          <table className="t"><thead><tr><th>Platform</th>{metrics.map((id) => <th key={id}>{METRICS[id].label}</th>)}</tr></thead>
            <tbody>{answer.platforms.map((r) => <tr key={String(r.platform)}><td>{labelOf(String(r.platform))}</td>{metrics.map((x) => <td className="num" key={x}>{formatValue(x, r[x] === null ? null : Number(r[x]), currency)}</td>)}</tr>)}</tbody></table>
        </section>
        <section className="card sq" aria-label="Takeaways"><h3>Takeaway <span className="badge">· {answer.mode === 'llm' ? 'written by your model from aggregated numbers' : 'rule-based, no AI'}</span></h3>
          <ul className="take" style={{ marginTop: 10 }}>{answer.takeaways.map((t) => <li key={t}>{t}</li>)}</ul></section>
      </div>
    ),
  };

  const idx = PAGES.indexOf(page);
  return (
    <div className="canvas">
      <div className="rhead">
        <input className="rt" aria-label="Report name" maxLength={60} value={report.name} placeholder={metrics.map((x) => METRICS[x].label).join(' · ')} onChange={(e) => app.setReport({ ...report, name: e.target.value })} />
        <span className={`rs ${dirty ? 'dirty' : ''}`}>{saved ? (dirty ? 'Unsaved changes' : 'Saved') : 'Not saved'}</span>
        <button className="btn" onClick={app.saveReportAsNew}>Save as new</button>
        <button className="btn pri" onClick={app.saveReport} disabled={!!saved && !dirty && saved.name === report.name.trim()}>Save</button>
        <div className="xm">
          <button className="btn" aria-haspopup="true" aria-expanded={exportOpen} onClick={() => setExportOpen(!exportOpen)}>Export ▾</button>
          {exportOpen && (
            <div className="pop sq" role="menu">
              <button role="menuitem" onClick={() => void doExport('pdf')}><b>PDF</b><small>Opens print; choose “Save as PDF”</small></button>
              <button role="menuitem" onClick={() => void doExport('xlsx')}><b>Excel (.xlsx)</b><small>One sheet per table, real numbers</small></button>
              <button role="menuitem" onClick={() => void doExport('html')}><b>Report (.html)</b><small>Static page, no scripts, no tracking</small></button>
            </div>
          )}
        </div>
      </div>
      <p className="sub">Last {answer.filters.days} days to {answer.asOf} · {per ? 'per platform' : 'combined'} · <span className="local"><i className="dot" style={{ background: 'var(--good)' }} /> computed on this device</span></p>

      <div className="chips" aria-label="Metrics">
        {metrics.map((id, j) => (
          <span className="chip sq on" key={id}><i className="dot" style={{ background: METRIC_COLORS[j % 4] }} />{METRICS[id].label}
            {metrics.length > 1 && <button className="x" aria-label={`Remove ${METRICS[id].label}`} onClick={() => set({ metrics: metrics.filter((x) => x !== id) })}>×</button>}</span>
        ))}
        {metrics.length < 4 && (
          <label className="chip sq"><span className="muted">+ Metric</span>
            <select aria-label="Add metric" value="" onChange={(e) => { if (e.target.value) set({ metrics: [...metrics, e.target.value as MetricId] }); }}>
              <option value="">Add…</option>{METRIC_IDS.filter((id) => !metrics.includes(id)).map((id) => <option key={id} value={id}>{METRICS[id].label}</option>)}
            </select></label>
        )}
      </div>
      <div className="chips" aria-label="Filters">
        <label className="chip sq"><span className="muted">Window</span>
          <select value={filters.days} onChange={(e) => set({ days: Number(e.target.value) })}>{[...new Set([7, 14, 30, 90, filters.days])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{d} days</option>)}</select></label>
        <label className="chip sq"><span className="muted">Channel</span>
          <select value={filters.channel} onChange={(e) => set({ channel: e.target.value as Channel })}><option value="all">All</option><option value="organic">Organic</option><option value="paid">Paid</option></select></label>
        <label className="chip sq"><span className="muted">Sort</span>
          <select value={filters.sort} onChange={(e) => set({ sort: e.target.value as 'asc' | 'desc' })}><option value="desc">Highest first</option><option value="asc">Lowest first</option></select></label>
        {ALL_MEDIA.map((k) => <button key={k} className="chip sq on" aria-pressed={media.has(k)} onClick={() => set({ formats: toggleMedia(filters.formats, formats, k) })}>{MEDIA_LABEL[k]}</button>)}
        <div className="seg" role="group" aria-label="View" style={{ marginLeft: 'auto' }}>
          <button aria-pressed={per} onClick={() => set({ view: 'per' })}>Per platform</button>
          <button aria-pressed={!per} onClick={() => set({ view: 'combined' })}>Combined</button>
        </div>
      </div>
      <div className="chips">
        {PLATFORMS.map((p) => (
          <button key={p} className="chip sq on" aria-pressed={filters.platforms.includes(p)} onClick={() => togglePlatform(p)}><i className="dot" style={{ background: platformColor(p) }} />{PLATFORM_LABEL[p]}</button>
        ))}
      </div>
      {(filters.content?.length ?? 0) > 0 && <div className="note" role="status" style={{ color: 'var(--ink)', background: 'var(--accent-soft)' }}>Charts are focused on {filters.content!.length} selected post{filters.content!.length > 1 ? 's' : ''}. <button className="btn" style={{ padding: '2px 10px', marginLeft: 8 }} onClick={() => set({ content: [] })}>Clear</button></div>}
      {answer.notes.map((n) => <div className="note" key={n} role="status">{n}</div>)}

      {pages[page]}

      <nav className="pager" aria-label="Pages">
        <button className="btn" disabled={idx === 0} onClick={() => setPage(PAGES[idx - 1])}>‹ Back</button>
        <div className="pdots">{PAGES.map((p) => <button key={p} aria-current={p === page ? 'page' : undefined} onClick={() => setPage(p)}>{p}</button>)}</div>
        <button className="btn" disabled={idx === PAGES.length - 1} onClick={() => setPage(PAGES[idx + 1])}>Next ›</button>
      </nav>
    </div>
  );
}
