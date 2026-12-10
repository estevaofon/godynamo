# Single Item Window (GUI) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clicking a grid row opens one window where the item JSON is already editable and Find, Copy, Delete and Save all live together; the separate edit modal goes away.

**Architecture:** The `#detail` modal becomes the only item window, driven by a mode (`item` / `new` / `schema`). The vendored CodeMirror bundle exposes a single `createEditor` factory that carries the find marks and a read-only switch, replacing the `createViewer` / `createEditor` pair. Mode and match-index rules are pure functions in `helpers.js`.

**Tech Stack:** Electron renderer (classic scripts, no build), CodeMirror 6 vendored via esbuild IIFE (`window.CM`), `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-10-godynamo-gui-single-item-window-design.md`

## Global Constraints

- Electron GUI renderer only: no changes under `internal/`, `main.go`, `electron/main.js`, `electron/preload.js`.
- **Never run the real app or any AWS command.** Launching `godynamo` / `electron .` discovers regions with the developer's real credentials (company PROD). All verification is AWS-free: `node:test`, `demo.html`, and the renderer served statically with a stubbed `window.api`.
- No new runtime dependencies; `vendor/codemirror` dev dependencies unchanged.
- The only writes are `saveItem` on **Save** and `deleteItem` after the confirm dialog. Nothing else may call them.
- Closing the window discards edits silently (no prompt). Still a modal: no docked panel, no auto-save.
- Button label stays **Save**. UI copy stays in English.
- Commits: none during execution — Estevao decides when to commit.

## Review Focus

1. **Undo across items** — edit item A, close, open item B, press Ctrl+Z: B's text must not turn into A's. (Task 2: `setValue` starts a fresh undo history; pinned in the Task 2 demo check and Task 3 smoke step 4.)
2. **Editing while a Find term is active** — marks follow the new text, the counter updates, the scroll position and caret do not jump, no console error. (Task 1 `keepMatch` tests; Task 3 smoke step 3.)
3. **Schema is read-only, items are not** — after viewing Schema, the next item opens editable again; typing/paste/cut do nothing in Schema. (Task 3 smoke step 6.)
4. **Delete after editing the text** — deletes the item as opened, not the edited keys; Delete is unreachable in `new` and `schema` modes even with a stale `state.selectedItem`. (Task 1 `detailActions` tests; Task 3 smoke steps 5 and 7.)
5. **Failed Save** — invalid JSON or an API error keeps the window open with the text intact, shows the error inside the window and re-enables Save; the error is gone when another item is opened. (Task 3 smoke step 8.)

---

### Task 1: Pure helpers — window modes and match index

**Files:**
- Modify: `electron/renderer/helpers.js`
- Test: `electron/renderer/helpers.test.js`

**Interfaces:**
- Produces: `detailActions(mode) -> { editable: boolean, save: boolean, del: boolean }`
- Produces: `keepMatch(prevIdx: number, total: number) -> number`

- [ ] **Step 1: Write the failing tests** (append to `helpers.test.js`; add both names to the `require`)

```js
test('detailActions: item is editable with Save and Delete', () => {
  assert.deepEqual(detailActions('item'), { editable: true, save: true, del: true })
})
test('detailActions: new item is editable with Save but no Delete', () => {
  assert.deepEqual(detailActions('new'), { editable: true, save: true, del: false })
})
test('detailActions: schema and unknown modes are read-only with no write buttons', () => {
  assert.deepEqual(detailActions('schema'), { editable: false, save: false, del: false })
  assert.deepEqual(detailActions('whatever'), { editable: false, save: false, del: false })
  assert.deepEqual(detailActions(undefined), { editable: false, save: false, del: false })
})
test('keepMatch: stays on the same match while it still exists', () => {
  assert.equal(keepMatch(2, 5), 2)
})
test('keepMatch: clamps to the last match when the list shrank', () => {
  assert.equal(keepMatch(4, 2), 1)
})
test('keepMatch: first match when there was none before', () => {
  assert.equal(keepMatch(-1, 3), 0)
})
test('keepMatch: -1 when nothing matches', () => {
  assert.equal(keepMatch(3, 0), -1)
  assert.equal(keepMatch(-1, 0), -1)
})
```

