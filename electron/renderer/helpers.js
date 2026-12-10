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

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {                                   // Node (tests)
    findMatches, stepMatch, matchLabel, buildItemTemplate, detailActions, keepMatch, saveEnabled,
  }
}
// In the browser these are window globals, consumed by app.js.
