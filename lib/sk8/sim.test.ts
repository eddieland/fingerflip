// The sim, played from a script: each test scripts the two thumbs, steps the
// physics and reads back the events and the score. Run with `pnpm test`.
// Assertions are on what happened (events, names, points), never on timing
// measured from a clock.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildPark } from './park'
import { bedroom } from './places/bedroom'
import { freshSave, statsFor } from './progress'
import { Sim, type Input } from './sim'

const { heightAt, room: ROOM, solids } = buildPark(bedroom)

/** The game steps twice a frame at 60 frames a second. */
const DT = 1 / 120
const EAST = Math.PI / 2
const IDLE: Input = { sx: 0, sz: 0, hold: false, flick: null, release: false }
/** The steering thumb pushed up the screen, and to the right. */
const NORTH = { sz: -1 }
const RIGHT = { sx: 1 }

/** A sim on the stock board, with a log of what it reported: tricks as "Kickflip:100", banks as "bank:330". */
function session(seed?: number) {
  const sim = new Sim(statsFor(freshSave().equipped), seed)
  const log: string[] = []
  const step = (inp: Partial<Input>) => {
    sim.step(DT, { ...IDLE, ...inp })
    for (const e of sim.events) log.push(e.t === 'trick' ? `${e.name}:${e.pts}` : e.t === 'bank' ? `bank:${e.pts}` : e.t === 'grind' ? `grind:${e.on ? 'on' : 'off'}` : e.t)
    sim.events.length = 0
  }
  return {
    sim,
    log,
    /** Hold the thumbs this way for some seconds. */
    run(seconds: number, inp: Partial<Input> = {}) {
      for (let i = Math.round(seconds / DT); i > 0; i--) step(inp)
    },
    /** One step with a one-shot in it (a flick or a release), as the controls hand them over. */
    tap(inp: Partial<Input>) {
      step(inp)
    },
    /** Hold the thumbs this way until something is true. */
    until(inp: Partial<Input>, done: () => boolean) {
      for (let i = 0; !done(); i++) {
        assert.ok(i < 3000, 'never happened within 25 seconds')
        step(inp)
      }
    },
  }
}

const wrapTo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

const tricks = (log: string[]) => log.filter((l) => l.includes(':') && !l.startsWith('bank') && !l.startsWith('grind'))

test('pushing reaches the wheels’ top speed and stops there', () => {
  const { sim, run } = session()
  run(3, NORTH)
  const top = sim.stats.speed
  assert.ok(sim.speed > top * 0.95, `only reached ${sim.speed}`)
  assert.ok(sim.speed <= top + sim.stats.accel * DT, `ran away to ${sim.speed}`)
})

test('a kick sends a standing board off the way the thumb points, and kicks stack past top speed', () => {
  const { sim, log, tap, run } = session()
  tap({ ...RIGHT, kick: true })
  assert.ok(Math.abs(wrapTo(sim.heading - EAST)) < 1e-9, `facing ${sim.heading}`)
  const one = sim.speed
  assert.ok(one > 2, `kicked to ${one}`)
  tap({ ...RIGHT, kick: true })
  tap({ ...RIGHT, kick: true })
  assert.ok(sim.speed > sim.stats.speed * 1.2, `three kicks only made ${sim.speed}`)
  assert.ok(sim.speed <= sim.stats.speed * 1.45 + 1e-9, `ran away to ${sim.speed}`)
  assert.deepEqual(log, ['kick', 'kick', 'kick'])
  // Left alone it wears back down.
  const fast = sim.speed
  run(1)
  assert.ok(sim.speed < fast - 1, `still at ${sim.speed}`)
  assert.ok(sim.x > 2.9 + 3, `only got to ${sim.x}`)
})

test('kicked back against the way it rolls, the board stops', () => {
  const { sim, tap, run } = session()
  run(1, NORTH)
  tap({ sz: 1, kick: true })
  assert.ok(sim.speed < 1, `still rolling at ${sim.speed}`)
})

test('left to roll, a board coasts a long way on the floorboards and not far on the rug', () => {
  const coast = (x: number, z: number, heading: number) => {
    const { sim, until } = session()
    Object.assign(sim, { x, z, heading, s: 3 })
    until({}, () => sim.speed === 0)
    return Math.hypot(sim.x - x, sim.z - z)
  }
  // West from the start, along the bottom of the room; north up the rug's open side.
  const floor = coast(2.9, 9.6, -EAST)
  const rug = coast(-3, 5, 0)
  assert.ok(floor > 4.5, `rolled ${floor} on the floor`)
  assert.ok(rug < floor / 2, `rolled ${rug} on the rug, ${floor} on the floor`)
})

