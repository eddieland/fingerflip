// What every scene is built from: materials, boxes, ramps and rails made to fit the park's lists, and things lying
// flat on the floor. A scene's own models are made with these too, so a thing drawn for one place can stand in any
// other (`looks` in each scene is keyed by the park's `look`).

import * as THREE from 'three'
import { lit, type Foil } from './light'
import { WALL_H, type Park, type Rail, type Solid } from './park'
import * as T from './textures'

export type Std = THREE.MeshStandardMaterial
export const std = (p: THREE.MeshStandardMaterialParameters) => lit(new THREE.MeshStandardMaterial({ roughness: 0.8, ...p }))

/** A ramp: low at local -x, high at +x. Group 0 is the riding surface, group 1 the rest. */
function wedgeGeometry(w: number, d: number, h0: number, h: number, yaw: number | null = null) {
  const x0 = -w / 2
  const x1 = w / 2
  const z0 = -d / 2
  const z1 = d / 2
  const pos: number[] = []
  const uv: number[] = []
  const quad = (p: number[][], uvs: number[][]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...p[i])
      uv.push(...uvs[i])
    }
  }
  const sq = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]
  // Top, wound to face up. The image's top edge is toward local -z, or, given the
  // ramp's yaw, toward the top of the screen however the ramp is turned.
  const top = [
    [x0, h0, z1],
    [x1, h, z1],
    [x1, h, z0],
    [x0, h0, z0],
  ]
  let topUv = sq
  if (yaw !== null) {
    const k = Math.round(yaw / (Math.PI / 2))
    const c = Math.round(Math.cos((k * Math.PI) / 2))
    const sn = Math.round(Math.sin((k * Math.PI) / 2))
    const odd = Math.abs(sn) === 1
    topUv = top.map(([x, , z]) => [0.5 + (x * c + z * sn) / (odd ? d : w), 0.5 - (-x * sn + z * c) / (odd ? w : d)])
  }
  quad(top, topUv)
  const nTop = pos.length / 3
  quad(
    [
      [x1, 0, z1],
      [x1, 0, z0],
      [x1, h, z0],
      [x1, h, z1],
    ],
    sq,
  )
  if (h0 > 0)
    quad(
      [
        [x0, 0, z0],
        [x0, 0, z1],
        [x0, h0, z1],
        [x0, h0, z0],
      ],
      sq,
    )
  quad(
    [
      [x0, 0, z1],
      [x1, 0, z1],
      [x1, h, z1],
      [x0, h0, z1],
    ],
    sq,
  )
  quad(
    [
      [x1, 0, z0],
      [x0, 0, z0],
      [x0, h0, z0],
      [x1, h, z0],
    ],
    sq,
  )
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.addGroup(0, nTop, 0)
  g.addGroup(nTop, pos.length / 3 - nTop, 1)
  g.computeVertexNormals()
  return g
}

