# GTM Analytics Copilot

**All your social, ads and web numbers on one page. Ask in plain language, get charts and a takeaway.**

Live: https://gtm-pi-tan.vercel.app

Scope, honestly: social, ads and web analytics with leads tied to content, on the road to a fuller GTM view. No pipeline or revenue coverage is claimed.

Local-first by design. There is no backend, no account and no analytics. Files are read in your browser, stored in IndexedDB on your device, and every calculation runs in the page. The author never receives your data or your keys.

It opens on clearly labelled sample data so it is never an empty page. **Data & import** replaces the sample with your own files.

**Demo build.** The live site is a case-study demo on dummy sample data. Sign-in is not switched on and the Google/Facebook buttons stay greyed out. Do not enter real credentials. File import is the working path.

## Sample data by source

Northwind Analytics is a fictional company. There is one sample dataset per source, each shaped like that platform's real export: Instagram, Facebook, LinkedIn, YouTube (table and chart files), TikTok, X, Meta Ads and GA4, in `public/sample/`. The app opens with all of them loaded together so cross-platform comparison works with zero uploads. Pick a single source in the welcome card or in **Data & import**. Sample files load through the same importer as your own files, and the banner always names the sample on screen. It is not a real account.

## What it does

- **Ask.** "Engagement rate by post, last 2 weeks" sets the report: KPI tiles with change against the previous period, trend and bar charts, best time to post, format mix, hashtags, organic vs paid, platforms side by side, and an all-posts table. Missing metrics show n/a, never 0.
- **Chat.** Ask in plain language and get the takeaway, key numbers and a mini chart in the chat, with a button to the full report. Follow-ups keep context ("only LinkedIn", then "and last month?"), starter questions match the loaded data, and the conversation is remembered on this device. Works offline with the built-in reader; the optional bring-your-own-key AI mode only ever sends your question text. Missing metrics show n/a, never 0.
- **Undo and redo.** A labelled Undo button in the app chrome (Ctrl+Z, Ctrl+Shift+Z for redo) steps back through merges, splits, review answers, tag add/remove, lead moves, plan changes, saved reports and filter or chat changes. The stack is kept on this device. Importing has its own one-step undo in **Data & import**, back to the data you had before.
- **Content identity.** The same post on Instagram, YouTube, TikTok, LinkedIn, Facebook or X is recognised as one content item (title/caption similarity, publish window, video length). Clear matches merge, close calls wait in a review queue, and any source can be split back out. Combined engagements add up; reach and impressions stay per platform and are never summed. The Content tab shows one row per item, the best platform, and the per-source breakdown.
- **Tags.** Auto-tags from the caption (theme, format, hook, call to action, campaign hashtags) plus your own tags per item, ranked across all platforms in the Tags page.
- **Guide and size.** An in-app Guide explains the basics in plain language. Interface size S/M/L/XL in the sidebar, remembered on the device.
- **Planner.** Themes scored from what actually performed, with an expected range for a draft idea. A range, not a single made-up number.
- **Competitors.** Your themes against competitor posts from public data. Competitor figures are labelled as estimates everywhere they appear.
- **Leads.** Leads tied to the content that created them, on a stage board.
- **Saved reports** in the left panel, stored on this device. Export PDF, Excel, interactive HTML or CSV, with the pages, table and columns you pick.
- **Sign in instead of exporting.** Continue with Google reads YouTube and GA4. Continue with Facebook reads Instagram, Facebook pages and Meta Ads. Read-only, in the browser, token forgotten after the read. The site owner switches them on once with two public ids; see [SETUP-SIGN-IN.md](SETUP-SIGN-IN.md). LinkedIn, TikTok and X stay file import.

## Privacy: what leaves this device

| Mode | What leaves |
| --- | --- |
| Default (no API, no sign-in) | Nothing. The app only loads itself and the bundled sample. |
| AI mode (opt-in, your own key) | Only your question text, sent by your browser straight to the provider you chose, to turn it into filters. No rows, titles, numbers or ids. The reply is validated and anything unknown is dropped. |
| Google / Facebook sign-in (opt-in) | Your browser talks to Google or Meta with a read-only token that lives in memory for that read, then is dropped. Their sign-in scripts load only when you click Continue. |
| Meta Ads token (optional) | Sent only to graph.facebook.com. Stored only if you ask, encrypted in the vault. |

Keys you save are encrypted with your passphrase (PBKDF2-SHA256, 310k iterations, AES-GCM-256 via WebCrypto) and kept only in this browser. Settings, then "Delete everything on this device", wipes data, vault, saved reports, plans and preferences.

A strict Content Security Policy in `index.html` allows only the hosts above, plus a local Ollama. There is no server to hold a copy of anything.

## What you can import

The files each platform gives you, as they come. Several at once is fine; each file (and each sheet or zip entry) is matched by its column names, in any order, with banner rows, totals rows, UTF-16, semicolons, EU decimals and German/French Meta Ads headers handled.