test('lifting the trick thumb is an ollie worth 25', () => {
  const { sim, log, run, tap } = session()
  run(1, NORTH)
  tap({ release: true })
  assert.equal(sim.mode, 'air')
  run(2)
  assert.deepEqual(log, ['pop', 'Ollie:25', 'land', 'bank:25'])
  assert.equal(sim.score, 25)
  assert.equal(sim.tricksLanded, 1)
})

test('a flick pops a flip trick, and it is banked after a clean landing', () => {
  const { sim, log, run, tap } = session()
  run(1, NORTH)
  tap({ flick: 'l' })
  run(2)
  assert.deepEqual(log, ['pop', 'Kickflip:100', 'land', 'bank:100'])
  assert.equal(sim.score, 100)
})

test('landing before a flip is done is a bail, and the combo is lost', () => {
  const { sim, log, run, tap } = session()
  run(1, NORTH)
  tap({ flick: 'l' })
  sim.events.length = 0
  // The kickflip is done; a 360 flip started this late has no time to come round.
  run(0.4)
  tap({ flick: 'ul' })
  run(0.3)
  assert.deepEqual(log, ['pop', 'Kickflip:100', 'bail'])
  assert.equal(sim.mode, 'bail')
  assert.equal(sim.combo.length, 0)
  assert.equal(sim.score, 0)
  // And the board is handed back.
  run(1.5)
  assert.equal(sim.mode, 'ride')
  assert.equal(sim.score, 0)
})

test('a combo multiplies by its length, and a repeated trick is worth less', () => {
  const { sim, log, run, tap, until } = session()
  run(1, NORTH)
  tap({ flick: 'l' })
  until(NORTH, () => sim.mode === 'ride')
  // Popping again before the first is banked keeps the combo going.
  tap({ ...NORTH, flick: 'l' })
  run(2)
  assert.deepEqual(tricks(log), ['Kickflip:100', 'Kickflip:65'])
  assert.equal(log.at(-1), 'bank:330')
  assert.equal(sim.score, (100 + 65) * 2)
  assert.equal(sim.bestCombo, 330)
})

test('turning in the air is a spin, named by its direction', () => {
  for (const [sx, name] of [
    [1, 'BS 360:320'],
    [-1, 'FS 360:320'],
  ] as const) {
    const { log, run, tap } = session()
    run(1, NORTH)
    tap({ release: true })
    run(2, { sx })
    assert.deepEqual(tricks(log), [name])
  }
})

test('holding the trick thumb while rolling is a manual, and holding too long tips it over', () => {
  const { sim, log, run, until } = session()
  run(1, NORTH)
  until({ hold: true }, () => sim.manual !== 0)
  assert.equal(sim.manual, 1)
  assert.equal(log.at(-2), 'Manual:50')
  // It pays for as long as it is held.
  const worth = sim.comboTotal()
  run(1, { ...NORTH, hold: true })
  assert.ok(sim.comboTotal() > worth)
  assert.equal(sim.mode, 'ride')
  until({ ...NORTH, hold: true }, () => sim.mode === 'bail')
  assert.ok(sim.manualT > sim.stats.balance, `fell at ${sim.manualT} s, the grip holds ${sim.stats.balance}`)
  assert.equal(sim.score, 0)
})

// The ruler lying north-south at x = 9, from z = 0.6 to z = 3.6.
function ollieAtRuler(hold: boolean) {
  const s = session()
  s.sim.x = 9
  s.sim.z = 7
  // Popped a board's length before the ruler's end: any later and the nose runs into it.
  s.run(0.9, NORTH)
  s.tap({ ...NORTH, release: true })
  s.run(0.2, NORTH)
  s.run(0.5, { hold })
  return s
}

test('from the air, with the thumb held, the board locks on to a rail', () => {
  const { sim, log, run } = ollieAtRuler(true)
  assert.equal(sim.mode, 'grind')
  assert.equal(sim.rail?.id, 'ruler-e')
  assert.equal(sim.grind?.name, '50-50')
  assert.deepEqual(log, ['pop', '50-50:100', 'grind:on'])
  // Letting go hops off, and the grind has earned more than its entry price.
  run(2)
  assert.ok(log.some((l) => l.startsWith('bank:')), 'nothing was banked')
  assert.ok(sim.score > 100, `banked ${sim.score}`)
  assert.equal(sim.rail, null)
})

