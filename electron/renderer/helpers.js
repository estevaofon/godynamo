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

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { findMatches, stepMatch, matchLabel, buildItemTemplate } // Node (tests)
}
// In the browser these are window globals, consumed by app.js.
