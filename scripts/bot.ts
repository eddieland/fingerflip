/**
 * A seeded bot that skates a park badly on purpose: it steers at the boxes, rails and walls, pops at random, holds and
 * lets go. After every step the board has to be somewhere a board can be:
 *
 *   - in the room, at a height that is a number (or falling off a side that is a drop, from which it is soon handed
 *     back);
 *   - not sunk into a wall (the side of a box, a can, a rail) for longer than it takes to be pushed out, and never by
 *     more than a landing can leave it;
 *   - riding on ground, not on a rail, and never lifted up a step taller than the wheels climb;
 *   - moved no further than its speed allows, with no jump sideways.
 *
 * It takes any `ParkDef`, so it can skate one nobody has seen (a park somebody built) as well as the places in the game.
 */
import { Goals, type Goal } from "@/lib/sk8/goals"
import { buildPark, clearance, covers, DROP, type Contact, type ParkDef } from "@/lib/sk8/park"
import type { Place } from "@/lib/sk8/places/types"
import { freshSave, parts, statsFor, type Slot } from "@/lib/sk8/progress"
import { DISC, DISCS, Sim, type Input } from "@/lib/sk8/sim"
import type { Flick } from "@/lib/sk8/tricks"

/** A small seeded generator (mulberry32), so a failure can be run again. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const STEP_UP = 0.13
const STEP_AIR = 0.22
const FLICKS: Flick[] = ["l", "r", "u", "d", "ul", "ur", "dl", "dr"]
export type Totals = { steps: number; bonks: number; grinds: number; lands: number; bails: number; deepest: number; longest: number; pushed: number }

/** Skate it for sessions `from` to `to`, by seed. `problem` names the first seed, and the moment, that put the board somewhere it can't be. */
export function skate(def: ParkDef, from: number, to: number): { problem: string | null; totals: Totals } {
  const park = buildPark(def)
  const { bars, heightAt, room: ROOM, rails, solids, wall } = park
  const targets = [...solids.map((s) => [s.x, s.z]), ...bars.map((s) => [s.x, s.z]), ...rails.map((r) => [(r.ax + r.bx) / 2, (r.az + r.bz) / 2])]
  const hit: Contact = { nx: 0, nz: 0, depth: 0, top: 0, solid: null }

  /** Is the side a point is nearest, along x or z, a drop? */
  const open = (axis: "x" | "z", v: number) => park.drops.includes(axis === "x" ? (v < 0 ? "w" : "e") : v < 0 ? "n" : "s")

  /** How far the deepest disc of the board's outline is into a wall. */
  function sunk(sim: Sim, step: number): { depth: number; into: string } {
    const fx = Math.sin(sim.heading)
    const fz = -Math.cos(sim.heading)
    let depth = 0
    let into = ""
    for (const o of DISCS) {
      if (wall(sim.x, sim.z, sim.x + fx * o, sim.z + fz * o, DISC, sim.y, step, hit) && hit.depth > depth) {
        depth = hit.depth
        into = hit.solid?.id ?? "the room's wall"
      }
    }
    return { depth, into }
  }

  function session(seed: number, totals: Totals): string | null {
    const rand = rng(seed)
    const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)]
    // Any board the shop sells: stock, the best, or a mix.
    const equipped = { ...freshSave().equipped }
    for (const slot of Object.keys(equipped) as Slot[]) equipped[slot] = pick(parts.filter((p) => p.slot === slot)).id
    const sim = new Sim(statsFor(equipped), seed, park)
    // One session in four is played stoked, with every flick followed by another: specials, and grinds that pay more.
    const stoked = seed % 4 === 1
    let second = -1
    // Start anywhere on open floor.
    for (let i = 0; i < 50; i++) {
      sim.x = (rand() * 2 - 1) * (ROOM.x - 1)
      sim.z = (rand() * 2 - 1) * (ROOM.z - 1)
      sim.heading = (rand() * 2 - 1) * Math.PI
      sim.y = heightAt(sim.x, sim.z)
      if (sim.y === 0 && sunk(sim, STEP_UP).depth === 0) break
    }

    let goal = targets.length ? pick(targets) : [0, 0]
    let until = 0
    let hold = false
    let holdUntil = 0
    let wasHold = false
    let stuck = 0
    let adrift = 0
    let t = 0
    while (t < 45) {
      // The game steps twice a frame, at whatever rate the phone manages.
      const dt = seed % 3 === 0 ? 0.025 : seed % 3 === 1 ? 1 / 120 : 0.008 + rand() * 0.017
      if (t >= until) {
        goal = targets.length && rand() < 0.8 ? pick(targets) : [(rand() * 2 - 1) * ROOM.x, (rand() * 2 - 1) * ROOM.z]
        until = t + 0.3 + rand() * 2.2
      }
      if (t >= holdUntil) {
        hold = rand() < 0.45
        holdUntil = t + 0.1 + rand() * 0.9
      }
      const gx = goal[0] - sim.x
      const gz = goal[1] - sim.z
      const gl = Math.hypot(gx, gz) || 1
      const idle = rand() < 0.03
      const inp: Input = {
        sx: idle ? 0 : gx / gl,
        sz: idle ? 0 : gz / gl,
        hold,
        flick: rand() < 0.012 ? pick(FLICKS) : null,
        release: wasHold && !hold,
        kick: rand() < 0.015,
      }
      // One session in five plays the `?hand` pilot's way: fingers carrying the board at the goal, and twisting it.
      if (seed % 5 === 0) {
        const v = rand() * 8
        inp.sx = inp.sz = 0
        inp.drag = rand() < 0.6 ? { vx: (gx / gl) * v, vz: (gz / gl) * v } : null
        inp.aim = rand() < 0.4 ? Math.atan2(gx, -gz) + (rand() - 0.5) : null
      }
      if (stoked) {
        if (!sim.stoked) sim.hype(1)
        if (inp.flick) second = t + 0.05 + rand() * 0.15
        else if (second >= 0 && t >= second) {
          inp.flick = pick(FLICKS)
          second = -1
        }
      }
      wasHold = hold

      const mode0 = sim.mode
      const x0 = sim.x
      const z0 = sim.z
      const y0 = sim.y
      const speed0 = sim.speed
      // A kick (or fingers carrying it) speeds the board up within the step, to at most 1.45 times the wheels' top speed.
      const reach = ((inp.kick || inp.drag ? Math.max(sim.speed, sim.stats.speed * 1.45) : sim.speed) + 3) * dt
      sim.step(dt, inp)
      t += dt
      totals.steps++
      const at = `seed ${seed}, ${t.toFixed(2)} s, ${mode0} to ${sim.mode} at (${sim.x.toFixed(2)}, ${sim.z.toFixed(2)}, ${sim.y.toFixed(2)})`

      let locked = false
      let popped = false
      for (const e of sim.events) {
        if (e.t === "bonk") totals.bonks++
        else if (e.t === "pop") popped = true
        else if (e.t === "land") totals.lands++
        else if (e.t === "bail") totals.bails++
        else if (e.t === "grind" && e.on) {
          totals.grinds++
          locked = true
        }
      }
      sim.events.length = 0

      if (![sim.x, sim.y, sim.z, sim.heading, sim.s, sim.vx, sim.vy, sim.vz].every(Number.isFinite)) return `${at}: not a number`
      // Past a side that is a drop, a board is falling, and not for long.
      const over = park.over(sim.x, sim.z)
      adrift = over || sim.y < -1e-6 ? adrift + dt : 0
      if (adrift > 2.5) return `${at}: fell off and was not handed back`
      // Easing on to a rail that runs along the very edge can put its middle a hair outside.
    const hair = sim.mode === "grind" && Math.abs(sim.x) < ROOM.x + 0.4 && Math.abs(sim.z) < ROOM.z + 0.4
    if (over && !hair && sim.mode !== "air" && sim.mode !== "bail") return `${at}: ${sim.mode} with nothing under it`
      if (!over && !open("x", sim.x) && Math.abs(sim.x) > ROOM.x - DISC + 0.02) return `${at}: out of the room`
      if (!over && !open("z", sim.z) && Math.abs(sim.z) > ROOM.z - DISC + 0.02) return `${at}: out of the room`
      if (sim.y < (adrift ? -DROP : 0) - 1e-6 || sim.y > 14) return `${at}: at a height no board gets to`
      // Rolling off something throws the board no harder than the slope it left was carrying it.
      if (mode0 === "ride" && sim.mode === "air" && !popped && sim.vy > 2.6 * speed0 + 0.01) return `${at}: thrown up at ${sim.vy.toFixed(1)} from rolling at ${speed0.toFixed(1)}`

      // Moved no further than its speed (and a push out of a wall) allows. Easing on to a rail is the one glide.
      const moved = Math.hypot(sim.x - x0, sim.z - z0)
      const handed = mode0 === "bail" && (y0 < -0.05 || park.over(x0, z0))
      if (mode0 !== "grind" && sim.mode !== "grind" && !handed && moved > reach * 2 + 0.02) return `${at}: jumped ${moved.toFixed(3)} in a step that allows ${reach.toFixed(3)}`
      if (locked && moved > 0.8) return `${at}: snapped ${moved.toFixed(2)} on to a rail`
      if (moved > totals.pushed && !handed && mode0 !== "grind" && sim.mode !== "grind") totals.pushed = moved

      if (sim.mode === "ride") {
        const ground = heightAt(sim.x, sim.z)
        if (Math.abs(sim.y - ground) > 1e-6) return `${at}: riding at ${sim.y.toFixed(3)} over ground at ${ground.toFixed(3)}`
        const rise = sim.y - y0
        if (mode0 === "ride" && rise > STEP_UP + 1e-6) return `${at}: rolled up a step of ${rise.toFixed(3)}`
        if (mode0 === "air" && rise > STEP_AIR + 1e-6) return `${at}: landed ${rise.toFixed(3)} higher than it was`
      }

      // Not in a wall, beyond the moment it takes to be pushed back out of one.
      if (sim.mode === "ride" || sim.mode === "air") {
        const { depth, into } = sunk(sim, sim.mode === "ride" ? STEP_UP : STEP_AIR)
        if (depth > totals.deepest) totals.deepest = depth
        stuck = depth > 0.06 ? stuck + dt : 0
        if (stuck > totals.longest) totals.longest = stuck
        if (stuck > 0.35) return `${at}: ${depth.toFixed(3)} into ${into} for ${stuck.toFixed(2)} s`
      } else stuck = 0
    }
    return null
  }

  /** Two things standing closer together than the board is wide, but not touching, make a slot it can drop into and not get out of. */
  function slots(): string[] {
    const out: string[] = []
    const tall = [...solids, ...bars].filter((s) => s.h > STEP_UP)
    const need = DISC * 2 + 0.04
    const outline = (s: (typeof tall)[number]) => {
      const pts: [number, number][] = []
      const n = 64
      for (let i = 0; i < n; i++) {
        const f = i / n
        let lx: number
        let lz: number
        if (s.shape === "cyl") {
          lx = (Math.cos(f * Math.PI * 2) * s.w) / 2
          lz = (Math.sin(f * Math.PI * 2) * s.w) / 2
        } else {
          const side = Math.floor(f * 4)
          const u = (f * 4 - side) * 2 - 1
          lx = (side === 0 ? u : side === 1 ? 1 : side === 2 ? -u : -1) * (s.w / 2)
          lz = (side === 0 ? -1 : side === 1 ? u : side === 2 ? 1 : -u) * (s.d / 2)
        }
        pts.push([s.x + lx * s.cos + lz * s.sin, s.z - lx * s.sin + lz * s.cos])
      }
      return pts
    }
    for (let i = 0; i < tall.length; i++) {
      const a = tall[i]
      let toWall = Infinity
      for (const [x, z] of outline(a)) toWall = Math.min(toWall, open("x", x) ? Infinity : ROOM.x - Math.abs(x), open("z", z) ? Infinity : ROOM.z - Math.abs(z))
      if (toWall > 0.02 && toWall < need) out.push(`${a.id} stands ${toWall.toFixed(2)} from the room's wall`)
      for (let j = i + 1; j < tall.length; j++) {
        const b = tall[j]
        let gap = Infinity
        for (const [x, z] of outline(a)) gap = Math.min(gap, clearance(b, x, z))
        for (const [x, z] of outline(b)) gap = Math.min(gap, clearance(a, x, z))
        if (gap > 0.02 && gap < need) out.push(`${a.id} and ${b.id} are ${gap.toFixed(2)} apart`)
      }
    }
    return out
  }

  const totals: Totals = { steps: 0, bonks: 0, grinds: 0, lands: 0, bails: 0, deepest: 0, longest: 0, pushed: 0 }
  const narrow = slots()
  if (narrow.length) return { problem: `slots narrower than the board (${(DISC * 2 + 0.04).toFixed(2)} wide), which it would get stuck in:\n  ${narrow.join("\n  ")}`, totals }
  for (let seed = from; seed <= to; seed++) {
    const problem = session(seed, totals)
    if (problem) return { problem: `the board went somewhere it can't: ${problem}`, totals }
  }
  return { problem: null, totals }
}

