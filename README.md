# GTM Analytics Copilot

A local-first analytics app for go-to-market content. Ask questions about your social, ads and web exports in plain language and get thumbnails, charts and takeaways, **without any server holding your data or credentials**.

The interface is the approved clickable prototype, ported 1:1 (three panels, saved reports on the left, Ask / Planner / Competitors / Leads in the centre, chat on the right, paged views, resizable panels, light/dark). It opens on the bundled sample data so it is never an empty page; **Data & import** replaces the sample with your own files.

## Privacy model

- Static web app. No backend, no accounts, no analytics. The author never receives data or keys.
- Imported files are parsed in the browser and stored in IndexedDB. Report names, plan items, lead stages, theme and panel widths are kept in the browser's localStorage. All maths runs in the page.
- API keys (optional) are encrypted with your passphrase (PBKDF2-SHA256 310k iterations, AES-GCM-256 via WebCrypto) and stored only in your browser.
- **No-API mode is the default.** Questions are read by built-in rules; takeaways come from templates.
- **AI mode (opt-in, bring your own key):** Anthropic, OpenAI, Google Gemini or local Ollama. Your browser calls the provider directly and sends **only the question text** to turn it into filters. No rows, titles, numbers or ids leave the device. The model's JSON is validated and anything unknown is dropped (`src/proto/model.ts`).
- Strict CSP in `index.html`; `connect-src` lists only the supported provider hosts, graph.facebook.com and localhost.
- Settings → "Delete everything on this device" wipes data, vault, preferences and the localStorage keys above.

## Sign in instead of exporting

**Continue with Google** reads your YouTube channel and GA4. **Continue with Facebook** reads Instagram, Facebook pages and Meta Ads. Both are read-only and run in the browser: there is no server and no stored token. The site owner switches them on once with two public ids; see [SETUP-SIGN-IN.md](SETUP-SIGN-IN.md). LinkedIn, TikTok and X stay file import.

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
| Unified sheets, competitors, leads | see `public/sample/mock-data.xlsx` | |
| Bright Data samples | X posts; Instagram/Facebook/TikTok comment exports | comments rolled up per post; no impressions, so rates show n/a |
| Bright Data / Apify datasets | Instagram, TikTok, LinkedIn, YouTube, Facebook, X, Reddit posts as JSON, NDJSON/JSON Lines, CSV, Parquet (each also .gz) | per post: likes, comments, shares, saves, plays/views, account; nested fields flattened |
| Sprout, Hootsuite, Buffer, Metricool | post performance export with a Network/Platform column | split into one source per platform |
| Follower counts | e.g. TikTok `Total Followers.csv`, or any Date + Followers (or new followers) file | follower growth per account on the Platforms page |

A metric a file does not have shows **n/a**, never 0. Fixtures for every row above are in `tests/fixtures/exports/` and `tests/fixtures/scrapers/` (the four Bright Data public sample files are kept whole in `tests/fixtures/brightdata/full/`) (built from documented column names; replace them with real exports when you have them).

## First visit, no account

Open the URL: a welcome card offers to read your exports (with where-to-find steps per platform) or to explore the sample first. After a drop it shows a receipt per file: platform, posts, dates, metrics found, what is missing (n/a) and what it unlocks. No sign-in, no key, no cookie banner. Nothing is uploaded.

## What the report shows

- KPI tiles with change against the previous equal-length period and a daily sparkline; a dashed previous-period overlay on the trend chart; panels or one indexed overlay.
- "Your median" reference lines, vs-median badges, and a percentile against your own history (20+ posts).
- Insights: best time to post (weekday × hour, cells under 3 posts greyed), format mix, hashtag/keyword table, organic vs paid.
- Platforms side by side with sparklines (totals leave out reach), and an All posts table with keyword filter, sort by any metric, totals row.
- Click a bar, row or dot to highlight it on every chart; enlarge any chart or table; sort-by dropdown.
- Export PDF, Excel, interactive HTML (choose the pages) or CSV (choose table and columns).
- Planner with notes per idea; competitor side by side (labelled estimates); empty states with templates for competitors and leads.

## Honest metrics

- Rates are recomputed from summed numerators and denominators, never averaged.
- Reach and impressions can't be de-duplicated across platforms, so they are never summed in the combined view (the page says so and falls back to per platform).
- Competitor figures are labelled as estimates. The planner shows a range, not a single made-up number.

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # import, adapter, vault, model-guardrail and Meta connector tests
npm run build      # typecheck + production build into dist/
```

## Layout

| Path | What |
| --- | --- |
| `src/proto/shell.ts`, `src/styles/app.css` | The prototype's markup and stylesheet |
| `src/proto/engine.ts` | The prototype's behaviour (charts, filters, paging, reports, export, planner, leads), driven by your data |
| `src/proto/adapter.ts` | Unified dataset to the shape the interface reads |
| `src/proto/model.ts` | Optional model reader (question text in, validated filters out) |
| `src/data/exports.ts` | Real platform exports: header synonyms, platform detection, number/date parsing |
| `src/data/normalize.ts`, `tables.ts`, `xls.ts`, `zip.ts` | Files (CSV, xlsx, legacy .xls, zip) to the unified schema |
| `src/core/vault.ts`, `themes.ts`, `types.ts` | Encrypted secrets, theme vocabulary, schema |
| `src/connectors/meta.ts` | Meta Ads with your own `ads_read` token |
| `src/ui/` | Shell wrapper, welcome and receipts, Data and Settings sheets |

## Not yet built

Live LinkedIn / TikTok / Webflow connectors (file import works), weekly summary email, white-label, client links, anomaly alerts. The Meta connector has only been tested against a mocked API. Scheduled report emails (need a server).
