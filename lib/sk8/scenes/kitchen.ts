// The kitchen counter, drawn: pale laminate between the tiles and a steel-trimmed front edge, breakfast all over it, and
// a floor a long way down with a cat on it. The sun is just up, coming in low over the tiles from the left through the
// window above them, so everything throws a long shadow at the edge. Most of the small parts are painted by vertex and
// merged (`bake`), so a mug is one draw call and not five.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { std, type Kit, type Look, type RailLook } from '../kit'
import { DROP, WALL_H, type Solid } from '../park'
import * as T from '../textures'
import * as A from './kitchen-art'
import type { Living, SceneDef } from './types'

const PI = Math.PI

type Part = { g: THREE.BufferGeometry; color: string; at?: [number, number, number]; rot?: [number, number, number]; size?: [number, number, number] }

/** Several shapes as one geometry, each its own colour: one draw call, with a material that has `vertexColors`. */
function bake(parts: Part[]): THREE.BufferGeometry {
  const made = parts.map(({ g, color, at = [0, 0, 0], rot = [0, 0, 0], size = [1, 1, 1] }) => {
    const flat = g.index ? g.toNonIndexed() : g.clone()
    flat.clearGroups()
    for (const name of Object.keys(flat.attributes)) if (name !== 'position' && name !== 'normal') flat.deleteAttribute(name)
    flat.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...size)))
    const c = new THREE.Color(color)
    const n = flat.attributes.position.count
    const rgb = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) rgb.set([c.r, c.g, c.b], i * 3)
    flat.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
    return flat
  })
  const all = mergeGeometries(made)
  if (!all) throw new Error('sk8: the parts of a model do not merge')
  return all
}

const matte = (k: Kit) => k.once('matte', () => std({ vertexColors: true, roughness: 0.75 }))
const gloss = (k: Kit) => k.once('gloss', () => std({ vertexColors: true, roughness: 0.22 }))
const steel = (k: Kit) => k.once('steel', () => std({ vertexColors: true, roughness: 0.24, metalness: 0.75 }))

/** Stand a baked model where its solid is. */
const stand = (s: Solid, k: Kit, g: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], y = 0) => {
  const m = new THREE.Mesh(g, mat)
  m.position.set(s.x, y, s.z)
  m.rotation.y = s.r
  return k.add(m)
}

/** A slice of bread, lying flat with its foot toward +z: `w` across, `t` thick, its underside at 0. Group 0 is its faces, group 1 the crust. */
function slice(w: number, t: number) {
  const h = w / 2
  const s = new THREE.Shape()
  s.moveTo(-h * 0.82, -h)
  s.lineTo(h * 0.82, -h)
  s.quadraticCurveTo(h * 0.9, -h, h * 0.9, -h * 0.86)
  s.lineTo(h * 0.86, h * 0.3)
  s.bezierCurveTo(h * 1.16, h * 0.42, h * 1.06, h, h * 0.55, h)
  s.lineTo(-h * 0.55, h)
  s.bezierCurveTo(-h * 1.06, h, -h * 1.16, h * 0.42, -h * 0.86, h * 0.3)
  s.lineTo(-h * 0.9, -h * 0.86)
  s.quadraticCurveTo(-h * 0.9, -h, -h * 0.82, -h)
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 5 }).rotateX(-PI / 2)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / w + 0.5)
  return g
}
const crust = (k: Kit) => k.once('crust', () => std({ color: '#8a4d1a', roughness: 0.95 }))
const toastMats = (k: Kit, buttered: boolean) => [k.once(`toast-${buttered}`, () => std({ map: A.toastTex(buttered), roughness: 0.85 })), crust(k)]

const ring = (r: number, tube: number, seg = 20) => new THREE.TorusGeometry(r, tube, 3, seg).rotateX(PI / 2)
const can = (r: number, h: number, seg = 26, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg)

/** A box laid along the counter so that its long edges can be ground, as it is drawn: square to the screen. */
const square = (s: Solid): Solid => ({ ...s, r: 0, w: s.d, d: s.w })

