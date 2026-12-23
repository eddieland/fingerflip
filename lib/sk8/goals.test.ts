// Goals, fed what the sim would have said.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Goals, type Goal } from './goals'
import { places, type Place } from './places'
import { freshSave, statsFor } from './progress'
import { Sim, type ComboEntry, type SimEvent } from './sim'
import { specials } from './tricks'

const goals: Goal[] = [
  { id: 'score', t: 'score', pts: 1000, text: '' },
  { id: 'combo', t: 'combo', pts: 500, text: '' },
  { id: 'mult', t: 'mult', n: 3, text: '' },
  { id: 'gap', t: 'gap', name: 'Mag Gap', text: '' },
  { id: 'flips', t: 'trick', names: ['Kickflip'], n: 3, text: '' },
  { id: 'onto', t: 'trick', names: ['Heelflip'], on: ['pizza'], text: '' },
  { id: 'grind', t: 'grind', secs: 1, on: ['funbox'], text: '' },
  { id: 'manual', t: 'manual', secs: 1, text: '' },
  { id: 'line', t: 'line', on: ['funbox', 'ruler-e'], text: '' },
  { id: 'any', t: 'special', text: '' },
  { id: 'that', t: 'special', name: 'Paper Cut', text: '' },
  { id: 'items', t: 'items', text: '' },
  { id: 'secret', t: 'secret', text: '' },
]
const place: Place = { ...places[0], goals, items: [{ x: 1, z: 1, y: 0.2 }, { x: 5, z: 5, y: 0.2 }], secret: { x: 9, z: 9, y: 1, r: 1, name: 'Here' } }

function tracker(done: string[] = []) {
  const sim = new Sim(statsFor(freshSave().equipped))
  const g = new Goals(place, done)
  const ids = (events: SimEvent[]) => g.step(sim, events).flatMap((e) => (e.t === 'goal' ? [e.goal.id] : []))
  const bank = (entries: ComboEntry[], pts = 100) => ids([{ t: 'bank', pts, mult: entries.length, entries }])
  return { sim, g, bank, ids }
}

test('a goal is done by a combo that banks, once', () => {
  const { bank } = tracker()
  assert.deepEqual(bank([{ name: 'Mag Gap', pts: 300 }], 600), ['combo', 'gap'])
  assert.deepEqual(bank([{ name: 'Mag Gap', pts: 300 }], 600), [])
  assert.deepEqual(bank([1, 2, 3].map((n) => ({ name: `T${n}`, pts: 5 }))), ['mult'])
})

test('a goal done in an earlier session stays done', () => {
  assert.deepEqual(tracker(['gap']).bank([{ name: 'Mag Gap', pts: 300 }]), [])
})

test('tricks are counted across a session, and where they were done matters if the goal says so', () => {
  const { bank } = tracker()
  const flip = { name: 'Kickflip', pts: 100, from: 'floor', to: 'floor' }
  assert.deepEqual(bank([flip, flip]), [])
  assert.deepEqual(bank([flip]), ['flips'])
  assert.deepEqual(bank([{ name: 'Heelflip', pts: 100, from: 'floor', to: 'floor' }]), [])
  assert.deepEqual(bank([{ name: 'Heelflip', pts: 100, from: 'floor', to: 'pizza' }]), ['onto'])
})

test('a trick done the hard way counts for the plain one, a double as two', () => {
  const { bank } = tracker()
  assert.deepEqual(bank([{ name: 'Fakie Kickflip', pts: 120 }]), [])
  assert.deepEqual(bank([{ name: 'Double Kickflip', pts: 350 }]), ['flips'])
  assert.deepEqual(bank([{ name: 'Fakie Heelflip Out', pts: 180, from: 'pizza:n', to: 'floor' }]), ['onto'])
})

test('a goal can want any special, or one', () => {
  const { bank } = tracker()
  assert.deepEqual(bank([{ name: '360 Flip', pts: 300 }]), [])
  assert.deepEqual(bank([{ name: 'Thumb War', pts: 600 }], 100), ['any'])
  assert.deepEqual(bank([{ name: 'Paper Cut', pts: 650 }], 100), ['that'])
})

test('the pizza box wants a flip on to it, and a special is one', () => {
  const pizza = places[0].goals.find((g) => g.id === 'pizza')!
  assert.ok(pizza.t === 'trick' && specials.every((s) => pizza.names.includes(s.name)))
})

test('a goal for tricks in one combo goes by what the combo was multiplied by', () => {
  const { ids } = tracker()
  const entries = ['Kickflip', 'Heelflip', 'Swivel'].map((name) => ({ name, pts: 60 }))
  assert.deepEqual(ids([{ t: 'bank', pts: 100, mult: 2, entries }]), [])
  assert.deepEqual(ids([{ t: 'bank', pts: 100, mult: 3, entries }]), ['mult'])
})

test('grinds and manuals are timed, and a solid’s name covers its edges', () => {
  const { bank } = tracker()
  const on = (id: string, secs: number, name = '50-50') => ({ name, pts: 100, from: id, to: id, held: name.endsWith('Manual') ? ('manual' as const) : ('grind' as const), secs })
  assert.deepEqual(bank([on('ruler-e', 2)]), [])
  assert.deepEqual(bank([on('funbox:a', 0.9)]), [])
  assert.deepEqual(bank([on('funbox:a', 1.1)]), ['grind'])
  assert.deepEqual(bank([on('floor', 1.1, 'Nose Manual')]), ['manual'])
  assert.deepEqual(bank([on('funbox:b', 0.1), on('ruler-e', 0.1)]), ['line'])
})

test('items are picked up by riding through them, and all of them in one session is the goal', () => {
  const { sim, g, ids } = tracker()
  Object.assign(sim, { x: 1, z: 1, y: 2 })
  assert.deepEqual(ids([]), [])
  assert.deepEqual(g.got, [false, false], 'too far over it')
  sim.y = 0
  assert.deepEqual(g.step(sim, []), [{ t: 'item', i: 0, got: 1, of: 2 }])
  Object.assign(sim, { x: 5, z: 5 })
  assert.deepEqual(ids([]), ['items'])
})

test('the secret wants the board up on it, not flying over', () => {
  const { sim, ids } = tracker()
  Object.assign(sim, { x: 9, z: 9, y: 0 })
  assert.deepEqual(ids([]), [])
  Object.assign(sim, { y: 1, mode: 'air' })
  assert.deepEqual(ids([]), [])
  sim.mode = 'ride'
  assert.deepEqual(ids([]), ['secret'])
  assert.deepEqual(ids([]), [])
})
