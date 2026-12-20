import { useEffect, useMemo, useRef, useState } from 'react';
import { PLAT_LABELS, PLAT_ORDER, toProtoData } from '../proto/adapter';
import { mountProto } from '../proto/engine';
import { readWithModel } from '../proto/model';
import { useApp } from '../state';
import { DataView } from './DataView';
import { SettingsView } from './SettingsView';

type Sheet = null | 'data' | 'settings';

export function App() {
  const app = useApp();
  const root = useRef<HTMLDivElement>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const data = useMemo(() => toProtoData(app.dataset), [app.dataset]);
  // the model reader is read through a ref so changing keys never re-mounts the interface
  const provider = useRef(app.provider);
  provider.current = app.provider;

  useEffect(() => {
    if (!app.ready || !root.current || data.m.length === 0) return;
    return mountProto(root.current, {
      data, sample: app.isSample, platLabels: PLAT_LABELS, order: PLAT_ORDER,
      onData: () => setSheet('data'), onSettings: () => setSheet('settings'),
      readWithModel: async (q, maxDays) => (provider.current ? readWithModel(provider.current, q, maxDays) : null),
    });
    // re-mount only when the data itself changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.ready, app.rev]);

  useEffect(() => {
    if (!sheet) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setSheet(null);
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [sheet]);

  if (app.bootError) return <div className="boot"><h2>Couldn't start</h2><p>{app.bootError}</p><p>This app needs a modern browser with IndexedDB (private windows may block storage).</p></div>;
  if (!app.ready) return <div className="boot"><p>Loading sample data…</p></div>;

  return (
    <>
      <div ref={root} id="proto-root" />
      {sheet && (
        <div className="sheet-scrim" onClick={(e) => e.target === e.currentTarget && setSheet(null)}>
          <div className="sheet sq" role="dialog" aria-modal="true" aria-label={sheet === 'data' ? 'Data' : 'Settings'}>
            <button className="sheet-x" aria-label="Close" onClick={() => setSheet(null)}>×</button>
            <div className="mod">{sheet === 'data' ? <DataView app={app} /> : <SettingsView app={app} />}</div>
          </div>
        </div>
      )}
    </>
  );
}
