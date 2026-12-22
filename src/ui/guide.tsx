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

/** Shown wherever a person might reach for real credentials. */
export function DemoNote() {
  return (
    <p className="demo-note" role="note">
      <b>Demo build.</b> GTM Analytics Copilot here is a case-study demo running on dummy sample data. Sign-in is not switched on, so the Google and Facebook buttons stay greyed out. <b>Do not enter your real credentials anywhere.</b> File import works: exports are read in your browser and never uploaded.
    </p>
  );
}

/** Plain-language guide to the basics. */
export function GuideView() {
  return (
    <div className="canvas guide-body">
      <h1 className="h1">Guide</h1>
      <p className="sub">GTM Analytics Copilot in plain language. Five minutes, no jargon.</p>
      <DemoNote />
      <h3>What GTM Analytics Copilot does</h3>
      <p>GTM Analytics Copilot puts your social numbers from every platform into one place and answers questions about them. The same post on Instagram, YouTube, TikTok, LinkedIn, Facebook and X counts as one post, with each platform shown underneath. That is the whole idea: one post, every platform.</p>
      <p>Scope, honestly: this covers social, ads and web analytics, with leads tied to content. It is on the road to a fuller GTM view. It does not claim pipeline or revenue coverage it does not have.</p>
      <h3>Sample data or your data</h3>
      <p>The app opens on sample data for Northwind Analytics, a fictional company. A banner at the top says so. Nothing on screen is a real account. To see your own numbers, open Data and import and drop in the export files each platform gives you. Your files replace the sample.</p>
      <h3>How to import</h3>
      <p>Each platform hides its export in a different menu. These are the exact paths:</p>
      <SourceGuide />
      <p>Drop several files at once. Each file is matched by its column names, and a receipt shows what was read and what is missing. A metric a file does not have shows as n/a, never as 0.</p>
      <h3>One post, every platform</h3>
      <p>Open the Content tab. GTM Analytics Copilot recognises the same post across platforms by its title and caption, when it was published, and video length where the file says. Clear matches merge on their own. Close calls wait in a short review queue: you tap Same post or Different, and the answer is remembered. Any source can be split back out, so merging is never final.</p>
      <p>Engagements add up across platforms. Reach and impressions do not, because the same person can see a post twice. Those stay per platform, always.</p>
      <h3>Tags</h3>
      <p>Tags are added for you from the caption: theme, format, hook, call to action and campaign hashtags. You can add your own tag on any content item in the Content tab. The Tags page ranks every tag across all platforms together, so you can see what kind of post actually works, not just where.</p>
      <h3>Chat</h3>
      <p>Open Chat and ask in plain language, for example "engagement rate by post, last 2 weeks" or "combined clicks, organic only". The answer shows the takeaway, the key numbers and a small chart, with a button to open the full report. Follow-ups keep context: after a question, "only LinkedIn" and then "and last month?" refine the same report instead of starting again. The starter questions match the data you have loaded, and the conversation is remembered on this device until you clear it.</p>
      <p>No account or API key is needed. Questions are read on this device by built-in rules, so chat works offline on the sample data. If you add your own API key in Settings, only your question text is sent to your chosen provider to read it. Your numbers, titles and rows never leave this device. The key is optional, stored encrypted in the vault, and never required. Do not enter real account credentials anywhere in this demo.</p>
      <h3>Undo</h3>
      <p>Made a change you did not mean? The Undo button at the top steps back, and its label says what it will undo. It covers merging and splitting content, marking posts as different, adding and removing tags, moving leads, plan changes, saved reports and filter or chat changes. Ctrl+Z works too, and Redo steps forward again. Importing files has its own undo in Data and import: one step back to the data you had before.</p>
      <h3>Size and theme</h3>
      <p>If the interface feels small, use the Size control in the sidebar: S, M, L or XL. Your choice is remembered on this device. The theme buttons next to it switch between light, dark and matching your system.</p>
      <h3>Privacy</h3>
      <p>There is no server and no account. Files are read in your browser, stored on this device, and every calculation runs in the page. Nothing is uploaded, and the author never receives your data. Delete everything any time in Data and import.</p>
      <h3>About this demo</h3>
      <p>This is a demo and case-study build. The numbers you see first are dummy data. Sign-in with Google or Facebook is built but not switched on for this site, which is why those buttons are greyed out. Do not enter real credentials anywhere. File import is the working path, and it is safe to try with your own exports because they never leave your browser.</p>
    </div>
  );
}