export const looks: Record<string, Look> = {
  /** A board propped up on a cookbook. */
  chop(s, k) {
    const thick = 0.17
    const slope = Math.atan2(s.h, s.w)
    const side = std({ color: '#a9682c', roughness: 0.7 })
    const plank = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(s.w, s.h), thick, s.d), [std({ color: '#3d1f0a', roughness: 0.8 }), side, std({ map: A.chopTex(k.F), roughness: 0.6 }), side, side, side])
    plank.rotation.z = slope
    plank.position.set((Math.sin(slope) * thick) / 2, s.h / 2 - (Math.cos(slope) * thick) / 2, 0)
    const book = new THREE.Mesh(
      bake([
        { g: new THREE.BoxGeometry(0.9, 0.44, s.d - 0.5), color: '#1f5f8a', at: [s.w / 2 - 0.62, 0.22, 0] },
        { g: new THREE.BoxGeometry(0.86, 0.34, s.d - 0.46), color: '#f1ead8', at: [s.w / 2 - 0.62, 0.22, 0] },
      ]),
      matte(k),
    )
    const g = new THREE.Group()
    g.add(plank, book)
    g.position.set(s.x, 0, s.z)
    g.rotation.y = s.r
    k.add(g)
  },

  /** It lies with its head up the screen (local +x), printed to be read that way. */
  cereal(s, k) {
    const front = A.cerealTex(k.F)
    front.center.set(0.5, 0.5)
    front.rotation = -PI / 2
    const side = std({ color: '#5b1390', roughness: 0.6 })
    k.box(s, std({ map: front, roughness: 0.42 }), [std({ color: '#b98d5a', roughness: 0.9 }), std({ color: '#ff5a1f', roughness: 0.6 }), side, side])
    // The flaps it was torn open by.
    const end = s.w / 2
    // Folded down flat, so that nothing is drawn where the board goes by.
    const flap = { g: new THREE.BoxGeometry(0.4, 0.38, 0.02), color: '#b98d5a' }
    stand(
      s,
      k,
      bake([
        { g: new THREE.BoxGeometry(0.02, 0.44, s.d - 0.06), color: '#c79c66', at: [end + 0.02, 0.25, 0], rot: [0, 0, -0.04] },
        { ...flap, at: [end - 0.21, 0.25, s.d / 2 + 0.02] },
        { ...flap, at: [end - 0.21, 0.25, -s.d / 2 - 0.02] },
      ]),
      matte(k),
    )
  },

  /** One rolled end of the baking tray. The sheet between them is the scene's. */
  tray(s, k) {
    k.quarter(
      s,
      k.once('tray', () => std({ map: k.once('curve', () => A.trayTex(true)), roughness: 0.4, metalness: 0.15 })),
      k.once('tray-side', () => std({ color: '#6c7278', roughness: 0.4, metalness: 0.6 })),
    )
    k.coping(s, s.w / 2 - (s.deck ?? 0), 'z', s.d)
  },

  /** A roasting tin, on its side against the tiles: blue enamel, the same roll as the tray's. */
  tin(s, k) {
    k.quarter(s, std({ map: k.once('curve', () => A.trayTex(true)), color: '#6f9be0', roughness: 0.25 }), std({ color: '#1f3a6b', roughness: 0.3 }))
    k.coping(s, s.w / 2 - (s.deck ?? 0), 'z', s.d)
  },

  homework(s, k) {
    k.wedge(s, std({ map: A.homeworkTex(k.F), roughness: 0.6 }), std({ color: '#efe6cf', roughness: 0.9 }), false)
  },

  toaster(s, k) {
    const red = std({ color: '#d3202c', roughness: 0.18 })
    const m = new THREE.Mesh(new RoundedBoxGeometry(s.w, s.h, s.d, 2, 0.16), [red, red, std({ map: A.toasterTex(k.F), roughness: 0.2, metalness: 0.45 }), red, red, red])
    m.position.set(s.x, s.h / 2, s.z)
    k.add(m)
    stand(
      s,
      k,
      bake([
        { g: new THREE.BoxGeometry(0.5, 0.16, 0.2), color: '#15161a', at: [0, 1.02, s.d / 2 + 0.08] },
        { g: new THREE.BoxGeometry(0.07, 0.8, 0.02), color: '#15161a', at: [0, 0.75, s.d / 2 + 0.005] },
        { g: new THREE.CylinderGeometry(0.15, 0.15, 0.1, 16).rotateX(PI / 2), color: '#e9edf0', at: [0.55, 0.4, s.d / 2 + 0.04] },
        { g: new THREE.BoxGeometry(s.w + 0.04, 0.08, s.d + 0.04), color: '#15161a', at: [0, 0.05, 0] },
      ]),
      gloss(k),
    )
  },

  /** A dozen, shut: the humps are the lid's. */
  eggs(s, k) {
    const pulp = '#a9b0a6'
    const hump = new THREE.SphereGeometry(1, 10, 3, 0, PI * 2, 0, PI / 2)
    const parts: Part[] = [
      { g: new THREE.BoxGeometry(s.w, 0.34, s.d), color: '#8d958c', at: [0, 0.17, 0] },
      { g: new THREE.BoxGeometry(s.w - 0.04, 0.36, s.d - 0.04), color: pulp, at: [0, 0.51, 0] },
    ]
    for (let i = 0; i < 6; i++) for (const x of [-0.26, 0.26]) if (i < 2 || i > 3) parts.push({ g: hump, color: '#b7beb3', at: [x, 0.68, (i - 2.5) * 0.48], size: [0.24, 0.07, 0.23] })
    stand(s, k, bake(parts), matte(k))
    const label = new THREE.Mesh(new THREE.BoxGeometry(s.w - 0.08, 0.13, 0.9), k.once('eggs', () => std({ map: A.eggLabelTex(k.F), roughness: 0.6 })))
    label.position.set(s.x, 0.645, s.z)
    k.add(label)
  },

  toast(s, k) {
    stand(s, k, k.once('slice', () => slice(1.12, 0.15)), toastMats(k, true))
  },

  grater(s, k) {
    k.wedge(s, std({ map: A.graterTex(), roughness: 0.28, metalness: 0.5 }), std({ color: '#8e959c', roughness: 0.3, metalness: 0.6 }), false)
    k.coping(s, s.w / 2 - 0.02, 'z', s.d)
  },

  butter(lain, k) {
    const s = square(lain)
    k.box(s, std({ map: A.butterTex(k.F), roughness: 0.3 }), [std({ color: '#d98f12', roughness: 0.4 }), std({ color: '#ffd23e', roughness: 0.35 }), std({ color: '#e09a16', roughness: 0.4 }), std({ color: '#ffd23e', roughness: 0.35 })])
    // Its dish, low enough to roll over.
    stand(s, k, new RoundedBoxGeometry(s.w + 0.4, 0.07, s.d + 0.4, 1, 0.03), std({ color: '#cfe4ea', roughness: 0.08 }), 0.035)
  },

  plate(s, k) {
    const rim = std({ color: '#f7f5ee', roughness: 0.12 })
    const m = new THREE.Mesh(new THREE.CylinderGeometry(s.w / 2, s.w / 2 - 0.35, s.h, 30), [rim, std({ map: A.plateTex(), roughness: 0.12 }), rim])
    m.position.set(s.x, s.h / 2, s.z)
    m.rotation.y = 0.35
    k.add(m)
    const edge = new THREE.Mesh(ring(s.w / 2 - 0.02, 0.025, 30), rim)
    edge.position.set(s.x, s.h, s.z)
    k.add(edge, true, false)
  },

  lunchbox(s, k) {
    const tin = std({ color: '#c9ced4', roughness: 0.3, metalness: 0.6 })
    const m = new THREE.Mesh(new RoundedBoxGeometry(s.w, s.h, s.d, 1, 0.08), [tin, tin, std({ map: A.lunchboxTex(k.F), roughness: 0.3 }), tin, tin, tin])
    m.position.set(s.x, s.h / 2, s.z)
    k.add(m)
    stand(
      s,
      k,
      bake([
        { g: new THREE.TorusGeometry(0.34, 0.05, 5, 12, PI).rotateX(PI), color: '#d8203c', at: [0, 0.5, s.d / 2 + 0.03] },
        { g: new THREE.BoxGeometry(0.22, 0.3, 0.06), color: '#e9edf0', at: [-0.62, 0.42, s.d / 2 + 0.02] },
        { g: new THREE.BoxGeometry(0.22, 0.3, 0.06), color: '#e9edf0', at: [0.62, 0.42, s.d / 2 + 0.02] },
      ]),
      gloss(k),
    )
  },

  sponge(s, k) {
    const foam = std({ color: '#ffd23e', roughness: 1 })
    k.box(s, std({ map: A.spongeTex(), roughness: 1 }), foam)
  },

  cheese(s, k) {
    const face = k.once('cheese', () => std({ map: A.cheeseTex(), roughness: 0.5 }))
    k.wedge(s, face, face, false)
  },

  mug(s, k) {
    const r = s.w / 2
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r - 0.03, s.h, 26, 1, true), std({ map: A.mugTex(k.F), roughness: 0.2, side: THREE.DoubleSide }))
    wall.position.set(s.x, s.h / 2, s.z)
    wall.rotation.y = s.r
    k.add(wall)
    stand(
      s,
      k,
      bake([
        { g: ring(r - 0.012, 0.03), color: '#ff6a5e', at: [0, s.h, 0] },
        { g: new THREE.TorusGeometry(0.24, 0.055, 5, 11, PI), color: '#e8322d', at: [r - 0.02, s.h * 0.52, 0], rot: [0, 0, -PI / 2] },
        { g: new THREE.CircleGeometry(r - 0.02, 26).rotateX(-PI / 2), color: '#b5713a', at: [0, s.h * 0.84, 0] },
        { g: ring(r * 0.55, 0.012, 20), color: '#e0b080', at: [0.03, s.h * 0.84, 0.02] },
      ]),
      gloss(k),
    )
  },

  pan(s, k) {
    const iron = std({ color: '#1b1c20', roughness: 0.4, metalness: 0.3 })
    const m = new THREE.Mesh(can(s.w / 2 - 0.12, s.h, 26, s.w / 2), [iron, std({ map: A.panTex(), roughness: 0.35 }), iron])
    m.position.set(s.x, s.h / 2, s.z)
    k.add(m)
    const lip = new THREE.Mesh(ring(s.w / 2, 0.035, 26), iron)
    lip.position.set(s.x, s.h, s.z)
    k.add(lip, true, false)
  },

  kettle(s, k) {
    const r = s.w / 2
    const profile = [
      [0.02, 0],
      [r, 0.02],
      [r, 0.25],
      [r * 0.94, 0.75],
      [r * 0.72, 1.2],
      [r * 0.5, 1.36],
      [0.02, 1.42],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    stand(
      s,
      k,
      bake([
        { g: new THREE.LatheGeometry(profile, 22), color: '#d6dce2' },
        { g: ring(r * 0.5, 0.03), color: '#8d949c', at: [0, 1.36, 0] },
        { g: can(0.13, 0.75, 12, 0.1), color: '#d6dce2', at: [0.98, 1.0, 0], rot: [0, 0, -0.9] },
      ]),
      steel(k),
    )
    stand(
      s,
      k,
      bake([
        { g: new THREE.SphereGeometry(0.13, 12, 8), color: '#d8203c', at: [0, 1.52, 0] },
        { g: new THREE.TorusGeometry(0.62, 0.075, 5, 12, PI), color: '#d8203c', at: [0, 1.12, 0], rot: [0, 0.35, 0] },
        { g: can(0.12, 0.12, 10), color: '#d8203c', at: [1.28, 1.24, 0], rot: [0, 0, -0.9] },
      ]),
      gloss(k),
    )
  },

  /** On its side, cap toward the south, where it leaked. */
  milk(lain, k) {
    const s = square(lain)
    const card = std({ color: '#eef4fb', roughness: 0.4 })
    const m = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), [card, card, std({ map: A.milkTex(k.F), roughness: 0.4 }), card, card, card])
    m.position.set(s.x, s.h / 2, s.z)
    k.add(m)
  },

  /** The top of it, where the carton folds in to a seam: apart, because its edges are not ones to grind. */
  gable(lain, k) {
    const s = square(lain)
    const end = new THREE.Shape()
    end.moveTo(-0.36, 0)
    end.lineTo(0.36, 0)
    end.lineTo(0.05, -0.34)
    end.lineTo(0.05, -0.42)
    end.lineTo(-0.05, -0.42)
    end.lineTo(-0.05, -0.34)
    const z = -s.d / 2
    stand(
      s,
      k,
      bake([
        { g: new THREE.ExtrudeGeometry(end, { depth: s.h, bevelEnabled: false }).rotateX(-PI / 2), color: '#2f7fe8', at: [0, 0, z] },
        { g: can(0.13, 0.12, 14), color: '#e8322d', at: [0.24, 0.32, z + 0.2], rot: [0, 0.75, PI / 2] },
      ]),
      gloss(k),
    )
  },

  juice(s, k) {
    const r = s.w / 2
    stand(
      s,
      k,
      bake([
        { g: can(r - 0.07, s.h - 0.22, 24, r - 0.035), color: '#ff9a1a', at: [0, (s.h - 0.22) / 2 + 0.04, 0] },
        { g: new THREE.CircleGeometry(r - 0.035, 24).rotateX(-PI / 2), color: '#ffc04a', at: [0, s.h - 0.17, 0] },
        { g: can(0.035, 1.7, 8), color: '#ff4f8b', at: [0.1, 0.95, -0.12], rot: [-0.24, 0, -0.2] },
      ]),
      gloss(k),
    )
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(r, r - 0.04, s.h, 26, 1, true), std({ color: '#dff3ff', roughness: 0.04, transparent: true, opacity: 0.32, side: THREE.DoubleSide }))
    glass.position.set(s.x, s.h / 2, s.z)
    k.add(glass, true, false)
    const lip = new THREE.Mesh(ring(r, 0.018), k.once('glass-lip', () => std({ color: '#ffffff', roughness: 0.05 })))
    lip.position.set(s.x, s.h, s.z)
    k.add(lip, true, false)
  },

  jam(s, k) {
    const r = s.w / 2
    stand(
      s,
      k,
      bake([
        { g: can(r - 0.04, s.h - 0.22, 26), color: '#a30f2b', at: [0, (s.h - 0.22) / 2, 0] },
        { g: can(r, 0.2, 26), color: '#e9edf0', at: [0, s.h - 0.11, 0] },
      ]),
      gloss(k),
    )
    const lid = new THREE.Mesh(new THREE.CircleGeometry(r, 26).rotateX(-PI / 2), k.once('jam', () => std({ map: A.jamTex(k.F), roughness: 0.5 })))
    lid.position.set(s.x, s.h - 0.005, s.z)
    lid.rotation.y = 0.3
    k.add(lid, true, false)
  },
}