/**
 * Can a named gap be landed? Tries it the way a player would, over and over: roll at what it leaves from, pop somewhere
 * near its edge, head for what it lands on (thumb down on the way, for a rail). Returns the number of
 * the try that made it, on this board, or null if none of `tries` did. Each try is seeded by its number, so a known
 * good one can be gone straight to with `from`.
 */
export function reach(def: ParkDef, name: string, equipped: Record<Slot, string>, tries = 1200, from = 1): number | null {
  const park = buildPark(def)
  const stats = statsFor(equipped)
  const middle = (id: string): [number, number, number][] => {
    const s = park.solids.find((s) => s.id === id)
    if (s) return [[s.x, s.z, Math.min(s.w, s.d) / 2]]
    const r = park.rails.find((r) => r.id === id)
    return r ? [0.15, 0.5, 0.85].map((f) => [r.ax + (r.bx - r.ax) * f, r.az + (r.bz - r.az) * f, 0.1]) : []
  }
  const gap = park.gaps.find((g) => g.name === name)
  const over = park.solids.filter((s) => s.gap?.name === name)
  if (!gap && !over.length) throw new Error(`no gap is called ${name}`)
  let rand = rng(from)
  const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)]
  for (let n = from; n < from + tries; n++) {
    rand = rng(n * 7919)
    let a: [number, number, number]
    let b: [number, number, number]
    if (gap) {
      a = gap.from.includes("floor") ? [NaN, NaN, 0] : pick(gap.from.flatMap(middle))
      b = pick(gap.to.flatMap(middle))
    } else {
      const s = pick(over)
      b = [s.x, s.z, 0]
      // Half the time off something near it, for the height.
      const near = park.solids.filter((q) => q !== s && q.h > 0.2 && q.h < 1.1 && Math.hypot(q.x - s.x, q.z - s.z) < 7)
      a = near.length && rand() < 0.5 ? pick(near.flatMap((q) => middle(q.id))) : b
    }
    const spread = (v: number, d: number) => v + (rand() - 0.5) * 2 * d
    const bx = spread(b[0], b[2] * 0.8)
    const bz = spread(b[1], b[2] * 0.8)
    // Come at it from any side, or straight along the line from one thing to the other.
    const line = a !== b && a[0] === a[0] ? Math.atan2(bx - a[0], -(bz - a[1])) : rand() * Math.PI * 2
    const way = rand() < 0.6 ? line + (rand() - 0.5) * 0.5 : rand() * Math.PI * 2
    const back = 0.6 + rand() * 4.5
    const ax = a[0] === a[0] ? spread(a[0], a[2] * 0.6) : bx
    const az = a[0] === a[0] ? spread(a[1], a[2] * 0.6) : bz
    const sim = new Sim(stats, n, park)
    sim.x = ax - Math.sin(way) * back
    sim.z = az + Math.cos(way) * back
    if (Math.abs(sim.x) > park.room.x - 0.5 || Math.abs(sim.z) > park.room.z - 0.5) continue
    sim.y = park.heightAt(sim.x, sim.z)
    sim.heading = way
    sim.s = stats.speed * (0.5 + rand() * 0.9)
    const popAt = rand() * 1.6
    const drops = rand() < 0.3 // no pop at all: roll off it
    const hold = rand() < 0.7
    let popped = false
    for (let t = 0; t < 3.2; t += 1 / 120) {
      const left = sim.mode !== "ride" || popped
      const gx = left ? bx - sim.x : ax - sim.x
      const gz = left ? bz - sim.z : az - sim.z
      const l = Math.hypot(gx, gz) || 1
      const pop = !popped && !drops && sim.mode === "ride" && t >= popAt
      if (pop) popped = true
      // On a rail, ride it out for a moment and hop off toward the far end.
      const ride = sim.mode === "grind" && sim.grindT > 0.1 + popAt * 0.3
      sim.step(1 / 120, { sx: gx / l, sz: gz / l, hold: hold && !ride && (popped || drops) && !pop && sim.mode !== "ride", flick: null, release: pop })
      if (sim.events.some((e) => e.t === "trick" && e.name === name)) return n
      if (sim.events.some((e) => e.t === "bail")) break
      sim.events.length = 0
    }
  }
  return null
}

