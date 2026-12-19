// The park: a bedroom floor in 2003, in units of 10 cm (the board is one unit long).
// x runs east, z runs south (down the screen), y is up. Everything solid is a
// height field, so the board rides whatever `heightAt` returns; rails and ledge
// edges are line segments it can lock on to from the air. The board is not a
// point, though: the upright faces of the solids are walls to its outline
// (`wall`) and their tops are edges its underside can come down on (`perch`).
// A rail is in the way as well: `bars` gives each one a body, which the board
// cannot roll through or land on, only grind. Pure data and maths: the scene
// builds its meshes from the same lists (`look` says which model).

export const ROOM = { x: 18, z: 13 }
export const WALL_H = 6
export const RUG = { x: 0, z: 1, w: 8.6, d: 14.4 }
export const START = { x: 2.9, z: 9.6, heading: 0 }
/** Where the board sits on show behind the title and in the shop. */
export const SHOW = { x: 5.4, z: 5.6 }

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
  look: 'ruler' | 'yardstick' | 'pencil' | 'toy' | 'edge'
}

/** How wide each kind of rail is, and how far it runs on past each end of the line that is ground. */
export const RAIL_BODY: Record<Exclude<Rail['look'], 'edge'>, { wide: number; over: number }> = {
  ruler: { wide: 0.3, over: 0.15 },
  yardstick: { wide: 0.34, over: 0.15 },
  toy: { wide: 0.1, over: 0.1 },
  pencil: { wide: 0.074, over: 0 },
}

type SolidIn = Omit<Solid, 'cos' | 'sin' | 'rad'>

const solid = (s: SolidIn): Solid => ({
  ...s,
  cos: Math.cos(s.r),
  sin: Math.sin(s.r),
  rad: Math.hypot(s.w, s.d) / 2 + 0.01,
})

const N = Math.PI / 2 // local +x points north (up the screen)
const S = -Math.PI / 2
const E = 0
const W = Math.PI

