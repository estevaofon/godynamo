const test = require('node:test')
const assert = require('node:assert/strict')
const {
  findMatches, stepMatch, matchLabel, buildItemTemplate, detailActions, keepMatch, saveEnabled,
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
