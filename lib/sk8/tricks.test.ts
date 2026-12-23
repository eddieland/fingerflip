// The trick book: which two flicks are a special, and what a goal's trick takes.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { countsAs, flickAt, grinds, manuals, specialFor, specials } from './tricks'

test('a swipe is named by the nearest of eight directions, clockwise from the right', () => {
  const eighth = Math.PI / 4
  assert.deepEqual([0, 1, 2, 3, 4, -1, -2, -3, -4].map((n) => flickAt(n * eighth + 0.3)), ['r', 'dr', 'd', 'dl', 'l', 'ur', 'u', 'ul', 'l'])
})

test('every special has two flicks of its own, and forgives one of them an eighth of a turn', () => {
  for (const s of specials) assert.equal(specialFor(...s.keys), s)
  assert.equal(new Set(specials.map((s) => s.keys.join(' '))).size, specials.length)
  assert.equal(specialFor('l', 'ur')?.name, 'Thumb War')
  assert.equal(specialFor('dl', 'u')?.name, 'Loose Tooth')
  // Both off, much the same way twice, or a pair that is nobody's.
  assert.equal(specialFor('ul', 'dr'), null)
  assert.equal(specialFor('l', 'ul'), null)
  assert.equal(specialFor('l', 'l'), null)
  assert.equal(specialFor('r', 'u'), null)
})

test('a trick done the hard way counts for a goal that asks for the plain one, and not the other way round', () => {
  for (const name of ['Kickflip', 'Fakie Kickflip', 'Kickflip Out']) assert.equal(countsAs(name, 'Kickflip'), 1, name)
  assert.equal(countsAs('Double Kickflip', 'Kickflip'), 2)
  assert.equal(countsAs('Fakie Triple Kickflip Out', 'Kickflip'), 3)
  assert.equal(countsAs('Fakie Double Kickflip', 'Fakie Kickflip'), 2)
  assert.equal(countsAs('Fakie Double Kickflip', 'Double Kickflip'), 1)
  assert.equal(countsAs('Varial Kickflip', 'Kickflip'), 0)
  assert.equal(countsAs('Kickflip', 'Fakie Kickflip'), 0)
  assert.equal(countsAs('Triple Kickflip', 'Double Kickflip'), 0)
  assert.equal(countsAs('Butter Knife', '50-50'), 1)
  assert.equal(countsAs('Look Mom', 'Manual'), 1)
})

test('no two tricks share a name', () => {
  const names = [...specials.map((s) => s.name), ...[...Object.values(grinds), ...Object.values(manuals)].flatMap((g) => [g.name, g.hot])]
  assert.equal(new Set(names).size, names.length)
})
