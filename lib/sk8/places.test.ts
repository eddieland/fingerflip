// Every place, as data: that what it names exists, that what there is to find can be got to, and that every named gap
// can be landed on the board the game starts you with.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { achieve, reach } from '@/scripts/bot'
import { buildPark, clearance, covers } from './park'
import { places } from './places'
import { afterGoal, afterSession, freshSave, isOpen, loadSave, storeSave } from './progress'
import { isSpecial } from './tricks'

/** Gaps that want a better board than the first: something to save up for, so no goal may ask for one. Each with the number of a try that makes it. */
const LATER: Record<string, number> = { 'Can Opener': 573 }
const BEST = { deck: 'deck-holo', wheels: 'wheels-gold', trucks: 'trucks-gold', grip: 'grip-bolt' }

/** The sides of each place with nothing beyond them. Listed again here because a place still plays without them, as a room with a wall there. */
const DROPS: Record<string, string[]> = { bedroom: [], kitchen: ['e'] }

test('places open in order, the first at once, and never need more goals than there are before them', () => {
  assert.equal(places[0].needs, 0)
  assert.equal(new Set(places.map((p) => p.id)).size, places.length)
  let before = 0
  let last = -1
  for (const p of places) {
    assert.ok(p.needs > last, `${p.id} opens before the place ahead of it`)
    // Room to skip the hard ones: two in three of what is open is enough.
    assert.ok(p.needs <= (before * 2) / 3, `${p.id} needs ${p.needs} of the ${before} goals before it`)
    before += p.goals.length
    last = p.needs
  }
})

for (const p of places) {
  const park = buildPark(p)
  const ids = [...park.solids, ...park.rails].map((s) => s.id)
  const known = (list: string[] = []) => {
    for (const id of list) assert.ok(id === 'floor' || ids.some((i) => covers([id], i)), `${p.id} has nothing called ${id}`)
  }

  test(`${p.id}: gaps and goals name things that are there`, () => {
    const gaps = [...park.gaps.map((g) => g.name), ...park.solids.flatMap((s) => (s.gap ? [s.gap.name] : []))]
    for (const g of park.gaps) known([...g.from, ...g.to])
    assert.equal(new Set(p.goals.map((g) => g.id)).size, p.goals.length)
    assert.ok(p.goals.length >= 8, 'at least eight goals')
    for (const g of p.goals) {
      if ('on' in g) known(g.on)
      if (g.t === 'gap') assert.ok(gaps.includes(g.name) && !(g.name in LATER), `no gap called ${g.name}, or not on the first board`)
      if (g.t === 'special') assert.ok(!g.name || isSpecial(g.name), `no special called ${g.name}`)
      if (g.t === 'trick') assert.ok(g.names.length > 0 && g.names.every((n) => n.trim() === n))
    }
    assert.equal(p.goals.filter((g) => g.t === 'items').length, 1)
    assert.equal(p.goals.filter((g) => g.t === 'secret').length, 1)
  })

  test(`${p.id}: it drops where it should, and nowhere else`, () => {
    assert.deepEqual(park.drops, DROPS[p.id])
    const { x, z } = p.room
    for (const [side, at] of Object.entries({ e: [x + 0.5, 1], w: [-x - 0.5, 1], n: [1, -z - 0.5], s: [1, z + 0.5] })) assert.equal(park.over(at[0], at[1]), park.drops.includes(side as 'e'), side)
  })

  test(`${p.id}: the start, the items and the secret are where a board can be`, () => {
    assert.equal(park.heightAt(p.start.x, p.start.z), 0)
    assert.equal(p.items.length, 5)
    for (const it of p.items) {
      assert.ok(Math.abs(it.x) < p.room.x - 0.4 && Math.abs(it.z) < p.room.z - 0.4, `an item at ${it.x}, ${it.z} is out of reach`)
      const above = it.y - park.heightAt(it.x, it.z)
      for (const b of park.bars) assert.ok(clearance(b, it.x, it.z) > 0.1 || it.y > b.h + 0.1, `an item at ${it.x}, ${it.z} is inside ${b.id}`)
      assert.ok(above > 0.1 && above < 1.1, `an item at ${it.x}, ${it.z} is ${above.toFixed(2)} off what is under it`)
    }
    const top = park.heightAt(p.secret.x, p.secret.z)
    assert.ok(top >= p.secret.y - 1e-6, `the secret wants a height of ${p.secret.y}, and there it is ${top}`)
    // Grinding along any edge of what it is on top of finds it too, by the middle of the edge.
    const on = park.solidAt(p.secret.x, p.secret.z)
    for (const r of park.rails) {
      if (!on?.edges || !covers([on.id], r.id)) continue
      const near = Math.hypot((r.ax + r.bx) / 2 - p.secret.x, (r.az + r.bz) / 2 - p.secret.z)
      assert.ok(Math.min(r.ay, r.by) > p.secret.y + 0.04 && near < p.secret.r - 0.1, `a grind along ${r.id} can miss the secret`)
    }
  })

  for (const g of p.goals)
    if (g.t === 'line' || g.t === 'grind' || g.t === 'manual' || g.t === 'secret')
      test(`${p.id}: "${g.text}" can be done on the first board`, () => {
        assert.ok(achieve(p, g, freshSave().equipped) !== null, 'nothing the bot tried did it')
      })

  // The toaster is as tall as anything with an edge should be: a board gets up there off a ramp, and no higher.
  test(`${p.id}: nothing to grind is out of reach`, () => {
    for (const s of park.solids) if (s.edges) assert.ok(s.h <= 1.6, `${s.id} is ${s.h} tall`)
  })

  const named = new Set([...park.gaps.map((g) => g.name), ...park.solids.flatMap((s) => (s.gap ? [s.gap.name] : []))])
  for (const name of named) {
    const later = name in LATER
    test(`${p.id}: "${name}" can be landed on the ${later ? 'best' : 'first'} board`, () => {
      const n = later ? reach(p, name, BEST, 1, LATER[name]) : reach(p, name, freshSave().equipped)
      assert.ok(n !== null, 'nothing the bot tried made it')
    })
  }
}

