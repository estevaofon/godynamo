const test = require('node:test')
const assert = require('node:assert/strict')
const {
  findMatches, stepMatch, matchLabel, buildItemTemplate, detailActions, keepMatch, saveEnabled,
  statusKind, tabPhase, mergePhase, tabStateLabel, cellKind, refreshEnabled,
} = require('./helpers.js')

test('stepMatch: next advances and wraps to the first match', () => {
  assert.equal(stepMatch(0, 3, 1), 1)
  assert.equal(stepMatch(2, 3, 1), 0)
})

test('stepMatch: previous goes back and wraps to the last match', () => {
  assert.equal(stepMatch(1, 3, -1), 0)
  assert.equal(stepMatch(0, 3, -1), 2)
})

test('stepMatch: no matches -> -1', () => {
  assert.equal(stepMatch(0, 0, 1), -1)
  assert.equal(stepMatch(-1, 0, -1), -1)
})

test('stepMatch: single match stays on it', () => {
  assert.equal(stepMatch(0, 1, 1), 0)
  assert.equal(stepMatch(0, 1, -1), 0)
})

test('matchLabel: empty term -> empty label', () => {
  assert.equal(matchLabel('', -1, 0), '')
})

test('matchLabel: term without matches', () => {
  assert.equal(matchLabel('zzz', -1, 0), 'No matches')
})

test('matchLabel: 1-based position over total', () => {
  assert.equal(matchLabel('a', 0, 7), '1/7')
  assert.equal(matchLabel('a', 6, 7), '7/7')
})

test('findMatches: empty term -> []', () => {
  assert.deepEqual(findMatches('{"a":1}', ''), [])
})

test('findMatches: single match returns one {from,to} range', () => {
  assert.deepEqual(findMatches('hello world', 'world'), [{ from: 6, to: 11 }])
})

test('findMatches: multiple matches, case-insensitive', () => {
  assert.deepEqual(findMatches('Aba aba ABA', 'aba'), [
    { from: 0, to: 3 }, { from: 4, to: 7 }, { from: 8, to: 11 },
  ])
})

test('findMatches: no match -> []', () => {
  assert.deepEqual(findMatches('abc', 'xyz'), [])
})

test('buildItemTemplate: partition only', () => {
  assert.deepEqual(buildItemTemplate({ partition: 'pk', sort: '' }), { pk: '' })
})

test('buildItemTemplate: partition + sort', () => {
  assert.deepEqual(buildItemTemplate({ partition: 'pk', sort: 'sk' }), { pk: '', sk: '' })
})

test('buildItemTemplate: no keys -> {}', () => {
  assert.deepEqual(buildItemTemplate({ partition: '', sort: '' }), {})
})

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

test('saveEnabled: an untouched item cannot be saved', () => {
  assert.equal(saveEnabled('item', '{"pk":"a"}', '{"pk":"a"}', false), false)
})

test('saveEnabled: an edited item or new item can be saved', () => {
  assert.equal(saveEnabled('item', '{"pk":"a"}', '{"pk":"a","n":1}', false), true)
  assert.equal(saveEnabled('new', '{"pk":""}', '{"pk":"a"}', false), true)
})

test('saveEnabled: nothing can be saved while a request is in flight', () => {
  assert.equal(saveEnabled('item', '{"pk":"a"}', '{"pk":"b"}', true), false)
})

test('saveEnabled: the schema can never be saved', () => {
  assert.equal(saveEnabled('schema', '{}', '{"x":1}', false), false)
  assert.equal(saveEnabled(undefined, '{}', '{"x":1}', false), false)
})

const tabOf = (over) => Object.assign({ pending: 0, loaded: true, status: '', items: [], cursor: '' }, over)

test('statusKind: loading and fetching texts are busy', () => {
  assert.equal(statusKind('loading…'), 'busy')
  assert.equal(statusKind('Loading…'), 'busy')
  assert.equal(statusKind('fetching…'), 'busy')
})

test('statusKind: errors and failed actions are errors', () => {
  assert.equal(statusKind('Error: ResourceNotFoundException'), 'error')
  assert.equal(statusKind('Save failed: boom'), 'error')
  assert.equal(statusKind('Delete failed: boom'), 'error')
  assert.equal(statusKind('Export failed: disk full'), 'error')
})

