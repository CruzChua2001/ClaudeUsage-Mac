# Plan: UI Polish — Donut Colour, Loading Fix, Refresh Animation, Reset Time

## Goal
Fix four UX issues in the popup: the donut progress arc is invisible/colourless, the popup is permanently stuck on "Loading…", the refresh button is too small with no loading feedback, and the reset time (already computed) needs to be clearly visible.

## Context

**Relevant files:**
- `src/renderer/renderer.ts` — all DOM updates, IPC subscriptions, render logic
- `src/renderer/index.html` — markup: donut SVG, info rows, refresh button
- `src/renderer/styles.css` — dark theme, CSS custom properties, existing `.btn-refresh`
- `src/usage/types.ts` — `UsageStats` union type (`active: true | false`)
- `src/usage/window.ts` — `computeWindow()` returns `resetAt` (already in payload)
- `src/main.ts` — `ipcMain.handle('usage:refresh', refresh)` registered at module level

**Current behaviour per issue:**

1. **Donut colourless**: `#arc-progress` has `stroke: var(--accent, #34c759)` in CSS (`styles.css:41`), but `strokeDashoffset` is initialised to `CIRC` (fully hidden, `renderer.ts:23-24`). In the stuck-loading state the body never gets `--accent` set, so the arc falls back to green but remains invisible because dashoffset equals the full circumference. The grey track (`#arc-track`, `stroke: #3a3a3c`) is all that is visible and reads as "white/colourless."

2. **Stuck on Loading**: `renderer.ts:85` — `window.usageAPI.refresh().then(render)` has **no `.catch()`**. If `ipcRenderer.invoke('usage:refresh')` rejects for any reason (IPC timing, error in `findJsonlFiles`/`parseJsonl`, serialisation failure), the promise is silently dropped and `render()` is never called, leaving `#status-label` permanently at "Loading…".

3. **Refresh button**: `styles.css:87-100` — `padding: 7px`, `font-size: 12px`. The `↻` glyph (U+21BB) is static text with no animation. On click, `renderer.ts:88-93` replaces button text with "Refreshing…" — no visual spinner.

4. **Reset time**: `renderer.ts:73-76` already writes `Resets at HH:MM AM/PM` into `#reset-row`. This works correctly once `render()` is called. It is never seen because issue 2 prevents `render()` from running. Current style (`.info-row`, 12px, `#ebebf5cc`) is readable but not differentiated.

## Assumptions

- The IPC structure is correct; the stuck-loading state is a missing `.catch()`, not a broken IPC wiring.
- "White colour" the user describes is the grey track (`#3a3a3c`) appearing light against the near-black background with no filled arc drawn on top.
- Reset time 12h formatting via `toLocaleTimeString` is acceptable.
- Window height (currently 320px in `main.ts:19`) may need a small increase (~20px) after the button is enlarged.

## Out of Scope

- Per-project token breakdown
- mtime cache for JSONL parsing
- Token cap percentage mode
- Light mode / theme switching

## Approach

Fix issue 2 first — it is the root cause that also prevents issue 1 and 4 from being visible. Add `.catch()` to every refresh promise chain so IPC failures fall through to `render({ active: false, error: true })` instead of silently disappearing. For the donut colour, supplement the CSS variable approach by also directly assigning `arcProgress.style.stroke` in `render()` to guarantee the stroke colour is applied regardless of CSS cascade timing in Electron. For the refresh button, use a CSS `@keyframes` spin on the icon glyph and toggle a `.loading` class from JS rather than mutating `textContent`. The reset time needs no logic changes — it will become visible once issue 2 is fixed; give it a slightly brighter style.

## Step-by-step

### 1. Fix stuck Loading — add .catch() to all IPC promise chains
- **Files:** `src/renderer/renderer.ts`
- **Change:** On line 85, chain `.catch(() => render({ active: false, error: true }))` after `.then(render)`. In the `btnRefresh` click handler (line 90), add the same `.catch()` after `.then(render)`.
- **Why:** Without this, any IPC rejection silently drops the result and leaves "Loading…" forever. This single change is the highest-priority fix and unblocks issues 1 and 4.