test('without the thumb held, the same jump passes over the rail', () => {
  const { sim, log, run } = ollieAtRuler(false)
  run(2)
  assert.ok(!log.includes('grind:on'))
  assert.equal(sim.score, 25)
})

test('over a rail with the thumb up, the sim says holding would grind it', () => {
  const s = session()
  s.sim.x = 9
  s.sim.z = 7
  s.run(0.9, NORTH)
  assert.equal(s.sim.railNear, false, 'on the ground')
  s.tap({ ...NORTH, release: true })
  let near = false
  for (let i = 0; i < 60 && s.sim.mode === 'air'; i++) {
    s.run(DT)
    near ||= s.sim.railNear
  }
  assert.ok(near, 'never said to hold')
  // Holding, it does not need telling.
  const held = ollieAtRuler(true)
  assert.equal(held.sim.railNear, false)
})

test('a grind pays as it goes, and moves the board along the rail', () => {
  const { sim, run } = ollieAtRuler(true)
  assert.equal(sim.mode, 'grind')
  const early = sim.grindPts
  assert.ok(early >= 100, `worth ${early}`)
  run(0.2, { hold: true })
  assert.equal(sim.mode, 'grind')
  assert.ok(sim.grindPts > early, `still worth ${sim.grindPts}`)
  assert.ok(sim.grindT > 0.2)
  // The ruler runs north-south; ridden north, the board is going up the screen.
  assert.ok(sim.vz < -1 && Math.abs(sim.vx) < 1e-6, `going ${sim.vx}, ${sim.vz}`)
  run(2)
  assert.equal(sim.grindPts, 0)
})

test('meeting a rail sideways is a slide', () => {
  const { sim, log, run, tap, until } = session()
  sim.x = 6
  sim.z = 2
  sim.heading = EAST
  sim.s = 4
  until(RIGHT, () => sim.x >= 8)
  tap({ release: true })
  run(0.6, { hold: true })
  assert.equal(sim.grind?.name, 'Boardslide')
  assert.deepEqual(tricks(log), ['Boardslide:120'])
})

test('clearing the magazines off the kicker is the Mag Gap, once a combo', () => {
  const { sim, log, run, tap, until } = session()
  sim.heading = EAST
  until(RIGHT, () => sim.x >= 6.3)
  tap({ ...RIGHT, release: true })
  run(3)
  assert.deepEqual(tricks(log), ['Mag Gap:300'])
  assert.equal(sim.score, 300)
})

// ---- running into things ----
//
// The pizza box: 4 by 4, centred on (12.5, 2.5), 0.42 tall. Its east face is near x = 14.5.

/** How far the nose or tail reaches past the middle of the board. */
const REACH = 0.36 + 0.145

test('rolling square into a box stops the nose at its face, and bounces back', () => {
  const { sim, log, run } = session()
  sim.x = 16.5
  sim.z = 2.5
  sim.heading = -EAST
  sim.s = 4
  let least = Infinity
  for (let i = 0; i < 120; i++) {
    run(DT)
    least = Math.min(least, sim.x)
  }
  assert.ok(log.includes('bonk'))
  assert.ok(least - REACH > 14.4, `the nose got to ${least - REACH}, inside the box`)
  assert.ok(sim.s < 0, 'it did not bounce back')
  assert.ok(Math.abs(wrapTo(sim.heading + EAST)) < 0.2, 'a square hit turned the board')
})

test('a thumb held at a slant into a box slides the board along it', () => {
  const { sim, run } = session()
  sim.x = 16.5
  sim.z = 1.5
  sim.heading = -EAST
  sim.s = 3
  // West and a little south: into the east face, leaning down the screen.
  run(1.2, { sx: -1, sz: 0.6 })
  assert.ok(sim.z > 3, `stuck at z = ${sim.z}`)
  assert.ok(sim.speed > 2, `scrubbed down to ${sim.speed}`)
  assert.equal(sim.y, 0)
})

test('a rail is in the way of a board that rolls at it', () => {
  const { sim, log, run } = session()
  sim.x = 7
  sim.z = 2
  sim.heading = EAST
  sim.s = 4
  run(1.5, RIGHT)
  assert.ok(log.includes('bonk'))
  assert.ok(sim.x + REACH < 8.86, `the nose is at ${sim.x + REACH}, under the ruler`)
})

test('coming down across a rail without the thumb held clips it, not passes through it', () => {
  const { sim, log, run } = session()
  // Dropped from above the ruler, lying across it, with the nose over it.
  sim.mode = 'air'
  sim.x = 8.7
  sim.z = 2
  sim.y = 0.8
  sim.heading = EAST
  sim.vx = 2
  let under = false
  for (let i = 0; i < 90 && sim.mode === 'air'; i++) {
    run(DT)
    if (sim.y < 0.25 && Math.abs(sim.x - 9) < REACH) under = true
  }
  assert.ok(log.includes('bonk'), 'nothing was hit')
  assert.ok(!under, 'the board went down through the ruler')
})

