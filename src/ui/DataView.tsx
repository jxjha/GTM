import { useRef, useState } from 'react';
import { PLATFORM_LABEL } from '../core/types';
import type { AppApi } from '../state';
const platformColor = (p: string) => `var(--c-${p}, var(--accent))`;

export function DataView({ app }: { app: AppApi }) {
  const { dataset, lastReport, secrets } = app;
  const [meta, setMeta] = useState({ account: '', token: '', days: 30, remember: false });
  const [metaMsg, setMetaMsg] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    setWorking(true);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setWorking(false);
    }
  };

  const byPlatform = Object.entries(
    dataset.content.reduce<Record<string, number>>((a, c) => ({ ...a, [c.platform]: (a[c.platform] ?? 0) + 1 }), {}),
  );
  const dates = dataset.metrics.map((m) => m.date).sort();

  return (
    <div className="canvas">
      <h1 className="h1">Data</h1>
      <p className="sub">Bring the exports you already have. Files are read in your browser and never uploaded.</p>

      <section className="card sq">
        <h3>Import files</h3>
        <p className="cs">CSV or Excel (.xlsx) exports from Instagram, LinkedIn, YouTube or Meta Ads, or a unified file with content_id + metrics columns. Each sheet is matched by its column names.</p>
        <div className={`drop sq ${over ? 'over' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); const f = [...e.dataTransfer.files]; if (f.length) void run(() => app.importFiles(f)); }}>
          <p style={{ margin: '0 0 10px' }}>{working ? <><i className="spinner" /> Reading…</> : 'Drop files here'}</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn pri" onClick={() => input.current?.click()} disabled={working}>Choose files</button>
            <button className="btn" onClick={() => void run(app.loadSample)} disabled={working}>Load sample workbook</button>
          </div>
          <input ref={input} type="file" hidden multiple accept=".csv,.tsv,.txt,.xlsx" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void run(() => app.importFiles(f)); }} />
        </div>
        {err && <div className="note" role="alert" style={{ marginTop: 12 }}>{err}</div>}
        {lastReport && (
          <div style={{ marginTop: 14 }}>
            <table className="t">
              <thead><tr><th>Sheet</th><th>Matched as</th><th>Rows</th></tr></thead>
              <tbody>
                {lastReport.imported.map((i) => <tr key={i.table}><td>{i.table}</td><td>{i.source.replace('_', ' ')}</td><td className="num">{i.rows}</td></tr>)}
                {lastReport.skipped.map((s) => <tr key={s.table}><td>{s.table}</td><td className="muted" colSpan={2}>Skipped: {s.reason}</td></tr>)}
              </tbody>
            </table>
            {lastReport.warnings.map((w) => <div className="note" key={w} style={{ marginTop: 8 }}>{w}</div>)}
          </div>
        )}
      </section>

      <section className="card sq">
        <h3>Where to get the files</h3>
        <p className="cs">No account or API key needed. Export from each platform, drop the files above, and you can ask questions straight away. Menu names change now and then; look for "Export" or "Download" next to the analytics table.</p>
        {[
          ['Instagram', 'Meta Business Suite → Insights → Content → Export data (CSV).'],
          ['LinkedIn', 'Page admin view → Analytics → Updates (or Content) → Export (Excel).'],
          ['YouTube', 'YouTube Studio → Analytics → Advanced mode → Export current view (CSV).'],
          ['Meta Ads', 'Ads Manager → Reports → Export (CSV or Excel), with the Day breakdown on. Or use the live connection below.'],
          ['X, Facebook, TikTok', 'Their analytics export, or a public dataset sample such as Bright Data\'s (post-level X files and comment-level Instagram, Facebook and TikTok files are understood).'],
        ].map(([n, t]) => <details key={n} style={{ margin: '4px 0' }}><summary style={{ cursor: 'pointer' }}>{n}</summary><p className="cs" style={{ margin: '4px 0 6px 14px' }}>{t}</p></details>)}
        <p className="cs" style={{ marginTop: 8 }}>Not recognised? Each sheet is matched by its column names, so keep the header row. Banner rows above the header are skipped. Several files can be dropped at once.</p>
      </section>

      <section className="card sq">
        <h3>What's on this device</h3>
        {dataset.metrics.length === 0 ? <p className="muted small">Nothing imported yet.</p> : (
          <>
            <p className="cs">{dataset.content.length} posts · {(dataset.competitors ?? []).length} competitor posts · {(dataset.leads ?? []).length} leads · {dataset.metrics.length.toLocaleString()} daily rows · {dates[0]} to {dates[dates.length - 1]}</p>
            <div className="row">
              {byPlatform.map(([p, n]) => <span className="chip sq" key={p}><i className="dot" style={{ background: platformColor(p) }} />{PLATFORM_LABEL[p as keyof typeof PLATFORM_LABEL] ?? p} · {n}</span>)}
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn danger" onClick={() => { if (confirm('Delete all imported data from this browser?')) void run(app.wipeData); }}>Delete imported data</button>
            </div>
          </>
        )}
      </section>

      <section className="card sq">
        <h3>Live connection: Meta Ads</h3>
        <p className="cs">Read-only, with your own access token (needs the ads_read permission). Your browser calls graph.facebook.com directly; the token is never sent anywhere else. Other sources (GA4, LinkedIn, YouTube, Webflow) are still file import.</p>
        <form onSubmit={(e) => { e.preventDefault(); setMetaMsg(null); void run(async () => {
          const until = app.asOf || new Date().toISOString().slice(0, 10);
          const d = new Date(`${until}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - meta.days);
          const token = meta.token || secrets?.meta_ads || '';
          const n = await app.connectMeta({ accountId: meta.account, token, since: d.toISOString().slice(0, 10), until });
          if (meta.remember && secrets && meta.token) await app.saveSecrets({ ...secrets, meta_ads: meta.token });
          setMeta({ ...meta, token: '' });
          setMetaMsg(`Imported ${n} ad-day rows.`);
        }); }}>
          <div className="grid2">
            <div className="field"><label htmlFor="ma">Ad account id</label><input id="ma" className="input" placeholder="act_1234567890" value={meta.account} onChange={(e) => setMeta({ ...meta, account: e.target.value })} autoComplete="off" /></div>
            <div className="field"><label htmlFor="mt">Access token{secrets?.meta_ads ? ' (saved, leave empty to use it)' : ''}</label><input id="mt" className="input" type="password" autoComplete="off" value={meta.token} onChange={(e) => setMeta({ ...meta, token: e.target.value })} /></div>
            <div className="field"><label htmlFor="md">Days back</label><select id="md" className="input" value={meta.days} onChange={(e) => setMeta({ ...meta, days: Number(e.target.value) })}>{[14, 30, 60, 90].map((d) => <option key={d} value={d}>{d}</option>)}</select></div>
            <div className="field"><label>Remember token</label><label className="small muted"><input type="checkbox" disabled={!secrets} checked={meta.remember} onChange={(e) => setMeta({ ...meta, remember: e.target.checked })} /> Encrypt it in the vault {secrets ? '' : '(unlock the vault in Settings first)'}</label></div>
          </div>
          <button className="btn pri" type="submit" disabled={working || !meta.account || (!meta.token && !secrets?.meta_ads)}>Fetch ad data</button>
          {metaMsg && <span className="small muted" style={{ marginLeft: 12 }}>{metaMsg}</span>}
        </form>
      </section>
    </div>
  );
}
