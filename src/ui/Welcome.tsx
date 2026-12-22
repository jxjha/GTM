import { useRef, useState } from 'react';
import type { ImportReport } from '../data/normalize';
import type { AppApi } from '../state';
import { Connect } from './Connect';
import { Receipt, SourceGuide } from './guide';
import { SamplePicker } from './SamplePicker';

export const WELCOMED = 'gtm-welcomed';
export const ACCEPT = '.csv,.tsv,.txt,.xlsx,.xls,.zip,.json,.jsonl,.ndjson,.parquet,.gz';

/** First visit: drop your exports, or look around the sample first. Nothing here needs an account or a key. */
export function Welcome({ app, onClose }: { app: AppApi; onClose: () => void }) {
  const [over, setOver] = useState(false);
  const [working, setWorking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const done = () => { try { localStorage.setItem(WELCOMED, '1'); } catch { /* storage may be blocked */ } onClose(); };
  const read = async (files: File[]) => {
    if (!files.length) return;
    setErr(null); setWorking(true);
    try {
      const r = await app.importFiles(files);
      setReport(r);
      if (!r.imported.length) setErr('None of these files was recognised. Check the steps below, or open the sample to see what the app does.');
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setWorking(false); }
  };
  const ok = report && report.imported.length > 0;

  return (
    <div className="sheet-scrim" onClick={(e) => e.target === e.currentTarget && done()}>
      <div className="sheet welcome sq" role="dialog" aria-modal="true" aria-labelledby="wtitle">
        <button className="sheet-x" aria-label="Close" onClick={done}>×</button>
        <div className="mod">
          <h1 className="h1" id="wtitle">{ok ? 'Your files are in' : 'All your social numbers, one page'}</h1>
          <p className="sub">{ok ? 'Here is what was read from each file. Anything a platform does not export shows as n/a, never as 0.' : 'Sign in with Google or Facebook, or drop the analytics exports you already have. The app reads them in this browser, puts every platform into the same columns and answers questions about them. No sign-up, no API key.'}</p>

          {!ok && (
            <ol className="wsteps">
              <li><b>Sign in or export</b><span>Google and Facebook in one click; files for the rest</span></li>
              <li><b>Drop</b><span>any files here at once</span></li>
              <li><b>Ask</b><span>"engagement rate by post, last 2 weeks"</span></li>
            </ol>
          )}

          {!ok && (
            <>
              <h3 className="wh" style={{ marginTop: 4 }}>Sign in to read your accounts</h3>
              <Connect app={app} compact onDone={(r) => setReport(r)} />
              <div className="wor">or drop exports</div>
            </>
          )}
          <div className={`drop sq ${over ? 'over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); void read([...e.dataTransfer.files]); }}>
            <p style={{ margin: '0 0 10px' }} aria-live="polite">{working ? <><i className="spinner" /> Reading on this device…</> : ok ? 'Add more files' : 'Drop CSV, Excel, JSON, Parquet or .zip exports here'}</p>
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className={ok ? 'btn' : 'btn pri'} onClick={() => input.current?.click()} disabled={working}>Choose files</button>
              {ok ? <button className="btn pri" onClick={done}>Open my dashboard</button> : <button className="btn" onClick={done} disabled={working}>Explore the sample first</button>}
            </div>
            <input ref={input} type="file" hidden multiple accept={ACCEPT} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void read(f); }} />
          </div>
          {err && <div className="note" role="alert" style={{ marginTop: 12 }}>{err}</div>}
          {report && <Receipt report={report} />}

          {!ok && (
            <>
              <h3 className="wh">Or explore sample data</h3>
              <p className="cs">One fictional company, Northwind Analytics, in each platform's real export shape.</p>
              <SamplePicker current={app.isSample ? app.sampleSource : null} disabled={working} onPick={(src) => { setWorking(true); void app.loadSample(src).then(done).catch((e) => setErr(e instanceof Error ? e.message : String(e))).finally(() => setWorking(false)); }} />
              <h3 className="wh">Where to get each file</h3>
              <SourceGuide />
            </>
          )}
          <p className="small muted wpriv">Files never leave this browser. Sign-ins go straight to Google or Meta and are forgotten after the read. Nothing is uploaded, and there is no server that could keep a copy. Delete everything any time in Data &amp; import.</p>
        </div>
      </div>
    </div>
  );
}
