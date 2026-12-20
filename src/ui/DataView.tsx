import { useRef, useState } from 'react';
import { PLATFORM_LABEL } from '../core/types';
import type { AppApi } from '../state';
import { platformColor } from './charts';

export function DataView({ app }: { app: AppApi }) {
  const { dataset, lastReport } = app;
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
        <h3>What's on this device</h3>
        {dataset.metrics.length === 0 ? <p className="muted small">Nothing imported yet.</p> : (
          <>
            <p className="cs">{dataset.content.length} posts · {dataset.metrics.length.toLocaleString()} daily rows · {dates[0]} to {dates[dates.length - 1]}</p>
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
        <h3>Live connections</h3>
        <p className="cs">Connecting your own accounts (Instagram, LinkedIn, YouTube, Meta Ads, GA4, Webflow) with your own credentials is planned next. Credentials will be stored encrypted in this browser only. File import works today.</p>
      </section>
    </div>
  );
}