test('rolling on to a CD case at full speed does not throw the board in the air', () => {
  const { sim, run } = session()
  const cd = solids.find((s) => s.id === 'jewel-1')!
  sim.x = cd.x - 3
  sim.z = cd.z
  sim.heading = EAST
  sim.s = sim.stats.speed
  let top = 0
  for (let i = 0; i < 150; i++) {
    run(DT, RIGHT)
    top = Math.max(top, sim.y)
  }
  assert.ok(sim.x > cd.x + 1, 'it never got over the case')
  assert.ok(top <= cd.h + 0.02, `thrown up to ${top}`)
})

test('a board that lands across a gap shorter than it is works itself free', () => {
  const { sim, run } = session()
  // Between two of the skate tapes, 0.9 apart, lying east-west.
  sim.x = -7.9
  sim.z = 7.33
  sim.heading = -EAST
  run(0.5)
  assert.equal(heightAt(sim.x, sim.z), 0)
  const before = sim.heading
  run(0.5)
  assert.equal(sim.heading, before, 'it is still being pushed about')
  assert.ok(Math.abs(Math.cos(sim.heading)) > 0.3, 'it is still lying across the gap')
})

test('the board stays in the room', () => {
  for (const inp of [NORTH, RIGHT, { sz: 1 }, { sx: -1 }, { sx: 1, sz: 1 }]) {
    const { sim, run } = session()
    run(12, inp)
    assert.ok(Math.abs(sim.x) <= ROOM.x && Math.abs(sim.z) <= ROOM.z, `ended at ${sim.x}, ${sim.z}`)
    assert.ok(sim.y < 2, `ended ${sim.y} up`)
  }
})

/** A session with a bit of everything in it, a bail included. */
function replay(seed?: number) {
  const s = session(seed)
  s.run(1, NORTH)
  s.tap({ flick: 'l' })
  s.run(0.4)
  s.tap({ flick: 'ul' })
  s.run(0.5, RIGHT)
  const midBail = { ...s.sim.tumble }
  s.run(2, RIGHT)
  s.tap({ ...RIGHT, release: true })
  s.run(2, { sx: -1, sz: 1 })
  const { x, z, y, heading, score, mode } = s.sim
  return { log: s.log, midBail, end: { x, z, y, heading, score, mode } }
}

test('the same thumbs give the same run, bail and all', () => {
  const a = replay()
  assert.ok(a.log.includes('bail'))
  assert.deepEqual(replay(), a)
})

test('how a bailed board tumbles comes from the seed', () => {
  assert.notDeepEqual(replay(1).midBail, replay(2).midBail)
})

test('a new session starts clean but does not repeat the last one’s tumbles', () => {
  const { sim, run, tap } = session()
  const bail = () => {
    run(1, NORTH)
    tap({ release: true })
    run(0.35)
    tap({ flick: 'ul' })
    run(0.4)
    assert.equal(sim.mode, 'bail')
    return { ...sim.tumble }
  }
  const first = bail()
  sim.reset()
  assert.equal(sim.score, 0)
  assert.equal(sim.mode, 'ride')
  assert.notDeepEqual(bail(), first)
})

// ---- sides that are a drop ----

/** A bare counter top: walls at the back and the ends, nothing at the front (south). */
const counter = buildPark({
  room: { x: 8, z: 4 },
  drops: ['s'],
  start: { x: 0, z: 0, heading: 0 },
  solids: [
    { id: 'a', shape: 'box', x: -2, z: 0, r: 0, w: 1.6, d: 2, h: 0.3, look: 'none', edges: 'all' },
    { id: 'b', shape: 'box', x: 1, z: 0, r: 0, w: 1.6, d: 2, h: 0.3, look: 'none' },
  ],
  rails: [{ id: 'front', look: 'edge', ax: -7, az: 3.95, ay: 0, bx: 7, bz: 3.95, by: 0 }],
  gaps: [{ name: 'A to B', pts: 300, from: ['a'], to: ['b'] }],
})