/** What holds a rail up here: sugar cubes. */
const sugar = (k: Kit, x: number, z: number, top: number, yaw: number) => {
  const h = Math.max(0.1, top)
  const c = new THREE.BoxGeometry(0.24, h, 0.24)
  const m = new THREE.Mesh(
    bake([
      { g: c, color: '#ffffff', at: [0, h / 2, -0.14], rot: [0, 0.12, 0] },
      { g: c, color: '#f1ece4', at: [0, h / 2, 0.14], rot: [0, -0.2, 0] },
    ]),
    matte(k),
  )
  m.position.set(x, 0, z)
  m.rotation.y = yaw
  k.add(m)
}

const railLooks: Record<string, RailLook> = {
  /** A rolling pin, the plain sort: one long taper of wood. */
  pin(r, g, full, k) {
    const R = r.ay / 2
    const wood = std({ map: A.pinTex(), roughness: 0.55 })
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, full - 0.1, 20).rotateZ(PI / 2), wood)
    // Its grain runs along it.
    const uv = body.geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i))
    body.position.y = -R
    const ends = new THREE.Mesh(
      bake([
        { g: new THREE.SphereGeometry(R, 12, 6), color: '#c98f4a', at: [full / 2 - 0.05, -R, 0], size: [1.05, 1, 1] },
        { g: new THREE.SphereGeometry(R, 12, 6), color: '#c98f4a', at: [-full / 2 + 0.05, -R, 0], size: [1.05, 1, 1] },
      ]),
      matte(k),
    )
    g.add(body, ends)
  },
  knife(_r, g, full, k) {
    const blade = new THREE.Shape()
    blade.moveTo(-full / 2 - 0.08, -0.02)
    blade.quadraticCurveTo(-full / 2 - 0.06, 0.13, -full / 2 + 0.3, 0.13)
    blade.lineTo(0.35, 0.1)
    blade.lineTo(0.42, 0.05)
    blade.lineTo(0.42, -0.05)
    blade.lineTo(0.35, -0.1)
    blade.lineTo(-full / 2 + 0.15, -0.1)
    g.add(
      new THREE.Mesh(
        bake([
          // Not the shared steel, which mirrors a warm room: cold, with a dark spine and one bright line down the edge.
          { g: new THREE.ExtrudeGeometry(blade, { depth: 0.035, bevelEnabled: false, curveSegments: 4 }).rotateX(-PI / 2), color: '#93a5b8', at: [0, -0.035, 0] },
          { g: new THREE.PlaneGeometry(full / 2 + 0.1, 0.05).rotateX(-PI / 2), color: '#33414f', at: [-full / 4 + 0.22, 0.004, 0.077] },
          { g: new THREE.PlaneGeometry(full / 2 - 0.1, 0.022).rotateX(-PI / 2), color: '#ffffff', at: [-full / 4 + 0.22, 0.004, -0.098] },
          { g: new THREE.CapsuleGeometry(0.085, full / 2 - 0.5, 3, 8).rotateZ(PI / 2), color: '#23304f', at: [full / 4 + 0.2, -0.07, 0], size: [1, 0.8, 1.1] },
          { g: new THREE.BoxGeometry(0.06, 0.12, 0.19), color: '#b9c0c7', at: [0.44, -0.06, 0] },
          { g: can(0.028, 0.02, 6), color: '#ffe9a8', at: [0.75, 0.002, 0] },
          { g: can(0.028, 0.02, 6), color: '#ffe9a8', at: [1.15, 0.002, 0] },
          { g: new THREE.BoxGeometry(0.5, 0.05, 0.17), color: '#ffcf3a', at: [-full / 2 + 0.42, -0.03, 0.02] },
        ]),
        gloss(k),
      ),
    )
  },
  spoon(r, g, full, k) {
    g.add(
      new THREE.Mesh(
        bake([
          { g: new THREE.CylinderGeometry(0.05, 0.065, full - 0.5, 10).rotateZ(PI / 2), color: '#d39a52', at: [-0.3, -0.055, 0] },
          { g: new THREE.SphereGeometry(1, 12, 5), color: '#dba55f', at: [full / 2 - 0.3, -0.075, 0], size: [0.42, 0.075, 0.26] },
          { g: new THREE.CircleGeometry(1, 14).rotateX(-PI / 2), color: '#6a2f10', at: [full / 2 - 0.28, 0.004, 0], size: [0.27, 1, 0.16] },
        ]),
        matte(k),
      ),
    )
    const yaw = Math.atan2(-(r.bz - r.az), r.bx - r.ax)
    for (const f of [0.05, 0.8]) {
      const [x, y, z] = k.along(r, f)
      sugar(k, x, z, y - 0.11, yaw)
    }
  },
  /** The pan's. */
  handle(_r, g, full, k) {
    g.add(
      new THREE.Mesh(
        bake([
          { g: new THREE.BoxGeometry(full - 0.3, 0.1, 0.22), color: '#17181b', at: [0.15, -0.05, 0] },
          { g: new THREE.BoxGeometry(0.5, 0.05, 0.12), color: '#a8b0b8', at: [-full / 2 + 0.2, -0.05, 0] },
          { g: ring(0.055, 0.014, 12), color: '#c9ced4', at: [full / 2 - 0.12, 0.002, 0] },
        ]),
        gloss(k),
      ),
    )
  },
}

