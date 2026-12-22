/**
 * Shared pieces for the one-click sign-ins. Everything runs in this browser: the sign-in popup is the platform's own,
 * the access token stays in memory for this tab only, and every request goes straight from the browser to the platform.
 */
import type { RawTable } from '../data/tables';

export type Get = (url: string) => Promise<unknown>;

/** App ids are public by design (they identify the app, not the person). The site owner sets them at build time; anyone can use their own. */
export interface OAuthIds { google: string; meta: string }
const KEY = 'gtm-oauth-ids';
export function oauthIds(): OAuthIds {
  let own: Partial<OAuthIds> = {};
  try { own = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* storage blocked */ }
  return {
    google: (own.google || import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim(),
    meta: (own.meta || import.meta.env.VITE_META_APP_ID || '').trim(),
  };
}
export function saveOwnIds(ids: Partial<OAuthIds>) {
  try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* storage blocked */ }
}

/** Sign-in reads should fail with a sentence, not hang: cap every platform request. */
export function timeoutSignal(ms = 30_000): AbortSignal {
  const c = new AbortController();
  setTimeout(() => c.abort(new Error('The platform took too long to answer. Try again.')), ms);
  return c.signal;
}

/** Only the two sign-in SDKs may ever be loaded, and only when the person clicks sign in. */
const SDK_HOSTS = ['accounts.google.com', 'connect.facebook.net'];
const loaded = new Map<string, Promise<void>>();
export function loadScript(src: string): Promise<void> {
  const u = new URL(src);
  if (u.protocol !== 'https:' || !SDK_HOSTS.includes(u.hostname)) return Promise.reject(new Error('Refused to load a sign-in script from another site.'));
  if (!loaded.has(src)) {
    loaded.set(src, new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = () => res();
      s.onerror = () => { loaded.delete(src); rej(new Error('Could not load the sign-in window. Check your connection or an ad blocker.')); };
      document.head.appendChild(s);
    }));
  }
  return loaded.get(src)!;
}

/** A GET that sends the token only to the expected host and turns API errors into plain sentences. */
export function bearerGet(token: string, hosts: string[], fetchImpl: typeof fetch = fetch): Get {
  return async (url: string) => {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !hosts.includes(u.hostname)) throw new Error('Refused to send your sign-in to another site.');
    const res = await fetchImpl(url, { headers: { authorization: `Bearer ${token}` }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: timeoutSignal() });
    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number; status?: string } | string };
    if (!res.ok || body.error) {
      const e = typeof body.error === 'string' ? { message: body.error } : body.error ?? {};
      const msg = (e.message ?? `request failed (${res.status})`).slice(0, 180);
      throw Object.assign(new Error(msg), { status: res.status, code: e.code });
    }
    return body;
  };
}

export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const daysAgo = (n: number, from = new Date()) => { const d = new Date(from); d.setUTCDate(d.getUTCDate() - n); return isoDay(d); };

/** One table per source, in the column names the importer already reads. */
export const table = (name: string, columns: string[], rows: Record<string, unknown>[]): RawTable => ({ name, columns, rows });

export interface ConnectResult { tables: RawTable[]; notes: string[] }
