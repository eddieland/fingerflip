// The `?hand` pilot's fingers, read into input and played through the sim.
// The "screen" here is the floor seen from straight above, 100 pixels to a
// board length, so a finger's pixels are easy to place.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flickFor, Hand, type BoardPose, type Project } from './hand'
import { freshSave, statsFor } from './progress'
import { Sim } from './sim'

const project: Project = (px, py) => ({ x: px / 100, z: py / 100 })
const at = (x: number, z: number, mode: BoardPose['mode'] = 'ride', heading = 0): BoardPose => ({ x, z, heading, mode })

/** A hand that has seen the board once (it places fingers from the last read), and a clock in milliseconds. */
function hand(board = at(0, 0)) {
  const h = new Hand()
  h.read(project, board)
  return h
}

test('a swipe across the board is named by its direction on the board, not on the screen', () => {
  assert.equal(flickFor(-1, 0, 0), 'l')
  assert.equal(flickFor(1, 0, 0), 'r')
  assert.equal(flickFor(0, -1, 0), 'u')
  // Facing east, the board's left is up the screen.
  assert.equal(flickFor(0, -1, Math.PI / 2), 'l')
  assert.equal(flickFor(-1, 1, 0), 'dl')
})

test('a finger that lands off the board does nothing; on it, it holds the board', () => {
  const h = hand()
  assert.equal(h.down(1, 300, 0, 0), false)
  assert.equal(h.count, 0)
  assert.equal(h.down(2, 20, 10, 0), true)
  assert.equal(h.count, 1)
})

test('one finger moving carries the board; resting, it lets it roll', () => {
  const h = hand()
  h.down(1, 0, 0, 0)
  for (let t = 16; t <= 96; t += 16) h.move(1, 0, -t / 4, t)
  const moving = h.read(project, at(0, 0))
  assert.ok(moving.drag, 'not carried')
  assert.ok(Math.abs(moving.drag!.vz + 2.5) < 0.1, `carried at ${moving.drag!.vz}`)
  for (let t = 112; t <= 300; t += 16) h.move(1, 0, -24, t)
  assert.equal(h.read(project, at(0, 0)).drag, null)
})

test('two fingers point the board from the back finger to the front one', () => {
  const h = hand()
  h.down(1, 0, 30, 0)
  h.down(2, 30, -30, 0)
  const aim = h.read(project, at(0, 0)).aim!
  assert.ok(Math.abs(aim - Math.atan2(0.3, 0.6)) < 1e-9, `aimed at ${aim}`)
})

test('two fingers lifted together pop an ollie; one at a time do not', () => {
  const h = hand()
  h.down(1, 0, 30, 0)
  h.down(2, 0, -30, 0)
  h.up(1, 500)
  h.up(2, 560)
  assert.equal(h.read(project, at(0, 0)).release, true)
  h.down(1, 0, 30, 1000)
  h.down(2, 0, -30, 1000)
  h.up(1, 1500)
  h.up(2, 2000)
  assert.equal(h.read(project, at(0, 0)).release, false)
})

test('a fast swipe with two fingers down flicks a trick; with one it only carries the board', () => {
  const swipe = (fingers: number) => {
    const h = hand()
    h.down(1, 0, 30, 0)
    if (fingers > 1) h.down(2, 0, -30, 0)
    for (let t = 16; t <= 64; t += 16) h.move(1, -t * 1.5, 30, t)
    return h.read(project, at(0, 0))
  }
  assert.equal(swipe(2).flick, 'l')
  const one = swipe(1)
  assert.equal(one.flick, null)
  assert.ok(one.drag)
})

test('in the air a finger down holds, and lifting it lets go', () => {
  const h = hand(at(0, 0, 'air'))
  // Anywhere on the glass will do in the air.
  assert.equal(h.down(1, 400, 400, 0), true)
  assert.equal(h.read(project, at(0, 0, 'grind')).hold, true)
  h.up(1, 300)
  const off = h.read(project, at(0, 0, 'grind'))
  assert.equal(off.hold, false)
  assert.equal(off.release, true)
})

test('dragged and let go, the board is kicked off and coasts on', () => {
  const sim = new Sim(statsFor(freshSave().equipped))
  const h = new Hand()
  const pose = () => at(sim.x, sim.z, sim.mode, sim.heading)
  // The camera holds still over the board while a finger is on it.
  const x0 = sim.x
  const z0 = sim.z
  const cam: Project = (px, py) => ({ x: x0 + px / 100, z: z0 + py / 100 })
  h.read(cam, pose())
  let t = 0
  h.down(1, 0, 0, t)
  // A finger pushed off to the left of the screen (open floor) at 4 board lengths a second.
  for (let i = 1; i <= 20; i++) {
    t += 16
    h.move(1, -6.4 * i, 0, t)
    const inp = h.read(cam, pose())
    sim.step(0.008, inp)
    sim.step(0.008, { ...inp, flick: null, release: false })
  }
  h.up(1, t)
  assert.ok(Math.abs(Math.sin(sim.heading)) > 0.99, `facing ${sim.heading}`)
  assert.ok(sim.x < x0 - 0.5, `only got to ${sim.x}`)
  const kicked = sim.speed
  assert.ok(kicked > 3, `kicked off at ${kicked}`)
  for (let i = 0; i < 30; i++) sim.step(1 / 60, h.read(cam, pose()))
  assert.ok(sim.speed > kicked * 0.6, `slowed to ${sim.speed} by itself`)
})