- [ ] **Step 2: Run** `node --test electron/renderer/helpers.test.js` — expected: the 7 new tests FAIL (`detailActions is not a function`), the existing ones pass.
- [ ] **Step 3: Implement both functions in `helpers.js`** and add them to `module.exports`.
- [ ] **Step 4: Run** `node --test electron/renderer/helpers.test.js` — expected: all PASS.

### Task 2: One CodeMirror factory with find marks and read-only switch

**Files:**
- Modify: `electron/renderer/vendor/codemirror/cm-entry.js`
- Modify: `electron/renderer/vendor/codemirror/demo.html`
- Modify: `electron/renderer/vendor/codemirror/README.md` (the `window.CM = { … }` line)
- Regenerate: `electron/renderer/vendor/codemirror/codemirror.bundle.js`

**Interfaces:**
- Produces: `window.CM.createEditor({ parent, doc = "", readOnly = false, onChange })` returning
  - `getValue(): string`
  - `setValue(s: string): void` — replaces the whole editor state: fresh undo history, no find marks, current read-only setting kept; does **not** call `onChange`
  - `setReadOnly(ro: boolean): void` — toggles `EditorState.readOnly` + `EditorView.editable`
  - `setMatches(ranges: {from,to}[], active = -1, scroll = true): void` — same marking as today's viewer (`cm-find`, `cm-find cm-find-active`); unfolds and scrolls to `ranges[active]` only when `scroll` is true
  - `focus(): void`
  - `onChange()` — called with no arguments after each document change made through the editor (typing, paste, undo…)
- Removes: `window.CM.createViewer`.

- [ ] **Step 1: Rewrite the factory in `cm-entry.js`.** Keep `tokyoTheme`, `tokyoHighlight`, `base`, the `findField` / `setFindMarks` / mark decorations as they are; delete `createViewer`. `setValue` uses `view.setState(EditorState.create(…))` (that is what resets history); read-only lives in a closure flag applied both when building a state and through a `Compartment` in `setReadOnly`. `onChange` comes from an `EditorView.updateListener` on `docChanged`.
- [ ] **Step 2: Update `demo.html`** to one editor with: the find box + ▲/▼ + counter driving `setMatches`, a "read-only" checkbox driving `setReadOnly`, a "load other doc" button calling `setValue` with a different JSON, and `onChange` recomputing matches with `scroll = false`.
- [ ] **Step 3: Rebuild the bundle.** Run in `electron/renderer/vendor/codemirror`: `npm ci` then `npm run build`. Expected: `codemirror.bundle.js` rewritten, no esbuild errors.
- [ ] **Step 4: Static checks.** `node --check electron/renderer/vendor/codemirror/codemirror.bundle.js` exits 0; the bundle contains `createEditor` and no `createViewer`.
- [ ] **Step 5: Demo check (browser, AWS-free).** Serve `electron/renderer/vendor/codemirror` on `127.0.0.1` and open `demo.html`: highlighting + folding work; a find term marks all matches and ▲/▼ scroll to them; typing with a term active keeps marks correct without scrolling; read-only blocks typing; **type something, press "load other doc", press Ctrl+Z → the text stays the other doc**; no console errors.

### Task 3: Renderer — single item window

**Files:**
- Modify: `electron/renderer/index.html`
- Modify: `electron/renderer/styles.css`
- Modify: `electron/renderer/app.js`

**Interfaces:**
- Consumes: `detailActions`, `keepMatch` (Task 1); `window.CM.createEditor` (Task 2).

