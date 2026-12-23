// The park: what there is to skate in one place, in units of 10 cm (the board is one unit long).
// x runs east, z runs south (down the screen), y is up. Everything solid is a
// height field, so the board rides whatever `heightAt` returns; rails and ledge
// edges are line segments it can lock on to from the air. The board is not a
// point, though: the upright faces of the solids are walls to its outline
// (`wall`) and their tops are edges its underside can come down on (`perch`).
// A rail is in the way as well: `bars` gives each one a body, which the board
// cannot roll through or land on, only grind. Pure data and maths: `buildPark`
// makes one from lists (`ParkDef`; every place in `places/` is one), and the
// scenes build their meshes from the same lists (`look` says which model).

/** How tall the wall round a room stands. */
export const WALL_H = 6
/** How far down it is past a side that is a drop. */
export const DROP = 8

export type Solid = {
  id: string
  shape: 'box' | 'wedge' | 'quarter' | 'cyl'
  x: number
  z: number
  /** Yaw, as three's rotation.y: local +x points to (cos r, -sin r) in (x, z). */
  r: number
  /** Size along local x (the run of a wedge or quarter) and local z. A cylinder's diameter is w. */
  w: number
  d: number
  /** Height of the top; for a wedge or quarter, of its high end (local +x). */
  h: number
  /** Wedge: height of the low end. */
  h0?: number
  /** Quarter: length of the flat platform behind the lip. */
  deck?: number
  look: string
  /** Which top edges can be ground: every one, the two along local x, or a quarter's lip. */
  edges?: 'all' | 'long' | 'lip'
  /** Named bonus for clearing it in one jump. */
  gap?: { name: string; pts: number }
  /** A rail's body: something to hit or grind, never ground to ride on. */
  bar?: Rail
  cos: number
  sin: number
  rad: number
}

export type Rail = {
  id: string
  ax: number
  az: number
  ay: number
  bx: number
  bz: number
  by: number
  len: number
  /** Which model it is. `edge` has none: it is the edge of something else, and has no body of its own. */
  look: string
  /** How wide its body is, and how far that runs on past each end of the line that is ground. */
  wide: number
  over: number
}

/** How wide each kind of rail is, and how far it runs on past each end of the line that is ground. */
export const RAIL_BODY: Record<string, { wide: number; over: number }> = {
  ruler: { wide: 0.3, over: 0.15 },
  yardstick: { wide: 0.34, over: 0.15 },
  toy: { wide: 0.1, over: 0.1 },
  pencil: { wide: 0.074, over: 0 },
}

export type SolidIn = Omit<Solid, 'cos' | 'sin' | 'rad' | 'bar'>
export type RailIn = Omit<Rail, 'len' | 'wide' | 'over'> & { wide?: number; over?: number }

export type Side = 'n' | 's' | 'w' | 'e'

/** A named transfer: leave the ground (or a rail) on one of `from`, and next land or lock on one of `to`. Ids of solids or rails; a solid's id covers its edges. */
export type Gap = { name: string; pts: number; from: string[]; to: string[] }

/** A place as data: everything the physics needs to know about it, and nothing it has to look up. */
export type ParkDef = {
  /** Half its width and half its depth. */
  room: { x: number; z: number }
  /** Sides with nothing beyond them (the front of a counter) where the others have a wall. Rolled off at speed, the board falls. */
  drops?: Side[]
  start: { x: number; z: number; heading: number }
  /** Patches of the floor that soak a board up: a rug, a tea towel. */
  soft?: { x: number; z: number; w: number; d: number }[]
  solids: SolidIn[]
  rails: RailIn[]
  gaps?: Gap[]
}

const solid = (s: SolidIn & { bar?: Rail }): Solid => ({
  ...s,
  cos: Math.cos(s.r),
  sin: Math.sin(s.r),
  rad: Math.hypot(s.w, s.d) / 2 + 0.01,
})

/** Yaws for a solid whose local +x (a ramp's high end) points north (up the screen), south, east or west. */
export const N = Math.PI / 2
export const S = -Math.PI / 2
export const E = 0
export const W = Math.PI

/** A rail as data, from a to b, each end with its height. */
export const rail = (id: string, look: string, ax: number, az: number, ay: number, bx: number, bz: number, by: number): RailIn => ({ id, look, ax, az, ay, bx, bz, by })

const measure = (r: RailIn): Rail => ({ ...RAIL_BODY[r.look], ...r, len: Math.hypot(r.bx - r.ax, r.bz - r.az) }) as Rail

const toWorld = (s: Solid, lx: number, lz: number): [number, number] => [s.x + lx * s.cos + lz * s.sin, s.z - lx * s.sin + lz * s.cos]