test('statusKind: an ordinary summary or no text is neither', () => {
  assert.equal(statusKind('500 returned · more available'), '')
  assert.equal(statusKind(''), '')
  assert.equal(statusKind(undefined), '')
})

test('tabPhase: a request in flight is working, even after an earlier error', () => {
  assert.equal(tabPhase(tabOf({ pending: 1 })), 'working')
  assert.equal(tabPhase(tabOf({ pending: 1, status: 'Error: boom' })), 'working')
})

test('tabPhase: a tab still loading its schema is working', () => {
  assert.equal(tabPhase(tabOf({ loaded: false, status: 'loading…' })), 'working')
  assert.equal(tabPhase(tabOf({ loaded: false })), 'working')
})

test('tabPhase: a failed request is an error, loaded or not', () => {
  assert.equal(tabPhase(tabOf({ loaded: false, status: 'Error: boom' })), 'error')
  assert.equal(tabPhase(tabOf({ status: 'Save failed: boom' })), 'error')
})

test('tabPhase: a loaded tab at rest is idle', () => {
  assert.equal(tabPhase(tabOf({ status: '3 returned' })), 'idle')
})

test('refreshEnabled: a loaded tab at rest can be refreshed', () => {
  assert.equal(refreshEnabled(tabOf({ status: '3 returned' })), true)
})

test('refreshEnabled: a failed tab can be refreshed, which is how it is retried', () => {
  assert.equal(refreshEnabled(tabOf({ loaded: false, status: 'Error: boom' })), true)
  assert.equal(refreshEnabled(tabOf({ status: 'Save failed: boom' })), true)
})

test('refreshEnabled: not while the tab is loading or has a request in flight', () => {
  assert.equal(refreshEnabled(tabOf({ loaded: false, status: 'loading…' })), false)
  assert.equal(refreshEnabled(tabOf({ status: 'loading…' })), false)
  assert.equal(refreshEnabled(tabOf({ pending: 1, status: '3 returned' })), false)
})

test('refreshEnabled: nothing to refresh without an open tab', () => {
  assert.equal(refreshEnabled(null), false)
})

test('mergePhase: keeps the more urgent phase', () => {
  assert.equal(mergePhase(undefined, 'idle'), 'idle')
  assert.equal(mergePhase('idle', 'working'), 'working')
  assert.equal(mergePhase('working', 'idle'), 'working')
  assert.equal(mergePhase('working', 'error'), 'error')
  assert.equal(mergePhase('error', 'working'), 'error')
})

test('tabStateLabel: counts rows and flags more pages with +', () => {
  assert.equal(tabStateLabel(tabOf({ items: [1, 2, 3] })), '3 rows')
  assert.equal(tabStateLabel(tabOf({ items: [1] })), '1 row')
  assert.equal(tabStateLabel(tabOf({ items: [] })), '0 rows')
  assert.equal(tabStateLabel(tabOf({ items: [1, 2], cursor: 'abc' })), '2+ rows')
  assert.equal(tabStateLabel(tabOf({ items: [1], cursor: 'abc' })), '1+ rows')
})

test('tabStateLabel: names what a busy or failed tab is doing', () => {
  assert.equal(tabStateLabel(tabOf({ loaded: false, status: 'loading…' })), 'loading')
  assert.equal(tabStateLabel(tabOf({ pending: 1, items: [1] })), 'fetching')
  assert.equal(tabStateLabel(tabOf({ status: 'Error: boom' })), 'error')
})

test('cellKind: numbers, booleans and structured values get a kind', () => {
  assert.equal(cellKind(42), 'num')
  assert.equal(cellKind(0), 'num')
  assert.equal(cellKind(false), 'bool')
  assert.equal(cellKind({ a: 1 }), 'obj')
  assert.equal(cellKind(['a']), 'obj')
})

test('cellKind: non-empty text is a string', () => {
  assert.equal(cellKind('42'), 'str')
  assert.equal(cellKind('hello'), 'str')
})

test('cellKind: empty text and missing values have none', () => {
  assert.equal(cellKind(''), '')
  assert.equal(cellKind(null), '')
  assert.equal(cellKind(undefined), '')
})
