import { useState } from 'react';
import { PROVIDERS, type ProviderId } from '../llm/types';
import type { AppApi } from '../state';

export function SettingsView({ app }: { app: AppApi }) {
  const { vaultBlob, secrets, prefs } = app;
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const meta = PROVIDERS.find((p) => p.id === prefs.provider.id)!;

  const guard = async (fn: () => Promise<void>, ok?: string) => {
    setMsg(null);
    try {
      await fn();
      if (ok) setMsg({ ok: true, t: ok });
    } catch (e) {
      setMsg({ ok: false, t: e instanceof Error ? e.message : String(e) });
    }
  };

  const unlocked = secrets !== null;

  return (
    <div className="canvas">
      <h1 className="h1">Settings</h1>
      <p className="sub">Your keys and data belong to you. Nothing here is sent to the app's author.</p>


      <section className="card sq">
        <h3>Interface size</h3>
        <p className="cs">Make everything bigger or smaller. Remembered on this device.</p>
        <div className="uisize" role="group" aria-label="Interface size" style={{ margin: 0 }}>
          {(['s', 'm', 'l', 'xl'] as const).map((z) => (
            <button key={z} type="button" aria-pressed={(document.documentElement.dataset.uiSize || 'm') === z}
              onClick={() => { document.documentElement.dataset.uiSize = z; try { localStorage.setItem('gtm-ui-size', z); } catch { /* blocked */ } setMsg({ ok: true, t: `Interface size ${z.toUpperCase()}.` }); }}>
              {z.toUpperCase()}
            </button>
          ))}
        </div>
      </section>

      <section className="card sq">
        <h3>Answer engine</h3>
        <p className="cs">Works fully without any API: questions are parsed with built-in rules and takeaways come from templates. Optionally add your own model key for freer questions and better wording.</p>
        <div className="row">
          <label className="chip sq on"><input type="checkbox" checked={prefs.useAi} onChange={(e) => app.setPrefs({ useAi: e.target.checked })} /> Use my AI provider</label>
          <span className="tag">{app.aiActive ? 'AI active' : prefs.useAi ? 'AI selected, key locked or missing' : 'No-API mode'}</span>
        </div>
        {prefs.useAi && (
          <div style={{ marginTop: 14 }}>
            <div className="grid2">
              <div className="field">
                <label htmlFor="prov">Provider</label>
                <select id="prov" className="input" value={prefs.provider.id} onChange={(e) => { const p = PROVIDERS.find((x) => x.id === e.target.value)!; app.setPrefs({ provider: { id: p.id, model: p.defaultModel } }); }}>
                  {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="model">Model</label>
                <input id="model" className="input" value={prefs.provider.model} onChange={(e) => app.setPrefs({ provider: { ...prefs.provider, model: e.target.value } })} />
              </div>
            </div>
            <p className="small muted" style={{ margin: '0 0 6px' }}>
              In AI mode your browser talks directly to <b>{meta.endpoint}</b> and sends only your question text, to turn it into filters. Rows, post titles, numbers and links never leave this device. Takeaways are still written on this device.
            </p>
          </div>
        )}
      </section>

      {prefs.useAi && meta.needsKey && (
        <section className="card sq">
          <h3>API keys (encrypted on this device)</h3>
          <p className="cs">Keys are encrypted with your passphrase (AES-GCM, PBKDF2) and kept in this browser only. If you forget the passphrase, they cannot be recovered; just enter them again.</p>

          {!vaultBlob && (
            <form onSubmit={(e) => { e.preventDefault(); void guard(async () => { if (pass !== pass2) throw new Error('Passphrases do not match.'); const k = draft[meta.id]?.trim(); if (!k) throw new Error('Enter an API key.'); await app.saveSecrets({ [meta.id]: k }, pass); setDraft({}); setPass(''); setPass2(''); }, 'Key saved, encrypted.'); }}>
              <div className="field"><label htmlFor="key">{meta.label} API key</label><input id="key" className="input" type="password" autoComplete="off" placeholder={meta.keyHint} value={draft[meta.id] ?? ''} onChange={(e) => setDraft({ ...draft, [meta.id]: e.target.value })} /></div>
              <div className="grid2">
                <div className="field"><label htmlFor="p1">New passphrase (8+ characters)</label><input id="p1" className="input" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} /></div>
                <div className="field"><label htmlFor="p2">Repeat passphrase</label><input id="p2" className="input" type="password" autoComplete="new-password" value={pass2} onChange={(e) => setPass2(e.target.value)} /></div>
              </div>
              <button className="btn pri" type="submit">Encrypt and save</button>
            </form>
          )}

          {vaultBlob && !unlocked && (
            <form onSubmit={(e) => { e.preventDefault(); void guard(async () => { await app.unlock(pass); setPass(''); }, 'Unlocked for this session.'); }}>
              <div className="field"><label htmlFor="pu">Passphrase</label><input id="pu" className="input" type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} /></div>
              <button className="btn pri" type="submit">Unlock</button>
            </form>
          )}

          {vaultBlob && unlocked && (
            <div>
              <p className="small" style={{ margin: '0 0 10px' }}>Unlocked. Saved: {Object.keys(secrets!).filter((k) => secrets![k]).join(', ') || 'none'}.</p>
              <div className="field"><label htmlFor="key2">{secrets![meta.id] ? 'Replace' : 'Add'} {meta.label} key</label><input id="key2" className="input" type="password" autoComplete="off" placeholder={meta.keyHint} value={draft[meta.id] ?? ''} onChange={(e) => setDraft({ ...draft, [meta.id]: e.target.value })} /></div>
              <div className="row">
                <button className="btn pri" onClick={() => void guard(async () => { const k = draft[meta.id]?.trim(); if (!k) throw new Error('Enter an API key.'); await app.saveSecrets({ ...secrets!, [meta.id]: k }); setDraft({}); }, 'Saved.')}>Save key</button>
                {secrets![meta.id] && <button className="btn danger" onClick={() => void guard(async () => { const n = { ...secrets! }; delete n[meta.id]; await app.saveSecrets(n); }, 'Key removed.')}>Remove key</button>}
                <button className="btn" onClick={app.lock}>Lock</button>
              </div>
            </div>
          )}
        </section>
      )}

      {msg && <div className={msg.ok ? 'note' : 'note'} role="status" style={msg.ok ? { color: 'var(--good)', background: 'color-mix(in srgb, var(--good) 10%, transparent)' } : undefined}>{msg.t}</div>}

      <section className="card sq">
        <h3>Privacy</h3>
        <ul className="small muted" style={{ margin: '6px 0 12px', paddingLeft: 18 }}>
          <li>No account, no server, no analytics. This app is static files; the author never receives your data or keys.</li>
          <li>Data is stored in this browser (IndexedDB) and every calculation runs in this page.</li>
          <li>With AI off and no sign-in, the app makes no network requests besides loading itself and the bundled sample.</li>
          <li>Sign-in scripts from Google or Facebook load only when you click Continue, never on page load.</li>
        </ul>
        <button className="btn danger" onClick={() => { if (confirm('Delete everything stored by this app in this browser (data, encrypted keys, settings)?')) void app.wipeAll(); }}>Delete everything on this device</button>
      </section>
    </div>
  );
}

export type { ProviderId };
