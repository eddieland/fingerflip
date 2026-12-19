// Two fingers on the board (the `?hand` pilot), read into the sim's `Input`.
// Pure: no DOM and no clock. The controls feed it each finger's screen
// position with its time, and `read` is handed the camera's projection onto
// the floor and where the board is.
//
//   - One finger on the board drags it: the board is carried the way the finger
//     moves, and keeps that speed when the finger lifts (a kick-off). A finger
//     resting still lets it roll on under it.
//   - Two fingers set the way the board points (from the back finger to the
//     front one); twist them to steer.
//   - Two fingers lifted together pop an ollie. A fast swipe of a finger while
//     two are down, or of any finger in the air, flicks a trick, named by the
//     swipe's direction on the board (across it to the left is a kickflip,
//     as the right thumb's flicks are on the screen).
//   - A finger down in the air holds (a grind, if there is a rail under it);
//     lifting it off a rail hops off.
//
// Finger speeds are measured by projecting both ends of a short trail with
// the camera as it is now, so the camera following the board does not move a
// finger that is still on the glass.

import type { Input } from './sim'
import type { Flick } from './tricks'

/** A point on the screen, in CSS pixels, to where it is on the floor. */
export type Project = (px: number, py: number) => { x: number; z: number }
export type BoardPose = { x: number; z: number; heading: number; mode: 'ride' | 'air' | 'grind' | 'bail' }

/** How near the board's middle, in board lengths, a finger has to land to be on it while it rolls. */
export const GRAB = 0.9
/** Milliseconds of a finger's trail its speed is measured over. */
const SAMPLE = 90
/** Board lengths a second: slower than this a finger is resting; faster than `FLICK` it is a swipe. */
const STILL = 0.5
const FLICK = 7
/** Two fingers lifted within this many milliseconds of each other are an ollie. */
const TOGETHER = 200
/** Fingers closer together than this do not say which way the board points. */
const SPREAD = 0.25

const SECTORS: Flick[] = ['r', 'dr', 'd', 'dl', 'l', 'ul', 'u', 'ur']

type Finger = { trail: { t: number; px: number; py: number }[]; armed: boolean }

export class Hand {
  private fingers = new Map<number, Finger>()
  private flick: Flick | null = null
  private release = false
  /** When the first of two fingers lifted, while the board was rolling. */
  private lifted = -1
  /** The last projection and board `read` was given, to place a finger as it lands. */
  private project: Project | null = null
  private board: BoardPose | null = null

  get count() {
    return this.fingers.size
  }

  clear() {
    this.fingers.clear()
    this.flick = null
    this.release = false
    this.lifted = -1
  }

  /** A finger lands. On a rolling board it only counts on the board (false if it missed). */
  down(id: number, px: number, py: number, t: number): boolean {
    const b = this.board
    if (b && this.project && b.mode === 'ride') {
      const p = this.project(px, py)
      if (Math.hypot(p.x - b.x, p.z - b.z) > GRAB) return false
    }
    if (b?.mode === 'bail') return false
    this.fingers.set(id, { trail: [{ t, px, py }], armed: true })
    return true
  }

  move(id: number, px: number, py: number, t: number) {
    const f = this.fingers.get(id)
    if (!f) return
    f.trail.push({ t, px, py })
    while (f.trail.length > 2 && t - f.trail[1].t > SAMPLE) f.trail.shift()
    const b = this.board
    if (!b || !this.project) return
    const v = this.velocity(f)
    const sp = Math.hypot(v.x, v.z)
    // A swipe is a trick with two fingers on a rolling board, or with any in the air; one finger only carries it.
    const tricky = b.mode === 'air' || (b.mode === 'ride' && this.fingers.size >= 2)
    if (f.armed && tricky && sp > FLICK) {
      this.flick = flickFor(v.x, v.z, b.heading)
      f.armed = false
    } else if (sp < STILL * 2) f.armed = true
  }

  up(id: number, t: number) {
    if (!this.fingers.delete(id)) return
    const mode = this.board?.mode
    if (mode === 'ride') {
      if (this.fingers.size === 1) this.lifted = t
      else if (this.fingers.size === 0 && this.lifted >= 0 && t - this.lifted < TOGETHER) this.release = true
    } else if ((mode === 'air' || mode === 'grind') && this.fingers.size === 0) this.release = true
    if (this.fingers.size === 0) this.lifted = -1
  }

  /** This frame's input, from where the fingers are now; the one-shots are cleared as they are read. */
  read(project: Project, board: BoardPose): Input {
    this.project = project
    this.board = board
    const inp: Input = { sx: 0, sz: 0, hold: false, flick: this.flick, release: this.release, drag: null, aim: null }
    this.flick = null
    this.release = false
    const list = [...this.fingers.values()]
    if (!list.length) return inp
    if (board.mode !== 'ride') {
      inp.hold = true
      return inp
    }
    // Carried by the fingers that are moving; resting ones let it roll.
    let vx = 0
    let vz = 0
    let moving = 0
    for (const f of list) {
      const v = this.velocity(f)
      if (Math.hypot(v.x, v.z) < STILL) continue
      vx += v.x
      vz += v.z
      moving++
    }
    if (moving) inp.drag = { vx: vx / moving, vz: vz / moving }
    if (list.length >= 2) {
      const fx = Math.sin(board.heading)
      const fz = -Math.cos(board.heading)
      const pts = list.slice(0, 2).map((f) => {
        const last = f.trail[f.trail.length - 1]
        return project(last.px, last.py)
      })
      const along = (p: { x: number; z: number }) => (p.x - board.x) * fx + (p.z - board.z) * fz
      const [back, front] = along(pts[0]) <= along(pts[1]) ? pts : [pts[1], pts[0]]
      const dx = front.x - back.x
      const dz = front.z - back.z
      if (Math.hypot(dx, dz) > SPREAD) inp.aim = Math.atan2(dx, -dz)
    }
    return inp
  }

  /** A finger's velocity across the floor, in board lengths a second, over the last bit of its trail. */
  private velocity(f: Finger): { x: number; z: number } {
    const a = f.trail[0]
    const b = f.trail[f.trail.length - 1]
    const ms = b.t - a.t
    if (!this.project || ms < 8) return { x: 0, z: 0 }
    const pa = this.project(a.px, a.py)
    const pb = this.project(b.px, b.py)
    return { x: ((pb.x - pa.x) * 1000) / ms, z: ((pb.z - pa.z) * 1000) / ms }
  }
}

/** A swipe across the floor, as a flick: its direction on the board, right across it being "r" and toward the nose "u". */
export function flickFor(vx: number, vz: number, heading: number): Flick {
  const fx = Math.sin(heading)
  const fz = -Math.cos(heading)
  const along = vx * fx + vz * fz
  const across = vx * -fz + vz * fx
  return SECTORS[(Math.round(Math.atan2(-along, across) / (Math.PI / 4)) + 8) % 8]
}
