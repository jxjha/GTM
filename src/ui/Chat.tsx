import { useEffect, useRef, useState } from 'react';
import type { AppApi } from '../state';

const SUGGESTIONS = ['Which platform has the best engagement rate?', 'Top 5 posts by clicks, last 14 days', 'Engagement trend over time, combined', 'Paid: cost per conversion by format', 'Worst performing reels last week'];

export function Chat({ app, onClose }: { app: AppApi; onClose?: () => void }) {
  const [q, setQ] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [app.chat]);
  const submit = (text: string) => { if (text.trim() && !app.busy) { void app.ask(text); setQ(''); } };
  return (
    <aside className="panel sq chat-panel" aria-label="Ask">
      <div className="ch-head row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <div><b>Ask your data</b><span>{app.aiActive ? 'Your model + local queries' : 'Built-in rules, no API needed'}</span></div>
        {onClose && <button className="btn chat-close" onClick={onClose}>Close</button>}
      </div>
      <div className="thread" aria-live="polite">
        {app.chat.length === 0 && <p className="muted small">Ask in plain words, e.g. “which format gets the best engagement on LinkedIn?”. I’ll show what I understood so you can check it.</p>}
        {app.chat.map((m) => m.role === 'user' ? (
          <div key={m.id} className="msg u sq">{m.text}</div>
        ) : (
          <div key={m.id} className="msg a">
            {!!m.steps?.length && <div className="steps sq">{m.steps.map((s) => <div className="step" key={s}>{s}</div>)}</div>}
            {m.pending ? <span className="muted small"><i className="spinner" /> Working…</span> : m.text}
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="ch-foot">
        <div className="sugg">{SUGGESTIONS.slice(0, app.chat.length ? 2 : 5).map((s) => <button key={s} className="sq" onClick={() => submit(s)} disabled={app.busy}>{s}</button>)}</div>
        <form className="composer sq" onSubmit={(e) => { e.preventDefault(); submit(q); }}>
          <label className="sr" htmlFor="q">Question</label>
          <input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about your content…" autoComplete="off" maxLength={300} />
          <button className="btn pri" type="submit" disabled={app.busy || !q.trim()}>Ask</button>
        </form>
      </div>
    </aside>
  );
}
