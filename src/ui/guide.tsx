import { METRIC_FIELDS, PLATFORM_LABEL } from '../core/types';
import type { ImportReport } from '../data/normalize';

/** Where each platform hides its export. Menu names drift, so every step names the screen, not a pixel. */
export const SOURCES: { id: string; name: string; file: string; steps: string }[] = [
  { id: 'instagram', name: 'Instagram and Facebook', file: 'CSV', steps: 'Meta Business Suite → Insights → Content → pick the date range → Export data → Content, CSV. One file per account; drop both.' },
  { id: 'linkedin', name: 'LinkedIn company page', file: '.xls', steps: 'Page admin view → Analytics → Posts → Export → choose up to 365 days. Drop the .xls as it is.' },
  { id: 'linkedin', name: 'LinkedIn personal profile', file: '.xlsx', steps: 'Your profile → Analytics → Post impressions → Export. The TOP POSTS sheet is read; DISCOVERY and the others are summaries.' },
  { id: 'linkedin', name: 'LinkedIn Campaign Manager', file: 'CSV', steps: 'Campaign Manager → Campaigns → Export → Campaign performance, time breakdown Daily.' },
  { id: 'youtube', name: 'YouTube Studio', file: '.zip', steps: 'YouTube Studio → Analytics → Advanced mode → Content → Export current view → Comma-separated values. Drop the .zip without unpacking it.' },
  { id: 'tiktok', name: 'TikTok', file: 'CSV', steps: 'TikTok Studio on a computer → Analytics → Content → Download data. Video Posts.csv has the per-video numbers.' },
  { id: 'x', name: 'X (Twitter)', file: 'CSV', steps: 'analytics.x.com → Content → Export data (or the older Tweet activity → Export data → By Tweet).' },
  { id: 'meta_ads', name: 'Meta Ads Manager', file: 'CSV or .xlsx', steps: 'Ads Manager → Reports → Export table data, with Breakdown → By time → Day. Any language works.' },
  { id: 'tiktok', name: 'Follower counts', file: 'CSV', steps: 'TikTok Studio → Analytics → Followers → Download data (Total Followers.csv), or any file with a Date and a Followers column. Shown as follower growth on the Platforms page.' },
  { id: 'x', name: 'Bright Data or Apify datasets', file: 'JSON, NDJSON, CSV, Parquet, .gz', steps: 'Download the dataset or snapshot as it comes (posts or comments, any platform). Bright Data: Snapshot → Download. Apify: Run → Storage → Export. Nested fields are read without unpacking.' },
  { id: 'instagram', name: 'Sprout, Hootsuite, Buffer, Metricool', file: 'CSV or .xlsx', steps: 'Export the post performance report. One file with a Network or Platform column is split per platform.' },
  { id: 'website', name: 'Google Analytics 4', file: 'CSV', steps: 'Reports → Engagement → Pages and screens → Share this report → Download file → CSV.' },
];

const LABEL: Record<string, string> = { impressions: 'impressions', reach: 'reach', engagements: 'engagements', likes: 'likes', comments: 'comments', shares: 'shares', saves: 'saves', clicks: 'clicks', video_views: 'video views', spend: 'spend', conversions: 'conversions' };

/** What a set of found metrics lets the person do. */
function unlocks(found: Set<string>): string[] {
  const u: string[] = [];
  if (found.has('impressions') && found.has('engagements')) u.push('engagement rate');
  if (found.has('impressions') && found.has('clicks')) u.push('click-through rate');
  if (found.has('spend')) u.push('spend and cost per result');
  if (found.has('video_views')) u.push('video views');
  if (!u.length && found.size) u.push('counts per post');
  return u;
}

export function SourceGuide({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? 'guide compact' : 'guide'}>
      {SOURCES.map((s) => (
        <details key={s.name}>
          <summary><i className="dot" style={{ background: `var(--c-${s.id}, var(--accent))` }} />{s.name}<span className="muted small"> · {s.file}</span></summary>
          <p className="cs">{s.steps}</p>
        </details>
      ))}
    </div>
  );
}

/** Per-file receipt: what was read, which metrics came with it, and what is missing (shown as n/a, never 0). */
export function Receipt({ report }: { report: ImportReport }) {
  return (
    <div className="receipt">
      {report.imported.map((i, k) => {
        const found = new Set(i.metrics ?? []);
        const missing = METRIC_FIELDS.filter((m) => !found.has(m) && m !== 'spend' && m !== 'conversions');
        const plat = i.platform ? PLATFORM_LABEL[i.platform as keyof typeof PLATFORM_LABEL] ?? i.platform : i.source.replace(/_/g, ' ');
        const u = unlocks(found);
        return (
          <div className="rcpt sq" key={i.table + k}>
            <div className="rh"><span className="ok">✓</span><b>{i.table}</b><span className="muted small">{plat}{i.why ? ` · ${i.why}` : ''}</span></div>
            <div className="rb small">
              {i.posts ? <span>{i.posts} post{i.posts === 1 ? '' : 's'}</span> : <span>{i.rows} rows</span>}
              {i.from && <span>{i.from === i.to ? i.from : `${i.from} to ${i.to}`}</span>}
              {found.size > 0 && <span>Found: {[...found].map((m) => LABEL[m] ?? m).join(', ')}</span>}
              {found.size > 0 && missing.length > 0 && <span className="muted">Not in this file, shown as n/a: {missing.map((m) => LABEL[m]).join(', ')}</span>}
              {u.length > 0 && <span>Unlocks: {u.join(', ')}</span>}
            </div>
            {(i.notes ?? []).map((n) => <div className="muted small" key={n}>{n}</div>)}
          </div>
        );
      })}
      {report.skipped.map((s) => (
        <div className="rcpt skip sq" key={s.table}>
          <div className="rh"><span className="no">–</span><b>{s.table}</b><span className="muted small">Skipped: {s.reason}</span></div>
        </div>
      ))}
      {report.warnings.map((w) => <div className="note" key={w} style={{ marginTop: 8 }}>{w}</div>)}
    </div>
  );
}
