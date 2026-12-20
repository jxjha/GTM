# GTM Copilot: brand and UI guidelines

Use this file to build any screen, page or tool that looks and feels like GTM Copilot. It is taken from the live app's stylesheet (`src/styles/app.css`), which came 1:1 from the approved prototype. Hand it to Claude or any design or code tool with the instruction: *"Follow these guidelines exactly. Use the tokens, not new values."*

---

## 1. Personality

| Trait | What it means on screen |
| --- | --- |
| Calm | Airy layout, one soft accent colour, no gradients except post thumbnails, no heavy shadows. |
| Honest | A missing number shows **n/a**, never 0. Every chart says what it measures and over which dates. |
| Private | Copy says "on this device" and "no data left this device". No sign-up walls. |
| Plain | Sentence case everywhere. Short labels. No jargon without a tooltip. |

Feels like: a native macOS or iOS app crossed with a quiet analytics notebook.

---

## 2. Colour tokens

Always use these as CSS variables. Never hard-code a hex value in a component.

### Core (light)
| Token | Hex | Use |
| --- | --- | --- |
| `--bg` | `#FBFBFD` | Page background |
| `--surface` | `#FFFFFF` | Cards, panels, inputs, buttons |
| `--ink` | `#1D1D1F` | Primary text |
| `--muted` | `#6E6E73` | Secondary text, labels, inactive tabs |
| `--line` | `#E8E8ED` | Borders, dividers, segmented-control tracks |
| `--accent` | `#5B5BD6` | The single brand colour: primary buttons, focus, active state, logo mark |
| `--accent-soft` | `#EEEEFB` | User chat bubbles, highlight chips, percentile pills |
| `--good` | `#2E9E6B` | Positive change |
| `--warn` | `#C77D1A` | Negative change, unsaved state, cautions (amber, never red) |

### Core (dark)
| Token | Hex |
| --- | --- |
| `--bg` | `#0E0E10` |
| `--surface` | `#1A1A1D` |
| `--ink` | `#F5F5F7` |
| `--muted` | `#A1A1A6` |
| `--line` | `#2C2C30` |
| `--accent` | `#8B8BF0` |
| `--accent-soft` | `#26264A` |
| `--good` | `#4CC38A` |
| `--warn` | `#E3A24A` |

Dark mode follows the system by default (`prefers-color-scheme`). A three-way toggle (system, light, dark) sets `data-theme="light|dark"` on `<html>`.

### Metric series (charts with several metrics)
| Token | Light | Dark |
| --- | --- | --- |
| `--m1` | `#5B5BD6` | `#8B8BF0` |
| `--m2` | `#0E9F8E` | `#2CC4B0` |
| `--m3` | `#E0900B` | `#F0A93A` |
| `--m4` | `#6BA32A` | `#8BC34A` |

### Platform colours (one per source, used for dots, lines and chip borders)
| Platform | Light | Dark |
| --- | --- | --- |
| Instagram | `#A21CAF` | `#D26BE0` |
| LinkedIn | `#2867B2` | same |
| YouTube | `#E0352B` | same |
| Meta Ads | `#1877F2` | same |
| Facebook | `#B45309` | `#E59A4C` |
| TikTok | `#0D9488` | `#2DD4BF` |
| X | `#52525B` | `#A1A1AA` |
| Threads | `#3F3F46` | `#D4D4D8` |
| Reddit | `#EA580C` | `#FB923C` |
| Pinterest | `#BE123C` | `#FB7185` |
| Website / GA4 | `#4D7C0F` | `#A3E635` |
| Webflow | `#4353FF` | same |

Rules:
- Use colour to identify a series, not to decorate. A platform is always shown with its dot (●) next to its name.
- Up is `--good` and down is `--warn`. Never use red for "worse", because a drop is not an error.
- Text on `--accent` is always white (`#fff`).

---

## 3. Typography

```css
--font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Helvetica Neue", system-ui, sans-serif;
```

| Role | Size | Weight | Notes |
| --- | --- | --- | --- |
| Report title | 24px | 600 | letter-spacing −0.015em, editable inline |
| Card title (h3) | 15–16px | 600 | letter-spacing −0.01em, `text-wrap: balance` |
| Body | 15px | 400 | line-height 1.5 |
| Chat text | 14px | 400 | line-height 1.55 |
| Controls, chips, table cells | 13–13.5px | 400–500 | |
| Labels, sub-lines, table headers | 12–12.5px | 500 (headers) | colour `--muted` |
| Tiny pills | 10–11px | 600 | |
| KPI value | 20px | 600 | |

- All numbers use `font-variant-numeric: tabular-nums` (class `.num`).
- Headings use weight 600 only. Never bold body paragraphs. Bold only the key number in a sentence.
- Sentence case for everything: buttons, tabs, titles ("Save as new", not "Save As New").
- Turn on `-webkit-font-smoothing: antialiased`.

