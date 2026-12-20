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

## Not yet built

Live API connectors (OAuth/tokens), GA4 and Webflow imports, Planner / Competitors / Leads tabs, saved reports, PDF export.