const placed: Solid[] = [
  // The toy ramp set on the play rug: quarter, kicker, box, kicker, quarter, in a line down the screen.
  { id: 'funbox', shape: 'box', x: 0, z: 1, r: N, w: 2.6, d: 1.8, h: 0.45, look: 'toybox', edges: 'long', gap: { name: 'Funbox Clear', pts: 250 } },
  { id: 'funbox-s', shape: 'wedge', x: 0, z: 3.2, r: N, w: 1.8, d: 1.8, h: 0.45, look: 'toywedge' },
  { id: 'funbox-n', shape: 'wedge', x: 0, z: -1.2, r: S, w: 1.8, d: 1.8, h: 0.45, look: 'toywedge' },
  { id: 'quarter-s', shape: 'quarter', x: 0, z: 6.6, r: S, w: 2.2, d: 3.2, h: 1.0, deck: 0.6, look: 'toyquarter', edges: 'lip' },
  { id: 'quarter-n', shape: 'quarter', x: 0, z: -4.4, r: N, w: 2.2, d: 3.2, h: 1.0, deck: 0.6, look: 'toyquarter', edges: 'lip' },

  // Your real skateboard, lying in the corner: a long high ledge with a kicker at each end, and a binder to get up.
  { id: 'deck', shape: 'box', x: -9.5, z: -8.5, r: E, w: 5.6, d: 2.0, h: 1.05, look: 'realdeck', edges: 'long' },
  { id: 'deck-e', shape: 'wedge', x: -5.95, z: -8.5, r: E, w: 1.5, d: 2.0, h: 1.4, h0: 1.05, look: 'none' },
  { id: 'deck-w', shape: 'wedge', x: -13.05, z: -8.5, r: W, w: 1.5, d: 2.0, h: 1.4, h0: 1.05, look: 'none' },
  { id: 'binder', shape: 'wedge', x: -9.5, z: -6.1, r: N, w: 2.8, d: 2.6, h: 1.05, look: 'binder' },

  // Book stairs: a notebook ramp up, a stack to roll across, three steps down, with a ruler for a handrail.
  { id: 'stairs-ramp', shape: 'wedge', x: 2.2, z: -9.5, r: E, w: 2.4, d: 2.4, h: 0.9, look: 'notebook' },
  { id: 'stairs-top', shape: 'box', x: 4.6, z: -9.5, r: E, w: 2.4, d: 2.4, h: 0.9, look: 'books3' },
  { id: 'stairs-2', shape: 'box', x: 6.25, z: -9.5, r: E, w: 0.9, d: 2.4, h: 0.6, look: 'books2' },
  { id: 'stairs-1', shape: 'box', x: 7.15, z: -9.5, r: E, w: 0.9, d: 2.4, h: 0.3, look: 'books1', gap: { name: 'Book Stairs', pts: 200 } },

  { id: 'textbook', shape: 'box', x: -2.6, z: -10.4, r: 0.2, w: 3.0, d: 2.2, h: 0.3, look: 'textbook', edges: 'long', gap: { name: 'Homework Hop', pts: 150 } },

  // East: the pizza box, and a cardboard kicker aimed over it.
  { id: 'pizza', shape: 'box', x: 12.5, z: 2.5, r: 0.12, w: 4, d: 4, h: 0.42, look: 'pizza', edges: 'all', gap: { name: 'Pizza Party', pts: 600 } },
  { id: 'pizza-kicker', shape: 'wedge', x: 12.3, z: 6.5, r: N, w: 1.8, d: 1.6, h: 0.55, look: 'cardboard' },

  // South-east: two kickers with a pile of magazines between them.
  { id: 'gap-a', shape: 'wedge', x: 5.5, z: 9.6, r: E, w: 1.8, d: 1.6, h: 0.55, look: 'cardboard' },
  { id: 'gap-mags', shape: 'box', x: 7.8, z: 9.6, r: 0.06, w: 2.0, d: 2.7, h: 0.22, look: 'mags', gap: { name: 'Mag Gap', pts: 300 } },
  { id: 'gap-b', shape: 'wedge', x: 10.1, z: 9.6, r: W, w: 1.8, d: 1.6, h: 0.55, look: 'cardboard' },
  { id: 'shoebox', shape: 'box', x: 16.4, z: 8.5, r: 0.05, w: 2.0, d: 3.4, h: 1.15, look: 'shoebox' },
  { id: 'shoelid', shape: 'box', x: 13.3, z: 10.9, r: -0.1, w: 3.4, d: 2.1, h: 0.16, look: 'shoelid', edges: 'long' },

  // South-west: skate tapes in a row, and the big cardboard ramp against the wall.
  { id: 'vhs-1', shape: 'box', x: -12.2, z: 7.3, r: 0.1, w: 1.9, d: 1.05, h: 0.25, look: 'vhs', edges: 'long', gap: { name: 'Be Kind, Rewind', pts: 100 } },
  { id: 'vhs-2', shape: 'box', x: -9.3, z: 7.7, r: -0.06, w: 1.9, d: 1.05, h: 0.25, look: 'vhs', edges: 'long' },
  { id: 'vhs-3', shape: 'box', x: -6.5, z: 7.5, r: 0.04, w: 1.9, d: 1.05, h: 0.5, look: 'vhs2', edges: 'long' },
  { id: 'mega', shape: 'wedge', x: -15.3, z: 4.6, r: E, w: 2.6, d: 2.6, h: 0.9, look: 'cardboard' },

  // North-east corner.
  { id: 'mags', shape: 'box', x: 13.4, z: -5.6, r: 0.25, w: 2.1, d: 2.8, h: 0.3, look: 'mags', edges: 'long' },
  { id: 'discman', shape: 'cyl', x: 15, z: -10.2, r: 0.5, w: 1.5, d: 1.5, h: 0.28, look: 'discman' },

  // Cans to carve around (or, one day, to clear).
  { id: 'can-1', shape: 'cyl', x: 16.4, z: -1.8, r: 0.4, w: 0.66, d: 0.66, h: 1.22, look: 'can', gap: { name: 'Can Opener', pts: 500 } },
  { id: 'can-2', shape: 'cyl', x: -16.6, z: -11.6, r: 2.1, w: 0.66, d: 0.66, h: 1.22, look: 'can' },
  { id: 'can-3', shape: 'cyl', x: 9.6, z: -3.4, r: 1.2, w: 0.66, d: 0.66, h: 1.22, look: 'can', gap: { name: 'Can Opener', pts: 500 } },
  { id: 'can-4', shape: 'cyl', x: -4.4, z: 11.5, r: 4, w: 0.66, d: 0.66, h: 1.22, look: 'can', gap: { name: 'Can Opener', pts: 500 } },

  // CD cases: low enough to roll up.
  { id: 'jewel-1', shape: 'box', x: -6.3, z: 4.2, r: 0.5, w: 1.42, d: 1.25, h: 0.1, look: 'jewel' },
  { id: 'jewel-2', shape: 'box', x: 8.2, z: -5.6, r: -0.3, w: 1.42, d: 1.25, h: 0.1, look: 'jewel' },
  { id: 'jewel-3', shape: 'box', x: -15.6, z: -4.6, r: 1.2, w: 1.42, d: 1.25, h: 0.1, look: 'jewel' },
].map((s) => solid(s as SolidIn))