- [ ] **Step 1: `index.html`.** Delete the whole `#editor` modal. In `#detail`'s header the buttons are, in order: `#detail-copy` "Copy", `#detail-delete` "Delete", `#detail-save` "Save", `#detail-close` "✕" (remove `#detail-edit`). Add `<p id="detail-error" class="error"></p>` after `#detail-body`.
- [ ] **Step 2: `styles.css`.** Drop every `#editor…` rule and the `#detail-body mark` rules; `#detail .error` gets the padding `#editor .error` had; add the fallback rule for `#detail-body > textarea#detail-text` (fills the body, same font/colours as the old `#editor-text`).
- [ ] **Step 3: `app.js` — one editor, one window.**
  - One singleton `getEditor()` mounted in `#detail-body` with `onChange: onDetailEdit`; fallback is a `<textarea id="detail-text">` in the same place whose `input` event calls `onDetailEdit`. Remove `getViewer`, `cmViewer`, `fallbackEditor`'s old mount, `escapeHtml`, the `<mark>` overlay and `state.detailText` (the tab field too) — the text is read from the editor via one `getDetailText()`.
  - Module-level `let detailMode = 'schema'`.
  - `openDetail(title, text, mode)`: sets `detailMode`, title, clears `#detail-search` and `#detail-error`, shows the window, `setValue(text)`, `setReadOnly(!detailActions(mode).editable)`, shows/hides `#detail-save` and `#detail-delete` from `detailActions(mode)`, recomputes Find, focuses the editor when editable.
  - Callers: `showItem` → `openDetail('Item', json, 'item')`; `openNewItem` → `openDetail('New item', templateJson, 'new')`; `showSchema` → `openDetail('Schema: ' + table, schemaRaw, 'schema')`. Delete `openEditItem`.
  - Find: `renderDetailBody()` (term changed) restarts at the first match and scrolls; `onDetailEdit()` recomputes matches from the live text, keeps the index with `keepMatch`, and paints with `scroll = false`; `stepDetailFind` scrolls. In the textarea fallback only `stepDetailFind` touches the textarea (focus + `setSelectionRange` on the current match).
  - `saveDetail()` (replaces `saveEditor`): returns early unless `detailActions(detailMode).save`; same validation and API call; errors go to `#detail-error`; disables `#detail-save` while saving; on success hides `#detail` and reloads the page.
  - `confirmDelete()` returns early unless `detailActions(detailMode).del`; `doDelete()` reports a failure in `#detail-error` (the window is still open) instead of `#status`.
  - `copyDetail()` copies `getDetailText()`.
  - Remove every `$('editor')` reference (`activate`, `closeTab`, `discoverInto`, `onDetailShortcut`, the `DOMContentLoaded` wiring); wire `#detail-save`.
- [ ] **Step 4: Static checks.** `node --check electron/renderer/app.js`; `node --test electron/renderer/helpers.test.js`; `go build ./... && go test ./...` (Go is untouched — expected green); no remaining `editor-`, `detail-edit`, `createViewer` or `detailText` identifiers in `electron/renderer/{app.js,index.html,styles.css}`.
- [ ] **Step 5: Smoke test in a browser with a stubbed API (AWS-free).** Serve `electron/renderer` on `127.0.0.1`, open `index.html`, install an in-memory `window.api` stub (one profile, one region, one table with a handful of items incl. a long one; `saveItem` / `deleteItem` record their arguments; a switch to make `saveItem` reject) and call `init()`. Check, with the console clean throughout:
  1. Clicking a row opens one window, caret in the JSON, buttons Copy / Delete / Save / ✕; there is no Edit button and no second modal anywhere.
  2. Find: term → counter `1/N`, Enter / Shift+Enter / F3 / ▲▼ navigate and scroll; Ctrl+F focuses the box.
  3. With a term active, type in the JSON: marks and counter update, the view does not jump.
  4. Edit, press ✕, open **another** row: its stored JSON is shown, Ctrl+Z does not bring the previous item's text back, and the stub recorded **no** `saveItem`.
  5. Change the partition key in the text, press Delete → confirm: the stub's `deleteItem` received the item as opened (original key).
  6. Schema opens read-only without Save/Delete and typing does nothing; the next row opened is editable again.
  7. New item opens with the key template, Save but no Delete; Save sends the typed JSON.
  8. Invalid JSON → `Invalid JSON: …` inside the window, text intact; with the stub rejecting → its message inside the window, Save re-enabled; opening another row shows no error.
  9. Copy puts the current (edited) text on the clipboard.
