import { useMemo, useState } from 'react';
import { nudge, PLAN_STATUSES, predictBand, scoreFormats, scoreThemes } from '../core/planner';
import { THEMES, type Theme } from '../core/themes';
import { PLATFORMS, PLATFORM_LABEL, type Platform } from '../core/types';
import type { AppApi } from '../state';

const pct = (v: number | null) => (v === null ? '—' : `${(v * 100).toFixed(1)}%`);

export function PlannerView({ app }: { app: AppApi }) {
  const { dataset, plan } = app;
  const themes = useMemo(() => scoreThemes(dataset.content, dataset.metrics), [dataset]);
  const formats = useMemo(() => scoreFormats(dataset.content, dataset.metrics), [dataset]);
  const [f, setF] = useState({ title: '', platform: 'instagram' as Platform, format: 'REEL', theme: 'Product launch' as Theme, owner: '', date: app.asOf || new Date().toISOString().slice(0, 10) });
  const formatOptions = [...new Set(dataset.content.filter((c) => c.platform === f.platform).map((c) => c.format))];
  const band = predictBand(dataset.content, dataset.metrics, { platform: f.platform, format: f.format, theme: f.theme });
  const tip = nudge(dataset.content, dataset.metrics, f.platform, f.format);

  if (!dataset.metrics.length) return <div className="canvas"><div className="empty"><h2 className="h1">Planner</h2><p>Import data first: the plan is built from what has actually performed.</p><button className="btn pri" onClick={() => app.setTab('data')}>Go to Data</button></div></div>;

  return (
    <div className="canvas">
      <h1 className="h1">Planner</h1>
      <p className="sub">Plan posts, see what has worked, and get an expected range for a draft. Organic posts only, from your own history.</p>

      <div className="grid2">
        <section className="card sq"><h3>What has worked: themes</h3><p className="cs">Engagement rate, best first</p>
          <table className="t"><thead><tr><th>Theme</th><th>Posts</th><th>ER</th></tr></thead><tbody>{themes.map((r) => <tr key={r.key}><td>{r.key}</td><td className="num">{r.posts}</td><td className="num">{pct(r.er)}</td></tr>)}</tbody></table>
        </section>
        <section className="card sq"><h3>What has worked: formats</h3><p className="cs">Platform and format</p>
          <table className="t"><thead><tr><th>Format</th><th>Posts</th><th>ER</th></tr></thead><tbody>{formats.slice(0, 8).map((r) => <tr key={r.key}><td>{r.key}</td><td className="num">{r.posts}</td><td className="num">{pct(r.er)}</td></tr>)}</tbody></table>
        </section>
      </div>

      <section className="card sq" style={{ marginTop: 14 }}>
        <h3>Plan a post</h3><p className="cs">The range updates as you choose. It is a range from past posts, not a promise.</p>
        <form onSubmit={(e) => { e.preventDefault(); if (!f.title.trim()) return; app.addPlan({ title: f.title.trim().slice(0, 120), platform: f.platform, format: f.format, theme: f.theme, owner: f.owner.trim().slice(0, 40), status: 'Idea', date: f.date }); setF({ ...f, title: '' }); }}>
          <div className="grid2">
            <div className="field"><label htmlFor="pt">Working title</label><input id="pt" className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={120} /></div>
            <div className="field"><label htmlFor="po">Owner</label><input id="po" className="input" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} maxLength={40} /></div>
            <div className="field"><label htmlFor="pp">Platform</label><select id="pp" className="input" value={f.platform} onChange={(e) => { const p = e.target.value as Platform; setF({ ...f, platform: p, format: dataset.content.find((c) => c.platform === p)?.format ?? f.format }); }}>{PLATFORMS.filter((p) => p !== 'meta_ads').map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}</select></div>
            <div className="field"><label htmlFor="pf">Format</label><select id="pf" className="input" value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })}>{(formatOptions.length ? formatOptions : [f.format]).map((x) => <option key={x}>{x}</option>)}</select></div>
            <div className="field"><label htmlFor="ph">Theme</label><select id="ph" className="input" value={f.theme} onChange={(e) => setF({ ...f, theme: e.target.value as Theme })}>{THEMES.map((x) => <option key={x}>{x}</option>)}</select></div>
            <div className="field"><label htmlFor="pd">Target date</label><input id="pd" type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
          </div>
          <div className="card sq" style={{ background: 'var(--bg)', marginBottom: 12 }} aria-live="polite">
            {band ? (<><b>Expected engagement rate: {pct(band.low)} to {pct(band.high)}</b><div className="band" aria-hidden><i style={{ left: `${Math.min(90, band.low * 600)}%`, width: `${Math.max(4, (band.high - band.low) * 600)}%` }} /></div><span className="small muted">Middle half of {band.basis} past posts ({band.scope}).</span></>) : <span className="small muted">Not enough history for a range yet (need at least 3 similar posts).</span>}
            {tip && <p className="small" style={{ margin: '8px 0 0' }}>Nudge: {tip}</p>}
          </div>
          <button className="btn pri" type="submit" disabled={!f.title.trim()}>Add to calendar</button>
        </form>
      </section>

      <section className="card sq" style={{ marginTop: 14 }}>
        <h3>Calendar</h3>
        {plan.length === 0 ? <p className="cs">Nothing planned yet.</p> : (
          <table className="t"><thead><tr><th>Date</th><th>Title</th><th>Where</th><th>Theme</th><th>Owner</th><th>Status</th><th /></tr></thead>
            <tbody>{[...plan].sort((a, b) => a.date.localeCompare(b.date)).map((p) => (
              <tr key={p.id}><td className="num">{p.date}</td><td>{p.title}</td><td>{PLATFORM_LABEL[p.platform]} · {p.format}</td><td>{p.theme}</td><td>{p.owner || '—'}</td>
                <td><select aria-label={`Status of ${p.title}`} value={p.status} onChange={(e) => app.updatePlan(p.id, { status: e.target.value as typeof p.status })}>{PLAN_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td>
                <td><button className="btn" onClick={() => app.removePlan(p.id)} aria-label={`Remove ${p.title}`}>×</button></td></tr>))}</tbody></table>
        )}
      </section>
    </div>
  );
}