function edgeRails(placed: Solid[]): Rail[] {
  const out: Rail[] = []
  for (const s of placed) {
    if (!s.edges) continue
    const hw = s.w / 2
    const hd = s.d / 2
    const seg = (n: string, x0: number, z0: number, x1: number, z1: number) => {
      const [ax, az] = toWorld(s, x0, z0)
      const [bx, bz] = toWorld(s, x1, z1)
      out.push(measure(rail(`${s.id}:${n}`, 'edge', ax, az, s.h, bx, bz, s.h)))
    }
    if (s.edges === 'lip') {
      const lx = hw - (s.deck ?? 0)
      seg('lip', lx, -hd, lx, hd)
      continue
    }
    seg('a', -hw, -hd, hw, -hd)
    seg('b', -hw, hd, hw, hd)
    if (s.edges === 'all') {
      seg('c', -hw, -hd, -hw, hd)
      seg('d', hw, -hd, hw, hd)
    }
  }
  return out
}

/** A rail as a solid: a strip under the line that is ground, sloped if the rail is, running on past both ends as the model does. */
function body(r: Rail): Solid {
  const { wide, over } = r
  // Local +x is the high end, as for any wedge.
  const up = r.by >= r.ay ? 1 : -1
  const ux = ((r.bx - r.ax) / r.len) * up
  const uz = ((r.bz - r.az) / r.len) * up
  const rise = (Math.abs(r.by - r.ay) / r.len) * over
  const lo = Math.min(r.ay, r.by) - rise
  const hi = Math.max(r.ay, r.by) + rise
  return solid({
    id: `rail:${r.id}`,
    shape: hi - lo > 1e-6 ? 'wedge' : 'box',
    x: (r.ax + r.bx) / 2,
    z: (r.az + r.bz) / 2,
    r: Math.atan2(-uz, ux),
    w: r.len + over * 2,
    d: wide,
    h: hi,
    h0: lo,
    look: 'none',
    bar: r,
  })
}

/** Too low to be in the way: the board rolls over these (a pencil), so they are ground like any other solid. */
const LOW = 0.1

/** Height of a solid's top over a point in its own frame, which is taken to be on it. */
function topAt(s: Solid, lx: number, lz: number): number {
  if (s.shape === 'box' || s.shape === 'cyl') return s.h
  const t = Math.min(s.w, Math.max(0, lx + s.w / 2))
  if (s.shape === 'wedge') {
    const h0 = s.h0 ?? 0
    return h0 + ((s.h - h0) * t) / s.w
  }
  // Quarter: a circular arc from the floor up to the lip, then the platform.
  const run = s.w - (s.deck ?? 0)
  if (t >= run) return s.h
  const R = (s.h * s.h + run * run) / (2 * s.h)
  return R - Math.sqrt(R * R - t * t)
}

/** Height of one solid's top at a point, or -1 when the point is off it. */
function solidHeight(s: Solid, x: number, z: number): number {
  const dx = x - s.x
  const dz = z - s.z
  if (dx > s.rad || dx < -s.rad || dz > s.rad || dz < -s.rad) return -1
  if (s.shape === 'cyl') return dx * dx + dz * dz <= (s.w * s.w) / 4 ? s.h : -1
  const lx = dx * s.cos - dz * s.sin
  const lz = dx * s.sin + dz * s.cos
  if (lx < -s.w / 2 || lx > s.w / 2 || lz < -s.d / 2 || lz > s.d / 2) return -1
  return topAt(s, lx, lz)
}

// ---- the board's outline against the room ----
//
// The board is checked as a row of discs. Each asks two things of every solid:
// is one of its upright faces pressed into me (`wall`), and have I come down
// on its top (`perch`)? A face only counts where it stands taller than the
// wheels can climb, measured from the ground in front of it, so a ramp that
// meets a ledge flush, or the low end of a wedge, is not a wall.

/** Where a point is against a solid's outline: `d` is the distance outside it (negative inside), (nx, nz) points out of the nearest face, (bx, bz) is the nearest point of the outline. */
type Near = { d: number; nx: number; nz: number; bx: number; bz: number }
const near: Near = { d: 0, nx: 0, nz: 0, bx: 0, bz: 0 }
const cnear: Near = { d: 0, nx: 0, nz: 0, bx: 0, bz: 0 }

