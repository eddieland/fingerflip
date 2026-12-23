// The sim, played from a script: each test scripts the two thumbs, steps the
// physics and reads back the events and the score. Run with `pnpm test`.
// Assertions are on what happened (events, names, points), never on timing
// measured from a clock.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildPark } from './park'
import { bedroom } from './places/bedroom'
import { freshSave, statsFor } from './progress'
import { Sim, type ComboEntry, type Input } from './sim'
import { flickTricks, specials, type Flick } from './tricks'

const { heightAt, room: ROOM, solids } = buildPark(bedroom)

/** The game steps twice a frame at 60 frames a second. */
const DT = 1 / 120
const EAST = Math.PI / 2
const IDLE: Input = { sx: 0, sz: 0, hold: false, flick: null, release: false }
/** The steering thumb pushed up the screen, and to the right. */
const NORTH = { sz: -1 }
const RIGHT = { sx: 1 }

/** A sim on the stock board, with a log of what it reported: tricks as "Kickflip:100", banks as "bank:330". */
function session(seed?: number, equipped = freshSave().equipped) {
  const sim = new Sim(statsFor(equipped), seed)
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

// ---- names, links, stoke ----

/** The best board the shop sells: its pop has time for more. */
const BEST = { deck: 'deck-holo', wheels: 'wheels-gold', trucks: 'trucks-gold', grip: 'grip-bolt' }

/** Step until something banks, and hand over what was in it. */
function banked(sim: Sim, inp: Partial<Input> = {}): ComboEntry[] {
  for (let i = 0; i < 1200; i++) {
    sim.step(DT, { ...IDLE, ...inp })
    for (const e of sim.events) if (e.t === 'bank') return e.entries
    sim.events.length = 0
  }
  throw new Error('nothing banked')
}

/** Pop with this, then run until the board is this many seconds from the ground (the floor is flat where it is). */
function falling(s: ReturnType<typeof session>, inp: Partial<Input>, before: number) {
  s.run(1, NORTH)
  s.tap({ ...NORTH, ...inp })
  s.until(NORTH, () => s.sim.mode === 'air' && s.sim.vy < 0 && s.sim.y + s.sim.vy * before - 8 * before * before <= 0)
}

test('rolling tail first makes a trick fakie, for a fifth more', () => {
  for (const [inp, want] of [
    [{ flick: 'l' }, 'Fakie Kickflip:120'],
    [{ release: true }, 'Fakie Ollie:30'],
  ] as const) {
    const { sim, log, run, tap } = session()
    sim.s = -4
    tap(inp)
    run(1.2)
    assert.deepEqual(tricks(log), [want])
  }
})

test('the same flick again in one air is one trick, a double, in place of the single', () => {
  const { sim, run, tap } = session(1, BEST)
  run(1, NORTH)
  tap({ flick: 'l' })
  run(0.1)
  tap({ flick: 'l' })
  const [double, ...rest] = banked(sim)
  assert.deepEqual(rest, [])
  assert.deepEqual(double, { name: 'Double Kickflip', pts: 350, from: 'floor', to: 'floor' })
  assert.equal(sim.score, 350)
})

test('three the same are a triple, and a different one still chains', () => {
  const { sim, log, run, tap } = session()
  Object.assign(sim, { mode: 'air', y: 24, vy: 6 })
  for (const flick of ['r', 'r', 'r', 'd', 'd'] as const) {
    tap({ flick })
    run(0.41)
  }
  run(1.5)
  assert.deepEqual(tricks(log), ['Heelflip:100', 'Double Heelflip:350', 'Triple Heelflip:700', 'Pop Shove-it:90', 'Double Pop Shove-it:315'])
  assert.equal(sim.score, (700 + 315) * 2)
})

test('past a triple, the same flick starts again', () => {
  const { sim, log, run, tap } = session()
  Object.assign(sim, { mode: 'air', y: 24, vy: 6 })
  for (let i = 0; i < 4; i++) {
    tap({ flick: 'l' })
    run(0.41)
  }
  run(1.5)
  assert.deepEqual(tricks(log), ['Kickflip:100', 'Double Kickflip:350', 'Triple Kickflip:700', 'Kickflip:100'])
})

test('two kickflips with a landing between them are two tricks', () => {
  const { log, run, tap, until } = session()
  run(1, NORTH)
  tap({ flick: 'l' })
  until({}, () => log.includes('land'))
  tap({ flick: 'l' })
  run(1.5)
  assert.equal(log.at(-1), 'bank:330')
})

test('a flip out of a grind says so and pays half as much again', () => {
  const { sim, tap } = ollieAtRuler(true)
  assert.equal(sim.mode, 'grind')
  tap({ hold: true, flick: 'r' })
  const [grind, flip] = banked(sim)
  assert.equal(grind.held, 'grind')
  assert.deepEqual(flip, { name: 'Heelflip Out', pts: 150, from: 'ruler-e', to: 'floor' })
})

test('a swipe back as the board lands swivels it round, once a landing, and holds the combo open', () => {
  const s = session()
  const { sim, log, run, tap, until } = s
  run(1, NORTH)
  tap({ flick: 'l' })
  until({}, () => log.includes('land'))
  const speed = sim.s
  tap({ sz: 1, kick: true })
  assert.ok(Math.abs(wrapTo(sim.heading - Math.PI)) < 0.01, `facing ${sim.heading}`)
  assert.ok(sim.s < -speed * 0.85, `rolling at ${sim.s}`)
  assert.ok(Math.abs(Math.abs(sim.turnA) - Math.PI) < 0.1, 'it is drawn where it was')
  // The thumb comes back up over a few frames, and does not brake it; a bank would have come by now.
  run(0.1, { sz: 1, kick: true })
  assert.ok(sim.s < -speed * 0.8, `braked to ${sim.s}`)
  run(0.2)
  assert.equal(sim.turnA, 0)
  assert.equal(sim.score, 0)
  // Popped again it is rolling tail first, and the next landing can turn it again, for nothing.
  tap({ flick: 'l' })
  until({}, () => sim.mode === 'ride')
  tap({ sz: 1, kick: true })
  const entries = banked(sim)
  assert.deepEqual(entries.map((e) => `${e.name}:${e.pts}`), ['Kickflip:100', 'Swivel:30', 'Fakie Kickflip:120'])
  assert.deepEqual([entries[1].from, entries[1].to], ['floor', 'floor'])
  assert.equal(log.filter((l) => l === 'swivel').length, 2)
})

test('one landing has one swivel in it, however many swipes', () => {
  const s = session()
  s.run(1, NORTH)
  s.tap({ flick: 'l' })
  s.until({}, () => s.log.includes('land'))
  s.tap({ sz: 1, kick: true })
  s.until({}, () => s.sim.turnA === 0)
  // Still going up the screen, the combo still open: a swipe back now is the brake.
  assert.ok(s.sim.combo.length === 2 && s.sim.speed > 2)
  s.tap({ sz: 1, kick: true })
  assert.ok(s.sim.speed < 1)
  s.run(1)
  assert.deepEqual(tricks(s.log), ['Kickflip:100', 'Swivel:30'])
})

test('only the first swivel of a combo holds it open, and the next combo has a first of its own', () => {
  const s = session()
  s.sim.z = 11
  s.run(0.8, NORTH)
  /** Kickflip, land, swivel: how long until it would bank. Then either let it, or go again. */
  const swivel = (flick: Flick) => {
    const n = s.log.filter((l) => l === 'land').length
    s.tap({ flick })
    s.until({}, () => s.log.filter((l) => l === 'land').length > n)
    const way = s.sim.heading + (s.sim.s < 0 ? Math.PI : 0)
    s.tap({ sx: -Math.sin(way), sz: Math.cos(way), kick: true })
  }
  const link = () => {
    const banks = s.log.filter((l) => l.startsWith('bank')).length
    let t = 0
    s.until({}, () => (t += DT) > 0 && s.log.filter((l) => l.startsWith('bank')).length > banks)
    return t
  }
  swivel('l')
  const first = link()
  Object.assign(s.sim, { z: 9 })
  swivel('l')
  swivel('r')
  const second = link()
  Object.assign(s.sim, { z: 9 })
  swivel('l')
  const fresh = link()
  assert.ok(Math.abs(first - 0.4) < 0.02, `held for ${first}`)
  // No longer than a landing does.
  assert.ok(second < 0.18, `then for ${second}`)
  assert.ok(Math.abs(fresh - first) < 0.01, `and in a new combo ${fresh}`)
})

test('only the first wallop of a combo multiplies it, and no swivel does', () => {
  const { sim } = session()
  const e = (name: string) => ({ name, pts: 10 })
  sim.combo = [e('Kickflip'), e('Swivel'), e('Wallop'), e('Heelflip'), e('Wallop')]
  assert.equal(sim.mult, 3)
  assert.equal(sim.comboTotal(), 50 * 3)
  sim.settle()
  const [bank] = sim.events
  assert.ok(bank.t === 'bank' && bank.mult === 3 && bank.pts === 150)
})

test('with nothing to link, or too late, a swipe back is the brake it always was', () => {
  const { sim, log, run, tap, until } = session()
  run(1, NORTH)
  tap({ flick: 'l' })
  until({}, () => log.includes('bank:100'))
  tap({ sz: 1, kick: true })
  assert.ok(sim.speed < 1)
  assert.ok(!log.includes('swivel'))
})

test('a tap just after bumping a wall pops off it, on the ground', () => {
  const s = session()
  const { sim, log, run, tap, until } = s
  Object.assign(sim, { x: 16.5, z: 2.5, heading: -EAST, s: 4 })
  until({}, () => log.includes('bonk'))
  run(0.1)
  tap({ release: true })
  assert.ok(sim.vx > 2, `thrown out at ${sim.vx}`)
  assert.deepEqual(banked(sim), [{ name: 'Wallop', pts: 80, from: 'floor', to: 'floor' }])
  // Left longer than that, it is only an ollie.
  const late = session()
  Object.assign(late.sim, { x: 16.5, z: 2.5, heading: -EAST, s: 4 })
  late.until({}, () => late.log.includes('bonk'))
  late.run(0.3)
  late.tap({ release: true })
  late.run(1)
  assert.deepEqual(tricks(late.log), ['Fakie Ollie:30'].slice(0, tricks(late.log).length))
  assert.ok(!late.log.some((l) => l.startsWith('Wallop')))
})

test('and in the air, once an air, whether the tap comes just before the bump or just after', () => {
  for (const early of [true, false]) {
    const s = session()
    const { sim, log, run, tap, until } = s
    // At the room's east wall, well up.
    Object.assign(sim, { mode: 'air', x: 16.6, z: -4, y: 1.4, heading: EAST, vx: 4 })
    if (early) {
      until({}, () => sim.x > 17.42)
      tap({ release: true })
      until({}, () => log.includes('bonk'))
    } else {
      until({}, () => log.includes('bonk'))
      run(0.1)
      tap({ release: true })
    }
    run(0.04)
    assert.ok(sim.vy > 2.5 && sim.vx < -2, `${early}: ${sim.vx}, ${sim.vy}`)
    tap({ release: true })
    run(1.5)
    assert.deepEqual(tricks(log), ['Wallop:80'], `${early}`)
  }
})

test('one air has one wallop in it, however many walls', () => {
  const shaft = buildPark({ room: { x: 0.8, z: 6 }, start: { x: 0, z: 0, heading: 0 }, solids: [], rails: [] })
  const sim = new Sim(statsFor(freshSave().equipped), 1, shaft)
  Object.assign(sim, { mode: 'air', y: 12, vx: 4 })
  let bumps = 0
  let wallops = 0
  for (let i = 0; i < 600 && sim.mode === 'air'; i++) {
    const tap = sim.events.some((e) => e.t === 'bonk')
    if (tap) bumps++
    // The next wall at the same speed.
    if (sim.mode === 'air' && !tap) sim.vx = Math.sign(sim.vx) * 4
    sim.events.length = 0
    sim.step(DT, { ...IDLE, release: tap })
    if (sim.events.some((e) => e.t === 'trick' && e.name === 'Wallop')) wallops++
  }
  assert.ok(bumps >= 3, `only bumped ${bumps} times`)
  assert.equal(wallops, 1)
})

test('with the steering thumb still pushing at what it bumped, a tap is a hop on to it', () => {
  // Rolled into the side of the pizza box, and in the air into the side of the room.
  const s = session()
  Object.assign(s.sim, { x: 16.5, z: 2.5, heading: -EAST, s: 4 })
  s.until({}, () => s.log.includes('bonk'))
  s.tap({ sx: -1, release: true })
  assert.ok(s.sim.vx < 2.3, `thrown out at ${s.sim.vx}`)
  const air = session()
  Object.assign(air.sim, { mode: 'air', x: 16.6, z: -4, y: 1.4, heading: EAST, vx: 4 })
  air.until(RIGHT, () => air.log.includes('bonk'))
  air.tap({ ...RIGHT, release: true })
  for (const { sim } of [s, air]) assert.ok(!sim.combo.some((e) => e.name === 'Wallop'))
})

test('nor does a flick with the thumb up on the way over, once it has hopped', () => {
  const s = session()
  Object.assign(s.sim, { x: 16.5, z: 2.5, heading: -EAST, s: 4 })
  s.until({}, () => s.log.includes('bonk'))
  s.tap({ sx: -1, release: true })
  s.run(0.05)
  s.tap({ flick: 'l' })
  assert.equal(s.sim.trick?.name, 'Kickflip')
  assert.ok(!s.sim.combo.some((e) => e.name === 'Wallop'))
})

test('a bump just after a landing holds the combo open long enough to pop off it', () => {
  const s = session()
  const { sim, log, run, tap, until } = s
  // Down off a kickflip a little short of the pizza box.
  Object.assign(sim, { x: 17, z: 2.5, heading: -EAST, s: 3.2 })
  tap({ flick: 'l' })
  until({}, () => log.includes('bonk'))
  assert.ok(log.includes('land') && !log.some((l) => l.startsWith('bank')), log.join(' '))
  run(0.2)
  tap({ flick: 'r' })
  assert.deepEqual(banked(sim).map((e) => e.name), ['Kickflip', 'Wallop', 'Fakie Heelflip'])
})

test('but not for a combo that has popped off a wall already', () => {
  const { sim, log, run, tap, until } = session()
  Object.assign(sim, { x: 17, z: 2.5, heading: -EAST, s: 3.2, combo: [{ name: 'Wallop', pts: 80 }] })
  tap({ flick: 'l' })
  until({}, () => log.includes('bonk'))
  assert.ok(log.includes('land') && !log.some((l) => l.startsWith('bank')), log.join(' '))
  run(0.2)
  assert.equal(log.at(-1), 'bank:360')
})

test('a tap just before touchdown pops at touchdown; a hold let go there does not', () => {
  const s = session()
  falling(s, { flick: 'l' }, 0.02)
  s.tap({ ...NORTH, release: true })
  s.until(NORTH, () => s.log.includes('land'))
  assert.equal(s.sim.mode, 'air')
  assert.ok(s.sim.vy > 4)
  const held = session()
  held.run(1, NORTH)
  held.tap({ ...NORTH, flick: 'l' })
  held.run(0.15, NORTH)
  held.until({ ...NORTH, hold: true }, () => held.sim.vy < 0 && held.sim.y < 0.25)
  held.tap({ ...NORTH, release: true })
  held.run(1, NORTH)
  assert.equal(held.log.at(-1), 'bank:100')
})

test('lifting the thumb after a flick is not a tap', () => {
  const s = session()
  const { sim, log } = s
  Object.assign(sim, { mode: 'air', x: 17, z: -4, y: 1.4, heading: EAST, vx: 4 })
  // Flicked and lifted a moment before the room's east wall: a tap there would pop off it.
  s.tap({ hold: true, flick: 'l' })
  s.until({ hold: true }, () => sim.x > 17.42)
  s.tap({ release: true })
  s.until({}, () => log.includes('bonk'))
  s.run(1.5)
  assert.deepEqual(tricks(log), ['Kickflip:100'])
})

test('a flick just before touchdown carries on into the next air; one before that is still a bail', () => {
  const s = session()
  falling(s, { release: true }, 0.02)
  s.tap({ ...NORTH, flick: 'l' })
  s.until(NORTH, () => s.log.includes('land'))
  assert.equal(s.sim.mode, 'air')
  assert.equal(s.sim.trick?.name, 'Kickflip')
  assert.ok(s.sim.flipA > 0.2, 'it goes on from where it had got to')
  s.run(1.5)
  assert.deepEqual(tricks(s.log), ['Ollie:25', 'Kickflip:100'])
  assert.equal(s.log.at(-1), 'bank:250')
  const early = session()
  falling(early, { release: true }, 0.08)
  early.tap({ ...NORTH, flick: 'l' })
  early.run(0.4)
  assert.ok(early.log.includes('bail'))
})

test('flicking again on top of a trick that has no time left does not save it', () => {
  const s = session()
  falling(s, { release: true }, 0.2)
  s.tap({ ...NORTH, flick: 'l' })
  s.run(0.17, NORTH)
  assert.equal(s.sim.mode, 'air')
  s.tap({ ...NORTH, flick: 'r' })
  s.run(0.1)
  assert.equal(s.sim.mode, 'bail')
})

test('each landing of a combo that needed the moment before it leaves less of one for the next', () => {
  const s = session()
  const count = (what: string) => s.log.filter((l) => l === what).length
  /** Ollie into flick after flick, each a hair before the ground, and how many landings that lasts. */
  const lasts = (most: number) => {
    Object.assign(s.sim, { x: 2.9, z: 9.6, heading: 0, s: 3 })
    s.tap({ release: true })
    const bails = count('bail')
    for (let n = 0; ; n++) {
      if (n < most) {
        s.until({}, () => s.sim.vy < 0 && s.sim.y + s.sim.vy * 0.015 <= 0.002)
        s.tap({ flick: 'lr'[n % 2] as Flick })
      }
      const lands = count('land')
      s.until({}, () => count('bail') > bails || count('land') > lands)
      if (count('bail') > bails || n === most) return n
    }
  }
  // One is forgiven, however many combos have had one before; a string of them is not.
  for (let i = 0; i < 5; i++) {
    assert.equal(lasts(1), 1, `combo ${i + 1}`)
    s.run(1)
  }
  const n = lasts(20)
  assert.ok(n >= 1 && n <= 4, `it lasted ${n} landings`)
})

test('a flick waiting behind a trick when the board lands is not left over for the next air', () => {
  const s = session()
  s.run(1, NORTH)
  s.tap({ release: true })
  s.run(0.08)
  // Far enough round to land by touchdown, but not done.
  s.tap({ flick: 'ul' })
  s.run(0.2)
  s.tap({ flick: 'r' })
  s.until({}, () => s.sim.mode === 'ride')
  assert.equal(s.sim.trick, null)
  s.run(1)
  assert.equal(s.log.at(-1), 'bank:300')
  s.tap({ release: true })
  s.run(1)
  assert.equal(s.log.at(-1), 'bank:25')
})

/** What one banked combo of these flicks, each off its own ollie, puts in the meter. */
function stokeFrom(flicks: Flick[]) {
  const s = session()
  s.sim.z = 11
  for (const flick of flicks) {
    s.tap({ flick })
    s.until({ sz: 0 }, () => s.sim.mode === 'ride')
  }
  s.until({}, () => s.log.some((l) => l.startsWith('bank')))
  return s.sim.stoke
}

test('banked combos fill the stoke meter, more for variety; it drains, and a bail empties it', () => {
  const one = stokeFrom(['l'])
  const same = stokeFrom(['l', 'l', 'l'])
  const mixed = stokeFrom(['l', 'r', 'd'])
  assert.ok(one > 0.05 && Math.abs(same - one) < 0.02, `${one}, ${same}`)
  assert.ok(mixed > same * 2.5, `${mixed} for three different, ${same} for one three times`)

  const { sim, log, run, tap } = session()
  sim.hype(0.5)
  run(5)
  assert.ok(sim.stoke < 0.46 && sim.stoke > 0.4 && !sim.stoked, `drained to ${sim.stoke}`)
  sim.hype(1)
  run(DT)
  assert.deepEqual(log, ['stoked'])
  // Stoked, it burns down, and lasts until it is all gone.
  run(8)
  assert.ok(sim.stoked && sim.stoke < 0.6)
  run(9)
  assert.ok(!sim.stoked && sim.stoke === 0)
  sim.hype(1)
  run(1, NORTH)
  tap({ release: true })
  run(0.35)
  tap({ flick: 'ul' })
  run(0.4)
  assert.equal(sim.mode, 'bail')
  assert.ok(!sim.stoked && sim.stoke === 0)
})

test('a trick done another way is no news to the meter, and a combo fills it less once stoked', () => {
  const after = (names: string[], stoked: boolean) => {
    const { sim } = session()
    if (stoked) {
      sim.hype(1)
      sim.stoke = 0.5
    }
    const was = sim.stoke
    sim.combo = names.map((name) => ({ name, pts: 10 }))
    sim.settle()
    return sim.stoke - was
  }
  const one = after(['Kickflip'], false)
  assert.ok(Math.abs(after(['Kickflip', 'Fakie Kickflip', 'Double Kickflip', 'Kickflip Out'], false) - one) < 1e-9)
  assert.ok(after(['Kickflip', 'Varial Kickflip'], false) > one * 1.9)
  const on = after(['Kickflip'], true)
  assert.ok(on > 0 && on < one / 2, `${on} stoked, ${one} not`)
})

test('all eight flicks are remembered: going round them again is no news, and a swivel never is', () => {
  const { sim } = session()
  const names = Object.values(flickTricks).map((t) => t.name)
  const gain = (...did: string[]) => {
    sim.stoke = 0
    sim.combo = did.map((name) => ({ name, pts: 10 }))
    sim.settle()
    return sim.stoke
  }
  const first = names.map((n) => gain(n, 'Swivel'))
  const again = names.map((n) => gain(n, 'Swivel'))
  assert.ok(Math.max(...first) < 0.11)
  assert.ok(Math.max(...again) < Math.min(...first) / 2)
})

test('steady varied play is stoked for some of a session, not most of it', () => {
  const s = session()
  const flicks: Flick[] = ['l', 'r', 'd', 'dl', 'dr', 'u', 'ul', 'ur']
  let on = 0
  // Four different flips to a combo, a breath between them, in the middle of the floor, for two minutes.
  for (let t = 0, n = 0; t < 120; ) {
    Object.assign(s.sim, { x: 2.9, z: 9.6, heading: 0, s: 3 })
    for (let k = 0; k < 4; k++) {
      s.tap({ flick: flicks[n++ % flicks.length] })
      for (; s.sim.mode === 'air'; t += DT) {
        s.run(DT)
        if (s.sim.stoked) on += DT
      }
    }
    for (let i = 0; i < 90; i++, t += DT) {
      s.run(DT)
      if (s.sim.stoked) on += DT
    }
  }
  assert.ok(!s.log.includes('bail'))
  assert.ok(on > 10 && on <= 40, `stoked for ${on.toFixed(0)} s of 120`)
})

/** Two flicks `apart` seconds from each other, off the floor on this board, and what came of it. */
function twoStep([a, b]: [Flick, Flick], apart: number, equipped = freshSave().equipped, stoked = true) {
  const s = session(1, equipped)
  s.run(1, NORTH)
  if (stoked) s.sim.hype(1)
  s.tap({ flick: a })
  s.run(apart - DT)
  const first = { name: s.sim.trick?.name, flip: s.sim.flipA, shuv: s.sim.shuvA, wrap: s.sim.wrapA }
  s.tap({ flick: b })
  const then = { name: s.sim.trick?.name, flip: s.sim.flipA, shuv: s.sim.shuvA, wrap: s.sim.wrapA }
  s.run(1.5)
  return { ...s, first, then }
}

test('stoked, two different flicks fast are a special, and the first never waits to see', () => {
  const { log, sim, first, then } = twoStep(['l', 'r'], 0.15)
  assert.equal(first.name, 'Kickflip')
  assert.ok(first.flip > 1.5, 'the kickflip was already well on its way')
  assert.equal(then.name, 'Thumb War')
  assert.ok(Math.abs(then.flip - first.flip) < 0.4, 'and the board jumped')
  assert.deepEqual(tricks(log), ['Thumb War:600'])
  assert.ok(log.includes('special'))
  assert.equal(sim.score, 600)
})

test('every special but the two big ones can be landed off the floor on the first board, and those on the best', () => {
  for (const s of specials) {
    const stock = twoStep(s.keys, 0.15)
    assert.equal(stock.sim.score, s.big ? 0 : s.pts, `${s.name} on the first board`)
    if (s.big) assert.equal(twoStep(s.keys, 0.15, BEST).sim.score, s.pts, `${s.name} on the best`)
  }
  assert.equal(new Set(specials.map((s) => `${s.flip} ${s.shuv} ${s.wrap}`)).size, specials.length, 'each turns its own way')
  assert.ok(specials.every((s) => s.pts >= 600 && s.pts <= 1500))
})

test('not stoked, too slow, or the same way twice, two flicks are two flicks', () => {
  assert.deepEqual(tricks(twoStep(['l', 'r'], 0.15, BEST, false).log), ['Kickflip:100', 'Heelflip:100'])
  assert.deepEqual(tricks(twoStep(['l', 'r'], 0.24, BEST).log), ['Kickflip:100', 'Heelflip:100'])
  assert.deepEqual(tricks(twoStep(['l', 'l'], 0.15, BEST).log), ['Kickflip:100', 'Double Kickflip:350'])
})

test('a grind or a manual started stoked has a name of its own and pays double', () => {
  const s = session()
  s.sim.x = 9
  s.sim.z = 7
  s.sim.hype(1)
  s.run(0.9, NORTH)
  s.tap({ ...NORTH, release: true })
  s.run(0.2, NORTH)
  s.until({ hold: true }, () => s.sim.mode === 'grind')
  const before = s.sim.grindPts
  s.run(0.2, { hold: true })
  assert.ok(Math.abs(s.sim.grindPts - before - 68) <= 2, `paid ${s.sim.grindPts - before} in 0.2 s`)
  const [grind] = banked(s.sim)
  assert.equal(grind.name, 'Butter Knife')
  assert.deepEqual([grind.from, grind.to, grind.held], ['ruler-e', 'ruler-e', 'grind'])
  assert.ok(grind.pts > 260 && grind.secs! > 0.2, `${grind.pts} for ${grind.secs} s`)

  const m = session()
  m.run(1, NORTH)
  m.sim.hype(1)
  m.until({ ...NORTH, hold: true }, () => m.sim.manual !== 0)
  m.run(0.5, { ...NORTH, hold: true })
  const [manual] = banked(m.sim, NORTH)
  assert.equal(manual.name, 'Look Mom')
  assert.ok(manual.pts > 220 && manual.held === 'manual' && manual.secs! > 0.45, JSON.stringify(manual))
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

test('and so does one with specials, swivels and pops off walls in it', () => {
  const play = () => {
    const s = session(5, BEST)
    s.sim.hype(1)
    const keys: Flick[] = ['l', 'r', 'u', 'd']
    for (let i = 0; i < 60; i++) {
      s.tap({ flick: keys[i % 4] })
      s.run(0.05 + (i % 5) * 0.04, { sx: Math.cos(i), sz: Math.sin(i), hold: i % 7 === 0 })
      s.tap({ flick: keys[(i * 3 + 1) % 4] })
      s.run(0.3, { sx: Math.sin(i), hold: i % 3 === 0 })
      s.until({}, () => s.sim.mode === 'ride')
      const way = s.sim.heading + (s.sim.s < 0 ? Math.PI : 0)
      s.tap({ sx: -Math.sin(way), sz: Math.cos(way), kick: true })
      s.run(0.15)
      s.tap({ release: i % 2 === 0 })
      s.run(0.4)
      if (i % 10 === 0) s.sim.hype(1)
    }
    const { x, z, heading, score, stoke } = s.sim
    return { log: s.log, end: { x, z, heading, score, stoke } }
  }
  const a = play()
  for (const what of ['special', 'swivel']) assert.ok(a.log.includes(what), `no ${what} in it`)
  assert.deepEqual(play(), a)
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