test('a save from before there were places keeps its best as the first place\u2019s, and opens only what it has earned', () => {
  const store = new Map<string, string>()
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } })
  store.set('sk8:v1', JSON.stringify({ v: 1, best: 4321, bucks: 50, seenHelp: true, sound: 0.2 }))
  const old = loadSave()
  assert.deepEqual(old.bests, { [places[0].id]: 4321 })
  assert.deepEqual(old.goals, {})
  assert.equal(old.place, places[0].id)
  assert.equal(old.bucks, 50)
  // Rubbish in the store is dropped, not believed.
  store.set('sk8:v1', JSON.stringify({ goals: { bedroom: ['score-1', 'nope'], moon: ['x'] }, bests: { bedroom: 'lots', moon: 5 }, place: 'moon' }))
  const odd = loadSave()
  assert.deepEqual(odd.goals, { bedroom: ['score-1'] })
  assert.deepEqual(odd.bests, {})
  assert.equal(odd.place, places[0].id)
  for (const p of places) if (p.needs > 1) assert.equal(isOpen(odd, p), false)
})

test('storing a save keeps the goals and bests another tab has stored since', () => {
  const store = new Map<string, string>()
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } })
  const [{ id, goals }] = places
  storeSave({ ...freshSave(), goals: { [id]: [goals[0].id] }, bests: { [id]: 900 } })
  const kept = storeSave({ ...freshSave(), music: 0.1, goals: { [id]: [goals[1].id] }, bests: { [id]: 500 } })
  assert.deepEqual(kept.goals[id].toSorted(), [goals[0].id, goals[1].id].toSorted())
  assert.equal(kept.bests[id], 900)
  assert.deepEqual(loadSave().goals[id].toSorted(), kept.goals[id].toSorted())
})

test('a goal pays once, the moment it is done, and a session for its score', () => {
  const [first] = places
  const g = first.goals.slice(0, 2)
  let s = freshSave()
  for (const x of [...g, g[0]]) s = afterGoal(s, first.id, x.id)
  assert.equal(s.bucks, 50)
  assert.deepEqual(s.goals[first.id], g.map((x) => x.id))
  const a = afterSession(s, { place: first.id, score: 1000, bestCombo: 400 })
  assert.equal(a.bucks, 60)
  assert.equal(a.bests[first.id], 1000)
  const b = afterSession(a, { place: first.id, score: 500, bestCombo: 400 })
  assert.equal(b.bucks, 65)
  assert.equal(b.bests[first.id], 1000)
})
