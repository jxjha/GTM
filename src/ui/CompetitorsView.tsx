import { useState } from 'react';
import { compareBy, gaps } from '../core/competitors';
import { THEMES } from '../core/themes';
import type { AppApi } from '../state';

const pct = (v: number | null) => (v === null ? '—' : `${(v * 100).toFixed(1)}%`);

export function CompetitorsView({ app }: { app: AppApi }) {
  const { dataset } = app;
  const comp = dataset.competitors ?? [];
  const [dim, setDim] = useState<'theme' | 'format' | 'platform'>('theme');
  const [f, setF] = useState({ competitor: '@', platform: 'instagram', theme: 'Product launch', format: 'IMAGE', impressions: '', engagements: '' });
  const [pg, setPg] = useState(0);
  const rows = compareBy(dataset, comp, dim);
  const maxR = Math.max(1e-9, ...rows.flatMap((r) => [r.own ?? 0, r.theirs ?? 0]));
  const recent = [...comp].sort((a, b) => b.published_at.localeCompare(a.published_at));
  const g = gaps(rows, dim);

  if (!comp.length) return <div className="canvas"><div className="empty"><h2 className="h1">Competitors</h2><p>No competitor posts yet. Import a sheet with competitor, post_id and theme columns (the sample workbook has one), or add posts by hand below.</p><button className="btn pri" onClick={() => app.setTab('data')}>Go to Data</button></div></div>;

  return (
    <div className="canvas">
      <h1 className="h1">Competitors</h1>
      <p className="sub">Public-data estimates only. Never exact, never from private analytics.</p>
      <div className="seg" role="group" aria-label="Compare by" style={{ marginBottom: 16 }}>{(['theme', 'format', 'platform'] as const).map((d) => <button key={d} aria-pressed={dim === d} onClick={() => setDim(d)}>By {d}</button>)}</div>

      <section className="card sq"><h3>You vs competitors</h3><p className="cs">Your engagement rate against competitors' estimated rate (organic posts)</p>
        <div className="legend" style={{ marginTop: 0, marginBottom: 12 }}><span><i className="dot" style={{ background: 'var(--accent)' }} />You</span><span><i className="dot" style={{ background: 'var(--muted)' }} />Competitors (est.)</span></div>
        <div className="bars" style={{ marginBottom: 18 }}>{rows.map((r) => (
          <div key={r.key} style={{ display: 'grid', gap: 4 }}>
            <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', fontSize: 13 }}><span>{r.key}</span><span className="num">{pct(r.own)} · ~{pct(r.theirs)}</span></div>
            <span style={{ display: 'block', height: 8, background: 'var(--line)', borderRadius: 99, overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${((r.own ?? 0) / maxR) * 100}%`, background: 'var(--accent)' }} /></span>
            <span style={{ display: 'block', height: 8, background: 'var(--line)', borderRadius: 99, overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${((r.theirs ?? 0) / maxR) * 100}%`, background: 'var(--muted)' }} /></span>
          </div>))}</div>
        <table className="t"><thead><tr><th>{dim}</th><th>You</th><th>Competitors (est.)</th><th>Posts (you / them)</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.key}><td>{r.key}</td><td className="num">{pct(r.own)}</td><td className="num">{pct(r.theirs)}~</td><td className="num">{r.ownPosts} / {r.theirPosts}</td></tr>)}</tbody></table>
      </section>

      <section className="card sq"><h3>Gaps</h3>
        {g.length === 0 ? <p className="cs">No clear gaps at this level.</p> : <ul className="take" style={{ marginTop: 8 }}>{g.map((x) => <li key={x.text}>{x.text}</li>)}</ul>}
      </section>

      <section className="card sq"><div className="row" style={{ justifyContent: 'space-between' }}><div><h3>Competitor posts</h3><p className="cs">Estimated from public data</p></div>
        <div className="row"><button className="btn" disabled={pg === 0} onClick={() => setPg(pg - 1)}>‹</button><span className="small muted num">{pg + 1} / {Math.max(1, Math.ceil(recent.length / 10))}</span><button className="btn" disabled={(pg + 1) * 10 >= recent.length} onClick={() => setPg(pg + 1)}>›</button></div></div>
        <div style={{ overflowX: 'auto' }}><table className="t"><thead><tr><th>Competitor</th><th>Platform</th><th>Theme</th><th>Format</th><th>Date</th><th>Impr. (est.)</th><th>ER (est.)</th></tr></thead>
          <tbody>{recent.slice(pg * 10, pg * 10 + 10).map((p) => <tr key={`${p.competitor}${p.post_id}`}><td>{p.competitor}</td><td>{p.platform}</td><td>{p.theme}</td><td>{p.format}</td><td className="num">{p.published_at}</td><td className="num">~{p.impressions_est.toLocaleString('en')}</td><td className="num">~{pct(p.engagement_rate_est)}</td></tr>)}</tbody></table></div></section>

      <section className="card sq"><h3>Add a post by hand</h3><p className="cs">For platforms that don't expose public metrics. Mark estimates as what they are.</p>
        <form onSubmit={(e) => { e.preventDefault(); const i = Number(f.impressions), en = Number(f.engagements); if (!(i > 0) || !(en >= 0) || !f.competitor.trim()) return; void app.addCompetitorPost({ competitor: f.competitor.trim().slice(0, 40), platform: f.platform, post_id: `manual_${Date.now()}`, theme: f.theme, format: f.format, published_at: app.asOf, caption: '', impressions_est: i, engagements_est: en, engagement_rate_est: en / i, data_basis: 'manual' }); setF({ ...f, impressions: '', engagements: '' }); }}>
          <div className="grid2">
            <div className="field"><label htmlFor="cc">Competitor handle</label><input id="cc" className="input" value={f.competitor} onChange={(e) => setF({ ...f, competitor: e.target.value })} maxLength={40} /></div>
            <div className="field"><label htmlFor="cp">Platform</label><select id="cp" className="input" value={f.platform} onChange={(e) => setF({ ...f, platform: e.target.value })}>{['instagram', 'linkedin', 'youtube'].map((p) => <option key={p}>{p}</option>)}</select></div>
            <div className="field"><label htmlFor="ct">Theme</label><select id="ct" className="input" value={f.theme} onChange={(e) => setF({ ...f, theme: e.target.value })}>{THEMES.map((p) => <option key={p}>{p}</option>)}</select></div>
            <div className="field"><label htmlFor="cf">Format</label><input id="cf" className="input" value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })} maxLength={20} /></div>
            <div className="field"><label htmlFor="ci">Impressions (est.)</label><input id="ci" className="input" inputMode="numeric" value={f.impressions} onChange={(e) => setF({ ...f, impressions: e.target.value })} /></div>
            <div className="field"><label htmlFor="ce">Engagements (est.)</label><input id="ce" className="input" inputMode="numeric" value={f.engagements} onChange={(e) => setF({ ...f, engagements: e.target.value })} /></div>
          </div>
          <button className="btn pri" type="submit">Add post</button>
        </form>
      </section>
    </div>
  );
}