/** The hob set into the counter, and its rings, in the world. */
const HOB = { x: -4.6, z: -15.7, w: 5.2, d: 6.2 }

export const kitchen: SceneDef = {
  light: {
    id: 'kitchen',
    sun: new THREE.Vector3(-0.74, 0.56, -0.36).normalize(),
    color: '#ffce84',
    power: 5,
    sky: '#66a2ff',
    ground: '#44607c',
    fill: 0.45,
    env: 0.2,
    back: '#0b0c10',
    // The window over the tiles: wide panes with thin bars, a wall between one window and the next, and steam drifting
    // through all of it. `v` is how far a point is from the tiles, `u` where its ray went in along them, `h` how high.
    cookie: `  float v = f.x + 8.0;
  float u = f.y - v * (L.z / L.x);
  float h = v * (L.y / -L.x);
  float soft = 0.03 + v * 0.013;
  float cu = abs(mod(u + 1.0, 11.0) - 5.5);
  float win = 1.0 - smoothstep(4.3 - soft, 4.3 + soft, cu);
  float bu = abs(mod(cu, 2.9) - 1.45);
  float bh = abs(mod(h + 0.4, 3.1) - 1.55);
  float bars = smoothstep(0.1, 0.1 + soft, bu) * smoothstep(0.1, 0.1 + soft, bh);
  float sill = smoothstep(0.3, 0.5 + soft, h);
  float n = sin(f.x * 0.75 - t * 0.38 + sin(f.y * 0.55 + t * 0.21) * 1.7) * sin(f.y * 0.62 + t * 0.27 + sin(f.x * 0.5 - t * 0.13) * 1.4);
  return mix(0.3, 1.0, win * mix(0.4, 1.0, bars)) * mix(0.5, 1.0, sill) * mix(0.84, 1.0, smoothstep(-0.6, 0.15, n));`,
    dust: { color: '#fff0cf', amount: 0.8 },
  },
  sound: {
    // Laminate over chipboard: harder and higher than floorboards.
    roll: { floor: { vol: 0.27, from: 760, to: 2900 }, soft: { vol: 0.09, from: 240, to: 260 } },
    // D, A, Bm, G, and in a hurry: the bus is at 7:52.
    song: {
      bpm: 194,
      roots: [38, 45, 47, 43],
      lead: [
        [74, 0, 78, 81, 0, 78, 74, 0],
        [76, 0, 73, 76, 0, 81, 0, 79],
        [78, 0, 74, 78, 0, 83, 81, 78],
        [79, 78, 74, 71, 0, 74, 76, 0],
      ],
    },
    // The fridge's hum, a kettle always about to boil, and a tap.
    air(ctx, out, noise) {
      const level = (v: number, to: AudioNode = out) => {
        const g = ctx.createGain()
        g.gain.value = v
        g.connect(to)
        return g
      }
      const nodes: (OscillatorNode | AudioBufferSourceNode)[] = []
      const osc = (f: number, to: AudioNode | AudioParam) => {
        const o = ctx.createOscillator()
        o.frequency.value = f
        o.connect(to as AudioNode)
        nodes.push(o)
      }
      const loop = (buffer: AudioBuffer, to: AudioNode) => {
        const s = ctx.createBufferSource()
        s.buffer = buffer
        s.loop = true
        s.connect(to)
        nodes.push(s)
      }
      const hum = level(0.022)
      osc(100, hum)
      osc(200.6, level(0.4, hum))
      // The kettle swells and thinks better of it, every forty seconds or so.
      const boil = level(0.014)
      const hiss = ctx.createBiquadFilter()
      hiss.type = 'bandpass'
      hiss.frequency.value = 1500
      hiss.Q.value = 1.4
      hiss.connect(boil)
      loop(noise, hiss)
      osc(0.024, level(0.012, boil.gain as unknown as AudioNode))
      osc(0.024, level(700, hiss.frequency as unknown as AudioNode))
      // Two drips in five seconds, into a full bowl.
      const len = Math.round(ctx.sampleRate * 5.3)
      const drips = ctx.createBuffer(1, len, ctx.sampleRate)
      const d = drips.getChannelData(0)
      for (const [at, f] of [
        [0.4, 1150],
        [2.9, 1380],
      ]) {
        const from = Math.round(at * ctx.sampleRate)
        for (let i = 0; i < ctx.sampleRate * 0.12; i++) {
          const t = i / ctx.sampleRate
          d[from + i] = Math.sin(2 * PI * (f * t + 2600 * t * t)) * Math.exp(-t * 38) * Math.min(1, t * 900)
        }
      }
      const tap = level(0.05)
      loop(drips, tap)
      for (const n of nodes) n.start()
      return () => {
        for (const n of nodes) n.stop()
        for (const g of [hum, boil, tap]) g.disconnect()
      }
    },
  },

  /** The toy from the packet: a one-eyed rubber monster, in five colours. */
  item(k, i) {
    const color = A.LOOPS[i % 5]
    const body = k.once('toy', () =>
      bake([
        { g: new THREE.CapsuleGeometry(0.13, 0.1, 2, 10), color: '#ffffff' },
        { g: new THREE.ConeGeometry(0.045, 0.12, 6, 1, true), color: '#ffffff', at: [-0.08, 0.2, 0], rot: [0, 0, 0.45] },
        { g: new THREE.ConeGeometry(0.045, 0.12, 6, 1, true), color: '#ffffff', at: [0.08, 0.2, 0], rot: [0, 0, -0.45] },
        { g: new THREE.SphereGeometry(0.05, 6, 4), color: '#ffffff', at: [-0.15, -0.02, 0.02] },
        { g: new THREE.SphereGeometry(0.05, 6, 4), color: '#ffffff', at: [0.15, -0.02, 0.02] },
      ]),
    )
    const eye = k.once('toy-eye', () =>
      bake([
        { g: new THREE.SphereGeometry(0.075, 9, 6), color: '#ffffff', at: [0, 0.07, 0.09] },
        { g: new THREE.SphereGeometry(0.038, 6, 4), color: '#111111', at: [0, 0.075, 0.145] },
        { g: new THREE.BoxGeometry(0.12, 0.022, 0.03), color: '#111111', at: [0, -0.055, 0.115] },
      ]),
    )
    const g = new THREE.Group()
    const toy = new THREE.Group()
    toy.add(new THREE.Mesh(body, std({ color, roughness: 0.3, emissive: color, emissiveIntensity: 0.35 })), new THREE.Mesh(eye, gloss(k)))
    // Lying back a little, so it looks up at you.
    toy.rotation.x = -0.75
    toy.scale.setScalar(1.25)
    g.add(toy)
    return g
  },

  build(k): Living {
    const { room } = k.park
    k.ground(std({ map: A.laminateTex(room.x * 2, room.z * 2), roughness: 0.34 }))

    // ---- the tiles, and what is past the ends of the counter ----
    const dark = new THREE.MeshBasicMaterial({ color: '#2b241c' })
    const wall = (w: number, d: number, x: number, z: number, faces: Partial<Record<0 | 1 | 4 | 5, number>>) => {
      const mats: THREE.Material[] = Array.from({ length: 6 }, () => dark)
      for (const [i, len] of Object.entries(faces)) mats[Number(i)] = std({ map: A.tileTex(len, WALL_H), roughness: 0.14 })
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H, d), mats)
      m.position.set(x, WALL_H / 2, z)
      k.add(m, true, false)
    }
    wall(9, room.z * 2, -room.x - 4.5, 0, { 0: room.z * 2 })
    wall(room.x * 2 + 9, 9, -4.5, -room.z - 4.5, { 4: room.x * 2 + 9 })
    // The end you start from is the fridge.
    const fridge = std({ color: '#75899a', roughness: 0.5 })
    const f = new THREE.Mesh(new RoundedBoxGeometry(room.x * 2 + 9, WALL_H, 9, 1, 0.35), fridge)
    f.position.set(-4.5, WALL_H / 2, room.z + 4.5)
    k.add(f, true, false)
    k.flat(A.fridgeTex(k.F), 1.7, room.z + 0.85, 0.03, 3.1, 0.58, { roughness: 0.9, color: '#a8a496' })

    // ---- the front edge: a pale strip, bright enough to steer by ----
    const trim = new THREE.Mesh(
      bake([
        { g: new THREE.BoxGeometry(0.16, 0.34, room.z * 2), color: '#ffffff', at: [room.x - 0.05, -0.158, 0] },
        // A hard dark line outside it: from above, it is this that says the counter stops.
        { g: new THREE.PlaneGeometry(0.12, room.z * 2).rotateX(-PI / 2), color: '#05070c', at: [room.x + 0.09, -0.02, 0] },
        { g: new THREE.PlaneGeometry(0.025, room.z * 2).rotateX(-PI / 2), color: '#3c4a54', at: [room.x - 0.14, 0.014, 0] },
      ]),
      gloss(k),
    )
    k.add(trim, true, false)

    // ---- a long way down ----
    const lino = new THREE.Mesh(new THREE.PlaneGeometry(30, 90).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: A.linoTex(30, 90) }))
    lino.position.set(room.x + 15, -DROP, 0)
    const cat = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.64).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: A.catTex(), transparent: true, color: '#a09aa4' }))
    cat.position.set(9.9, -DROP + 0.05, 6.5)
    cat.rotation.y = 0.5
    k.add(lino, true, false)
    k.add(cat, true, false)
    const stool = bake([
      { g: can(1.7, 0.3, 24), color: '#5f1c18', at: [0, 0, 0] },
      { g: ring(1.7, 0.09, 24), color: '#85817c', at: [0, -0.1, 0] },
      { g: can(0.09, 0.02, 10), color: '#3a100e', at: [0, 0.155, 0] },
      // Its legs, splayed, which is how you can tell how far down the floor is.
      ...[0.6, 2.5, 3.8, 5.6].map((a) => {
        const fall = DROP - 2.4
        const out = 1.1
        return { g: new THREE.CylinderGeometry(0.07, 0.07, Math.hypot(fall, out), 4).rotateZ(Math.atan2(out, fall)).translate(1.3 + out / 2, -fall / 2, 0).rotateY(a), color: '#8d949c' }
      }),
      { g: ring(1.9, 0.06, 18), color: '#8d949c', at: [0, -3.4, 0] },
    ])
    for (const z of [14, -11.5]) {
      const m = new THREE.Mesh(stool, gloss(k))
      m.position.set(room.x + 2.3, -2.4, z)
      k.add(m, true, false)
    }

    // ---- the tray's sheet, between its rolled ends ----
    const [a, b] = ['tray-s', 'tray-n'].map((id) => k.park.solids.find((s) => s.id === id)!)
    const z0 = b.z + b.w / 2
    const z1 = a.z - a.w / 2
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(a.d, z1 - z0 + 0.7).rotateX(-PI / 2), std({ map: A.trayTex(false), roughness: 0.4, metalness: 0.15 }))
    sheet.position.set(a.x, 0.012, (z0 + z1) / 2)
    k.add(sheet, true, false)
    const long = a.z + a.w / 2 - (b.z - b.w / 2)
    const rims = new THREE.Mesh(
      bake([-1, 1].map((side) => ({ g: can(0.05, long, 8).rotateX(PI / 2), color: '#c4cad0', at: [(side * a.d) / 2, 0.04, 0] }))),
      steel(k),
    )
    rims.position.set(a.x, 0, (a.z + b.z) / 2)
    k.add(rims)

    // ---- the hob, with the ring under the kettle on ----
    const on = (id: string) => k.park.solids.find((s) => s.id === id)!
    const [kettle, pan] = [on('kettle'), on('pan')]
    const local = (x: number, z: number) => ({ x: x - HOB.x + HOB.w / 2, y: z - HOB.z + HOB.d / 2 })
    const rings = [
      { ...local(kettle.x, kettle.z), r: 1.12, on: true },
      { ...local(pan.x, pan.z), r: 1.1 },
      { ...local(kettle.x, pan.z), r: 0.8 },
      { ...local(pan.x, kettle.z), r: 0.8 },
    ]
    const hobMap = A.hobTex(k.F, rings, HOB.w, HOB.d)
    k.flat(hobMap, HOB.x, HOB.z, 0, HOB.w, HOB.d, { roughness: 0.1, transparent: false, alphaTest: 0 })
    const glow = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.12, 28).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff4a12').multiplyScalar(2.2) }))
    glow.position.set(kettle.x, 0.02, kettle.z)
    k.add(glow, true, false)

    // ---- where everything stands on the counter ----
    const feet: A.Foot[] = k.park.solids.filter((s) => s.look !== 'kettle' && s.look !== 'gable').map((s) => ({ x: s.x, z: s.z, w: s.w, d: s.d, r: s.r, round: s.shape === 'cyl' }))
    for (const r of k.park.rails) if (r.look !== 'edge') feet.push({ x: (r.ax + r.bx) / 2, z: (r.az + r.bz) / 2, w: r.len, d: (r.wide ?? 0.1) * 0.7, r: Math.atan2(-(r.bz - r.az), r.bx - r.ax), a: 0.6 })
    // The tray, the tiles behind and at the far end, and the gap down the side of the fridge.
    feet.push({ x: a.x, z: (a.z + b.z) / 2, w: a.d, d: long, r: 0, hollow: true }, { x: -room.x - 0.5, z: 0, w: 1, d: room.z * 2, r: 0 }, { x: 0, z: -room.z - 0.5, w: room.x * 2, d: 1, r: 0 }, { x: 0, z: room.z + 0.5, w: room.x * 2, d: 1.1, r: 0 })
    const marks = k.flat(A.counterTex(feet, room.x, room.z, HOB), 0, 0, 0, room.x * 2, room.z * 2, { roughness: 0.4, alphaTest: 0.004, depthWrite: false, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    // Under every other thing that lies on it.
    marks.renderOrder = -1

    // ---- the towel, folded, over the edge ----
    const [t] = k.park.soft
    const flat = room.x - (t.x - t.w / 2) - 0.06
    const cloth = new THREE.PlaneGeometry(t.d, flat + 2.4, 6, 14)
    const p = cloth.attributes.position
    for (let i = 0; i < p.count; i++) {
      const across = p.getX(i)
      const u = (flat + 2.4) / 2 - p.getY(i)
      const bend = 0.16
      const past = u - flat
      const fold = Math.sin(across * 9 + 1) * 0.012
      if (past <= 0) p.setXYZ(i, t.x - t.w / 2 + u, 0.045 + fold, across + t.z)
      else {
        const q = Math.min(past / bend, PI / 2)
        const down = Math.max(0, past - bend * (PI / 2))
        p.setXYZ(i, room.x - 0.06 + Math.sin(q) * bend + down * 0.12 + Math.sin(across * 6) * 0.1 * Math.min(1, down), 0.045 - (1 - Math.cos(q)) * bend - down, across + t.z)
      }
    }
    // Printed to be read from below.
    const uv = cloth.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i))
    cloth.computeVertexNormals()
    k.add(new THREE.Mesh(cloth, std({ map: A.towelTex(k.F), roughness: 1, side: THREE.DoubleSide })))

    k.rails(railLooks)

    // ---- loose cereal: poured out of the box, and wherever else it rolled ----
    const r = T.rng(1986)
    const hoop = new THREE.TorusGeometry(0.075, 0.037, 3, 9).rotateX(PI / 2)
    const cereal = on('cereal')
    const flakes = std({ vertexColors: true, roughness: 0.6 })
    // A mesh for each place they fell, so the ones off the screen are not drawn.
    const spill = (n: number, x: number, z: number, sx: number, sz: number, dx = 0, dz = 0, shadow = true) => {
      const loops: Part[] = []
      for (let i = 0; i < n; i++) {
        const px = x + dx * i + (r() + r() - 1) * sx
        const pz = z + dz * i + (r() + r() - 1) * sz
        const under = k.park.heightAt(px, pz)
        if (under > 0.06) continue
        const up = r() < 0.12
        loops.push({ g: hoop, color: A.LOOPS[Math.floor(r() * 5)], at: [px, under + (up ? 0.1 : 0.036), pz], rot: [up ? 1.35 : (r() - 0.5) * 0.3, r() * 6, up ? r() : 0] })
      }
      k.add(new THREE.Mesh(bake(loops), flakes), true, shadow)
    }
    const top = cereal.z - cereal.w / 2
    spill(13, cereal.x, top - 0.55, 1.5, 0.45)
    spill(8, cereal.x - 2.3, top - 0.1, 1.2, 1.3)
    spill(5, cereal.x + 2.3, top + 0.2, 0.9, 1.6)
    spill(3, -0.6, -14.6, 1.4, 1.6)
    // And some that go somewhere: into the tray, off its left side to the spoon, and past the jam to the edge.
    const trail = (n: number, x0: number, z0: number, x1: number, z1: number) =>
      spill(n, x0, z0, 0.16, 0.16, (x1 - x0) / (n - 1), (z1 - z0) / (n - 1), false)
    trail(5, 1.1, 5, 1.3, 3.9)
    trail(8, 0.5, -1.8, -2.7, -4.1)
    trail(7, 5.7, -13.6, 7.2, -11.1)

    // ---- lying about ----
    const soft = { alphaTest: 0.01, depthWrite: false }
    const { start } = k.park
    k.flat(A.spillTex(), 5.98, 11.5, 0, 3.7, 2.7, { roughness: 0.35, ...soft })
    k.flat(A.flourTex(), -3.7, 16, 0.2, 5.2, 5.2, { roughness: 1, ...soft })
    k.flat(A.slipTex(k.F), 4.9, -9.4, -0.22, 2.1, 2.76)
    k.flat(A.placematTex(k.F), 1.5, -17.2, 0.05, 4.4, 3.15, { roughness: 0.85 })
    k.flat(A.paperTex(k.F), -1.5, 15.9, 0.12, 2.9, 3.75, { roughness: 0.95 })
    k.flat(A.noteTex(k.F), -1, 12.6, 0.14, 0.95, 0.95, { roughness: 0.9 })
    k.flat(A.fruitTex(k.F), 4.0, 6.2, 0.5, 0.42, 0.42, { roughness: 0.3 })
    const crumbs = k.once('crumbs', () => A.crumbTex(4, '#c98a3c', 'rgba(70,34,8,0.55)'))
    for (const [x, z, rot, w] of [
      [4, -3.4, 0, 1.9],
      [0.3, -11, 1.2, 1.8],
      [-3.1, 3.6, 2.2, 1.7],
      [-6.2, 7.9, 0.6, 1.4],
      [1.7, 16.6, 3, 1.6],
    ])
      k.flat(crumbs, x, z, rot, w, w)
    const mark = k.once('ring', A.ringTex)
    for (const [x, z, rot] of [
      [-6.9, -5.4, 0],
      [-5.9, -6.1, 2],
      [4.2, 2.4, 4],
    ])
      k.flat(mark, x, z, rot, 0.86, 0.86, soft)
    k.flat(A.tapeTex(k.F, 'DROP IN HERE', 0), start.x, start.z + 0.9, 0.02, 2.7, 0.5, { roughness: 0.9 })

    const down = A.tapeTex(k.F, 'LONG WAY DOWN', PI / 2)
    k.flat(down, 4.9, 14.3, 0.05, 2.7, 0.5, { roughness: 0.9 })
    k.flat(down, 5.4, -7.2, -0.04, 2.7, 0.5, { roughness: 0.9 })

    // ---- the toaster's cord, and the socket it goes to ----
    const toaster = on('toaster')
    const cord = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(toaster.x - 0.85, 0.08, toaster.z - 1),
          new THREE.Vector3(-0.6, 0.045, toaster.z - 1.5),
          new THREE.Vector3(-1.5, 0.045, toaster.z + 0.6),
          new THREE.Vector3(-3.6, 0.045, toaster.z + 1.6),
          new THREE.Vector3(-4.8, 0.045, toaster.z - 0.6),
          new THREE.Vector3(-6.4, 0.045, toaster.z - 1.5),
          new THREE.Vector3(-7.5, 0.12, toaster.z - 1.4),
          new THREE.Vector3(-7.8, 1.5, toaster.z - 1.4),
        ]),
        36,
        0.035,
        3,
      ),
      std({ color: '#1a1a1e', roughness: 0.5 }),
    )
    k.add(cord)
    const socket = new THREE.Mesh(
      bake([
        { g: new THREE.BoxGeometry(0.06, 1.2, 0.8), color: '#f4f1e6', at: [-room.x + 0.03, 1.8, toaster.z - 1.4] },
        { g: new THREE.BoxGeometry(0.24, 0.34, 0.3), color: '#1a1a1e', at: [-room.x + 0.16, 1.6, toaster.z - 1.4] },
      ]),
      gloss(k),
    )
    k.add(socket, true, false)

    // ---- what moves: the toast in the toaster, and the steam off the kettle and the mug ----
    const bread = k.once('slice', () => slice(1.12, 0.15))
    const rest = toaster.h - 0.52
    const pops = [-0.41, 0.41].map((dx) => {
      const m = new THREE.Mesh(bread, toastMats(k, false))
      k.add(m, false)
      return { m, dx }
    })
    /** Seconds since they popped, or -1. */
    let since = -1
    const seat = () => {
      for (const { m, dx } of pops) {
        m.position.set(toaster.x + dx - 0.075, rest, toaster.z)
        // On its foot in the slot, face on to the side.
        m.rotation.set(PI / 2, PI / 2, 0, 'YXZ')
        m.scale.setScalar(1)
      }
    }
    seat()
    const LAND = 0.004
    const FLY = 1.15
    const popping = () => {
      for (const { m, dx } of pops) {
        const side = Math.sign(dx)
        const f = Math.min(1, since / FLY)
        const x0 = toaster.x + dx
        // Up out of the slots, over, and down flat on the counter each side.
        m.position.set(x0 + side * 1.75 * f - 0.075 * (1 - f), rest + (LAND - rest) * f + 4 * 3.6 * f * (1 - f), toaster.z + side * 0.7 * f)
        m.rotation.set((PI / 2) * (1 - f) + PI * 4 * f, (PI / 2) * (1 - f) + side * 0.5 * f, 0, 'YXZ')
        // Cold after a while: eaten, and two more put in.
        m.scale.setScalar(since > 14 ? Math.max(0.001, 1 - (since - 14) * 4) : 1)
      }
      if (since > 14.3) {
        since = -1
        seat()
      }
    }

    const mug = on('mug')
    const spouts = [
      { x: kettle.x + 1.36 * Math.cos(kettle.r), y: 1.3, z: kettle.z - 1.36 * Math.sin(kettle.r), n: 15, size: 1 },
      { x: mug.x, y: 0.95, z: mug.z, n: 6, size: 0.6 },
    ]
    const N = spouts.reduce((n, s) => n + s.n, 0)
    const steam = new THREE.BufferGeometry()
    const at = new THREE.BufferAttribute(new Float32Array(N * 3), 3)
    const tint = new THREE.BufferAttribute(new Float32Array(N * 4).fill(1), 4)
    steam.setAttribute('position', at)
    steam.setAttribute('color', tint)
    const puffs = new THREE.Points(steam, new THREE.PointsMaterial({ map: A.puffTex(), size: 5, transparent: true, depthWrite: false, vertexColors: true }))
    puffs.frustumCulled = false
    k.root.add(puffs)

    return {
      update(dt, time) {
        if (since >= 0) {
          since += dt
          popping()
        }
        let i = 0
        for (const s of spouts)
          for (let j = 0; j < s.n; j++, i++) {
            const life = (time * 0.32 + j / s.n) % 1
            const sway = Math.sin(time * 0.9 + j * 2.1) * 0.35 * life
            at.setXYZ(i, s.x + (life * 1.5 + sway) * s.size, s.y + life * 2.6 * s.size, s.z + (sway - life * 0.5) * s.size)
            tint.setW(i, Math.sin(life * PI) * 0.26 * (0.6 + s.size * 0.4))
          }
        at.needsUpdate = true
        tint.needsUpdate = true
      },
      secret() {
        since = 0
      },
    }
  },
}