function nearest(s: Solid, x: number, z: number, out: Near) {
  const dx = x - s.x
  const dz = z - s.z
  if (s.shape === 'cyl') {
    const R = s.w / 2
    const d = Math.hypot(dx, dz)
    out.nx = d > 1e-9 ? dx / d : 1
    out.nz = d > 1e-9 ? dz / d : 0
    out.d = d - R
    out.bx = s.x + out.nx * R
    out.bz = s.z + out.nz * R
    return
  }
  const lx = dx * s.cos - dz * s.sin
  const lz = dx * s.sin + dz * s.cos
  const hw = s.w / 2
  const hd = s.d / 2
  let qx = lx < -hw ? -hw : lx > hw ? hw : lx
  let qz = lz < -hd ? -hd : lz > hd ? hd : lz
  let nx: number
  let nz: number
  if (qx !== lx || qz !== lz) {
    out.d = Math.hypot(lx - qx, lz - qz)
    nx = (lx - qx) / out.d
    nz = (lz - qz) / out.d
  } else {
    // Inside: out through the nearest face.
    const ex = hw - Math.abs(lx)
    const ez = hd - Math.abs(lz)
    if (ex <= ez) {
      nx = lx >= 0 ? 1 : -1
      nz = 0
      qx = nx * hw
      out.d = -ex
    } else {
      nx = 0
      nz = lz >= 0 ? 1 : -1
      qz = nz * hd
      out.d = -ez
    }
  }
  out.nx = nx * s.cos + nz * s.sin
  out.nz = -nx * s.sin + nz * s.cos
  out.bx = s.x + qx * s.cos + qz * s.sin
  out.bz = s.z - qx * s.sin + qz * s.cos
}

/**
 * Does the line from c (outside the solid) to p go in through its outline? If so, fill `out` with the
 * face it enters by, as `nearest` would report it, with `d` measured from that face to p (negative
 * once p is past it). A disc on the far side of a face from the middle of its board got there
 * through it, and has to come back the same way.
 */
function entry(s: Solid, cx: number, cz: number, px: number, pz: number, out: Near): boolean {
  if (s.shape === 'cyl') {
    const R = s.w / 2
    const ax = cx - s.x
    const az = cz - s.z
    const vx = px - cx
    const vz = pz - cz
    const a = vx * vx + vz * vz
    const b = ax * vx + az * vz
    const disc = b * b - a * (ax * ax + az * az - R * R)
    if (a < 1e-12 || disc < 0) return false
    const t = (-b - Math.sqrt(disc)) / a
    if (t <= 0 || t >= 1) return false
    const ex = ax + vx * t
    const ez = az + vz * t
    const l = Math.hypot(ex, ez) || 1
    out.nx = ex / l
    out.nz = ez / l
    out.bx = s.x + out.nx * R
    out.bz = s.z + out.nz * R
    out.d = (px - s.x) * out.nx + (pz - s.z) * out.nz - R
    return true
  }
  const hw = s.w / 2
  const hd = s.d / 2
  const clx = (cx - s.x) * s.cos - (cz - s.z) * s.sin
  const clz = (cx - s.x) * s.sin + (cz - s.z) * s.cos
  const plx = (px - s.x) * s.cos - (pz - s.z) * s.sin
  const plz = (px - s.x) * s.sin + (pz - s.z) * s.cos
  // Clip the line to the box, one pair of faces at a time: the face that is crossed last on the way in is the way in.
  let t0 = 0
  let t1 = 1
  let nx = 0
  let nz = 0
  const vx = plx - clx
  const vz = plz - clz
  if (Math.abs(vx) < 1e-12) {
    if (Math.abs(clx) > hw) return false
  } else {
    const sx = vx > 0 ? -1 : 1
    const tIn = (sx * hw - clx) / vx
    const tOut = (-sx * hw - clx) / vx
    if (tIn > t0) {
      t0 = tIn
      nx = sx
    }
    if (tOut < t1) t1 = tOut
  }
  if (Math.abs(vz) < 1e-12) {
    if (Math.abs(clz) > hd) return false
  } else {
    const sz = vz > 0 ? -1 : 1
    const tIn = (sz * hd - clz) / vz
    const tOut = (-sz * hd - clz) / vz
    if (tIn > t0) {
      t0 = tIn
      nx = 0
      nz = sz
    }
    if (tOut < t1) t1 = tOut
  }
  if (t0 <= 0 || t0 >= t1) return false
  const qx = clx + vx * t0
  const qz = clz + vz * t0
  out.d = nx !== 0 ? nx * plx - hw : nz * plz - hd
  out.nx = nx * s.cos + nz * s.sin
  out.nz = -nx * s.sin + nz * s.cos
  out.bx = s.x + qx * s.cos + qz * s.sin
  out.bz = s.z - qx * s.sin + qz * s.cos
  return true
}

