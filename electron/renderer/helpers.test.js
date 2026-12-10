const test = require('node:test')
const assert = require('node:assert/strict')
const { findMatches, stepMatch, matchLabel, buildItemTemplate } = require('./helpers.js')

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
