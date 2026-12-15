// Pure, DOM-free helpers shared by the renderer (browser globals) and node:test.
function findMatches(text, term) {
  if (!term) return []
  const lower = String(text).toLowerCase()
  const tl = String(term).toLowerCase()
  const out = []
  let i = 0
  for (;;) {
    const idx = lower.indexOf(tl, i)
    if (idx === -1) break
    out.push({ from: idx, to: idx + tl.length })
    i = idx + tl.length
  }
  return out
}

// Index of the next (dir = 1) or previous (dir = -1) match, wrapping around.
// -1 when there is nothing to navigate.
function stepMatch(idx, total, dir) {
  if (!total) return -1
  return (((idx + dir) % total) + total) % total
}

// Counter shown next to the Find box: '' (no term), 'No matches', or '2/7'.
function matchLabel(term, idx, total) {
  if (!term) return ''
  if (!total) return 'No matches'
  return (idx + 1) + '/' + total
}

function buildItemTemplate(keys) {
  const tmpl = {}
  if (keys && keys.partition) tmpl[keys.partition] = ''
  if (keys && keys.sort) tmpl[keys.sort] = ''
  return tmpl
}

// What the item window offers in each mode: 'item' (a row of the grid), 'new'
// (New item) or 'schema'. Anything else gets no write access.
function detailActions(mode) {
  if (mode === 'item') return { editable: true, save: true, del: true }
  if (mode === 'new') return { editable: true, save: true, del: false }
  return { editable: false, save: false, del: false }
}

// Match to stay parked on after an edit recomputed the matches: the same position
// while it still exists, the last one if the list shrank, -1 when nothing matches.
function keepMatch(prevIdx, total) {
  if (!total) return -1
  if (prevIdx < 0) return 0
  return Math.min(prevIdx, total - 1)
}

// Whether Save is available: only in a mode that can write, with no request in flight
// and only once the text differs from what was opened — so a stray click on Save
// (e.g. the second click of a double-click on a row) never rewrites an untouched item.
function saveEnabled(mode, openedText, currentText, busy) {
  return detailActions(mode).save && !busy && currentText !== openedText
}

// How a status-line text reads: 'busy' while something loads, 'error' when it reports
// a failure ('Error: …', 'Save failed: …'), '' for an ordinary summary.
function statusKind(text) {
  if (!text) return ''
  if (/^(loading|fetching)/i.test(text)) return 'busy'
  if (/^(error\b|\w+ failed\b)/i.test(text)) return 'error'
  return ''
}

// State of a tab, shown as a coloured dot: 'working' while it loads or fetches a page,
// 'error' when its last request failed, 'idle' otherwise.
function tabPhase(tab) {
  if (tab.pending > 0) return 'working'
  const kind = statusKind(tab.status)
  if (kind === 'error') return 'error'
  if (kind === 'busy' || !tab.loaded) return 'working'
  return 'idle'
}

// Whether the open tab can be refreshed: any tab that is not already loading or
// fetching. A failed tab qualifies — refreshing is how it is retried.
function refreshEnabled(tab) {
  return !!tab && tabPhase(tab) !== 'working'
}

// The more urgent of two phases (error > working > idle); either may be undefined.
function mergePhase(a, b) {
  const rank = { idle: 1, working: 2, error: 3 }
  return (rank[b] || 0) > (rank[a] || 0) ? b : a
}

// One-word state of a tab for the "open" list: 'loading', 'fetching', 'error', or how
// many rows it holds ('500+ rows' when more pages are available).
function tabStateLabel(tab) {
  const phase = tabPhase(tab)
  if (phase === 'error') return 'error'
  if (phase === 'working') return tab.loaded ? 'fetching' : 'loading'
  const n = tab.items.length
  return n + (tab.cursor ? '+' : '') + (n === 1 && !tab.cursor ? ' row' : ' rows')
}

// Kind of a grid value, used to colour its cell: 'num', 'bool', 'obj' (maps, lists,
// sets), or '' for text and missing values.
function cellKind(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return 'num'
  if (typeof value === 'boolean') return 'bool'
  if (typeof value === 'object') return 'obj'
  if (typeof value === 'string' && value !== '') return 'str'
  return ''
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {                                   // Node (tests)
    findMatches, stepMatch, matchLabel, buildItemTemplate, detailActions, keepMatch, saveEnabled,
    statusKind, tabPhase, mergePhase, tabStateLabel, cellKind, refreshEnabled,
  }
}
// In the browser these are window globals, consumed by app.js.
