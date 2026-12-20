import { useState, type ReactElement } from 'react';
import { connectFacebook, facebookSignOut } from '../connectors/facebook';
import { connectGoogle, googleSignOut } from '../connectors/google';
import { oauthIds, saveOwnIds, type ConnectResult } from '../connectors/oauth';
import type { ImportReport } from '../data/normalize';
import type { AppApi } from '../state';

const G = <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true"><path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.7H9v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z"/><path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.9 10.7a5.4 5.4 0 0 1 0-3.4V5H.9a9 9 0 0 0 0 8l3-2.3z"/><path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.4 1.4l2.6-2.6A9 9 0 0 0 .9 5l3 2.3C4.6 5.2 6.6 3.6 9 3.6z"/></svg>;
const F = <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="#1877F2"/><path fill="#fff" d="M12.3 11.6l.4-2.6h-2.5V7.3c0-.7.4-1.4 1.5-1.4h1.1V3.7s-1-.2-2-.2c-2 0-3.4 1.2-3.4 3.5V9H5.2v2.6h2.2V18a9 9 0 0 0 2.8 0v-6.4h2.1z"/></svg>;

type Src = 'google' | 'meta';
const SOURCES: { id: Src; label: string; icon: ReactElement; covers: string; run: (id: string, days: number) => Promise<ConnectResult & { token?: string }>; out: (token?: string) => void }[] = [
  { id: 'google', label: 'Continue with Google', icon: G, covers: 'YouTube channel and Google Analytics 4', run: (id, d) => connectGoogle(id, d), out: (t) => t && googleSignOut(t) },
  { id: 'meta', label: 'Continue with Facebook', icon: F, covers: 'Instagram, Facebook pages and Meta Ads', run: (id, d) => connectFacebook(id, d), out: () => facebookSignOut() },
];

/** One-click sign-in. Tokens live in this tab only and are dropped as soon as the data is read. */
export function Connect({ app, onDone, compact = false }: { app: AppApi; onDone?: (r: ImportReport) => void; compact?: boolean }) {
  const [ids, setIds] = useState(oauthIds);
  const [busy, setBusy] = useState<Src | null>(null);
  const [days, setDays] = useState(90);
  const [msg, setMsg] = useState<{ src: Src; ok: boolean; text: string; notes: string[] } | null>(null);
  const [own, setOwn] = useState({ google: '', meta: '' });

  const go = async (s: (typeof SOURCES)[number]) => {
    setBusy(s.id); setMsg(null);
    try {
      const r = await s.run(ids[s.id], days);
      s.out(r.token); // the token is not needed after this read, so sign out of the session right away
      const rep = r.tables.length ? await app.connectTables(r.tables) : null;
      const n = rep?.imported.length ?? 0;
      setMsg({ src: s.id, ok: n > 0, text: n ? `Read ${n} source${n > 1 ? 's' : ''}: ${rep!.imported.map((i) => i.table).join(', ')}.` : 'Signed in, but there was nothing to read.', notes: r.notes });
      if (rep && n) onDone?.(rep);
    } catch (e) {
      setMsg({ src: s.id, ok: false, text: e instanceof Error ? e.message : String(e), notes: [] });
    } finally { setBusy(null); }
  };

  return (
    <div className="connect">
      <div className="cbtns">
        {SOURCES.map((s) => (
          <div key={s.id} className="cbox sq">
            <button type="button" className="cbtn sq" disabled={!ids[s.id] || busy !== null} onClick={() => void go(s)}>
              {busy === s.id ? <i className="spinner" /> : s.icon}<span>{s.label}</span>
            </button>
            <span className="small muted">{ids[s.id] ? s.covers : `${s.covers}: not switched on for this site yet`}</span>
          </div>
        ))}
      </div>
      {!compact && (
        <div className="row small muted" style={{ marginTop: 8 }}>
          <label htmlFor="cdays">Read the last</label>
          <select id="cdays" className="input" style={{ width: 'auto', padding: '2px 8px' }} value={days} onChange={(e) => setDays(Number(e.target.value))}>{[30, 90, 180].map((d) => <option key={d} value={d}>{d} days</option>)}</select>
        </div>
      )}
      {msg && (
        <div className={msg.ok ? 'small' : 'note'} role="status" style={{ marginTop: 10 }}>
          {msg.text}
          {msg.notes.length > 0 && <ul className="cnotes">{msg.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        </div>
      )}
      <p className="small muted" style={{ margin: '10px 0 0' }}>
        Read-only. The sign-in window is the platform's own; this site never sees your password. Your browser fetches the numbers directly and forgets the sign-in right after. LinkedIn, TikTok and X do not offer a browser sign-in, so use their exports.
      </p>
      {!compact && (
        <details className="guide" style={{ marginTop: 8 }}>
          <summary className="small">Use your own app ids</summary>
          <p className="cs">For people hosting their own copy. The ids are public; no secret is needed. See SETUP-SIGN-IN.md in the repository.</p>
          <div className="row">
            <input className="input" style={{ flex: 1, minWidth: 200 }} placeholder="Google OAuth client id" value={own.google} onChange={(e) => setOwn({ ...own, google: e.target.value })} />
            <input className="input" style={{ flex: 1, minWidth: 160 }} placeholder="Meta app id" value={own.meta} onChange={(e) => setOwn({ ...own, meta: e.target.value })} />
            <button type="button" className="btn" onClick={() => { saveOwnIds({ google: own.google.trim() || undefined, meta: own.meta.trim() || undefined }); setIds(oauthIds()); }}>Save</button>
          </div>
        </details>
      )}
    </div>
  );
}