/** A quarter pipe: the arc the height field uses, then its platform. */
function quarterGeometry(s: Solid) {
  const run = s.w - (s.deck ?? 0)
  const R = (s.h * s.h + run * run) / (2 * s.h)
  const prof: [number, number][] = []
  const n = 18
  for (let i = 0; i <= n; i++) {
    const t = (run * i) / n
    prof.push([-s.w / 2 + t, R - Math.sqrt(R * R - t * t)])
  }
  prof.push([s.w / 2, s.h])
  const z0 = -s.d / 2
  const z1 = s.d / 2
  const pos: number[] = []
  const norm: number[] = []
  const uv: number[] = []
  const tri = (a: number[], b: number[], c: number[], na?: number[], nb?: number[], nc?: number[]) => {
    pos.push(...a, ...b, ...c)
    for (const p of [a, b, c]) uv.push(p[0] / s.w + 0.5, 0.5 - p[2] / s.d)
    if (na && nb && nc) norm.push(...na, ...nb, ...nc)
    else {
      const u = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      const v = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])
      const nn = u.cross(v).normalize()
      for (let i = 0; i < 3; i++) norm.push(nn.x, nn.y, nn.z)
    }
  }
  const normalAt = (i: number) => {
    if (i > n) return [0, 1, 0]
    const t = (run * i) / n
    const slope = t / Math.sqrt(R * R - t * t)
    const l = Math.hypot(slope, 1)
    return [-slope / l, 1 / l, 0]
  }
  for (let i = 0; i < prof.length - 1; i++) {
    const [xa, ya] = prof[i]
    const [xb, yb] = prof[i + 1]
    const na = normalAt(i)
    const nb = i + 1 > n ? [0, 1, 0] : normalAt(i + 1)
    const flat = i >= n
    tri([xa, ya, z1], [xb, yb, z1], [xb, yb, z0], flat ? [0, 1, 0] : na, flat ? [0, 1, 0] : nb, flat ? [0, 1, 0] : nb)
    tri([xa, ya, z1], [xb, yb, z0], [xa, ya, z0], flat ? [0, 1, 0] : na, flat ? [0, 1, 0] : nb, flat ? [0, 1, 0] : na)
  }
  const nTop = pos.length / 3
  for (let i = 0; i < prof.length - 1; i++) {
    const [xa, ya] = prof[i]
    const [xb, yb] = prof[i + 1]
    tri([xa, 0, z1], [xb, 0, z1], [xb, yb, z1])
    tri([xa, 0, z1], [xb, yb, z1], [xa, ya, z1])
    tri([xb, 0, z0], [xa, 0, z0], [xa, ya, z0])
    tri([xb, 0, z0], [xa, ya, z0], [xb, yb, z0])
  }
  const xe = s.w / 2
  tri([xe, 0, z1], [xe, 0, z0], [xe, s.h, z0])
  tri([xe, 0, z1], [xe, s.h, z0], [xe, s.h, z1])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.addGroup(0, nTop, 0)
  g.addGroup(nTop, pos.length / 3 - nTop, 1)
  return g
}

export type Kit = ReturnType<typeof makeKit>

/** Draws one solid (or rail) of the park. */
export type Look = (s: Solid, k: Kit) => void
export type RailLook = (r: Rail, g: THREE.Group, full: number, k: Kit) => void

