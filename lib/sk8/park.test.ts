// The room as the board feels it: the height field and the rails.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildPark, clears, WALL_H } from './park'
import { bedroom } from './places/bedroom'

const { heightAt, rails, room: ROOM, solids, start: START } = buildPark(bedroom)

const solid = (id: string) => {
  const s = solids.find((s) => s.id === id)
  assert.ok(s, `no solid called ${id}`)
  return s
}
const near = (got: number, want: number) => assert.ok(Math.abs(got - want) < 1e-9, `${got} is not ${want}`)

test('the floor is flat, and past the room’s edge is wall', () => {
  assert.equal(heightAt(START.x, START.z), 0)
  assert.equal(heightAt(ROOM.x - 0.01, 0), 0)
  assert.equal(heightAt(ROOM.x + 0.01, 0), WALL_H)
  assert.equal(heightAt(0, -ROOM.z - 0.01), WALL_H)
})

test('a box is its height all over its top, and floor beside it', () => {
  const box = solid('funbox')
  // It lies with its long side down the screen: 1.8 wide, 2.6 long.
  near(heightAt(box.x, box.z), box.h)
  near(heightAt(box.x + 0.85, box.z - 1.25), box.h)
  assert.equal(heightAt(box.x + 0.95, box.z), 0)
})

test('a wedge climbs in a straight line toward its high end', () => {
  const w = solid('funbox-s')
  // Its high end faces north, against the funbox.
  near(heightAt(w.x, w.z), w.h / 2)
  near(heightAt(w.x, w.z - w.w / 4), w.h * 0.75)
  assert.ok(heightAt(w.x, w.z + w.w / 2 - 0.01) < 0.01)
})

test('a quarter pipe curves up from the floor to its lip, then is flat', () => {
  const q = solid('quarter-s')
  const run = q.w - (q.deck ?? 0)
  // Its low end faces north. Sample from there to the lip.
  let last = -1
  for (let i = 0; i <= 10; i++) {
    const h = heightAt(q.x, q.z - q.w / 2 + 0.001 + (run - 0.002) * (i / 10))
    assert.ok(h > last, 'the curve only goes up')
    assert.ok(h <= q.h)
    last = h
  }
  near(heightAt(q.x, q.z + q.w / 2 - 0.1), q.h)
  // A curve, not a slope: halfway along it is well under half its height.
  assert.ok(heightAt(q.x, q.z - q.w / 2 + run / 2) < q.h * 0.4)
})

test('a can is round', () => {
  const can = solid('can-1')
  near(heightAt(can.x + 0.3, can.z), can.h)
  // Inside its square, outside its circle.
  assert.equal(heightAt(can.x + 0.3, can.z + 0.3), 0)
})

test('every rail has a length, a name of its own, and lies inside the room', () => {
  const seen = new Set<string>()
  for (const r of rails) {
    assert.ok(!seen.has(r.id), `two rails called ${r.id}`)
    seen.add(r.id)
    assert.ok(r.len > 0.5, `${r.id} is ${r.len} long`)
    for (const [x, z] of [
      [r.ax, r.az],
      [r.bx, r.bz],
    ]) {
      assert.ok(Math.abs(x) < ROOM.x && Math.abs(z) < ROOM.z, `${r.id} leaves the room`)
    }
  }
})

test('a solid’s grindable edges become rails at the height of its top', () => {
  const edges = (id: string) => rails.filter((r) => r.id.startsWith(`${id}:`))
  assert.equal(edges('pizza').length, 4)
  assert.equal(edges('funbox').length, 2)
  assert.equal(edges('quarter-s').length, 1)
  assert.equal(edges('shoebox').length, 0)
  for (const r of edges('funbox')) {
    assert.equal(r.ay, solid('funbox').h)
    near(r.len, solid('funbox').w)
  }
})

test('a rail stands clear of whatever is under it', () => {
  for (const r of rails) {
    if (r.look === 'edge') continue
    for (const t of [0.1, 0.5, 0.9]) {
      const y = r.ay + (r.by - r.ay) * t
      const under = heightAt(r.ax + (r.bx - r.ax) * t, r.az + (r.bz - r.az) * t)
      // A pencil lies on the floor and is ground itself, so it is level with what is under it.
      assert.ok(y >= under, `${r.id} is buried: ${y} against ${under}`)
    }
  }
})

test('a gap is cleared by a line that crosses it with both ends off it', () => {
  const mags = solid('gap-mags')
  assert.ok(clears(mags, mags.x - 2, mags.z, mags.x + 2, mags.z))
  assert.ok(!clears(mags, mags.x - 2, mags.z, mags.x, mags.z), 'landing on it is not clearing it')
  assert.ok(!clears(mags, mags.x - 2, mags.z + 3, mags.x + 2, mags.z + 3), 'nor is going past it')
})

test('every solid has a name of its own', () => {
  assert.equal(new Set(solids.map((s) => s.id)).size, solids.length)
})
