# GTM Analytics Copilot

A local-first analytics app for go-to-market content. Ask questions about your social, ads and web exports in plain language and get charts, top-content thumbnails and takeaways, **without any server holding your data or credentials**.

## Privacy model

- Static web app. No backend, no accounts, no analytics. The author never receives data or keys.
- Imported files are parsed in the browser, stored in IndexedDB, and queried locally with DuckDB-WASM.
- API keys (optional) are encrypted with your passphrase (PBKDF2-SHA256 310k iterations, AES-GCM-256 via WebCrypto) and stored only in your browser. Decrypted keys live in memory while unlocked.
- **No-API mode is the default.** Questions are parsed by built-in rules; takeaways come from templates.
- **AI mode (opt-in, bring your own key):** Anthropic, OpenAI, Google Gemini or local Ollama. Your browser calls the provider directly. The model gets your question text, and for takeaways only aggregated numbers (no rows, titles, links or ids; see `buildAggregatePayload`). Model output is validated and coerced into a safe filter set before use.
- Strict CSP in `index.html`; `connect-src` lists only the supported provider hosts and localhost (Ollama).
- Settings → "Delete everything on this device" wipes data, vault and preferences.

## Honest metrics

- Rates (engagement rate, CTR, CPC, CPA, ...) are recomputed from summed numerators/denominators, never averaged.
- Reach can't be de-duplicated across platforms, so it is never summed in the combined view (the UI says so).

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests, incl. SQL executed against the mock workbook via DuckDB
npm run build      # typecheck + production build into dist/
```

Click **Data → Load sample workbook** to try it with `public/sample/mock-data.xlsx`.

## Layout

| Path | What |
| --- | --- |
| `src/core/filters.ts` | `FilterSet` and `filterSetToSQL` (whitelisted identifiers, escaped literals) |
| `src/core/metrics.ts` | Metric registry (SQL, units, combinability) |
| `src/core/nlp.ts` | Rule-based question parser (no-API mode) |
| `src/core/takeaways.ts` | Templated takeaways |
| `src/core/vault.ts` | Passphrase-encrypted secrets |
| `src/data/normalize.ts` | Platform exports to unified schema (IG, LinkedIn, YouTube, Meta Ads, unified CSV) |
| `src/data/engine.ts` | DuckDB-WASM engine |
| `src/llm/` | Provider adapters + aggregate-only payloads |
| `src/ui/` | Three-panel shell, Ask / Data / Settings |

## Features (per the PRD)

- **Ask:** four pages (Overview, Charts, All posts, Summary); up to 4 metrics at once; headline tiles with change vs the previous period; editable report title, Save / Save as new; export to PDF (print), Excel (one sheet per table) or a static HTML report; chat to filters to answer; editable chips; per-platform/combined toggle; click a thumbnail to focus the charts; in combined view cross-posts merge into one card via `content_group_id`.
- **Saved reports:** save a view, re-run it from the sidebar, export/import as JSON.
- **Planner:** what worked by theme/format, a calendar, and an expected engagement *range* (p25..p75 of similar past posts, refuses below 3 posts), plus evidence-based nudges.
- **Competitors:** you vs competitor estimates by theme/format/platform; gaps; manual entry. Always labelled as estimates.
- **Leads:** board (New, Contacted, Qualified, Won, Lost), source roll-up, CSV export (formula-safe).
- **Live connector:** Meta Ads with your own `ads_read` token, called straight from the browser (token in a header, never in the URL; pagination never leaves graph.facebook.com). Token can be kept in the encrypted vault.

## Not yet built

GA4 / LinkedIn / YouTube / Webflow live connectors (file import works), weekly summary email, PDF export, white-label, shareable client links, anomaly alerts. The Meta connector has unit tests with a mocked API but has not been run against the real Graph API.
