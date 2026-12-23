// The trick thumb: a swipe that turns a corner, as arithmetic and then through the whole of Controls, fed pointer events.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Controls, turnedTo } from './controls'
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

/** Controls on a screen 390 wide, and something to send events to it with. */
function thumbs(corners: boolean) {
  const on = new Map<string, (e: unknown) => void>()
  const target = { addEventListener: (type: string, fn: (e: unknown) => void) => on.set(type, fn), removeEventListener() {} }
  Object.assign(globalThis, { window: target })
  const el = { ...target, getBoundingClientRect: () => ({ left: 0, top: 0, width: 390 }), setPointerCapture() {} }
  const ui = () => ({ style: {}, offsetWidth: 0 }) as unknown as HTMLElement
  const controls = new Controls(el as unknown as HTMLElement, { stick: ui(), knob: ui(), thumb: ui(), arrow: ui() })
  controls.enabled = true
  controls.corners = corners
  const send = (type: string, e: object) => on.get(type)!({ preventDefault() {}, ...e })
  /** Swipe the right thumb through these points, and read back every flick, one a frame. */
  const swiped = (...pts: [number, number][]) => {
    const trail = swipe(...pts)
    const at = (p: { t: number; x: number; y: number }) => ({ pointerId: 3, timeStamp: 1000 + p.t, clientX: 300 + p.x, clientY: 500 + p.y })
    send('pointerdown', at(trail[0]))
    for (const p of trail.slice(1)) send('pointermove', at(p))
    send('pointerup', at(trail[trail.length - 1]))
    return [0, 1, 2].map(() => controls.read().flick).filter(Boolean)
  }
  const press = (key: string) => send('keydown', { key })
  return { controls, swiped, press }
}

test('with corners on, one swipe with a corner in it is two flicks, one a frame', () => {
  assert.deepEqual(thumbs(true).swiped([0, 0], [-45, 0], [0, 0]), ['l', 'r'])
  assert.deepEqual(thumbs(true).swiped([0, 0], [0, 45], [45, 45]), ['d', 'r'])
})

test('with corners off, it is the one flick it started as', () => {
  assert.deepEqual(thumbs(false).swiped([0, 0], [-45, 0], [0, 0]), ['l'])
  assert.deepEqual(thumbs(false).swiped([0, 0], [0, 45], [45, 45]), ['d'])
})

test('a corner that makes no special is a hook in one flick, not a second', () => {
  assert.deepEqual(thumbs(true).swiped([0, 0], [-45, 0], [-45, -45]), ['l'])
  assert.deepEqual(thumbs(true).swiped([0, 0], [45, 0], [45, 45]), ['r'])
})

test('two flicks in one frame are read one after the other, and clearing forgets them', () => {
  const { controls, press } = thumbs(false)
  press('j')
  press('l')
  assert.deepEqual([controls.read().flick, controls.read().flick, controls.read().flick], ['l', 'r', null])
  press('j')
  press('l')
  controls.clear()
  assert.equal(controls.read().flick, null)
})