---

## 4. Shape, space and depth

### Squircle corners
Every surface uses a superellipse corner where the browser supports it, with a rounded fallback:

```css
.sq{border-radius:var(--r,20px)}
@supports (corner-shape:squircle){.sq{corner-shape:squircle;border-radius:calc(var(--r,20px)*1.7)}}
```

| Element | `--r` |
| --- | --- |
| Main panels (centre, chat) | 22px |
| Cards | 20px |
| Composer | 18px |
| User chat bubble, empty states | 16px |
| KPI tiles, segmented tracks, step lists | 14px |
| Buttons, chips, selects, list rows | 12px |
| Small chips, inner segment buttons | 10px |
| Pills, toggles, page dots, toasts | 99px (full) |

### Spacing
- Base steps: 2, 4, 6, 8, 10, 12, 16, 20, 24, 28, 36 px.
- Card padding: 24px (18px on screens 640px wide or less).
- App shell gap and outer padding: 12px.
- Reading column: max 880px wide, with 36px side padding.
- Gap from the filter bar to the content: 28px.

### Depth
- Borders do the work: `1px solid var(--line)`.
- Shadows only for "raised selected" states: `0 1px 2px rgba(0,0,0,.08–.12)`.
- The composer gets a faint lift: `0 2px 12px rgba(0,0,0,.04)`.
- No other shadows, glows or blurs.

---

## 5. Layout

Desktop is a three-column app shell:

```
┌──────────┬──────────────────────────────┬───────────────┐
│ Sidebar  │ Centre panel (report canvas) │ Chat panel    │
│ 264px    │ flexible                     │ 400px         │
│ brand    │ tabs (segmented, centred)    │ title + sub   │
│ + New    │ report title · Save · Export │ thread        │
│ reports  │ filter bar                   │ suggestions   │
│ ...      │ pages of cards               │ composer      │
│ Data     │ page dots (1 · Overview ...) │               │
│ Settings │                              │               │
│ theme    │                              │               │
└──────────┴──────────────────────────────┴───────────────┘
```

- The sidebar has no background. The centre and chat panels are `--surface` with a `--line` border and radius 22px.
- Pages inside a report are switched with page dots at the bottom (`1 · Overview`, `2 · Charts` ...), not by long scrolling.
- At 1180px wide or less: one column. The sidebar and chat become drawers behind an icon button and a scrim.
- At 640px wide or less: tighter padding, three thumbnails per row, smaller type in tables.

---

## 6. Components

### Buttons
| Kind | Style |
| --- | --- |
| Primary | `background: var(--accent); color: #fff; border: 0; padding: 8px 16px (11px 20px large); radius 12; weight 500` |
| Secondary | `background: var(--surface); border: 1px solid var(--line); same padding` |
| Disabled | `opacity: .45; cursor: default` |
| Hover (secondary, chips) | Border turns `--accent`, text turns `--ink` |

One primary button per area. Labels are verbs: "Save", "Open my dashboard", "Add it in Data & import".

### Segmented control (tabs, view switches, theme toggle, page dots)
- The track is `--line` with 3–4px padding.
- Each option is transparent with `--muted` text.
- The selected option is `--surface` with `--ink` text and the small shadow.
- Animate background and colour over 0.2s.

### Chips
- **Suggestion chip:** surface, line border, muted 12–13px text, radius 12. Hover turns the border accent.
- **Platform filter chip (`.pf`):** coloured dot plus name. Pressed shows the border in the platform colour. Unpressed is at 55% opacity.
- **Toggle chip (`.tchip`):** small, radius 10, used for "Previous period" and "Most first".
- **Highlight chip:** accent border, accent-soft fill, ends with ✕ to clear.

### Select (`.fsel`)
A bordered pill with a muted label and the value next to it: `Range  Last 14 days ▾`.

### Cards
`.card.sq`: surface, line border, radius 20, padding 24. Each card has:
1. a title (h3, 600);
2. a sub-line (`.sub`, muted, 12.5px) that says what is measured and over which dates;
3. the content;
4. optionally an enlarge button (↗) that appears top right on hover.

### KPI tiles
A small card (radius 14, padding 10/12) holding:
- the label (11.5px muted);
- the value (20px, 600);
- a footer with the change (`+4.2%` in `--good`, or `−0.22 pts` in `--warn`) and a sparkline (84×22, 1.6px stroke).

Under the tiles goes the caption "Change vs the previous 14 days".

### Tables (`.tbl`)
- Full width, 13.5px.
- Headers are muted, 12px, weight 500, left-aligned, with no background.
- Rows have a 1px top border (`--line`) and 11px vertical padding.
- Numbers are right-aligned (`.num`), with the main value in bold.
- Totals go in a `tfoot` labelled "All selected".
- Paging uses ‹ › buttons with "2/5" in between.
- Change values show inline after the number.

