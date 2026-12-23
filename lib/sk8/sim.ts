// The board's physics and the combo it is building. Pure: no three.js, no DOM,
// no clock and no Math.random, so it can be stepped from a script and the same
// inputs give the same run (sim.test.ts relies on both). The game feeds it the two thumbs
// (`Input`) and reads back where the board is, how it is turned, and `events`
// for the sounds, particles and HUD.
//
// Ground is the park's height field. The board rolls along its heading (either
// end first, like a fingerboard), leaves the ground when its upward speed
// would carry it clear of what comes next (a lip, a drop, an ollie), and comes
// back down on whatever is under it. From the air, with the trick thumb held,
// it locks on to a rail or ledge edge; held at a landing, it manuals instead.
//
// Its height comes from the one point under its middle, but what it runs into
// comes from its whole outline: a row of discs (`DISCS`) that the walls push
// back on. The board is moved and turned as the rigid thing it is, so a nose
// that catches a box swings the board along it and a square hit stops it
// dead, on the ground and in the air alike. Coming down across a rail or the
// edge of a ledge, the underside clips it and hops (`clip`) rather than
// passing through.

import { buildPark, clears, covers, type Contact, type Park, type Rail } from './park'
import { bedroom } from './places/bedroom'
import type { Stats } from './progress'
import { FAKIE, flickTricks, flipName, flipPts, grinds, HOT, manuals, MOST_TIMES, plainName, specialFor, TWO_STEP, type Flick, type GrindKind, type Trick } from './tricks'

export type Input = {
  /** Steering stick, in world x and z (z is down the screen), length 0 to 1. */
  sx: number
  sz: number
  /** Trick thumb is down. */
  hold: boolean
  /** One-shot: the trick thumb flicked this frame. */
  flick: Flick | null
  /** One-shot: the trick thumb lifted this frame. */
  release: boolean
  /** One-shot: the steering thumb flicked, kicking the board off the way it points (sx, sz). */
  kick?: boolean
  /** Fingers on the board (`?hand`): carrying it at this velocity across the floor, units a second. */
  drag?: { vx: number; vz: number } | null
  /** Fingers on the board: the way they say it points (either end; it turns to the nearer). */
  aim?: number | null
}

export type SimEvent =
  | { t: 'pop' }
  | { t: 'land'; hard: number; sketchy: boolean }
  /** `fell`: off a side of the place that is a drop. */
  | { t: 'bail'; lost: number; fell?: boolean }
  | { t: 'trick'; name: string; pts: number }
  | { t: 'bank'; pts: number; mult: number; entries: ComboEntry[] }
  | { t: 'grind'; on: boolean }
  | { t: 'manual' }
  | { t: 'bonk'; speed: number }
  | { t: 'kick' }
  /** The half-turn on the ground. */
  | { t: 'swivel' }
  /** The stoke meter has filled. */
  | { t: 'stoked' }
  /** Two flicks have just made a special of the trick in the air (it has still to come round). */
  | { t: 'special'; name: string }

export type ComboEntry = {
  name: string
  pts: number
  /** The ids of what the board left for it and what it came down on (a solid, a rail, or `floor`). A grind or a manual is both on one thing. */
  from?: string
  to?: string
  /** For one that is held: which it is, and how long it lasted. */
  held?: 'grind' | 'manual'
  secs?: number
}

export const G = 16
const TAU = Math.PI * 2
/** The tallest edge the wheels roll up, and the tallest the board is lifted on to when it lands a little short. */
const STEP_UP = 0.13
const STEP_AIR = 0.22
/** The board's outline: discs of radius `DISC` at these places along it, measured from the middle toward the nose. */
export const DISCS = [-0.36, -0.18, 0, 0.18, 0.36]
export const DISC = 0.145
/** The square of the board's radius of gyration: how readily a push at one end turns it and not just moves it. */
const GYRATION = 0.1
/** Slower than this, down on to an edge, and the board is only rolling off it. */
const CLIP_SPEED = 1.2
/** Closer to a wall than this counts as touching it, so a board sliding along one stays in touch. */
const SKIN = 0.02
/** A kick adds this much of the wheels' top speed, up to `KICK_TOP` of it; faster than top speed bleeds off at `OVER` a second. */
const KICK = 0.6
const KICK_TOP = 1.45
const OVER = 0.9
/** How fast a board left to roll slows, on the floorboards and on the rug. */
const COAST = 0.8
const COAST_RUG = 2.2
/** A bail: the board tumbles for `TUMBLE` seconds, then the hand picks it up and puts it down, ready by `BAIL`. */
export const TUMBLE = 0.55
export const BAIL = 0.9

/** Rolled off a drop slower than this, the wheels catch on its edge and the board runs along it. */
const HOLD = 2.4
/** This far below the edge it went over, a falling board is gone. */
const GONE = 0.7

/** A combo banks this long after a clean landing, unless something links it. */
const BANK = 0.16
/**
 * A tap, a flick or a swipe back this long before touchdown was meant for the landing, and is acted on there. Each
 * landing of a combo that needed it leaves the next one `BUFFER_LESS` of the room: it forgives a slip, and does not keep
 * time for a player who flicks and hopes.
 */
const BUFFER = 0.03
const BUFFER_LESS = 0.7
/** A press of the trick thumb shorter than this is a tap; longer, it was holding on for something. */
const TAP = 0.25
/** For this long after a bump the wall can be popped off, and a combo that was about to bank waits as long. */
const WALL = 0.25
/** How long the half-turn takes to come round, and how long the first in a combo holds it open. */
const SWIVEL = 0.18
const SWIVEL_LINK = 0.4
const SWIVEL_NAME = 'Swivel'
const WALLOP_NAME = 'Wallop'

/**
 * Stoke: what one trick in a banked combo adds to the meter, for one that has not been landed lately and for one that
 * has (the last `LATELY` are remembered, by their plain names: a Fakie Kickflip is no news after a Kickflip, and all
 * eight flicks in turn are not news for ever), how much of that counts once stoked, and what drains a second before and
 * after. Played well it comes round again and again, and is never on for good: about a third of a session.
 */
const FRESH = 0.1
const STALE = 0.03
const LATELY = 12
const STOKED_GAIN = 0.1
const COOL = 0.01
const BURN = 1 / 12

/** The place a sim skates when it is not told another. */
const HOME = buildPark(bedroom)

const hit: Contact = { nx: 0, nz: 0, depth: 0, top: 0, solid: null }

export const wrap = (a: number) => {
  a = (a + Math.PI) % TAU
  if (a < 0) a += TAU
  return a - Math.PI
}
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

export class Sim {
  x: number
  z: number
  y: number
  heading: number
  /** Speed along the heading while rolling; negative is tail first. */
  s = 0
  vx = 0
  vz = 0
  vy = 0
  mode: 'ride' | 'air' | 'grind' | 'bail' = 'ride'
  private vyG = 0

