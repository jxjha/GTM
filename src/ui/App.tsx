import { useState } from 'react';
import { useApp, type Tab } from '../state';
import { AskView } from './AskView';
import { Chat } from './Chat';
import { CompetitorsView } from './CompetitorsView';
import { DataView } from './DataView';
import { LeadsView } from './LeadsView';
import { PlannerView } from './PlannerView';
import { SettingsView } from './SettingsView';

const TABS: { id: Tab; label: string }[] = [{ id: 'ask', label: 'Ask' }, { id: 'planner', label: 'Planner' }, { id: 'competitors', label: 'Competitors' }, { id: 'leads', label: 'Leads' }, { id: 'data', label: 'Data' }, { id: 'settings', label: 'Settings' }];

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

export function App() {
  const app = useApp();
  const [chatOpen, setChatOpen] = useState(false);

  if (app.bootError) return <div className="empty"><h2>Couldn't start</h2><p>{app.bootError}</p><p className="small">This app needs a modern browser with WebAssembly and IndexedDB (private windows may block storage).</p></div>;
  if (!app.ready) return <div className="empty"><p><i className="spinner" /> Starting local engine…</p></div>;

  const history = app.chat.filter((m) => m.role === 'user').slice(-8).reverse();

  return (
    <div className={`app ${chatOpen ? 'chat-open' : ''}`}>
      <aside className="panel side" aria-label="Sidebar" style={{ background: 'transparent', border: 0 }}>
        <div className="brand"><div className="mark sq">G</div><div><b>GTM Copilot</b><span>{app.dataset.metrics.length ? `${app.dataset.content.length} posts · to ${app.asOf}` : 'No data yet'}</span></div></div>
        <button className="btn sq" style={{ margin: '0 8px 6px', textAlign: 'left' }} onClick={() => void app.newReport()}>+ New report</button>
        <div className="sl">Saved reports</div>
        <nav className="nav" aria-label="Saved reports" style={{ overflow: 'auto', maxHeight: '34%' }}>
          {app.reports.length === 0 && <span className="small muted" style={{ padding: '4px 14px' }}>Use Save on the Ask tab.</span>}
          {app.reports.map((r) => (
            <div className="rep sq" key={r.id} style={app.report.id === r.id ? { background: 'var(--surface)', boxShadow: '0 0 0 1px var(--line)' } : undefined}>
              <button className="nm" onClick={() => void app.runReport(r)} title={r.name}>{r.name}</button>
              <button className="x" aria-label={`Delete ${r.name}`} onClick={() => app.deleteReport(r.id)}>×</button>
            </div>
          ))}
          {app.reports.length > 0 && <button className="sq small muted" onClick={() => { const url = URL.createObjectURL(new Blob([app.exportReportsJson()], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'gtm-reports.json'; a.click(); URL.revokeObjectURL(url); }}>Export reports (JSON)</button>}
          <label className="small muted" style={{ padding: '6px 14px', cursor: 'pointer' }}>Import reports…<input type="file" accept=".json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { alert(`Imported ${app.importReportsJson(await f.text())} report(s).`); } catch (er) { alert(er instanceof Error ? er.message : 'Could not import.'); } }} /></label>
        </nav>
        <div className="sl">Recent questions</div>
        <nav className="nav" style={{ overflow: 'auto' }}>
          {history.length === 0 && <span className="small muted" style={{ padding: '4px 14px' }}>Nothing asked yet.</span>}
          {history.map((m) => <button key={m.id} className="sq" onClick={() => void app.ask(m.text)} title={m.text} style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.text}</button>)}
        </nav>
        <div className="grow" />
        <div className="privacy-pill sq"><b>Local-first</b>Your data and keys stay in this browser. No server stores them.</div>
        <div className="sl" style={{ paddingBottom: 4 }}>Theme</div>
        <div className="tg" role="group" aria-label="Colour theme">
          <button type="button" aria-pressed={app.prefs.theme === 'auto'} title="Match system" aria-label="Match system" onClick={() => app.setPrefs({ theme: 'auto' })}><Icon d="M3 6h18v10H3zM8 20h8M12 16v4" /></button>
          <button type="button" aria-pressed={app.prefs.theme === 'light'} title="Light" aria-label="Light" onClick={() => app.setPrefs({ theme: 'light' })}><Icon d="M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5" /></button>
          <button type="button" aria-pressed={app.prefs.theme === 'dark'} title="Dark" aria-label="Dark" onClick={() => app.setPrefs({ theme: 'dark' })}><Icon d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" /></button>
        </div>
      </aside>

      <main className="panel sq" aria-label="Workspace">
        <header className="ctop">
          <nav className="tabs sq" role="tablist" aria-label="Sections">
            {TABS.map((t) => <button key={t.id} className="sq" role="tab" aria-selected={app.tab === t.id} onClick={() => app.setTab(t.id)}>{t.label}</button>)}
          </nav>
          <button className="btn chat-toggle" onClick={() => setChatOpen(true)}>Chat</button>
        </header>
        <div className="scroll">
          {app.tab === 'ask' && <AskView app={app} />}
          {app.tab === 'planner' && <PlannerView app={app} />}
          {app.tab === 'competitors' && <CompetitorsView app={app} />}
          {app.tab === 'leads' && <LeadsView app={app} />}
          {app.tab === 'data' && <DataView app={app} />}
          {app.tab === 'settings' && <SettingsView app={app} />}
        </div>
      </main>

      <Chat app={app} onClose={() => setChatOpen(false)} />
    </div>
  );
}