### Pills
- Percentile: `Top 10%` in a 10px, 600-weight, accent-soft pill.
- Status: `.pill.up` uses good at 16% opacity with good text. `.pill.dn` uses warn at 18% opacity with warn text.

### Post thumbnails
- 128px high (76px compact).
- Gradient `linear-gradient(145deg, hsl(h 62% 52%), hsl(h+38 58% 38%))`, with the hue taken from the content group.
- White text, platform and media badges at the top, the title at the bottom (clamped to 2 lines).
- Below: the metric label, the value, and "+234% vs med." in good or warn.

### Chat panel
- Header: bold title "Ask your data" and the muted sub-line "Your question sets the report. Maths run on this device."
- **User message:** right-aligned, accent-soft bubble, radius 16, 14px, max 88% wide.
- **Assistant message:** plain text, no bubble. Show a step list first: a bordered box with ✓ rows such as "Read your question" and "Ran on this device", each with a muted detail line.
- **Suggestions:** a "Try asking" label, then chips.
- **Composer:** a surface input, radius 18, with a soft shadow and a round accent send button (↑).
- A new report clears the thread and shows the greeting again.

### Empty states
- A dashed `--line` border, `--bg` fill, radius 16.
- A heading that says what is missing, one paragraph on how to get it, and two buttons: "Download a template" and "Add it in …".

### Toasts
- A dark pill at the bottom centre (`--ink` background, `--bg` text, 13px).
- Fades and slides up over 0.2s. Short past-tense text: "Report saved".

### Focus
- Focus: `outline: 2px solid var(--accent); outline-offset: 2px` on `:focus-visible`.

### Motion (Apple Human Interface Guidelines principles)
Motion only explains a change: where a page came from, what just opened, what was pressed. If it explains nothing, leave it out.

| Principle | Rule |
| --- | --- |
| Purposeful | Animate state changes only: page switch, sheet open, new message, press. Never loop or decorate. |
| Brief | 120 ms for press feedback, 220 ms for fades and colour, 360 ms for movement. Nothing longer. |
| Physical | Movement uses a critically damped spring: it settles with a hint of overshoot and never bounces. Fades use ease-out. |
| Directional | Going forward slides in from the right (14px), going back from the left. Sheets grow from 96% and rise 8px. Backdrops only fade. |
| Responsive | Every tappable element scales to 0.97 while pressed (cards 0.98). Hover on a card lifts it 2px. |
| Interruptible | Use CSS transitions for state, so a new change re-targets mid-flight instead of queueing. |
| Respectful | `prefers-reduced-motion: reduce` switches all animation off. Content must work with no motion at all. |

```css
:root{
  --dur-1:120ms; --dur-2:220ms; --dur-3:360ms;
  --ease-out:cubic-bezier(.2,.8,.2,1);
  --ease-spring:linear(0,.009,.035 2.1%,.141 4.4%,.723 15.5%,.938 20.7%,1.017 25.3%,1.042 29.9%,1.032 35.6%,1.006 46%,.998 56%,1.001 74%,1);
}
:is(button,.chip,.btn):not(:disabled):active{transform:scale(.97)}
@keyframes sheetin{from{opacity:0;transform:scale(.96) translateY(8px)}to{opacity:1;transform:none}}
@keyframes msgin{from{opacity:0;transform:translateY(6px) scale(.98)}to{opacity:1;transform:none}}
.sheet{animation:sheetin var(--dur-3) var(--ease-spring)}
.msg{animation:msgin var(--dur-3) var(--ease-spring)}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
```

---

## 7. Charts

- **Bars:** horizontal, one row per post, with the name on the left (truncated), the bar in the series colour, and the value on the right. Draw reference lines for Best, Your median and Least as dashed verticals, with a small legend above.
- **Lines:**
  - One line per platform, in its platform colour, 1.6–2px.
  - Dashed lines for the previous period.
  - Several metrics show as small multiples ("Panels") or "Overlay" with each line scaled to 100% of its best day.
- **Sparklines:** no axes, 1.6px round-capped stroke, in the series colour.
- **Axes:** muted 10–11px labels with light gridlines in `--line`. Never more than 4 y-ticks.
- **Legends:** an 8px dot and a 12.5px muted label, placed above the chart.
- **Missing data:** a short note in the card ("This data has no impressions, so rates show n/a"), not an empty chart.
- **Highlight:** clicking a bar, row or platform dims the others to about 35% opacity and adds a highlight chip.

---

## 8. Voice and copy

