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

## What you can import

CSV or Excel. Each file or sheet is matched by its column names:

| Source | Shape | Notes |
| --- | --- | --- |
| Instagram, LinkedIn, YouTube, Meta Ads exports | one row per post per day | the platform's own field names |
| Unified sheets, post mapping, competitors, leads | see `public/sample/mock-data.xlsx` | |
| X (Twitter) posts, as in Bright Data's public samples | one row per post | views = impressions; account names are not imported |
| Instagram / Facebook / TikTok **comment** exports (same samples) | one row per comment | rolled up to one post per `post_id`; no impressions, so rates show 0 (comments and likes work) |

Checked against `github.com/luminati-io/Social-media-dataset-samples` (trimmed excerpts in `tests/fixtures/brightdata/`).

## First visit, no account

Open the URL: it shows the sample data straight away, no sign-in, no key, no cookie banner. **Data & import** has per-platform export instructions and accepts several raw files at once. Nothing is uploaded.

Borrowed from established social analytics tools, kept in the prototype's look: headline tiles with change against the previous equal period and a daily sparkline (Sprout Social, Metricool, Buffer), a trend sparkline per post in the table (Sprout's post table), best / average / least benchmark lines (Hootsuite-style benchmarking), one colour per metric across tiles, bars, lines and table headers.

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
| `src/data/normalize.ts`, `tables.ts` | Platform exports to the unified schema |
| `src/core/vault.ts`, `themes.ts`, `types.ts` | Encrypted secrets, theme vocabulary, schema |
| `src/connectors/meta.ts` | Meta Ads with your own `ads_read` token |
| `src/ui/` | Shell wrapper plus Data and Settings sheets |

## Not yet built

Live GA4 / LinkedIn / YouTube / Webflow connectors (file import works), weekly summary email, white-label, client links, anomaly alerts. The Meta connector has only been tested against a mocked API. Asked for in the PRD chat after the prototype was last built, and not in the prototype either: sort dropdown, export page picker, enlarge-a-chart view, planner notes, cross-chart click highlighting.
