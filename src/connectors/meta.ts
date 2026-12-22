import type { RawTable } from '../data/tables';

/**
 * Meta Ads connector. Runs in the browser with the user's own access token (read-only `ads_read`).
 * The token goes only to graph.facebook.com, is never logged, and is never persisted unless the user saves it into the encrypted vault.
 */
const GRAPH = 'https://graph.facebook.com/v21.0';
const HOST = 'graph.facebook.com';
const FIELDS = 'ad_id,ad_name,campaign_name,adset_name,impressions,reach,clicks,inline_link_clicks,spend,actions,account_currency';

export interface MetaOptions {
  accountId: string;
  token: string;
  since: string;
  until: string;
  fetchImpl?: typeof fetch;
  maxPages?: number;
}

type Action = { action_type?: string; value?: string };
const CONVERSION = /^(lead|offsite_conversion\..*|onsite_conversion\.lead.*|purchase|complete_registration)$/;

export const conversionsOf = (actions: Action[] | undefined) =>
  (actions ?? []).filter((a) => CONVERSION.test(a.action_type ?? '')).reduce((s, a) => s + (Number(a.value) || 0), 0);

export function validateAccountId(id: string): string {
  const n = id.trim().replace(/^act_/, '');
  if (!/^\d{5,20}$/.test(n)) throw new Error('Ad account id should be digits only (e.g. 1234567890 or act_1234567890).');
  return n;
}

export async function fetchMetaAds(o: MetaOptions): Promise<RawTable> {
  const id = validateAccountId(o.accountId);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.since) || !/^\d{4}-\d{2}-\d{2}$/.test(o.until)) throw new Error('Dates must be YYYY-MM-DD.');
  if (!o.token.trim()) throw new Error('Enter an access token.');
  const f = o.fetchImpl ?? fetch;
  const params = new URLSearchParams({ level: 'ad', fields: FIELDS, time_increment: '1', time_range: JSON.stringify({ since: o.since, until: o.until }), limit: '500' });
  let url: string | undefined = `${GRAPH}/act_${id}/insights?${params}`;
  const rows: Record<string, unknown>[] = [];
  for (let page = 0; url && page < (o.maxPages ?? 20); page++) {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(new Error('Meta took too long to answer. Try again.')), 30_000);
    const res: Response = await f(url, { headers: { authorization: `Bearer ${o.token.trim()}` }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal }).finally(() => clearTimeout(timer));
    const body = (await res.json().catch(() => ({}))) as { data?: Record<string, unknown>[]; paging?: { next?: string }; error?: { message?: string; code?: number } };
    if (!res.ok || body.error) {
      const code = body.error?.code;
      throw new Error(code === 190 ? 'Meta rejected the token (expired or invalid). Create a new one and try again.' : `Meta API error${code ? ` ${code}` : ` ${res.status}`}: ${(body.error?.message ?? 'request failed').slice(0, 160)}`);
    }
    for (const r of body.data ?? []) {
      rows.push({
        ad_id: r.ad_id, campaign_name: r.campaign_name ?? r.ad_name, adset_name: r.adset_name, date_start: r.date_start, media_type: 'AD',
        impressions: Number(r.impressions) || 0, reach: Number(r.reach) || 0, clicks: Number(r.clicks) || 0, inline_link_clicks: Number(r.inline_link_clicks) || 0,
        spend: Number(r.spend) || 0, actions: conversionsOf(r.actions as Action[] | undefined), video_views: 0, currency: r.account_currency ?? 'EUR',
      });
    }
    const next: string | undefined = body.paging?.next;
    // never follow a pagination link to another host: it would carry the token with it
    url = next && new URL(next).protocol === 'https:' && new URL(next).hostname === HOST ? next : undefined;
  }
  return { name: `Meta Ads act_${id}`, columns: ['ad_id', 'campaign_name', 'adset_name', 'date_start', 'media_type', 'impressions', 'reach', 'clicks', 'inline_link_clicks', 'spend', 'actions', 'video_views', 'currency'], rows };
}