- Address the reader as "you" and "your". Never say "users".
- Lead with the result: "**Launch teaser** leads on engagement rate at **18.5%**."
- Write numbers with separators (12,400) and units (%, pts, €). Rates use 1–2 decimals.
- Put dates in labels as `12/18` or `Dec 18`, and always state the range ("last 14 days").
- Say what is not there: "Not in this file, shown as n/a".
- Privacy lines: "Computed on this device from 49 rows. No rows leave this device."
- Use no exclamation marks and no emoji in the UI. The only symbols are ● for platforms, ✓ for steps, ↗ for enlarge and ✕ for clearing.

---

## 9. Starter CSS (copy into any new build)

```css
:root{
  --bg:#FBFBFD;--surface:#FFFFFF;--ink:#1D1D1F;--muted:#6E6E73;--line:#E8E8ED;
  --accent:#5B5BD6;--accent-soft:#EEEEFB;--good:#2E9E6B;--warn:#C77D1A;
  --m1:#5B5BD6;--m2:#0E9F8E;--m3:#E0900B;--m4:#6BA32A;
  --font:-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter","Helvetica Neue",system-ui,sans-serif;
  color-scheme:light;
}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){
  --bg:#0E0E10;--surface:#1A1A1D;--ink:#F5F5F7;--muted:#A1A1A6;--line:#2C2C30;
  --accent:#8B8BF0;--accent-soft:#26264A;--good:#4CC38A;--warn:#E3A24A;
  --m1:#8B8BF0;--m2:#2CC4B0;--m3:#F0A93A;--m4:#8BC34A;color-scheme:dark}}
:root[data-theme="dark"]{
  --bg:#0E0E10;--surface:#1A1A1D;--ink:#F5F5F7;--muted:#A1A1A6;--line:#2C2C30;
  --accent:#8B8BF0;--accent-soft:#26264A;--good:#4CC38A;--warn:#E3A24A;
  --m1:#8B8BF0;--m2:#2CC4B0;--m3:#F0A93A;--m4:#8BC34A;color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 var(--font);-webkit-font-smoothing:antialiased}
h1,h2,h3{margin:0;font-weight:600;letter-spacing:-.01em;text-wrap:balance}
.num{font-variant-numeric:tabular-nums}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.sq{border-radius:var(--r,20px)}
@supports (corner-shape:squircle){.sq{corner-shape:squircle;border-radius:calc(var(--r,20px)*1.7)}}
.card{--r:20px;background:var(--surface);border:1px solid var(--line);padding:24px}
.sub{color:var(--muted);font-size:12.5px;margin:2px 0 14px}
.btn{--r:12px;border:1px solid var(--line);background:var(--surface);padding:8px 16px;font:500 13px var(--font);cursor:pointer}
.btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}
.btn:disabled{opacity:.45;cursor:default}
.chip{--r:12px;border:1px solid var(--line);background:var(--surface);padding:7px 14px;font-size:13px;color:var(--muted);transition:border-color .2s,color .2s}
.chip:hover{border-color:var(--accent);color:var(--ink)}
.seg{--r:12px;display:inline-flex;background:var(--line);padding:3px;gap:2px}
.seg button{--r:10px;border:0;background:transparent;color:var(--muted);padding:6px 14px;font-weight:500}
.seg button[aria-pressed=true]{background:var(--surface);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.08)}
.tile{--r:14px;border:1px solid var(--line);background:var(--surface);padding:10px 12px 8px}
.tile .tl{font-size:11.5px;color:var(--muted)}.tile .tv{font-size:20px;font-weight:600}
.up{color:var(--good)}.dn{color:var(--warn)}
.pill{font-size:11px;font-weight:600;padding:1px 8px;border-radius:99px}
.pill.up{background:color-mix(in srgb,var(--good) 16%,transparent)}
.pill.dn{background:color-mix(in srgb,var(--warn) 18%,transparent)}
.tbl{width:100%;border-collapse:collapse;font-size:13.5px}
.tbl th{text-align:left;color:var(--muted);font-weight:500;font-size:12px;padding:0 10px 10px 0}
.tbl td{padding:11px 10px 11px 0;border-top:1px solid var(--line)}
.empty{--r:16px;border:1px dashed var(--line);background:var(--bg);padding:18px 20px;font-size:13px}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
```

---

## 10. Checklist before you ship a screen

- [ ] Only tokens are used: no new colours, radii or shadows.
- [ ] Light, dark and system modes all look right.
- [ ] Every card has a title and a sub-line stating the metric and the dates.
- [ ] Numbers are tabular and missing values show n/a.
- [ ] There is one primary button per area, and labels are in sentence case.
- [ ] Focus rings are visible and reduced motion is respected.
- [ ] Every animation explains a change, lasts at most 360 ms and uses the motion tokens.
- [ ] The layout works at 1440, 1180, 768 and 390 px wide.
