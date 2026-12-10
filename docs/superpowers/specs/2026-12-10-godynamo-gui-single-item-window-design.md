# GoDynamo — Single Item Window (GUI) Design Spec

- **Date:** 2026-12-10
- **Status:** Approved by Estevao (2026-12-10).
- **Branch:** `one-window`.
- **Scope:** Electron GUI renderer only (`electron/renderer/`). No Go/bridge, TUI, export or grid changes.

## 1. Intent

Today inspecting and editing an item are two windows: clicking a grid row opens a
read-only viewer (`#detail`: Find, Copy, Edit, Delete); **Edit** closes it and opens a
second modal (`#editor`: CodeMirror + Save). Estevao wants what Dynobase does: **one
window that opens already editable**, where he can also copy, search and delete.
Everything else about the flow stays as it is today.

## 2. Goals / non-goals

**Goals**

- Clicking a row opens one window with the item JSON editable right away.
- Find (with match navigation), Copy, Delete and Save all live in that window.
- The separate edit modal disappears.

**Non-goals** (explicitly kept as today)

- Still a modal over the grid: to inspect another item, close this one first.
- No docked side panel, no inline cell editing, no auto-save.
- No "unsaved changes" prompt: closing discards edits silently, as the editor's ✕ does today.

**Anti-goal:** any write that happens without the user pressing Save (or confirming Delete).

## 3. Approaches

| | Approach | Trade-off |
|---|---|---|
| A | Panel docked beside the grid; clicking another row swaps the item | Closest to a master-detail layout, but changes ergonomics, costs grid width and needs unsaved-changes handling. **Rejected by Estevao** — he wants today's open/close behaviour. |
| **B** | **One modal, editable from the start, with Find/Copy/Delete/Save** | Smallest change that removes the extra step; requires Find to work in the editable editor. **Chosen.** |
| C | Keep both modals, jump straight to the edit one | Loses Find/Copy/Delete while editing — the exact thing asked for. Dropped. |

## 4. Behaviour

One window (`#detail`, the larger card) with three modes:

| Mode | Opened by | Editable | Buttons |
|---|---|---|---|
| Item | clicking a grid row | yes | Find ▲▼, Copy, Delete, Save, ✕ |
| New item | **New item** toolbar button | yes (key template, as today) | Find ▲▼, Copy, Save, ✕ |
| Schema | **Schema** toolbar button | no (read-only) | Find ▲▼, Copy, ✕ |

- **Save** — unchanged logic: `JSON.parse` validation, error line inside the window,
  `saveItem`, close, reload the page. It is the only way an edit reaches DynamoDB.
- **Delete** — unchanged logic: confirm dialog, then deletes **the item as it was opened**
  (`state.selectedItem`), ignoring any unsaved edits in the editor.
- **Copy** — copies the text currently in the window (including unsaved edits).
- **Find** — same literal, case-insensitive search, counter (`2/7`), ▲/▼, Enter / Shift+Enter,
  F3 / Shift+F3 and Ctrl/Cmd+F. Matches are recomputed as the text is edited; an edit
  must not move the scroll position or the caret (only explicit navigation scrolls).
- **✕** — closes and discards. Switching tabs also closes it, as today.

*Added after the final code review (2026-12-10), to protect the anti-goal:*

- **Save is disabled until the text differs from what was opened**, so a stray click
  (e.g. the second click of a double-click on a row landing on Save) can never rewrite
  an untouched item. Save and Delete are both disabled while a request is in flight.
- The window remembers the tab and item it opened. A save/delete that answers after the
  window was closed no longer touches the window that is open now; a late failure is
  reported in the status line (`Save failed: …` / `Delete failed: …`).
- Closing the window also dismisses its delete confirmation.
- Each item opens scrolled to the top.

*Calls made here (not stated by Estevao):* Delete targets the opened item rather than the
edited text; Copy copies the edited text; the button stays labelled **Save**; New item and
Schema reuse the same window so there is a single item window in the app.

## 5. Implementation notes

- `vendor/codemirror/cm-entry.js`: one factory. `createEditor` gains the find-mark field
  (`setMatches(ranges, active, { scroll })`), a read-only toggle (`setReadOnly`, via a
  `Compartment`) and an `onChange` callback. `createViewer` is removed; `demo.html` is
  updated; the bundle is rebuilt (`npm ci && npm run build`) and committed.
- `index.html` / `styles.css`: `#editor` modal removed; `#detail` gains Save and the error line.
- `app.js`: `openDetail` takes a mode; `openEditItem`, the viewer singleton and the
  second editor mount go away. Shortcut guard no longer references `#editor`.
- Fallback without the bundle: a plain `<textarea>` in the same window; Find shows the
  counter and navigation selects the match. No highlight overlay.
- Pure logic (mode → visible buttons, keeping the active match index sensible after an
  edit) goes in `helpers.js` with `node:test` coverage.

## 6. Verification

- `node --test electron/renderer/helpers.test.js`, `node --check` on renderer files, `go test ./...`.
- `demo.html` (AWS-free) for editor + find marks + read-only toggle.
- **No real AWS is touched by the assistant.** Save/Delete against a live table are
  validated by Estevao.

## 7. Left to the builder

Exact button order and styling, element ids, and how the fallback textarea selects matches.