function onCounter(at: { x: number; z: number; heading: number; s: number }) {
  const sim = new Sim(statsFor(freshSave().equipped), 1, counter)
  Object.assign(sim, at)
  sim.y = counter.heightAt(at.x, at.z)
  const log: string[] = []
  const run = (secs: number, inp: Partial<Input> = {}) => {
    for (let i = 0; i < secs * 120; i++) {
      sim.step(DT, { ...IDLE, ...inp, release: !!inp.release && i === 0 })
      for (const e of sim.events) log.push(e.t === 'trick' ? e.name : e.t === 'bail' && e.fell ? 'fell' : e.t)
      sim.events.length = 0
    }
  }
  return { sim, log, run }
}

test('rolled square off a drop at speed, the board falls, loses the combo and is handed back where it last rolled safely', () => {
  const { sim, log, run } = onCounter({ x: 5, z: 1, heading: Math.PI, s: 4.5 })
  run(1.2, { sz: 1 })
  assert.deepEqual(log, ['fell'])
  assert.ok(sim.y < -0.5, 'it is falling')
  run(1)
  assert.equal(sim.mode, 'ride')
  assert.equal(sim.y, 0)
  assert.ok(sim.z > 1.5 && sim.z < 2.9, `handed back at ${sim.z}`)
})

test('at a drop, a board rolled gently or at a slant runs along the edge', () => {
  for (const [heading, s] of [
    [Math.PI, 1.8],
    [Math.PI * 0.6, 4.5],
  ]) {
    const { sim, log, run } = onCounter({ x: 0, z: 2.5, heading, s })
    run(1.2)
    assert.deepEqual(log, [])
    assert.ok(sim.z <= 4 && sim.y === 0, `at ${sim.z}`)
  }
})

test('the edge of a drop can be ground', () => {
  const { log, run } = onCounter({ x: -6, z: 3.6, heading: EAST, s: 4 })
  run(0.02, { release: true })
  run(0.25, { sx: 0.6, sz: 0.3 })
  run(0.5, { hold: true, sx: 1 })
  assert.ok(log.includes('Nosegrind'), log.join(' '))
  assert.ok(!log.includes('fell'))
})

test('a named transfer pays once a combo, for leaving one thing and landing on the other', () => {
  const { sim, log, run } = onCounter({ x: -2, z: 0, heading: EAST, s: 4.2 })
  run(0.02, { release: true })
  let entries: { name: string; from?: string; to?: string }[] = []
  for (let i = 0; i < 200 && !entries.length; i++) {
    sim.step(DT, i === 20 ? { ...IDLE, flick: 'l' } : IDLE)
    for (const e of sim.events) if (e.t === 'bank') entries = e.entries
    sim.events.length = 0
  }
  assert.deepEqual(
    entries.map((e) => [e.name, e.from, e.to]),
    [
      ['Kickflip', 'a', 'b'],
      ['A to B', 'a', 'b'],
    ],
  )
  assert.ok(!log.includes('bail'))
})

test('an ollie up and back down on one thing is no transfer', () => {
  const twins = buildPark({
    room: { x: 8, z: 4 },
    start: { x: 0, z: 0, heading: 0 },
    solids: [0, 3].map((x) => ({ id: `t${x}`, shape: 'box' as const, x, z: 0, r: 0, w: 1.9, d: 1.9, h: 0.25, look: 'none' })),
    rails: [],
    gaps: [{ name: 'Across', pts: 300, from: ['t0', 't3'], to: ['t0', 't3'] }],
  })
  const sim = new Sim(statsFor(freshSave().equipped), 1, twins)
  const names: string[] = []
  sim.step(DT, { ...IDLE, release: true })
  for (let i = 0; i < 200; i++) {
    sim.step(DT, IDLE)
    for (const e of sim.events) if (e.t === 'trick') names.push(e.name)
    sim.events.length = 0
  }
  assert.deepEqual(names, ['Ollie'])
})

test('a board that fell off the bottom of a ramp is handed back on the flat, not on the ramp to fall again', () => {
  const chute = buildPark({
    room: { x: 6, z: 5 },
    drops: ['s'],
    start: { x: 0, z: 0, heading: 0 },
    solids: [{ id: 'chute', shape: 'wedge', x: 0, z: 3.4, r: Math.PI / 2, w: 3.2, d: 2, h: 0.9, look: 'none' }],
    rails: [],
  })
  const sim = new Sim(statsFor(freshSave().equipped), 1, chute)
  Object.assign(sim, { x: 0, z: 2.2, y: chute.heightAt(0, 2.2), heading: Math.PI, s: 3 })
  let falls = 0
  for (let i = 0; i < 120 * 12; i++) {
    sim.step(DT, IDLE)
    for (const e of sim.events) if (e.t === 'bail') falls++
    sim.events.length = 0
  }
  assert.equal(falls, 1)
})