/** The tools, for one place: everything they make goes under `root`. */
export function makeKit(root: THREE.Object3D, park: Park, F: T.Fonts) {
  const { heightAt } = park
  const add = <O extends THREE.Object3D>(m: O, still = true, shadow = true): O => {
    m.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = shadow
        o.receiveShadow = true
      }
      if (still) {
        o.updateMatrix()
        o.matrixAutoUpdate = false
      }
    })
    root.add(m)
    return m
  }

  const made = new Map<string, unknown>()
  /** Make a thing once for the place and share it (a texture, a material, a geometry). Share all you can: each texture is memory on a phone, and each material a draw call that cannot be merged. */
  const once = <V>(key: string, make: () => V): V => {
    if (!made.has(key)) made.set(key, make())
    return made.get(key) as V
  }
  /** 0 the first time it is called with a key, then 1, 2...: for the next of several labels. */
  const next = (key: string) => {
    const n = made.has(`#${key}`) ? (made.get(`#${key}`) as number) + 1 : 0
    made.set(`#${key}`, n)
    return n
  }

  const pages = T.pagesTex()
  const stack = (n: number, w = 1) => {
    const p = pages.clone()
    p.repeat.set(w, n)
    p.needsUpdate = true
    return std({ map: p, roughness: 0.9 })
  }
  const plastic = (color: string, map?: THREE.Texture) => std(map ? { map, roughness: 0.3, envMapIntensity: 1.6 } : { color, roughness: 0.3, envMapIntensity: 1.6 })
  const metal = std({ color: '#d4d9e0', roughness: 0.25, metalness: 1 })

  const box = (s: Solid, top: Std, side: Std | Std[]) => {
    const sides = Array.isArray(side) ? side : [side, side, side, side]
    const m = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), [sides[0], sides[1], top, sides[0], sides[2], sides[3]])
    m.position.set(s.x, s.h / 2, s.z)
    m.rotation.y = s.r
    return add(m)
  }
  const wedge = (s: Solid, top: Std, side: Std, upright = true) => {
    const m = new THREE.Mesh(wedgeGeometry(s.w, s.d, s.h0 ?? 0, s.h, upright ? s.r : null), [top, side])
    m.position.set(s.x, 0, s.z)
    m.rotation.y = s.r
    return add(m)
  }
  const coping = (s: Solid, lx: number, along: 'x' | 'z', len: number, lz = 0) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 10), metal)
    if (along === 'z') c.rotation.x = Math.PI / 2
    else c.rotation.z = Math.PI / 2
    c.position.set(lx, s.h - 0.012, lz)
    const g = new THREE.Group()
    g.position.set(s.x, 0, s.z)
    g.rotation.y = s.r
    g.add(c)
    add(g)
  }
  const quarter = (s: Solid, top: Std, side: Std) => {
    const m = new THREE.Mesh(quarterGeometry(s), [top, side])
    m.position.set(s.x, 0, s.z)
    m.rotation.y = s.r
    return add(m)
  }

  /** The floor itself, one plane. */
  const ground = (mat: Std) => add(new THREE.Mesh(new THREE.PlaneGeometry(park.room.x * 2, park.room.z * 2).rotateX(-Math.PI / 2), mat), true, false)

  /** The walls round the room (none on a side that is a drop), with a strip of trim along the bottom if it has a material. */
  const walls = (wallMat: THREE.Material, trimMat: THREE.Material | null, voidMat: THREE.Material) => {
    const R = park.room
    const t = 9
    for (const [side, x, z, w, d] of [
      ['n', 0, -R.z - t / 2, R.x * 2 + t * 2, t],
      ['s', 0, R.z + t / 2, R.x * 2 + t * 2, t],
      ['w', -R.x - t / 2, 0, t, R.z * 2],
      ['e', R.x + t / 2, 0, t, R.z * 2],
    ] as const) {
      if (park.drops.includes(side)) continue
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H, d), [wallMat, wallMat, voidMat, voidMat, wallMat, wallMat])
      wall.position.set(x, WALL_H / 2, z)
      add(wall, true, false)
      if (!trimMat) continue
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + (d > w ? 0.24 : 0), 0.8, d + (w > d ? 0.24 : 0)), trimMat)
      trim.position.set(x, 0.4, z)
      add(trim, true, false)
    }
  }

  // ---- rails ----
  const eraser = std({ color: '#f08fb0', roughness: 0.85 })
  const wood = std({ color: '#d7a94f', roughness: 0.6 })
  const prop = (x: number, z: number, top: number, yaw: number) => {
    const base = heightAt(x, z)
    const h = top - base
    if (h < 0.03) return
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.24, h, 0.52), eraser)
    m.position.set(x, base + h / 2, z)
    m.rotation.y = yaw
    add(m)
  }
  const along = (r: Rail, f: number): [number, number, number] => [r.ax + (r.bx - r.ax) * f, r.ay + (r.by - r.ay) * f, r.az + (r.bz - r.az) * f]

  /** Draw every rail of the park, by its look: `own` first, then the ones every place shares. A look draws into a group lying along the rail, its top at y = 0 and local x toward the rail's b end; `full` is its length. */
  const rails = (own: Record<string, RailLook> = {}) => {
    for (const r of park.rails) {
      if (r.look === 'edge') continue
      const draw = own[r.look] ?? sharedRails[r.look]
      if (!draw) throw new Error(`sk8: nothing draws a rail that looks like "${r.look}"`)
      const [mx, my, mz] = along(r, 0.5)
      const g = new THREE.Group()
      g.position.set(mx, my, mz)
      g.rotation.order = 'YZX'
      g.rotation.y = Math.atan2(-(r.bz - r.az), r.bx - r.ax)
      g.rotation.z = Math.atan2(r.by - r.ay, r.len)
      draw(r, g, Math.hypot(r.len, r.by - r.ay), kit)
      add(g)
    }
  }

  // ---- lying on the floor ----
  let lift = 0.004
  /** Something flat lying on whatever is under (x, z): paper, a sticker, a disc (`foil`). Anything see-through in its texture is cut out. */
  const flat = (map: THREE.Texture, x: number, z: number, rot: number, w: number, d: number, opts: THREE.MeshStandardMaterialParameters = {}, foil?: 'disc') => {
    const mat = lit(new THREE.MeshStandardMaterial({ map, roughness: 0.8, transparent: true, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...opts }), foil)
    const m = new THREE.Mesh(foil ? new THREE.CircleGeometry(w / 2, 48).rotateX(-Math.PI / 2) : new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat)
    lift += 0.0015
    m.position.set(x, heightAt(x, z) + lift, z)
    m.rotation.y = rot
    return add(m, true, false)
  }

  const kit = { root, park, F, add, once, next, stack, plastic, metal, box, wedge, quarter, coping, ground, walls, prop, along, rails, flat, eraser, wood }
  return kit
}

