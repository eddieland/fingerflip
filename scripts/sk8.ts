/**
 * Fingerflip's physics, checked without a browser. Run with `pnpm sk8 check [sessions]`.
 *
 * A seeded bot skates the room badly on purpose: it steers at the boxes, rails
 * and walls, pops at random, holds and lets go. After every step the board has
 * to be somewhere a board can be:
 *
 *   - in the room, at a height that is a number;
 *   - not sunk into a wall (the side of a box, a can, a rail) for longer than
 *     it takes to be pushed out, and never by more than a landing can leave it;
 *   - riding on ground, not on a rail, and never lifted up a step taller than
 *     the wheels climb;
 *   - moved no further than its speed allows, with no jump sideways.
 *
 * Exits 1 on the first session that breaks one, naming the seed and the moment.
 */
import { bars, clearance, heightAt, ROOM, rails, solids, wall, type Contact } from "@/lib/sk8/park"
import { freshSave, parts, statsFor, type Slot } from "@/lib/sk8/progress"
import { DISC, DISCS, Sim, type Input } from "@/lib/sk8/sim"
import type { Flick } from "@/lib/sk8/tricks"

const [command, count] = process.argv.slice(2)
if (command !== "check") {
  console.error("Usage: pnpm sk8 check [sessions]")
  process.exit(1)
}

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
const targets = [...solids.map((s) => [s.x, s.z]), ...bars.map((s) => [s.x, s.z]), ...rails.map((r) => [(r.ax + r.bx) / 2, (r.az + r.bz) / 2])]
const hit: Contact = { nx: 0, nz: 0, depth: 0, top: 0, solid: null }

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

type Totals = { steps: number; bonks: number; grinds: number; lands: number; bails: number; deepest: number; longest: number; pushed: number }

function session(seed: number, totals: Totals): string | null {
  const rand = rng(seed)
  const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)]
  // Any board the shop sells: stock, the best, or a mix.
  const equipped = { ...freshSave().equipped }
  for (const slot of Object.keys(equipped) as Slot[]) equipped[slot] = pick(parts.filter((p) => p.slot === slot)).id
  const sim = new Sim(statsFor(equipped), seed)
  // Start anywhere on open floor.
  for (let i = 0; i < 50; i++) {
    sim.x = (rand() * 2 - 1) * (ROOM.x - 1)
    sim.z = (rand() * 2 - 1) * (ROOM.z - 1)
    sim.heading = (rand() * 2 - 1) * Math.PI
    sim.y = heightAt(sim.x, sim.z)
    if (sim.y === 0 && sunk(sim, STEP_UP).depth === 0) break
  }

  let goal = pick(targets)
  let until = 0
  let hold = false
  let holdUntil = 0
  let wasHold = false
  let stuck = 0
  let t = 0
  while (t < 45) {
    // The game steps twice a frame, at whatever rate the phone manages.
    const dt = seed % 3 === 0 ? 0.025 : seed % 3 === 1 ? 1 / 120 : 0.008 + rand() * 0.017
    if (t >= until) {
      goal = rand() < 0.8 ? pick(targets) : [(rand() * 2 - 1) * ROOM.x, (rand() * 2 - 1) * ROOM.z]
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
    if (Math.abs(sim.x) > ROOM.x - DISC + 0.02 || Math.abs(sim.z) > ROOM.z - DISC + 0.02) return `${at}: out of the room`
    if (sim.y < -1e-6 || sim.y > 14) return `${at}: at a height no board gets to`
    // Rolling off something throws the board no harder than the slope it left was carrying it.
    if (mode0 === "ride" && sim.mode === "air" && !popped && sim.vy > 2.6 * speed0 + 0.01) return `${at}: thrown up at ${sim.vy.toFixed(1)} from rolling at ${speed0.toFixed(1)}`

    // Moved no further than its speed (and a push out of a wall) allows. Easing on to a rail is the one glide.
    const moved = Math.hypot(sim.x - x0, sim.z - z0)
    if (mode0 !== "grind" && sim.mode !== "grind" && moved > reach * 2 + 0.02) return `${at}: jumped ${moved.toFixed(3)} in a step that allows ${reach.toFixed(3)}`
    if (locked && moved > 0.8) return `${at}: snapped ${moved.toFixed(2)} on to a rail`
    if (moved > totals.pushed && mode0 !== "grind" && sim.mode !== "grind") totals.pushed = moved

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
    for (const [x, z] of outline(a)) toWall = Math.min(toWall, ROOM.x - Math.abs(x), ROOM.z - Math.abs(z))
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

const narrow = slots()
if (narrow.length) {
  console.error(`Fingerflip's room has slots narrower than the board (${need()} wide), which it would get stuck in:\n  ${narrow.join("\n  ")}`)
  process.exit(1)
}
function need() {
  return (DISC * 2 + 0.04).toFixed(2)
}

const sessions = Math.max(1, Number(count) || 300)
const totals: Totals = { steps: 0, bonks: 0, grinds: 0, lands: 0, bails: 0, deepest: 0, longest: 0, pushed: 0 }
for (let seed = 1; seed <= sessions; seed++) {
  const problem = session(seed, totals)
  if (problem) {
    console.error(`Fingerflip's board went somewhere it can't: ${problem}`)
    process.exit(1)
  }
}
console.log(
  `Fingerflip: ${sessions} sessions, ${totals.steps} steps: ${totals.bonks} bonks, ${totals.lands} landings, ${totals.grinds} grinds, ${totals.bails} bails. ` +
    `Deepest into a wall ${totals.deepest.toFixed(3)}, for at most ${totals.longest.toFixed(2)} s; furthest in one step ${totals.pushed.toFixed(3)}.`,
)