### 2. Fix donut arc colour — set stroke directly in render()
- **Files:** `src/renderer/renderer.ts`
- **Change:** In the active branch of `render()`, after `document.body.style.setProperty('--accent', accent)` (line 66), also call `arcProgress.style.stroke = accent`. In the inactive branch (line 51), also call `arcProgress.style.stroke = '#636366'`.
- **Why:** CSS custom property inheritance from `<body>` into inline SVG elements can lag or be bypassed in Electron's renderer process; setting the attribute directly guarantees the colour is applied immediately.

### 3. Enlarge the refresh button and add spin animation
- **Files:** `src/renderer/styles.css`, `src/renderer/index.html`, `src/renderer/renderer.ts`
- **CSS changes:**
  - Increase `.btn-refresh` padding to `10px 0` and font-size to `14px`.
  - Add a `@keyframes spin { to { transform: rotate(360deg); } }` rule.
  - Add `.btn-refresh.loading .refresh-icon { display: inline-block; animation: spin 0.8s linear infinite; }`.
  - Add `.refresh-icon { display: inline-block; font-size: 18px; line-height: 1; vertical-align: middle; }`.
- **HTML change:** Replace `&#8635; Refresh` content with `<span class="refresh-icon">&#8635;</span> Refresh` so only the icon rotates.
- **JS change:** In the click handler, add `btnRefresh.classList.add('loading')` on entry and `btnRefresh.classList.remove('loading')` inside `.finally()`. Remove the `textContent` mutation lines (label stays stable).
- **Why:** Spinning the icon glyph gives clear loading feedback without any library import, matching the project's no-framework convention.

### 4. Make reset time more visually distinct
- **Files:** `src/renderer/index.html`, `src/renderer/styles.css`
- **HTML change:** Add a dedicated class `reset-row` to `#reset-row` (keep `info-row` for shared spacing) — e.g. `class="info-row reset-row"`.
- **CSS change:** Add `.reset-row { color: #ebebf5ee; font-weight: 500; }` to make it slightly brighter and bolder than the elapsed row, so the reset time reads as the key takeaway.
- **Why:** The reset time is the most actionable data point; a subtle visual hierarchy makes it easier to scan at a glance.

### 5. Adjust window height if needed
- **Files:** `src/main.ts`
- **Change:** If the larger button causes content clipping, increase `height` in `browserWindow` options from `320` to `340`.
- **Why:** The popup height is fixed; overflow is hidden.

## Validation

```bash
npm run build   # must complete without TypeScript errors
npm start       # launch and click the tray icon
```

Manual scenarios to check:
- Popup opens and shows data (donut with colour, elapsed row, reset time) within ~1s — no stuck "Loading…".
- Donut arc is green/orange/red based on elapsed %, track is dark grey.
- "Resets at X:XX AM/PM" appears below the elapsed row.
- Click Refresh — icon spins for the duration, stops when done, button label stays as "Refresh".
- Force empty JSONL dir — should show "No data found", not hang on Loading.
- Simulate an IPC rejection by temporarily commenting out `ipcMain.handle` — should fall through to "Read error" display, not hang.

## Risks & Open Questions

- The `↻` Unicode glyph (U+21BB) may not animate smoothly at all font sizes on all macOS versions. If it looks jittery, swap in a 3-line inline SVG arrow inside the `<span>` — no external deps, fits the no-React convention.
- If fixing issue 2's `.catch()` still leaves the popup stuck, the next debugging step is to verify that `dist/preload.js` exists after `npm run build` (check `tsconfig.json` includes `src/preload.ts`) and that the `ipcMain.handle` call in `main.ts` runs before any IPC invoke reaches it.