| Platform | Export | What is read |
| --- | --- | --- |
| Instagram, Facebook | Meta Business Suite → Insights → Content → Export (CSV) | lifetime per post: views (used as impressions), reach, likes, comments, shares, saves, link clicks, publish time, caption |
| LinkedIn company page | Page analytics → Posts → Export (.xls) | per post incl. Sponsored → paid; the Metrics sheet (account totals) is skipped |
| LinkedIn personal profile | Analytics → Export (.xlsx) | TOP POSTS sheet (impressions, engagements); summary sheets skipped |
| LinkedIn Campaign Manager | Campaign performance, daily (CSV, UTF-16) | paid, per campaign per day: impressions, clicks, reactions, spend, conversions |
| YouTube Studio | Advanced mode → Export current view (.zip) | Table data (lifetime likes, comments, shares) + Chart data (daily views); views are not double counted |
| TikTok | TikTok Studio → Download data (`Video Posts.csv`) | per video incl. year-less dates; account-level files skipped |
| X | analytics.x.com export, and the older Tweet activity export | per post: impressions, engagements, likes, replies, reposts + quotes, clicks |
| Meta Ads Manager | Reports → Export, Day breakdown (CSV/xlsx, any language) | paid per ad per day: impressions, reach, clicks, spend, results |
| GA4 | Pages and screens → Download (CSV) | per page: views (as impressions), users (as reach), key events |
| Unified sheets, competitors, leads | your own workbook with content_id and metric columns | |
| Bright Data samples | X posts; Instagram/Facebook/TikTok comment exports | comments rolled up per post; no impressions, so rates show n/a |
| Bright Data / Apify datasets | Instagram, TikTok, LinkedIn, YouTube, Facebook, X, Reddit posts as JSON, NDJSON/JSON Lines, CSV, Parquet (each also .gz) | per post: likes, comments, shares, saves, plays/views, account; nested fields flattened |
| Sprout, Hootsuite, Buffer, Metricool | post performance export with a Network/Platform column | split into one source per platform |
| Follower counts | e.g. TikTok `Total Followers.csv`, or any Date + Followers (or new followers) file | follower growth per account on the Platforms page |

A metric a file does not have shows **n/a**, never 0. Fixtures for every row above are in `tests/fixtures/exports/` and `tests/fixtures/scrapers/` (the four Bright Data public sample files are kept whole in `tests/fixtures/brightdata/full/`) (built from documented column names; replace them with real exports when you have them).

## First visit, no account

Open the URL: a welcome card offers sign-in, your exports (with where-to-find steps per platform), or the sample first. After a drop it shows a receipt per file: platform, posts, dates, metrics found, what is missing (n/a) and what it unlocks. If one file in a batch is broken, the rest still import and the receipt says which one failed.

## Honest metrics

- Rates are recomputed from summed numerators and denominators, never averaged.
- Reach and impressions cannot be de-duplicated across platforms, so they are never summed in the combined view. The page says so and falls back to per platform.
- Competitor figures are estimates. The planner shows a range.
- Import limits exist so a damaged file cannot freeze the tab: 64 MB per file, 500 files per zip, 256 MB expanded. Real exports sit far below these.

## Architecture

Static Vite + React + TypeScript app. No server functions, no database, no proxy.

| Path | What |
| --- | --- |
| `src/proto/shell.ts`, `src/styles/app.css` | Interface markup and stylesheet (brand guide in `docs/BRAND.md`) |
| `src/proto/engine.ts` | Report behaviour: charts, filters, paging, saved reports, export, planner, leads |
| `src/proto/adapter.ts` | Unified dataset to the shape the interface reads |
| `src/proto/model.ts` | Optional model reader: question text in, validated filters out |
| `src/llm/providers.ts` | Bring-your-own-key providers (Anthropic, OpenAI, Gemini, local Ollama), timeouts, error redaction |
| `src/connectors/` | Google, Facebook and Meta Ads read-only sign-ins; tokens stay in memory, host allowlists on every request |
| `src/data/` | Importers (CSV, Excel, legacy .xls, JSON, NDJSON, Parquet, zip, .gz), normalisation, IndexedDB store |
| `src/core/vault.ts` | Encrypted key vault |
| `src/ui/` | Shell wrapper, welcome and receipts, Data and Settings sheets |

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # import, adapter, vault, model guardrail, connector and hardening tests
npm run build      # typecheck + production build into dist/
```

Optional build-time env vars (public ids only, never secrets): `VITE_GOOGLE_CLIENT_ID`, `VITE_META_APP_ID`. See `.env.example` and [SETUP-SIGN-IN.md](SETUP-SIGN-IN.md).

## Status and limits

Verified by automated tests against export files in the real column layouts (fixtures in `tests/fixtures/`, assertions in `tests/exports.test.ts` and `tests/platform-exports.test.ts`): Meta Business Suite Instagram and Facebook exports, Meta Ads Manager reports (English and German), LinkedIn page analytics (.xls), LinkedIn creator analytics (.xlsx), LinkedIn Campaign Manager (UTF-16), and the YouTube Studio zip (Table data plus Chart data, views counted once, Total rows skipped). Malformed rows are skipped with a note on the import receipt; unrecognised files are skipped with a reason, never guessed.

Not verified live: the Google (YouTube, GA4) and Facebook (Instagram, pages, Meta Ads) sign-in readers and the Meta Ads token connector are tested against mocked API responses only (`tests/connect.test.ts`, `tests/import.test.ts`). No live account has been read end to end yet, and sign-in also needs the owner ids configured and each platform's app review for public use. LinkedIn has no live connector at all: export files only. The same applies to TikTok, X and Webflow.

Also working: saved reports, planner, competitors, leads, four export formats, no-API questions, bring-your-own-key AI questions. No weekly email, white-label, client links or anomaly alerts; scheduled reports would need a server, which this design deliberately does not have.