/** How tall a solid's face stands at a point of its outline, and the ground in front of it there. */
function faceTop(s: Solid, n: Near): number {
  const x = n.bx - n.nx * 1e-4 - s.x
  const z = n.bz - n.nz * 1e-4 - s.z
  return topAt(s, x * s.cos - z * s.sin, x * s.sin + z * s.cos)
}

/** How far a point is from a solid's outline (negative inside it). */
export function clearance(s: Solid, x: number, z: number): number {
  nearest(s, x, z, cnear)
  return cnear.d
}

/** Is the point inside the solid's outline? Leaves where in `cnear`. */
function inside(s: Solid, x: number, z: number): boolean {
  const dx = x - s.x
  const dz = z - s.z
  if (dx > s.rad || dx < -s.rad || dz > s.rad || dz < -s.rad) return false
  nearest(s, x, z, cnear)
  return cnear.d < 0
}

export type Contact = { nx: number; nz: number; depth: number; top: number; solid: Solid | null }

/**
 * Fill `near` for a disc at p belonging to a board whose middle is at c: the face it is against, and
 * how far it is from it. The whole board leaves by one way, so a disc that has a face between it and
 * the middle is measured from that face, and when the middle itself is inside (`cIn`, with `cnear`
 * just filled for it) every disc is measured from the face the middle is nearest. False when the
 * disc is clear by r.
 */
function against(s: Solid, cx: number, cz: number, cIn: boolean, px: number, pz: number, r: number): boolean {
  if (cIn) {
    near.nx = cnear.nx
    near.nz = cnear.nz
    near.bx = cnear.bx
    near.bz = cnear.bz
    near.d = (px - cnear.bx) * cnear.nx + (pz - cnear.bz) * cnear.nz
    return near.d < r
  }
  const dx = px - s.x
  const dz = pz - s.z
  const reach = s.rad + r
  if (dx > reach || dx < -reach || dz > reach || dz < -reach) return false
  nearest(s, px, pz, near)
  if (near.d >= r) return false
  if (px !== cx || pz !== cz) entry(s, cx, cz, px, pz, near)
  return true
}

/** Does the straight line a-b pass over the solid, with both ends off it? */
export function clears(s: Solid, ax: number, az: number, bx: number, bz: number): boolean {
  if (solidHeight(s, ax, az) >= 0 || solidHeight(s, bx, bz) >= 0) return false
  const steps = Math.max(4, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.15))
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    if (solidHeight(s, ax + (bx - ax) * t, az + (bz - az) * t) >= 0) return true
  }
  return false
}

/** Is `id` one of `list`? A solid's id covers the rails made from its edges (`funbox` covers `funbox:a`). */
export const covers = (list: string[], id: string) => list.some((g) => id === g || (id.startsWith(g) && id[g.length] === ':'))

export type Park = ReturnType<typeof buildPark>