  trick: Trick | null = null
  private trickT = 0
  private trickDur = 1
  private queued: Trick | null = null
  /** How it was turned, and how far through it was, when it became the trick it is: a special carries on from there. */
  private began = { flip: 0, shuv: 0, wrap: 0, p: 0 }
  /** The last flick, and how long ago. */
  private flicked: Flick | null = null
  private flickT = 9
  /** The flips finished in this air, to name the same one again a double. */
  private flips = new Map<Trick, { entry: ComboEntry; times: number }>()
  flipA = 0
  shuvA = 0
  wrapA = 0

  airT = 0
  private airSpin = 0
  private popped = false
  private tx = 0
  private tz = 0
  private assist = false

  private holdT = 0
  /** The trick thumb's press: how long it has been down, and whether it has flicked. */
  private press = { t: 0, flicked: false }
  /** How long ago, in the air, the trick thumb tapped and the steering thumb swiped (and which way), waiting for the ground. */
  private tapT = 9
  private swipeT = 9
  private swipe = { x: 0, z: 0 }
  /** 0 none, 1 manual, 2 nose manual. */
  manual = 0
  manualT = 0
  manualLimit = 1
  private manualN = 0
  private manualEntry: ComboEntry | null = null

  rail: Rail | null = null
  private railT = 0
  private railDir = 1
  private railSpeed = 0
  grind: GrindKind | null = null
  private grindYaw = 0
  grindTilt = 0
  private grindEntry: ComboEntry | null = null
  /** Seconds on the current rail. */
  grindT = 0
  /** In the air, not holding, with a rail coming up that holding would lock on to: the HUD says so. */
  railNear = false
  private lastRail: Rail | null = null
  private railCool = 0
  /** How far the board still is from its place on the rail it has just locked on to. */
  private railOff = { x: 0, y: 0, z: 0 }

  /** The wall the outline was last pushed out of, and how long ago. */
  private wallN = { x: 0, z: 0 }
  private wallT = 1
  /** That touch was the first of a wall, not more of one the board was already against. */
  private fresh = false
  /** How long ago the board bumped a wall hard enough to pop off it, the way out of that wall, and whether it has in this air. */
  private bumpT = 9
  private bumpN = { x: 0, z: 0 }
  private walloped = false
  /** Counts down from the board being worked out of a gap it was stuck across, while it will not be steered back in. */
  private wedged = 0

  bailT = 0
  tumble = { x: 0, y: 0, z: 0 }
  private tumbleV = { x: 0, y: 0, z: 0 }

  /** The half-turn: how far the board still looks from the heading it already has, the seconds left of it, and the way it goes. */
  turnA = 0
  private turnT = 0
  private turnDir = 1
  /** Whether this landing has had one. */
  private swivelled = false
  /** How many of this combo's landings have needed `BUFFER`. */
  private saves = 0

  /** 0 to 1: fills as combos bank. Once full, `stoked` until it has all run out again. */
  stoke = 0
  stoked = false
  private lately: string[] = []
  /** What the manual being held pays, times over. */
  private manualHot = 1
  private grindHot = 1

  combo: ComboEntry[] = []
  /** What the board last left the ground (or a rail) on, how much of the combo was already there, whether it has touched anything since, and whether it left tail first or off a rail. */
  private left = { on: 'floor', at: 0, clean: false, fakie: false, rail: false }
  /** The last place it rolled well clear of every drop: where the hand puts a board that has gone over one. */
  private safe: { x: number; z: number; heading: number }
  private landT = -1
  private gapsDone = new Set<string>()
  score = 0
  bestCombo = 0
  tricksLanded = 0

  /** Smoothed for drawing: lean into a turn, and the tilt of the ground under the wheels. */
  lean = 0
  pitch = 0
  roll = 0

  events: SimEvent[] = []

  /**
   * `seed` starts the sim's own random numbers (how a bailed board tumbles), so
   * the same inputs always give the same run: a test can replay one.
   */
  constructor(
    public stats: Stats,
    private seed = 2003,
    readonly park: Park = HOME,
  ) {
    const { x, z, heading } = park.start
    this.x = x
    this.z = z
    this.y = park.heightAt(x, z)
    this.heading = heading
    this.safe = { x, z, heading }
  }

  /** A fresh session. The random numbers carry on, so a second session's bails differ from the first's. */
  reset() {
    Object.assign(this, new Sim(this.stats, this.seed, this.park))
  }

