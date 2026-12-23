// The one part of the thumbs that is only arithmetic: a swipe that turns a corner.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { turnedTo } from './controls'
import { flickAt } from './tricks'

/** A thumb's trail through these points, 8 pixels at a time. */
const swipe = (...pts: [number, number][]) => {
  const out = [{ t: 0, x: pts[0][0], y: pts[0][1] }]
  for (const [x, y] of pts.slice(1)) {
    const from = out[out.length - 1]
    const n = Math.ceil(Math.hypot(x - from.x, y - from.y) / 8)
    for (let i = 1; i <= n; i++) out.push({ t: out.length * 8, x: from.x + ((x - from.x) * i) / n, y: from.y + ((y - from.y) * i) / n })
  }
  return out
}
const named = (trail: ReturnType<typeof swipe>, angle: number) => {
  const to = turnedTo(trail, angle)
  return to === null ? null : flickAt(to)
}

test('a swipe that goes on the way it was going, or bends a little, is still one flick', () => {
  assert.equal(named(swipe([0, 0], [-90, 0]), Math.PI), null)
  assert.equal(named(swipe([0, 0], [-40, 0], [-80, -25]), Math.PI), null)
  // Not enough of a hook yet to say.
  assert.equal(named(swipe([0, 0], [-40, 0], [-40, -16]), Math.PI), null)
})

test('one that turns a corner, or doubles back, is a second flick the way it went', () => {
  assert.equal(named(swipe([0, 0], [-40, 0], [-6, 0]), Math.PI), 'r')
  assert.equal(named(swipe([0, 0], [0, 40], [36, 40]), Math.PI / 2), 'r')
  assert.equal(named(swipe([0, 0], [0, -40], [-36, -43]), -Math.PI / 2), 'l')
  assert.equal(named(swipe([0, 0], [0, 45], [3, 8]), Math.PI / 2), 'u')
})