/** The rails any place can use. */
const sharedRails: Record<string, RailLook> = {
  ruler: (r, g, full, k) => stick(r, g, full, k, 12, [0.06, 0.94]),
  yardstick: (r, g, full, k) => stick(r, g, full, k, 36, [0.03, 0.5, 0.97]),
  toy(r, g, full, k) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, full + 0.2, 12).rotateZ(Math.PI / 2), k.metal)
    bar.position.y = -0.036
    g.add(bar)
    for (const f of [-0.42, 0, 0.42]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, r.ay - 0.06, 0.07), k.plastic('#e8322d'))
      leg.position.set(f * full, -(r.ay - 0.06) / 2 - 0.06, 0)
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.5), k.plastic('#e8322d'))
      foot.position.set(f * full, -r.ay + 0.015, 0)
      g.add(leg, foot)
    }
  },
  /** A pencil, on the floor where it rolled. */
  pencil(_r, g, full, k) {
    const rad = 0.037
    const body = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, full - 0.3, 6).rotateZ(Math.PI / 2), std({ color: '#f2b61a', roughness: 0.4 }))
    body.position.set(-0.03, -rad, 0)
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.02, rad * 1.02, 0.09, 10).rotateZ(Math.PI / 2), k.metal)
    ferrule.position.set(full / 2 - 0.135, -rad, 0)
    const rubber = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.95, rad * 0.95, 0.09, 10).rotateZ(Math.PI / 2), k.eraser)
    rubber.position.set(full / 2 - 0.045, -rad, 0)
    const tip = new THREE.Mesh(new THREE.ConeGeometry(rad, 0.16, 6).rotateZ(Math.PI / 2), std({ color: '#e5c491', roughness: 0.7 }))
    tip.position.set(-full / 2 + 0.2, -rad, 0)
    const lead = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.32, 0.05, 6).rotateZ(Math.PI / 2), std({ color: '#222', roughness: 0.4 }))
    lead.position.set(-full / 2 + 0.143, -rad, 0)
    g.add(body, ferrule, rubber, tip, lead)
  },
}

/** A ruler, held up on erasers at `stops` along it. */
function stick(r: Rail, g: THREE.Group, full: number, k: Kit, inches: number, stops: number[]) {
  const map = k.once(`ruler-${inches}`, () => T.rulerTex(k.F, inches))
  const m = new THREE.Mesh(new THREE.BoxGeometry(full + 0.3, 0.035, r.wide), [k.wood, k.wood, std({ map, roughness: 0.45 }), k.wood, k.wood, k.wood])
  m.position.y = -0.018
  g.add(m)
  for (const f of stops) {
    const [x, y, z] = k.along(r, f)
    k.prop(x, z, y - 0.035, Math.atan2(-(r.bz - r.az), r.bx - r.ax))
  }
}