  /** The next random number, 0 to 1 (mulberry32). */
  private random() {
    this.seed = (this.seed + 0x6d2b79f5) | 0
    let t = this.seed
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  get speed() {
    return this.mode === 'ride' ? Math.abs(this.s) : this.mode === 'grind' ? this.railSpeed : Math.hypot(this.vx, this.vz)
  }

  /** +1 when the nose leads, -1 when the tail does. */
  get lead() {
    if (this.mode === 'ride') return this.s >= 0 ? 1 : -1
    return this.vx * Math.sin(this.heading) - this.vz * Math.cos(this.heading) >= 0 ? 1 : -1
  }

  /**
   * What the combo is multiplied by: how many tricks are in it, with all its wallops as one and a swivel as none. Both
   * can be done over and over at no risk, so only the first of each holds a combo open, and neither can build one up.
   */
  get mult() {
    let n = 0
    for (const { name } of this.combo) if (name !== SWIVEL_NAME && name !== WALLOP_NAME) n++
    return n + (this.did(WALLOP_NAME) ? 1 : 0)
  }

  private did(name: string) {
    return this.combo.some((e) => e.name === name)
  }

  comboTotal() {
    let sum = 0
    for (const e of this.combo) sum += Math.round(e.pts)
    return sum * this.mult
  }

  /** What a trick is worth in this combo: less each time the same name comes up. */
  private worth(name: string, pts: number) {
    let n = 0
    for (const e of this.combo) if (e.name === name) n++
    return Math.max(5, Math.round((pts * Math.pow(0.65, n)) / 5) * 5)
  }

  private add(name: string, pts: number): ComboEntry {
    const e = { name, pts: this.worth(name, pts) }
    this.combo.push(e)
    this.landT = -1
    this.events.push({ t: 'trick', name, pts: e.pts })
    return e
  }

  private bank() {
    if (!this.combo.length) return
    const pts = this.comboTotal()
    this.score += pts
    this.tricksLanded += this.combo.length
    if (pts > this.bestCombo) this.bestCombo = pts
    this.events.push({ t: 'bank', pts, mult: this.mult, entries: this.combo })
    let gain = 0
    for (const name of new Set(this.combo.map((e) => plainName(e.name)))) {
      if (name === SWIVEL_NAME) continue
      gain += this.lately.includes(name) ? STALE : FRESH
      this.lately = [...this.lately.filter((n) => n !== name), name].slice(-LATELY)
    }
    this.combo = []
    this.gapsDone.clear()
    this.manualN = 0
    this.saves = 0
    this.landT = -1
    this.hype(gain * (this.stoked ? STOKED_GAIN : 1))
  }

  /** Fill the stoke meter by this much. (Public for a script that wants to start stoked.) */
  hype(by: number) {
    this.stoke = Math.min(1, this.stoke + by)
    if (this.stoked || this.stoke < 1) return
    this.stoked = true
    this.events.push({ t: 'stoked' })
  }

  private cool(dt: number) {
    this.stoke = Math.max(0, this.stoke - (this.stoked ? BURN : COOL) * dt)
    if (this.stoke === 0) this.stoked = false
  }

  /** Bank whatever is standing (the bell rang while rolling away). */
  settle() {
    if (this.mode === 'ride' && !this.manual) this.bank()
  }

  /** What the grind being ridden has earned so far (it pays for as long as it lasts), or 0. */
  get grindPts() {
    return this.mode === 'grind' && this.grindEntry ? Math.round(this.grindEntry.pts) : 0
  }

  step(dt: number, inp: Input) {
    this.railNear = false
    this.railCool -= dt
    this.wallT += dt
    this.wedged -= dt
    this.bumpT += dt
    this.flickT += dt
    this.tapT += dt
    this.swipeT += dt
    this.cool(dt)
    if (this.turnT > 0) {
      this.turnT = Math.max(0, this.turnT - dt)
      const k = this.turnT / SWIVEL
      this.turnA = -this.turnDir * Math.PI * k * k * (3 - 2 * k)
    }
    const { press } = this
    if (inp.hold) press.t += dt
    if (inp.flick) press.flicked = true
    if (this.mode === 'air') {
      if (inp.release && !press.flicked && press.t < TAP) this.tapT = 0
      if (inp.kick) {
        this.swipeT = 0
        this.swipe.x = inp.sx
        this.swipe.z = inp.sz
      }
    }
    if (!inp.hold && !inp.flick) {
      press.t = 0
      press.flicked = false
    }
    if (this.mode === 'ride') this.ride(dt, inp)
    else if (this.mode === 'air') this.air(dt, inp)
    else if (this.mode === 'grind') this.grinding(dt, inp)
    else this.bailing(dt)
    this.settleTilt(dt)
  }

  // ---- rolling ----

  private ride(dt: number, inp: Input) {
    const st = this.stats
    const mag = Math.min(1, Math.hypot(inp.sx, inp.sz))
    // The thumb that swiped the half-turn is still pulled back: not a brake until the board has come round.
    const steering = mag > 0.18 && this.turnT <= 0
    let turned = 0
    /** The thumb is pushing the board square into the wall it is against. */
    let pressing = false
    if (steering) {
      // Thumb pressed into a wall the board is against: steer along the wall, the way the thumb leans.
      let px = inp.sx
      let pz = inp.sz
      if (this.wallT < 0.05) {
        const into = px * this.wallN.x + pz * this.wallN.z
        const ax = px - into * this.wallN.x
        const az = pz - into * this.wallN.z
        if (into < 0) {
          if (Math.hypot(ax, az) > 0.35 * mag) {
            px = ax
            pz = az
          } else pressing = true
        }
      }
      const phi = Math.atan2(px, -pz)
      let push = this.s >= 0 ? 1 : -1
      let delta: number
      if (Math.abs(this.s) < 0.6) {
        // Nearly stopped: push off with whichever end is nearer to where the thumb points.
        const d0 = wrap(phi - this.heading)
        const d1 = wrap(phi - this.heading - Math.PI)
        if (Math.abs(d1) < Math.abs(d0)) {
          push = -1
          delta = d1
        } else {
          push = 1
          delta = d0
        }
      } else delta = wrap(phi - this.heading - (this.s < 0 ? Math.PI : 0))
      if (Math.abs(delta) > 2.3 && Math.abs(this.s) >= 0.6) {
        // Pulling straight back is the brake.
        this.s -= Math.sign(this.s) * 11 * dt
      } else {
        const rate = this.wedged > 0 ? 0 : st.turn * (this.manual ? 0.55 : 1)
        turned = clamp(delta, -rate * dt, rate * dt)
        this.heading = wrap(this.heading + turned)
        const top = this.manual ? 0 : st.speed * mag
        if (Math.abs(delta) < 1.3 && Math.abs(this.s) < top) this.s += push * st.accel * dt
      }
    }
    if (inp.kick && !this.manual) this.kick(inp)
    const carried = this.carry(dt, inp)
    // Wheels on the floorboards roll a long way; the rug soaks a board up. Faster than the wheels go, a kick wears off.
    const rug = this.park.isSoft(this.x, this.z) && this.y < 0.01
    const over = Math.max(0, Math.abs(this.s) - st.speed)
    const drag = carried ? 0 : ((steering && !this.manual ? 0.3 : this.manual ? 1.2 : rug ? COAST_RUG : COAST) + over * OVER) * dt
    this.s -= Math.sign(this.s) * Math.min(Math.abs(this.s), drag)
    this.lean += ((turned / dt) * 0.045 * (this.s >= 0 ? 1 : -1) - this.lean) * Math.min(1, 12 * dt)

    const fx = Math.sin(this.heading)
    const fz = -Math.cos(this.heading)

    // Gravity along a slope.
    const e = 0.18
    const hF = this.park.heightAt(this.x + fx * e, this.z + fz * e)
    const hB = this.park.heightAt(this.x - fx * e, this.z - fz * e)
    if (Math.abs(hF - this.y) < 0.25 && Math.abs(hB - this.y) < 0.25) {
      const g = (hF - hB) / (2 * e)
      this.s -= ((G * g) / (1 + g * g)) * dt
    }

    // The trick thumb.
    if (inp.flick) {
      this.pop(inp)
      this.doFlick(inp.flick)
      return
    }
    if (inp.release) {
      this.pop(inp)
      return
    }
    if (inp.hold) {
      this.holdT += dt
      if (!this.manual && this.holdT > 0.14 && Math.abs(this.s) > 0.8) this.startManual()
    } else {
      this.holdT = 0
      if (this.manual) {
        this.manual = 0
        this.landT = 0.05
      }
    }
    if (this.manual && this.manualEntry) {
      this.manualT += dt
      this.manualEntry.pts += 130 * this.manualHot * dt
      this.manualEntry.secs = this.manualT
      if (Math.abs(this.s) < 0.5) {
        this.manual = 0
        this.landT = 0.01
      } else if (this.manualT > this.manualLimit) {
        this.bail()
        return
      }
    }
    if (this.landT >= 0 && !this.manual && (!inp.hold || Math.abs(this.s) <= 0.8)) {
      this.landT -= dt
      if (this.landT < 0) this.bank()
    }

    // Move, and let whatever the outline has run into push back.
    const ox = this.x
    const oz = this.z
    this.x += fx * this.s * dt
    this.z += fz * this.s * dt
    if (this.shove(this.y, STEP_UP, (Math.abs(this.s) + 3) * dt)) {
      const fresh = this.fresh
      const into = -(fx * this.wallN.x + fz * this.wallN.z) * this.s
      const before = Math.abs(this.s)
      if (into > 0) {
        const square = Math.min(1, into / before)
        // Square on and at speed, it bounces back the way it came. Otherwise it keeps what runs along the wall,
        // scrapes while it leans on it, and is turned to run along it (unless the thumb insists).
        if (fresh && square > 0.92 && into > 1) this.s *= -0.3
        else {
          if (fresh) this.s *= Math.sqrt(1 - square * square)
          else this.s *= 1 - Math.min(1, 10 * square * square * dt)
          const dot = fx * this.wallN.x + fz * this.wallN.z
          const ax = fx - dot * this.wallN.x
          const az = fz - dot * this.wallN.z
          if (!pressing && this.wedged <= 0 && Math.hypot(ax, az) > 0.2) {
            const rate = (4 + 12 * square) * dt
            this.heading = wrap(this.heading + clamp(wrap(Math.atan2(ax, -az) - Math.atan2(fx, -fz)), -rate, rate))
          }
        }
        if (fresh && into > 1.2) this.bump(before)
      }
    }
    if (this.park.drops.length) this.brink(fx, fz, dt, pressing)
    const nx = this.x
    const nz = this.z
    const hN = this.park.heightAt(nx, nz)
    if (hN - this.y > STEP_UP) {
      // Still a step too tall under the middle: stay put.
      this.x = ox
      this.z = oz
      this.s *= -0.3
      this.vyG = 0
      return
    }
    if (this.y + this.vyG * dt - hN > 0.05) {
      this.y += this.vyG * dt
      this.takeoff(fx * this.s, fz * this.s, this.vyG, false, ox, oz)
      return
    }
    // How fast the slope is carrying the board up, for when it runs out. The edge of a step is not a slope.
    this.vyG = this.park.gradeAt(nx, nz, fx, fz) * this.s
    this.y = hN
  }

  /**
   * Push the board out of every wall its outline overlaps, for wheels at height y that climb `step`,
   * moving it no further than `cap`. The deepest disc goes first, and the push both moves the board
   * and turns it about its middle. True if anything was touched: `wallN` is then the way out.
   */
  private shove(y: number, step: number, cap: number, turn = true): boolean {
    let sx = 0
    let sz = 0
    let moved = 0
    let netX = 0
    let netZ = 0
    let net = 0
    let spun = 0
    for (let pass = 0; pass < 4; pass++) {
      const fx = Math.sin(this.heading)
      const fz = -Math.cos(this.heading)
      let depth = 0
      let at = 0
      let nx = 0
      let nz = 0
      for (const o of DISCS) {
        if (!this.park.wall(this.x, this.z, this.x + fx * o, this.z + fz * o, DISC + SKIN, y, step, hit)) continue
        if (pass === 0) {
          sx += hit.nx * hit.depth
          sz += hit.nz * hit.depth
          const deep = Math.max(0, hit.depth - SKIN)
          netX += hit.nx * deep
          netZ += hit.nz * deep
          net += deep
        }
        if (hit.depth - SKIN <= depth) continue
        depth = hit.depth - SKIN
        at = o
        nx = hit.nx
        nz = hit.nz
      }
      depth = Math.min(depth, cap - moved)
      if (depth <= 1e-5) break
      moved += depth
      // The lever the wall has on the board: none square on to an end, the most side on.
      const lever = turn ? at * (-fz * nx + fx * nz) : 0
      const k = depth / (1 + (lever * lever) / GYRATION)
      this.x += nx * k
      this.z += nz * k
      this.heading = wrap(this.heading + (k * lever) / GYRATION)
      spun += (k * lever) / GYRATION
    }
    const l = Math.hypot(sx, sz)
    if (l < 1e-9) return false
    const same = (sx * this.wallN.x + sz * this.wallN.z) / l
    // Pushed both ways, at once or turn about, it is wedged across a gap it does not fit: keep turning it the way the walls do until it does.
    if (turn && ((net > 0.02 && Math.hypot(netX, netZ) < net * 0.4) || (moved > 0.01 && this.wallT < 0.06 && same < -0.5))) {
      this.heading = wrap(this.heading + (spun < 0 ? -1 : 1) * cap * 1.2)
      this.wedged = 0.15
    }
    this.fresh = this.wallT > 0.12 || same < 0.7
    this.wallN.x = sx / l
    this.wallN.z = sz / l
    this.wallT = 0
    return true
  }

  /**
   * At a side that is a drop. Rolled at it gently (or at a slant), the wheels catch on the edge and the board runs along
   * it, as it would along a wall; only square on and at speed does it go over. `safe` is kept up here too.
   */
  private brink(fx: number, fz: number, dt: number, pressing: boolean) {
    const { room } = this.park
    if (!this.park.over(this.x, this.z)) {
      const clear = 1.2
      // On the flat, too: put down on a slope, it would only roll off again.
      const flat = !this.park.gradeAt(this.x, this.z, 1, 0) && !this.park.gradeAt(this.x, this.z, 0, 1)
      if (flat && !this.park.over(this.x + clear, this.z) && !this.park.over(this.x - clear, this.z) && !this.park.over(this.x, this.z + clear) && !this.park.over(this.x, this.z - clear)) {
        this.safe.x = this.x
        this.safe.z = this.z
        this.safe.heading = this.heading
      }
      return
    }
    const ix = this.x > room.x ? -1 : this.x < -room.x ? 1 : 0
    const iz = this.z > room.z ? -1 : this.z < -room.z ? 1 : 0
    const l = Math.hypot(ix, iz)
    const nx = ix / l
    const nz = iz / l
    const dot = fx * nx + fz * nz
    if (-dot * this.s >= HOLD) return
    this.x = clamp(this.x, -room.x, room.x)
    this.z = clamp(this.z, -room.z, room.z)
    this.wallN.x = nx
    this.wallN.z = nz
    this.wallT = 0
    this.s *= 1 - Math.min(1, 10 * dot * dot * dt)
    const ax = fx - dot * nx
    const az = fz - dot * nz
    if (!pressing && Math.hypot(ax, az) > 0.2) this.heading = wrap(this.heading + clamp(wrap(Math.atan2(ax, -az) - Math.atan2(fx, -fz)), -7 * dt, 7 * dt))
  }

  /**
   * A flick of the steering thumb kicks the board off the way it points: from a standstill it is spun to face that
   * way and sent off, rolling it is sped up (and turned a little toward it), and kicked back against the way it is
   * going it is stopped. Kicks stack past the wheels' top speed, which then wears off.
   */
  private kick(inp: Input) {
    // While it is still coming round, a swipe does nothing: it is the one that asked for the swivel, seen again.
    if (this.turnT > 0 || this.swivel(inp.sx, inp.sz)) return
    const st = this.stats
    const mag = Math.hypot(inp.sx, inp.sz)
    const phi = mag > 0.25 ? Math.atan2(inp.sx, -inp.sz) : this.heading + (this.s < 0 ? Math.PI : 0)
    const boost = st.speed * KICK
    const top = st.speed * KICK_TOP
    this.events.push({ t: 'kick' })
    if (Math.abs(this.s) < 0.6) {
      const d0 = wrap(phi - this.heading)
      const d1 = wrap(phi - this.heading - Math.PI)
      const back = Math.abs(d1) < Math.abs(d0)
      this.heading = wrap(this.heading + (back ? d1 : d0))
      this.s = (back ? -1 : 1) * Math.min(top, Math.abs(this.s) + boost)
      return
    }
    const dir = this.s >= 0 ? 1 : -1
    const delta = wrap(phi - this.heading - (dir < 0 ? Math.PI : 0))
    if (Math.abs(delta) > 2.3) {
      this.s *= 0.15
      return
    }
    this.heading = wrap(this.heading + clamp(delta, -0.5, 0.5))
    this.s = dir * Math.min(top, Math.abs(this.s) + boost * Math.max(0.3, Math.cos(delta)))
  }

  /**
   * Fingers on the board (`?hand`). Two of them turn it to point the way they do. Moving ones carry it: it rolls at
   * the speed they move along it, and turns to run the way they go (unless two fingers are pointing it). True if it
   * is being carried, so it does not slow by itself.
   */
  private carry(dt: number, inp: Input): boolean {
    const st = this.stats
    const toward = (want: number, rate: number) => {
      // Not while it is being worked free of a gap it is stuck across, as with the thumb; and against a wall, no faster
      // than the wall can push the swinging end back out.
      if (this.wedged > 0) return
      if (this.wallT < 0.1) rate = Math.min(rate, st.turn * 0.5)
      const d0 = wrap(want - this.heading)
      const d1 = wrap(want - this.heading - Math.PI)
      const d = Math.abs(d0) <= Math.abs(d1) ? d0 : d1
      this.heading = wrap(this.heading + clamp(d, -rate * dt, rate * dt))
    }
    if (inp.aim != null) toward(inp.aim, st.turn * 1.6)
    const g = inp.drag
    if (!g) return false
    const sp = Math.hypot(g.vx, g.vz)
    if (inp.aim == null && sp > 0.6) toward(Math.atan2(g.vx, -g.vz), st.turn * 2.4)
    const along = g.vx * Math.sin(this.heading) - g.vz * Math.cos(this.heading)
    const top = st.speed * KICK_TOP
    this.s += (clamp(along, -top, top) - this.s) * Math.min(1, 16 * dt)
    return true
  }

  /**
   * A swipe back the way it came, just as the board lands: it slides round half a turn and rolls on tail first (or nose
   * first again). Once a landing. The first in a combo holds it open for whatever comes next; any after that only turn the
   * board. The outline is the same either way round, so the physics turns it at once and only what is drawn takes
   * `SWIVEL` seconds over it.
   */
  private swivel(x: number, z: number): boolean {
    if (this.swivelled || this.landT < 0 || Math.abs(this.s) < 1 || Math.hypot(x, z) < 0.25) return false
    const delta = wrap(Math.atan2(x, -z) - this.heading - (this.s < 0 ? Math.PI : 0))
    if (Math.abs(delta) < 2) return false
    this.swivelled = true
    this.heading = wrap(this.heading + Math.PI)
    this.s *= -0.95
    this.turnT = SWIVEL
    this.turnDir = delta < 0 ? -1 : 1
    this.turnA = -this.turnDir * Math.PI
    if (!this.did(SWIVEL_NAME)) {
      const on = this.park.solidAt(this.x, this.z)?.id ?? 'floor'
      Object.assign(this.add(SWIVEL_NAME, 30), { from: on, to: on })
      this.landT = SWIVEL_LINK
    }
    this.events.push({ t: 'swivel' })
    return true
  }

  private startManual() {
    // Rolling tail first, the wheels left on the floor are the nose's.
    const nose = this.s < 0
    this.manual = nose ? 2 : 1
    this.manualT = 0
    this.manualLimit = this.stats.balance * Math.pow(0.85, this.manualN)
    this.manualN++
    const on = this.park.solidAt(this.x, this.z)?.id ?? 'floor'
    const kind = nose ? manuals.nose : manuals.tail
    this.manualHot = this.stoked ? HOT : 1
    this.manualEntry = this.add(this.stoked ? kind.hot : kind.name, 50 * this.manualHot)
    Object.assign(this.manualEntry, { from: on, to: on, held: 'manual', secs: 0 })
    this.events.push({ t: 'manual' })
  }

  private pop(inp: Input) {
    this.events.push({ t: 'pop' })
    this.takeoff(Math.sin(this.heading) * this.s, -Math.cos(this.heading) * this.s, this.stats.pop + Math.max(0, this.vyG), true)
    if (this.canWallop(inp)) this.wallop()
    // Hopped on to it instead: the bump is done with, and a flick on the way over is only a flick.
    this.bumpT = 9
  }

  private bump(speed: number) {
    this.events.push({ t: 'bonk', speed })
    this.bumpT = 0
    this.bumpN.x = this.wallN.x
    this.bumpN.z = this.wallN.z
    if (this.mode === 'ride' && this.landT >= 0 && !this.did(WALLOP_NAME)) this.landT = Math.max(this.landT, WALL)
  }

  /** Not with the thumb still pushing at what it bumped: that is a hop on to it. */
  private canWallop(inp: Input) {
    return !this.walloped && this.bumpT < WALL && inp.sx * this.bumpN.x + inp.sz * this.bumpN.z >= -0.3
  }

  /** Popped off a wall just bumped, from the ground or in the air (once an air): the wall throws the board back out. */
  private wallop() {
    const { bumpN } = this
    const out = this.vx * bumpN.x + this.vz * bumpN.z
    if (out < 2.4) {
      this.vx += bumpN.x * (2.4 - out)
      this.vz += bumpN.z * (2.4 - out)
    }
    this.assist = true
    this.bumpT = this.tapT = 9
    this.walloped = true
    this.add(WALLOP_NAME, 80)
  }

  /** The same, for a board already in the air: it needs its pop too. */
  private wallopInAir(inp: Input) {
    if (!this.canWallop(inp)) return
    this.events.push({ t: 'pop' })
    this.vy = Math.max(this.vy, this.stats.pop * 0.85)
    this.popped = true
    this.wallop()
  }

  /** Leave the ground (or the rail) with this velocity, from (x, z): a board rolling off something is already past its edge. */
  private takeoff(vx: number, vz: number, vy: number, popped: boolean, x = this.x, z = this.z) {
    this.mode = 'air'
    this.vx = vx
    this.vz = vz
    this.vy = vy
    this.airT = 0
    this.airSpin = 0
    this.popped = popped
    this.tx = this.x
    this.tz = this.z
    this.assist = false
    this.manual = 0
    this.vyG = 0
    this.tapT = this.swipeT = 9
    this.walloped = false
    this.flips.clear()
    this.left.rail = !!this.rail
    this.left.fakie = !this.rail && vx * Math.sin(this.heading) - vz * Math.cos(this.heading) < -0.6
    this.left.on = this.rail ? this.rail.id : (this.park.solidAt(x, z)?.id ?? 'floor')
    this.left.at = this.combo.length
    this.left.clean = true
    if (this.combo.length) this.landT = -1
  }

  /** Down on something, or locked on to it: say so on every trick done on the way, and pay for a named transfer. */
  private arrive(on: string) {
    const { left } = this
    // Up and back down on the one thing is not a transfer, even where a gap lists it as both ends.
    const same = left.on.split(':')[0] === on.split(':')[0]
    if (left.clean && !same && this.airT > 0.15) {
      for (const g of this.park.gaps) {
        if (this.gapsDone.has(g.name) || !covers(g.from, left.on) || !covers(g.to, on)) continue
        this.gapsDone.add(g.name)
        this.add(g.name, g.pts)
      }
    }
    for (let i = left.at; i < this.combo.length; i++) Object.assign(this.combo[i], { from: left.on, to: on })
    left.clean = false
  }

  // ---- flip tricks ----

  /**
   * A flick starts its trick at once, or waits its turn behind the one in the air. Stoked, a second flick another way
   * soon after the first makes one special of the two: the board goes on from however far round it is.
   */
  private doFlick(f: Flick) {
    const first = this.flickT <= TWO_STEP ? this.flicked : null
    const special = this.stoked && first ? specialFor(first, f) : null
    this.flickT = 0
    this.flicked = special ? null : f
    const next = special ?? flickTricks[f]
    if (special) this.events.push({ t: 'special', name: special.name })
    if (!this.trick) this.startTrick(next)
    else if (special && !this.queued && this.trick === flickTricks[first!]) {
      this.began = { flip: this.flipA, shuv: this.shuvA, wrap: this.wrapA, p: 0 }
      this.trick = special
      this.trickDur = special.dur * this.stats.flipTime
      this.began.p = this.trickProgress()
    } else this.queued = next
  }

  private startTrick(t: Trick) {
    this.trick = t
    this.trickT = 0
    this.trickDur = t.dur * this.stats.flipTime
    this.began = { flip: 0, shuv: 0, wrap: 0, p: 0 }
    this.queued = null
  }

  /** The flip has come round: name it, and start on the one waiting behind it. */
  private finishTrick() {
    const t = this.trick
    if (!t) return
    this.heading = wrap(this.heading + t.shuv * Math.PI)
    this.flipA = this.shuvA = this.wrapA = 0
    this.trick = null
    this.pay(t)
    if (this.queued) this.startTrick(this.queued)
  }

  /** The same flip again in one air is one trick, a double, in place of the single. A special is only ever itself. */
  private pay(t: Trick) {
    if ('keys' in t) {
      this.add(t.name, t.pts)
      return
    }
    const { fakie, rail: out } = this.left
    const had = this.flips.get(t)
    if (!had || had.times === MOST_TIMES) {
      const how = { times: 1, fakie, out }
      this.flips.set(t, { entry: this.add(flipName(t, how), flipPts(t, how)), times: 1 })
      return
    }
    const how = { times: ++had.times, fakie, out }
    const name = flipName(t, how)
    had.entry.pts = this.worth(name, flipPts(t, how))
    had.entry.name = name
    this.events.push({ t: 'trick', name, pts: had.entry.pts })
  }

  private trickProgress() {
    return this.trick ? this.trickT / this.trickDur : 1
  }

  private spinEntry() {
    const n = Math.floor((Math.abs(this.airSpin) + 0.6) / Math.PI)
    if (n >= 1) this.add(`${this.airSpin > 0 ? 'BS' : 'FS'} ${n * 180}`, 80 * n + 40 * n * n)
    this.airSpin = 0
  }

  // ---- in the air ----

  private air(dt: number, inp: Input) {
    this.airT += dt
    this.vy -= G * dt

    // Thumb to one side of the way you are going spins the board.
    const sp = Math.hypot(this.vx, this.vz)
    const tx = sp > 0.3 ? this.vx / sp : Math.sin(this.heading)
    const tz = sp > 0.3 ? this.vz / sp : -Math.cos(this.heading)
    const side = -inp.sx * tz + inp.sz * tx
    if (Math.abs(side) > 0.4) {
      const step = Math.sign(side) * this.stats.turn * 2.6 * Math.min(1, Math.abs(side) * 1.3) * dt
      this.heading = wrap(this.heading + step)
      this.airSpin += step
      this.assist = false
    } else if (this.assist && sp > 0.3) {
      // Coming off a slide: square the board up with where it is going.
      const a = Math.atan2(this.vx, -this.vz)
      const d0 = wrap(a - this.heading)
      const d1 = wrap(a + Math.PI - this.heading)
      const d = Math.abs(d0) <= Math.abs(d1) ? d0 : d1
      this.heading = wrap(this.heading + clamp(d, -8 * dt, 8 * dt))
    }

    if (inp.flick || this.tapT <= BUFFER) this.wallopInAir(inp)
    if (inp.flick) this.doFlick(inp.flick)
    if (this.trick) {
      this.trickT += dt
      const { began } = this
      const p = Math.min(1, this.trickT / this.trickDur)
      const k = (p - began.p) / (1 - began.p)
      this.flipA = began.flip + (this.trick.flip * TAU - began.flip) * k
      this.shuvA = began.shuv + (this.trick.shuv * Math.PI - began.shuv) * k
      this.wrapA = began.wrap + (this.trick.wrap * TAU - began.wrap) * k
      if (p >= 1) this.finishTrick()
    }

    if (inp.hold && this.vy < 1.5 && this.airT > 0.1 && this.trickProgress() >= 0.7) {
      if (this.findRail(inp)) return
    }
    // A rail under the board now, or where it will be in a moment, with the thumb up: say to hold.
    if (!inp.hold) {
      const lead = 0.22
      this.railNear =
        !!this.railUnder(this.x, this.z, this.y, 0.5, 0.7, 0.25) ||
        !!this.railUnder(this.x + this.vx * lead, this.z + this.vz * lead, this.y + (this.vy - G * lead * 0.5) * lead, 0.5, 0.7, 0.25)
    }

    const ox = this.x
    const oz = this.z
    const ny = this.y + this.vy * dt
    this.x += this.vx * dt
    this.z += this.vz * dt
    if (this.shove(ny, STEP_AIR, (sp + 3) * dt, false)) {
      const fresh = this.fresh
      const into = -(this.vx * this.wallN.x + this.vz * this.wallN.z)
      if (into > 0) {
        this.vx += this.wallN.x * into * 1.3
        this.vz += this.wallN.z * into * 1.3
        if (fresh && into > 1.2) this.bump(into)
      }
    }
    if (this.vy < -CLIP_SPEED && this.clip(ny, inp)) return
    const hN = this.park.heightAt(this.x, this.z)
    if (ny <= hN) {
      if (hN - ny < STEP_AIR || this.park.heightAt(ox, oz) >= hN - 0.05) {
        this.y = hN
        this.land(inp)
        return
      }
      // Under the lip of something after all: come down where it was.
      this.x = ox
      this.z = oz
      this.vx *= -0.3
      this.vz *= -0.3
      const h0 = this.park.heightAt(ox, oz)
      if (ny <= h0) {
        this.y = h0
        this.land(inp)
        return
      }
    }
    this.y = ny
    if (this.park.drops.length && ny < -GONE) this.bail(true)
  }

  /**
   * The underside coming down on an edge: a rail, or the lip of a ledge under one end of the board.
   * With the trick thumb held that is a grind. Otherwise the board clacks off it and hops, carrying
   * on over if it has the speed and sliding off the near side if it has not.
   */
  private clip(ny: number, inp: Input): boolean {
    const fx = Math.sin(this.heading)
    const fz = -Math.cos(this.heading)
    const skip = this.railCool > 0 ? this.lastRail : null
    let top = -1
    let nx = 0
    let nz = 0
    let over = false
    for (const o of DISCS) {
      if (!this.park.perch(this.x, this.z, this.x + fx * o, this.z + fz * o, this.y, ny, STEP_AIR, skip, hit) || hit.top <= top) continue
      top = hit.top
      nx = hit.nx
      nz = hit.nz
      over = hit.depth > 0
    }
    if (top < 0) return false
    this.y = top
    if (inp.hold && this.trickProgress() >= 0.7 && this.findRail(inp, 0.75)) return true
    if (this.trick && this.trickProgress() < 0.72) {
      this.bail()
      return true
    }
    this.events.push({ t: 'bonk', speed: -this.vy })
    this.left.clean = false
    this.vy = Math.max(1.4, -this.vy * 0.3)
    // A board that is right over a rail is tipped off its near side; one with no speed slides back off the edge.
    const out = this.vx * nx + this.vz * nz
    if (over) {
      if (out < 1.2) {
        this.vx += nx * (1.2 - out)
        this.vz += nz * (1.2 - out)
      }
    } else if (Math.hypot(this.vx, this.vz) < 1) {
      this.vx = nx * 1.2
      this.vz = nz * 1.2
    }
    return true
  }

  private findRail(inp: Input, reach = 0.36): boolean {
    const r = this.railUnder(this.x, this.z, this.y, reach, 0.28, 0.16)
    if (!r) return false
    this.lock(r, this.railAt, inp)
    return true
  }

  /** Where along it `railUnder` found its rail, 0 to 1. */
  private railAt = 0

  /** A rail (not the one just left) within `reach` of x, z, between `under` below y and `over` above it. */
  private railUnder(x: number, z: number, y: number, reach: number, over: number, under: number): Rail | null {
    for (const r of this.park.rails) {
      if (r === this.lastRail && this.railCool > 0) continue
      const dx = r.bx - r.ax
      const dz = r.bz - r.az
      const t = ((x - r.ax) * dx + (z - r.az) * dz) / (r.len * r.len)
      if (t < 0.02 || t > 0.98) continue
      const d = Math.hypot(x - (r.ax + dx * t), z - (r.az + dz * t))
      if (d > reach) continue
      const ry = r.ay + (r.by - r.ay) * t
      if (y - ry > over || y - ry < -under) continue
      this.railAt = t
      return r
    }
    return null
  }

  private lock(r: Rail, t: number, inp: Input) {
    this.queued = null
    this.finishTrick()
    this.spinEntry()
    const ux = (r.bx - r.ax) / r.len
    const uz = (r.bz - r.az) / r.len
    const along = this.vx * ux + this.vz * uz
    let dir = along >= 0 ? 1 : -1
    if (Math.abs(along) < 0.3) dir = Math.sin(this.heading) * ux - Math.cos(this.heading) * uz >= 0 ? 1 : -1
    const railAng = Math.atan2(ux * dir, -uz * dir)
    let rel = wrap(this.heading - railAng)
    let rev = false
    if (rel > Math.PI / 2) {
      rel -= Math.PI
      rev = true
    } else if (rel < -Math.PI / 2) {
      rel += Math.PI
      rev = true
    }
    const a = Math.abs(rel)
    const fwd = (inp.sx * ux + inp.sz * uz) * dir
    let kind: GrindKind
    if (a < 0.42) kind = fwd > 0.45 ? grinds.nose : fwd < -0.45 ? grinds.five0 : grinds.fifty
    else if (a < 1.05) kind = rel > 0 ? grinds.crooked : grinds.smith
    else kind = fwd > 0.45 ? grinds.noseslide : fwd < -0.45 ? grinds.tailslide : grinds.board
    const side = rel >= 0 ? 1 : -1
    this.grindYaw = railAng + (rev ? Math.PI : 0) + side * Math.abs(kind.yaw)
    this.grindTilt = kind.tilt * (rev ? -1 : 1)
    this.mode = 'grind'
    this.rail = r
    this.railT = t
    this.railDir = dir
    this.railSpeed = Math.max(Math.abs(along), 2.6)
    this.grindHot = this.stoked ? HOT : 1
    if (this.stoked) kind = { ...kind, name: kind.hot, pts: kind.pts * HOT }
    this.grind = kind
    this.grindT = 0
    this.arrive(r.id)
    this.grindEntry = this.add(kind.name, kind.pts)
    Object.assign(this.grindEntry, { from: r.id, to: r.id, held: 'grind', secs: 0 })
    this.railOff.x = this.x - (r.ax + (r.bx - r.ax) * t)
    this.railOff.y = this.y - (r.ay + (r.by - r.ay) * t)
    this.railOff.z = this.z - (r.az + (r.bz - r.az) * t)
    this.events.push({ t: 'grind', on: true })
  }

  private grinding(dt: number, inp: Input) {
    const r = this.rail
    if (!r || !this.grindEntry) return
    const ux = ((r.bx - r.ax) / r.len) * this.railDir
    const uz = ((r.bz - r.az) / r.len) * this.railDir
    const slope = ((r.by - r.ay) / r.len) * this.railDir
    this.railSpeed = Math.max(1.4, this.railSpeed + (-G * 0.5 * slope - 0.25) * dt)
    this.railT += (this.railDir * this.railSpeed * dt) / r.len
    this.grindEntry.pts += 170 * this.grindHot * dt
    this.grindT += dt
    this.grindEntry.secs = this.grindT
    // Its velocity is the rail's, for whatever draws it (the camera leads it, the sparks fly back off it).
    this.vx = ux * this.railSpeed
    this.vz = uz * this.railSpeed
    this.vy = slope * this.railSpeed
    const t = clamp(this.railT, 0, 1)
    // Ease on to the rail from wherever it was caught, then stay exactly on it.
    const k = Math.exp(-22 * dt)
    const lag = this.railOff
    lag.x *= k
    lag.y *= k
    lag.z *= k
    this.x = r.ax + (r.bx - r.ax) * t + lag.x
    this.z = r.az + (r.bz - r.az) * t + lag.z
    this.y = r.ay + (r.by - r.ay) * t + lag.y
    this.heading = wrap(this.heading + wrap(this.grindYaw - this.heading) * Math.min(1, 14 * dt))

    const off = this.railT <= 0 || this.railT >= 1
    const hop = !!inp.flick || inp.release || !inp.hold
    if (!off && !hop) return
    let vx = ux * this.railSpeed
    let vz = uz * this.railSpeed
    let vy = slope * this.railSpeed
    if (hop) {
      // Hop off toward the side the steering thumb leans.
      const side = -inp.sx * uz + inp.sz * ux
      vx += -uz * side * 1.4
      vz += ux * side * 1.4
      vy = Math.max(vy, 0) + this.stats.pop * 0.9
      this.events.push({ t: 'pop' })
    }
    this.events.push({ t: 'grind', on: false })
    this.lastRail = r
    this.railCool = 0.35
    this.takeoff(vx, vz, vy, hop)
    this.rail = null
    this.grind = null
    this.grindTilt = 0
    this.assist = true
    if (inp.flick) this.doFlick(inp.flick)
  }

  // ---- landing and falling ----

  private land(inp: Input) {
    const hard = -this.vy
    // A flick just before the ground is for the next air, not a bail: the board touches down, pops and goes on turning.
    // Only one that began that late: a flick on top of a trick that has no time left does not save it.
    const buffer = BUFFER * Math.pow(BUFFER_LESS, this.saves)
    let again = false
    const { queued } = this
    this.queued = null
    if (this.trick) {
      const late = this.flickT <= buffer
      if (this.trickProgress() >= 0.72) {
        this.finishTrick()
        again = late && !!queued
        if (again) this.startTrick(queued!)
      } else if (late && this.trickT <= buffer) again = true
      else {
        this.bail()
        return
      }
    }
    this.spinEntry()
    if (this.airT > 0.3) {
      for (const s of this.park.solids) {
        if (!s.gap || this.gapsDone.has(s.gap.name) || !clears(s, this.tx, this.tz, this.x, this.z)) continue
        this.gapsDone.add(s.gap.name)
        this.add(s.gap.name, s.gap.pts)
      }
    }
    if (this.popped && !this.combo.length && this.airT > 0.3) this.add(this.left.fakie ? 'Fakie Ollie' : 'Ollie', this.left.fakie ? 25 * FAKIE : 25)
    this.arrive(this.park.solidAt(this.x, this.z)?.id ?? 'floor')

    const sp = Math.hypot(this.vx, this.vz)
    let sketchy = false
    if (sp > 0.05) {
      const c = Math.cos(wrap(this.heading - Math.atan2(this.vx, -this.vz)))
      sketchy = Math.abs(c) < 0.64
      this.s = (c >= 0 ? 1 : -1) * sp * (sketchy ? Math.max(Math.abs(c), 0.3) * 0.8 : 1)
    } else this.s = 0
    this.mode = 'ride'
    this.vyG = 0
    this.holdT = inp.hold ? 1 : 0
    this.events.push({ t: 'land', hard, sketchy })
    if (this.combo.length) this.landT = BANK
    this.swivelled = false
    const pop = again || this.tapT <= buffer
    const turned = this.swipeT <= buffer && this.swivel(this.swipe.x, this.swipe.z)
    if (pop || turned) this.saves++
    if (pop) this.pop(inp)
  }

  private bail(fell = false) {
    const lost = this.comboTotal()
    if (this.mode === 'ride') {
      this.vx = Math.sin(this.heading) * this.s
      this.vz = -Math.cos(this.heading) * this.s
      this.vy = 2.2
    } else if (!fell) this.vy = Math.max(this.vy, 1.6)
    this.combo = []
    this.gapsDone.clear()
    this.manual = 0
    this.manualN = 0
    this.saves = 0
    this.landT = -1
    this.stoke = 0
    this.stoked = false
    this.flicked = null
    this.trick = null
    this.queued = null
    this.mode = 'bail'
    this.bailT = 0
    this.tumble = { x: this.flipA, y: this.shuvA, z: this.wrapA }
    this.flipA = this.shuvA = this.wrapA = 0
    const r = () => (this.random() - 0.5) * 2
    this.tumbleV = { x: 14 * r() + 8, y: 7 * r(), z: 9 * r() }
    this.events.push(fell ? { t: 'bail', lost, fell } : { t: 'bail', lost })
  }

  private bailing(dt: number) {
    this.bailT += dt
    // Once the hand has it, it goes nowhere.
    if (this.bailT > TUMBLE) {
      this.vx = 0
      this.vz = 0
      // One that went over a drop is handed back where it last rolled safely.
      if (this.park.over(this.x, this.z) || this.y < -0.05) {
        this.x = this.safe.x
        this.z = this.safe.z
        this.heading = this.safe.heading
        this.y = this.park.heightAt(this.x, this.z)
        this.vy = 0
      }
    }
    const ox = this.x
    const oz = this.z
    this.x += this.vx * dt
    this.z += this.vz * dt
    if (this.shove(this.y, STEP_UP, (Math.hypot(this.vx, this.vz) + 3) * dt)) {
      const into = -(this.vx * this.wallN.x + this.vz * this.wallN.z)
      if (into > 0) {
        this.vx += this.wallN.x * into * 1.3
        this.vz += this.wallN.z * into * 1.3
      }
    }
    if (this.park.heightAt(this.x, this.z) > this.y + STEP_AIR) {
      this.x = ox
      this.z = oz
      this.vx *= -0.3
      this.vz *= -0.3
    }
    const h = this.park.heightAt(this.x, this.z)
    this.vy -= G * dt
    this.y += this.vy * dt
    const down = this.y <= h
    if (down) {
      this.y = h
      this.vy = this.vy < -1.5 ? -this.vy * 0.3 : 0
    }
    const slow = Math.exp(-(down ? 5 : 0.6) * dt)
    this.vx *= slow
    this.vz *= slow
    const spin = Math.exp(-(down ? 4 : 0.4) * dt)
    this.tumble.x += this.tumbleV.x * dt
    this.tumble.y += this.tumbleV.y * dt
    this.tumble.z += this.tumbleV.z * dt
    this.tumbleV.x *= spin
    this.tumbleV.y *= spin
    this.tumbleV.z *= spin
    if (this.bailT > BAIL) {
      // Picked up and put back down the way it was going (the game draws the hand doing it).
      this.tumble = { x: 0, y: 0, z: 0 }
      this.y = h
      this.s = 0
      this.vyG = 0
      this.holdT = 0
      this.mode = 'ride'
    }
  }

  /** The tilt of whatever the wheels are standing on, eased so edges don't snap. */
  private settleTilt(dt: number) {
    let p = 0
    let r = 0
    if (this.mode === 'ride') {
      const fx = Math.sin(this.heading)
      const fz = -Math.cos(this.heading)
      const hf = this.park.heightAt(this.x + fx * 0.3, this.z + fz * 0.3)
      const hb = this.park.heightAt(this.x - fx * 0.3, this.z - fz * 0.3)
      const hr = this.park.heightAt(this.x - fz * 0.12, this.z + fx * 0.12)
      const hl = this.park.heightAt(this.x + fz * 0.12, this.z - fx * 0.12)
      if (Math.abs(hf - hb) < 0.5) p = Math.atan2(hf - hb, 0.6)
      if (Math.abs(hr - hl) < 0.2) r = Math.atan2(hl - hr, 0.24)
    } else this.lean *= Math.exp(-8 * dt)
    const k = Math.min(1, 16 * dt)
    this.pitch += (p - this.pitch) * k
    this.roll += (r - this.roll) * k
  }
}