/**
 * Can a goal that is a route (a line, a grind, a manual, the secret) be done? Tries it as `reach` does a gap, with the
 * game's own `Goals` watching: rolls at the first thing it names, pops a little before each one, and either lets go or
 * holds. Returns the number of the try that did it, or null.
 */
export function achieve(place: Place, goal: Goal, equipped: Record<Slot, string>, tries = 1500): number | null {
  const park = buildPark(place)
  const stats = statsFor(equipped)
  /** Its middle, and how far it reaches from there along (ux, uz). */
  const spot = (id: string) => {
    const s = park.solids.find((s) => s.id === id)
    if (s) return { id, x: s.x, z: s.z, half: (ux: number, uz: number) => (Math.abs(ux * s.cos - uz * s.sin) * s.w + Math.abs(ux * s.sin + uz * s.cos) * s.d) / 2 }
    const r = park.rails.find((r) => r.id === id)!
    return { id, x: (r.ax + r.bx) / 2, z: (r.az + r.bz) / 2, half: () => r.len / 2 }
  }
  const under = park.solidAt(place.secret.x, place.secret.z)
  for (let n = 1; n <= tries; n++) {
    const rand = rng(n * 7919)
    const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)]
    let ids: string[]
    if (goal.t === "secret") {
      const near = park.solids.filter((s) => s !== under && s.h > 0.2 && s.h < 1.1 && Math.hypot(s.x - place.secret.x, s.z - place.secret.z) < 7)
      ids = [...(rand() < 0.8 ? [pick(near).id] : []), under!.id]
    } else if (goal.t === "line") ids = goal.on
    else if ((goal.t === "grind" || goal.t === "manual") && goal.on) ids = [pick(goal.on)]
    else throw new Error(`${goal.id} is not a route`)
    const way = ids.map(spot)
    const last = way[way.length - 1]
    // Straight along the line of them, or for one thing on its own along it, either way.
    let ux = last.x - way[0].x
    let uz = last.z - way[0].z
    if (way.length === 1) {
      const r = park.rails.find((r) => r.id === ids[0])
      const a = r ? Math.atan2(r.bx - r.ax, r.bz - r.az) + (rand() < 0.5 ? Math.PI : 0) : rand() * Math.PI * 2
      ux = Math.sin(a)
      uz = Math.cos(a)
    }
    const l = Math.hypot(ux, uz)
    ux /= l
    uz /= l
    // As often as not, up whatever a named gap to the first of them leaves from, if that is behind it.
    const ramps = goal.t === "line" ? park.gaps.filter((g) => g.to.includes(ids[0])).flatMap((g) => g.from.filter((id) => id !== "floor").map(spot)) : []
    const ramp = ramps.find((r) => (r.x - way[0].x) * ux + (r.z - way[0].z) * uz < 0)
    const lift = !!ramp && rand() < 0.7
    if (lift) way.unshift(ramp)
    const back = way[0].half(ux, uz) + 0.6 + rand() * 3
    const off = (rand() - 0.5) * 0.4
    const sim = new Sim(stats, n, park)
    sim.x = way[0].x - ux * back - uz * off
    sim.z = way[0].z - uz * back + ux * off
    if (Math.abs(sim.x) > park.room.x || Math.abs(sim.z) > park.room.z - 0.5) continue
    sim.y = park.heightAt(sim.x, sim.z)
    sim.heading = Math.atan2(ux, -uz)
    sim.s = stats.speed * (0.5 + rand() * 0.5)
    // How far before each it pops (still on the last one, if there is a gap to clear), and whether the thumb is down from then on.
    const grip = goal.t === "secret" ? 0.6 : rand() < 0.5 ? 0.65 : 1
    const pops = way.map((to, i) => {
      const was = way[i - 1]
      const gap = was ? (to.x - was.x) * ux + (to.z - was.z) * uz - to.half(ux, uz) - was.half(ux, uz) : 0
      return { lead: gap > 0.3 && gap < 2.5 ? gap + rand() * 0.8 : rand() * 1.8 - 0.3, hold: rand() < grip }
    })
    const goals = new Goals(place, [])
    let at = 0
    let popped = lift ? 0 : -1
    for (let t = 0; t < 8; t += 1 / 120) {
      const to = way[at] ?? last
      const past = (sim.x - to.x) * ux + (sim.z - to.z) * uz
      const pop = popped < at && at < way.length && (sim.mode === "ride" || sim.mode === "grind") && past > -to.half(ux, uz) - pops[at].lead
      if (pop) popped = at
      const down = popped >= 0 && pops[popped].hold && !pop
      // Along the line, leaning back on to it.
      const lean = (sim.x - to.x) * uz - (sim.z - to.z) * ux
      const [gx, gz] = goal.t === "grind" ? [ux, uz] : [ux * 2 - uz * lean, uz * 2 + ux * lean]
      const g = Math.hypot(gx, gz)
      const done = at >= way.length && t > 5
      sim.step(1 / 120, { sx: done ? 0 : gx / g, sz: done ? 0 : gz / g, hold: down && !done, flick: null, release: pop })
      const on = sim.mode === "grind" ? sim.rail?.id : sim.mode === "ride" ? park.solidAt(sim.x, sim.z)?.id : undefined
      if (at < way.length && on && covers([way[at].id], on)) at++
      if (goals.step(sim, sim.events).some((e) => e.t === "goal" && e.goal === goal)) return n
      // Slammed, stopped dead, or banked it too soon: on to the next.
      if (sim.events.some((e) => e.t === "bail" || (e.t === "bank" && goal.t === "line" && at > (lift ? 1 : 0)))) break
      if (t > 1 && sim.speed < 0.2 && !done) break
      sim.events.length = 0
    }
  }
  return null
}