/** Everything the board can ask of a place, from its lists. */
export function buildPark(def: ParkDef) {
  const { room, start } = def
  const soft = def.soft ?? []
  /** The sides that are drops, in the order `wall` looks at them. */
  const open = (['w', 'e', 'n', 's'] as const).map((s) => !!def.drops?.includes(s))
  const placed = def.solids.map(solid)
  const rails: Rail[] = [...def.rails.map(measure), ...edgeRails(placed)]
  const bodies = rails.filter((r) => r.look !== 'edge').map(body)
  /** Everything that is ground: the board rides the tallest of these under it. */
  const solids: Solid[] = [...placed, ...bodies.filter((s) => s.h <= LOW).map((s) => ({ ...s, bar: undefined }))]
  /** The rails that stand off the floor. Not ground: the board runs into them, clips them from above, or grinds them. */
  const bars: Solid[] = bodies.filter((s) => s.h > LOW)
  const all: Solid[] = [...solids, ...bars]

  /** Past a side that is a drop, with nothing under it. */
  function over(x: number, z: number): boolean {
    if (!def.drops) return false
    const w = x < -room.x
    const e = x > room.x
    const n = z < -room.z
    const s = z > room.z
    if (!w && !e && !n && !s) return false
    return !((w && !open[0]) || (e && !open[1]) || (n && !open[2]) || (s && !open[3]))
  }

  /** The surface the board rides: the floor, the tallest solid over a point, or the wall past the room's edge. */
  function heightAt(x: number, z: number): number {
    if (x < -room.x || x > room.x || z < -room.z || z > room.z) return over(x, z) ? -DROP : WALL_H
    let h = 0
    for (let i = 0; i < solids.length; i++) {
      const v = solidHeight(solids[i], x, z)
      if (v > h) h = v
    }
    return h
  }

  const before = (n: Near) => heightAt(n.bx + n.nx * 0.03, n.bz + n.nz * 0.03)

  /**
   * The wall a disc of the board's outline is pressed into deepest, if any. The disc is at (px, pz)
   * with radius r, on a board whose middle is at (cx, cz) with its wheels at height y; `step` is how
   * far up the wheels can climb. On a hit, `out` has the way out of the wall and how far it is.
   */
  function wall(cx: number, cz: number, px: number, pz: number, r: number, y: number, step: number, out: Contact): boolean {
    out.depth = 0
    out.solid = null
    // The room's own walls.
    for (let i = 0; i < 4; i++) {
      if (open[i]) continue
      const depth = r - (i === 0 ? px + room.x : i === 1 ? room.x - px : i === 2 ? pz + room.z : room.z - pz)
      if (depth <= out.depth) continue
      out.depth = depth
      out.nx = i === 0 ? 1 : i === 1 ? -1 : 0
      out.nz = i === 2 ? 1 : i === 3 ? -1 : 0
      out.top = WALL_H
    }
    for (let i = 0; i < all.length; i++) {
      const s = all[i]
      const cIn = inside(s, cx, cz)
      // The board is on top of this one (or over it): none of its faces are in the way.
      if (cIn && !s.bar && y >= topAt(s, (cx - s.x) * s.cos - (cz - s.z) * s.sin, (cx - s.x) * s.sin + (cz - s.z) * s.cos) - step) continue
      if (!against(s, cx, cz, cIn, px, pz, r)) continue
      const top = faceTop(s, near)
      if (top <= Math.max(y, before(near)) + step) continue
      const depth = r - near.d
      if (depth > out.depth) {
        out.depth = depth
        out.nx = near.nx
        out.nz = near.nz
        out.top = top
        out.solid = s
      }
    }
    return out.depth > 0
  }

  /**
   * The edge a disc of the board's outline comes down on as it falls from y0 to y1: the top of a rail,
   * or of a solid the middle of the board is not over (that is a landing, and `heightAt` has it).
   * On a hit, `out` has the top's height and the way off it for the board's middle.
   */
  function perch(cx: number, cz: number, px: number, pz: number, y0: number, y1: number, step: number, skip: Rail | null, out: Contact): boolean {
    out.solid = null
    out.top = -1
    for (let i = 0; i < all.length; i++) {
      const s = all[i]
      if (s.bar && s.bar === skip) continue
      const h = solidHeight(s, px, pz)
      if (h <= out.top || y0 < h - 1e-6 || y1 >= h) continue
      const cIn = inside(s, cx, cz)
      if (!s.bar) {
        if (cIn) continue
        // Only over a real edge: a slope the board came up from the bottom of is ground.
        if (!entry(s, cx, cz, px, pz, near) || faceTop(s, near) <= before(near) + step) continue
      }
      nearest(s, cx, cz, cnear)
      out.top = h
      out.nx = cnear.nx
      out.nz = cnear.nz
      out.depth = -cnear.d
      out.solid = s
    }
    return out.solid !== null
  }

  /** How steeply the surface under a point climbs in the direction (fx, fz): the slope of a ramp, never the edge of a step. */
  function gradeAt(x: number, z: number, fx: number, fz: number): number {
    let h = 0
    let on: Solid | null = null
    for (let i = 0; i < solids.length; i++) {
      const v = solidHeight(solids[i], x, z)
      if (v > h) {
        h = v
        on = solids[i]
      }
    }
    if (!on || on.shape === 'box' || on.shape === 'cyl') return 0
    const along = fx * on.cos - fz * on.sin
    if (on.shape === 'wedge') return ((on.h - (on.h0 ?? 0)) / on.w) * along
    const run = on.w - (on.deck ?? 0)
    const t = (x - on.x) * on.cos - (z - on.z) * on.sin + on.w / 2
    if (t >= run || t <= 0) return 0
    const R = (on.h * on.h + run * run) / (2 * on.h)
    return (t / Math.sqrt(R * R - t * t)) * along
  }

  /** The solid the board would be riding at a point, or null on the floor. */
  function solidAt(x: number, z: number): Solid | null {
    let h = 0
    let on: Solid | null = null
    for (const s of solids) {
      const v = solidHeight(s, x, z)
      if (v > h) {
        h = v
        on = s
      }
    }
    return on
  }

  const isSoft = (x: number, z: number) => soft.some((r) => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2)

  return { room, start, drops: def.drops ?? [], soft, gaps: def.gaps ?? [], solids, rails, bars, heightAt, over, wall, perch, gradeAt, solidAt, isSoft }
}
