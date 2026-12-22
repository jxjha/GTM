import { useEffect, useMemo, useRef, useState } from 'react';
import { PLAT_LABELS, PLAT_ORDER, toProtoData } from '../proto/adapter';
import { mountProto } from '../proto/engine';
import { readWithModel } from '../proto/model';
import { sampleLabel } from '../sample';
import { useApp } from '../state';
import { DataView } from './DataView';
import { SettingsView } from './SettingsView';
import { Welcome, WELCOMED } from './Welcome';
import { GuideView } from './guide';

type Sheet = null | 'data' | 'settings' | 'guide';

export function App() {
  const app = useApp();
  const root = useRef<HTMLDivElement>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [welcome, setWelcome] = useState(() => { try { return !localStorage.getItem(WELCOMED); } catch { return false; } });
  // the welcome is for a first visit on the sample; someone who already has data on this device never sees it
  const decided = useRef(false);
  useEffect(() => {
    if (!app.ready || decided.current) return;
    decided.current = true;
    if (!app.isSample) setWelcome(false);
  }, [app.ready, app.isSample]);
  const data = useMemo(() => toProtoData(app.dataset), [app.dataset]);
  // the model reader is read through a ref so changing keys never re-mounts the interface
  const provider = useRef(app.provider);
  provider.current = app.provider;

  useEffect(() => {
    if (!app.ready || !root.current || data.m.length === 0) return;
    return mountProto(root.current, {
      data, sample: app.isSample, sampleLabel: sampleLabel(app.sampleSource), platLabels: PLAT_LABELS, order: PLAT_ORDER,
      onData: () => setSheet('data'), onSettings: () => setSheet('settings'), onGuide: () => setSheet('guide'),
      readWithModel: async (q, maxDays) => {
        if (!provider.current) return null;
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(new Error('The model took too long to answer.')), 20_000);
        try { return await readWithModel(provider.current, q, maxDays, ctl.signal); } finally { clearTimeout(timer); }
      },
    });
    // re-mount only when the data itself changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.ready, app.rev]);

  useEffect(() => {
    if (!sheet && !welcome) return;
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (welcome) { try { localStorage.setItem(WELCOMED, '1'); } catch { /* blocked storage */ } setWelcome(false); } else setSheet(null);
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [sheet, welcome]);

  if (app.bootError) return <div className="boot"><h2>Couldn't start</h2><p>{app.bootError}</p><p>This app needs a modern browser with IndexedDB (private windows may block storage).</p></div>;
  if (!app.ready) return <div className="boot" role="status"><div><b>GTM Analytics Copilot</b><p>Loading your data from this device…</p></div></div>;

  return (
    <>
      <div ref={root} id="proto-root" />
      {welcome && app.ready && !sheet && <Welcome app={app} onClose={() => setWelcome(false)} />}
      {sheet && (
        <div className="sheet-scrim" onClick={(e) => e.target === e.currentTarget && setSheet(null)}>
          <div className="sheet sq" role="dialog" aria-modal="true" aria-label={sheet === 'data' ? 'Data' : sheet === 'guide' ? 'Guide' : 'Settings'}>
            <button className="sheet-x" aria-label="Close" autoFocus onClick={() => setSheet(null)}>×</button>
            <div className="mod">{sheet === 'data' ? <DataView app={app} /> : sheet === 'guide' ? <GuideView /> : <SettingsView app={app} />}</div>
          </div>
        </div>
      )}
    </>
  );
}