const rail = (id: string, look: Rail['look'], ax: number, az: number, ay: number, bx: number, bz: number, by: number): Rail => ({
  id,
  look,
  ax,
  az,
  ay,
  bx,
  bz,
  by,
  len: Math.hypot(bx - ax, bz - az),
})

const toWorld = (s: Solid, lx: number, lz: number): [number, number] => [s.x + lx * s.cos + lz * s.sin, s.z - lx * s.sin + lz * s.cos]

function edgeRails(): Rail[] {
  const out: Rail[] = []
  for (const s of placed) {
    if (!s.edges) continue
    const hw = s.w / 2
    const hd = s.d / 2
    const seg = (n: string, x0: number, z0: number, x1: number, z1: number) => {
      const [ax, az] = toWorld(s, x0, z0)
      const [bx, bz] = toWorld(s, x1, z1)
      out.push(rail(`${s.id}:${n}`, 'edge', ax, az, s.h, bx, bz, s.h))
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

export const rails: Rail[] = [
  rail('handrail', 'ruler', 5.7, -8.62, 1.22, 8.3, -8.62, 0.3),
  rail('ruler-e', 'ruler', 9.0, 0.6, 0.3, 9.0, 3.6, 0.3),
  rail('ruler-w', 'ruler', -8.6, 0.2, 0.3, -6.4, 2.3, 0.3),
  rail('yardstick', 'yardstick', -15.6, 10.9, 0.36, -6.5, 10.9, 0.36),
  rail('toyrail', 'toy', -13, -4.2, 0.34, -13, -0.6, 0.34),
  rail('pencil-1', 'pencil', -3.4, 9.3, 0.075, -1.6, 10.0, 0.075),
  rail('pencil-2', 'pencil', 9.4, -11.6, 0.075, 11.2, -11.3, 0.075),
  rail('pencil-3', 'pencil', -16.2, 0.6, 0.075, -15.4, 2.3, 0.075),
  ...edgeRails(),
]

/** A rail as a solid: a strip under the line that is ground, sloped if the rail is, running on past both ends as the model does. */
function body(r: Rail): Solid {
  const { wide, over } = RAIL_BODY[r.look as keyof typeof RAIL_BODY]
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

const bodies = rails.filter((r) => r.look !== 'edge').map(body)

/** Too low to be in the way: the board rolls over these (a pencil), so they are ground like any other solid. */
const LOW = 0.1

/** Everything that is ground: the board rides the tallest of these under it. */
export const solids: Solid[] = [...placed, ...bodies.filter((s) => s.h <= LOW).map((s) => ({ ...s, bar: undefined }))]
/** The rails that stand off the floor. Not ground: the board runs into them, clips them from above, or grinds them. */
export const bars: Solid[] = bodies.filter((s) => s.h > LOW)
const all: Solid[] = [...solids, ...bars]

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

/** The surface the board rides: the floor, the tallest solid over a point, or the wall past the room's edge. */
export function heightAt(x: number, z: number): number {
  if (x < -ROOM.x || x > ROOM.x || z < -ROOM.z || z > ROOM.z) return WALL_H
  let h = 0
  for (let i = 0; i < solids.length; i++) {
    const v = solidHeight(solids[i], x, z)
    if (v > h) h = v
  }
  return h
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
const before = (n: Near) => heightAt(n.bx + n.nx * 0.03, n.bz + n.nz * 0.03)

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

/**
 * The wall a disc of the board's outline is pressed into deepest, if any. The disc is at (px, pz)
 * with radius r, on a board whose middle is at (cx, cz) with its wheels at height y; `step` is how
 * far up the wheels can climb. On a hit, `out` has the way out of the wall and how far it is.
 */
export function wall(cx: number, cz: number, px: number, pz: number, r: number, y: number, step: number, out: Contact): boolean {
  out.depth = 0
  out.solid = null
  // The room's own walls.
  for (let i = 0; i < 4; i++) {
    const depth = r - (i === 0 ? px + ROOM.x : i === 1 ? ROOM.x - px : i === 2 ? pz + ROOM.z : ROOM.z - pz)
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
export function perch(cx: number, cz: number, px: number, pz: number, y0: number, y1: number, step: number, skip: Rail | null, out: Contact): boolean {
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
export function gradeAt(x: number, z: number, fx: number, fz: number): number {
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

export const onRug = (x: number, z: number) => Math.abs(x - RUG.x) < RUG.w / 2 && Math.abs(z - RUG.z) < RUG.d / 2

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
