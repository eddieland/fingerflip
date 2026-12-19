// Builds the bedroom from the park's lists: one mesh (or small group) for each
// solid and rail, by its `look`, plus the floor, the rug, the walls, the litter
// of paper, stickers and burned CDs, the sun, and the dust hanging in it.

import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Board } from './board'
import { COOKIE_GLSL, lightUniforms, lit, SUN } from './light'
import { heightAt, rails, ROOM, RUG, solids, START, WALL_H, type Rail, type Solid } from './park'
import * as T from './textures'

type Std = THREE.MeshStandardMaterial
const std = (p: THREE.MeshStandardMaterialParameters) => lit(new THREE.MeshStandardMaterial({ roughness: 0.8, ...p }))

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

export type World = {
  sun: THREE.DirectionalLight
  /** Per frame: where the camera is looking, and the clock. */
  update: (focus: THREE.Vector3, time: number, pxPerUnit: number) => void
  setShadowSize: (n: number) => void
}

export function buildWorld(scene: THREE.Scene, renderer: THREE.WebGLRenderer, F: T.Fonts): World {
  T.setAnisotropy(renderer.capabilities.getMaxAnisotropy())

  // ---- light ----
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.32
  pmrem.dispose()
  scene.background = new THREE.Color('#050407')
  scene.add(new THREE.HemisphereLight('#a9c1ff', '#5c3d22', 0.62))
  const sun = new THREE.DirectionalLight('#ffdcae', 3.6)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  const sc = sun.shadow.camera
  sc.left = -8
  sc.right = 8
  sc.top = 11
  sc.bottom = -11
  sc.near = 4
  sc.far = 60
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.012
  scene.add(sun, sun.target)

  const add = (m: THREE.Object3D, still = true) => {
    m.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true
        o.receiveShadow = true
      }
      if (still) {
        o.updateMatrix()
        o.matrixAutoUpdate = false
      }
    })
    scene.add(m)
    return m
  }

  // ---- the room ----
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM.x * 2, ROOM.z * 2).rotateX(-Math.PI / 2),
    std({ ...T.floorMaps(), roughness: 1, normalScale: new THREE.Vector2(0.7, 0.7), envMapIntensity: 1.4 }),
  )
  add(floor)
  floor.castShadow = false

  const wallMat = std({ color: '#31486b', roughness: 0.92 })
  const voidMat = new THREE.MeshBasicMaterial({ color: '#0d1422' })
  const trimMat = std({ color: '#e9e4d6', roughness: 0.5 })
  const t = 9
  for (const [x, z, w, d] of [
    [0, -ROOM.z - t / 2, ROOM.x * 2 + t * 2, t],
    [0, ROOM.z + t / 2, ROOM.x * 2 + t * 2, t],
    [-ROOM.x - t / 2, 0, t, ROOM.z * 2],
    [ROOM.x + t / 2, 0, t, ROOM.z * 2],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H, d), [wallMat, wallMat, voidMat, voidMat, wallMat, wallMat])
    wall.position.set(x, WALL_H / 2, z)
    add(wall)
    wall.castShadow = false
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + (d > w ? 0.24 : 0), 0.8, d + (w > d ? 0.24 : 0)), trimMat)
    trim.position.set(x, 0.4, z)
    add(trim)
    trim.castShadow = false
  }

  const rug = new THREE.Mesh(new THREE.BoxGeometry(RUG.w, 0.03, RUG.d), [
    ...Array(2).fill(std({ color: '#27457e', roughness: 1 })),
    std({ map: T.rugTex(F), roughness: 1 }),
    ...Array(3).fill(std({ color: '#27457e', roughness: 1 })),
  ])
  rug.position.set(RUG.x, 0.012, RUG.z)
  add(rug)
  rug.castShadow = false

  // ---- solids ----
  const pages = T.pagesTex()
  const stack = (n: number, w = 1) => {
    const p = pages.clone()
    p.repeat.set(w, n)
    p.needsUpdate = true
    return std({ map: p, roughness: 0.9 })
  }
  const plastic = (color: string, map?: THREE.Texture) => std(map ? { map, roughness: 0.3, envMapIntensity: 1.6 } : { color, roughness: 0.3, envMapIntensity: 1.6 })
  const metal = std({ color: '#d4d9e0', roughness: 0.25, metalness: 1 })
  const card = std({ color: '#a37c4a', roughness: 0.95 })
  const cardTops = [T.cardboardTex(F, 'KICKER', 1), T.cardboardTex(F, 'SEND IT', 2), T.cardboardTex(F, 'MEGA RAMP', 3), T.cardboardTex(F, 'GAP!!', 4)]
  let cardN = 0
  let canN = 0
  let jewelN = 0
  let vhsN = 0
  const canTop = T.canTopTex()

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

  for (const s of solids) {
    switch (s.look) {
      case 'toybox': {
        box(s, plastic('#ffc928', T.toyTex(F, '#ffc928', 'box')), plastic('#f2b705'))
        coping(s, 0, 'x', s.w, -s.d / 2)
        coping(s, 0, 'x', s.w, s.d / 2)
        break
      }
      case 'toywedge':
        wedge(s, plastic('#e8322d', T.toyTex(F, '#e8322d', 'ramp')), plastic('#c9211d'), false)
        break
      case 'toyquarter': {
        const m = new THREE.Mesh(quarterGeometry(s), [plastic('#2f7fe8', T.toyTex(F, '#2f7fe8', 'quarter')), plastic('#1f5fc0')])
        m.position.set(s.x, 0, s.z)
        m.rotation.y = s.r
        add(m)
        coping(s, s.w / 2 - (s.deck ?? 0), 'z', s.d)
        break
      }
      case 'realdeck': {
        const big = new Board(8.6, s.d, 7)
        big.dress(T.realGripTex(F), T.deckTex(F, 'deck-flames'), '#f1ead8', '#c9ced6')
        big.root.position.set(s.x, 0, s.z)
        add(big.root)
        break
      }
      case 'binder':
        wedge(s, std({ map: T.binderTex(F), roughness: 0.45 }), std({ color: '#163f96', roughness: 0.5 }))
        break
      case 'notebook':
        wedge(s, std({ map: T.notebookTex(F), roughness: 0.7 }), stack(3))
        break
      case 'books3':
        box(s, std({ map: T.bookTex(F, 'science'), roughness: 0.55 }), stack(3))
        break
      case 'books2':
        box(s, std({ map: T.bookTex(F, 'spelling'), roughness: 0.55 }), stack(2))
        break
      case 'books1':
        box(s, std({ map: T.bookTex(F, 'spooky'), roughness: 0.55 }), stack(1))
        break
      case 'textbook':
        box(s, std({ map: T.bookTex(F, 'math'), roughness: 0.5 }), stack(1))
        break
      case 'pizza':
        box(s, std({ map: T.pizzaTex(F), roughness: 0.85 }), std({ color: '#e6dfd0', roughness: 0.9 }))
        break
      case 'cardboard':
        wedge(s, std({ map: cardTops[cardN++ % cardTops.length], roughness: 0.95 }), card)
        break
      case 'mags':
        box(s, std({ map: T.magTex(F, (s.id === 'mags' ? 1 : 0) as 0 | 1), roughness: 0.28 }), stack(3))
        break
      case 'shoebox':
        box(s, std({ map: T.shoeboxTex(F, false), roughness: 0.7 }), std({ color: '#16161a', roughness: 0.7 }))
        break
      case 'shoelid':
        box(s, std({ map: T.shoeboxTex(F, true), roughness: 0.95 }), std({ color: '#ff5a00', roughness: 0.7 }))
        break
      case 'vhs':
      case 'vhs2':
        box(s, std({ map: T.vhsTex(F, (vhsN++ % 2) as 0 | 1), roughness: 0.5 }), std({ color: '#141416', roughness: 0.45 }))
        break
      case 'jewel':
        box(s, std({ map: T.jewelTex(F, jewelN++), roughness: 0.12, envMapIntensity: 2 }), std({ color: '#b9c4cf', roughness: 0.1, transparent: true, opacity: 0.6 }))
        break
      case 'can': {
        const label = T.canTex(F, canN++)
        const top = std({ map: canTop, roughness: 0.3, metalness: 0.9 })
        const m = new THREE.Mesh(new THREE.CylinderGeometry(s.w / 2, s.w / 2, s.h, 28), [std({ map: label, roughness: 0.3, metalness: 0.6 }), top, top])
        m.position.set(s.x, s.h / 2, s.z)
        m.rotation.y = s.r
        add(m)
        break
      }
      case 'discman': {
        const body = plastic('#1f3f8f')
        const m = new THREE.Mesh(new THREE.CylinderGeometry(s.w / 2, s.w / 2 + 0.03, s.h, 40), [body, std({ map: T.discmanTex(F), roughness: 0.22, envMapIntensity: 2 }), body])
        m.position.set(s.x, s.h / 2, s.z)
        m.rotation.y = s.r
        add(m)
        // Headphones, left where they fell.
        const wire = new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([
              new THREE.Vector3(s.x - 0.7, 0.1, s.z + 0.2),
              new THREE.Vector3(s.x - 1.4, 0.02, s.z + 0.9),
              new THREE.Vector3(s.x - 0.9, 0.02, s.z + 1.7),
              new THREE.Vector3(s.x - 1.9, 0.02, s.z + 2.1),
              new THREE.Vector3(s.x - 2.3, 0.05, s.z + 1.4),
            ]),
            40,
            0.02,
            5,
          ),
          std({ color: '#111', roughness: 0.6 }),
        )
        add(wire)
        for (const [dx, dz] of [
          [-2.3, 1.4],
          [-2.75, 1.0],
        ]) {
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.12, 20), std({ color: '#22242a', roughness: 0.5 }))
          cup.position.set(s.x + dx, 0.06, s.z + dz)
          add(cup)
        }
        break
      }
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
  const ruler12 = T.rulerTex(F, 12)
  const ruler36 = T.rulerTex(F, 36)
  for (const r of rails) {
    if (r.look === 'edge') continue
    const yaw = Math.atan2(-(r.bz - r.az), r.bx - r.ax)
    const tilt = Math.atan2(r.by - r.ay, r.len)
    const [mx, my, mz] = along(r, 0.5)
    const full = Math.hypot(r.len, r.by - r.ay)
    const g = new THREE.Group()
    g.position.set(mx, my, mz)
    g.rotation.order = 'YZX'
    g.rotation.y = yaw
    g.rotation.z = tilt
    if (r.look === 'ruler' || r.look === 'yardstick') {
      const wide = r.look === 'ruler' ? 0.3 : 0.34
      const top = std({ map: r.look === 'ruler' ? ruler12 : ruler36, roughness: 0.45 })
      const m = new THREE.Mesh(new THREE.BoxGeometry(full + 0.3, 0.035, wide), [wood, wood, top, wood, wood, wood])
      m.position.y = -0.018
      g.add(m)
      const stops = r.look === 'ruler' ? [0.06, 0.94] : [0.03, 0.5, 0.97]
      for (const f of stops) {
        const [x, y, z] = along(r, f)
        prop(x, z, y - 0.035, yaw)
      }
    } else if (r.look === 'toy') {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, full + 0.2, 12).rotateZ(Math.PI / 2), metal)
      bar.position.y = -0.036
      g.add(bar)
      for (const f of [-0.42, 0, 0.42]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, r.ay - 0.06, 0.07), plastic('#e8322d'))
        leg.position.set(f * full, -(r.ay - 0.06) / 2 - 0.06, 0)
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.5), plastic('#e8322d'))
        foot.position.set(f * full, -r.ay + 0.015, 0)
        g.add(leg, foot)
      }
    } else {
      // A pencil, on the floor where it rolled.
      const rad = 0.037
      const body = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, full - 0.3, 6).rotateZ(Math.PI / 2), std({ color: '#f2b61a', roughness: 0.4 }))
      body.position.set(-0.03, -rad, 0)
      const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.02, rad * 1.02, 0.09, 10).rotateZ(Math.PI / 2), metal)
      ferrule.position.set(full / 2 - 0.135, -rad, 0)
      const rubber = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.95, rad * 0.95, 0.09, 10).rotateZ(Math.PI / 2), eraser)
      rubber.position.set(full / 2 - 0.045, -rad, 0)
      const tip = new THREE.Mesh(new THREE.ConeGeometry(rad, 0.16, 6).rotateZ(Math.PI / 2), std({ color: '#e5c491', roughness: 0.7 }))
      tip.position.set(-full / 2 + 0.2, -rad, 0)
      const lead = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.32, 0.05, 6).rotateZ(Math.PI / 2), std({ color: '#222', roughness: 0.4 }))
      lead.position.set(-full / 2 + 0.143, -rad, 0)
      g.add(body, ferrule, rubber, tip, lead)
    }
    add(g)
  }

  // ---- litter ----
  let lift = 0.004
  const flat = (map: THREE.Texture, x: number, z: number, rot: number, w: number, d: number, opts: THREE.MeshStandardMaterialParameters = {}, foil?: 'disc') => {
    const mat = lit(new THREE.MeshStandardMaterial({ map, roughness: 0.8, transparent: true, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...opts }), foil)
    const m = new THREE.Mesh(foil ? new THREE.CircleGeometry(w / 2, 48).rotateX(-Math.PI / 2) : new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat)
    lift += 0.0015
    m.position.set(x, heightAt(x, z) + lift, z)
    m.rotation.y = rot
    add(m)
    m.castShadow = false
  }
  flat(T.sheetTex(F, 0), -4.2, 6.3, 0.3, 2.1, 2.75)
  flat(T.sheetTex(F, 1), 6.6, 4.4, -0.5, 2.1, 2.75)
  flat(T.sheetTex(F, 2), -13.4, -11.2, 0.15, 2.1, 2.75)
  flat(T.stickerTex(F, 0), 10.6, -7.6, 0.3, 0.9, 0.9, { roughness: 0.35 })
  flat(T.stickerTex(F, 1), -5.3, -3.1, -0.4, 0.8, 0.8, { roughness: 0.35 })
  flat(T.stickerTex(F, 2), 14.2, 12.2, 0.1, 1.3, 1.3, { roughness: 0.35 })
  flat(T.stickerTex(F, 3), -16.6, 9.2, 0.7, 0.8, 0.8, { roughness: 0.35 })
  flat(T.stickerTex(F, 0), 3.2, -12.2, -0.2, 0.7, 0.7, { roughness: 0.35 })
  flat(T.tapeLineTex(F), START.x, START.z + 1.1, 0.02, 2.7, 0.5, { roughness: 0.9 })
  const cd = { roughness: 0.16, metalness: 0.9, envMapIntensity: 2.4 }
  flat(T.cdTex(F, 0), 7.3, 6.4, 0.4, 1.2, 1.2, cd, 'disc')
  flat(T.cdTex(F, 1), -11.2, 3.2, 2.1, 1.2, 1.2, cd, 'disc')
  flat(T.cdTex(F, 2), 15.7, -6.9, -1, 1.2, 1.2, cd, 'disc')
  flat(T.cdTex(F, 0), -1.7, -7.7, 1.3, 1.2, 1.2, cd, 'disc')
  flat(T.cdTex(F, 1), 5.7, -1.4, -2.2, 1.2, 1.2, cd, 'disc')
  flat(T.cdTex(F, 2), -16.2, 12, 0.2, 1.2, 1.2, cd, 'disc')

  // ---- dust in the sunbeams ----
  const N = 340
  const seeds = new Float32Array(N * 3)
  const sizes = new Float32Array(N)
  for (let i = 0; i < N; i++) {
    seeds[i * 3] = Math.random() * 16
    seeds[i * 3 + 1] = Math.random() * 5
    seeds[i * 3 + 2] = Math.random() * 22
    sizes[i] = 0.5 + Math.random()
  }
  const dustGeo = new THREE.BufferGeometry()
  dustGeo.setAttribute('position', new THREE.BufferAttribute(seeds, 3))
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  const dustU = { uCenter: { value: new THREE.Vector3() }, uPx: { value: 100 }, uSkTime: lightUniforms.uSkTime }
  const dust = new THREE.Points(
    dustGeo,
    new THREE.ShaderMaterial({
      uniforms: dustU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform vec3 uCenter;
        uniform float uPx;
        uniform float uSkTime;
        attribute float aSize;
        varying vec3 vW;
        varying float vTw;
        void main() {
          vec3 box = vec3(16.0, 5.0, 22.0);
          vec3 p = position;
          p.x += sin(uSkTime * 0.21 + position.z * 3.0) * 0.5;
          p.y += uSkTime * 0.05 * (0.4 + fract(position.x * 7.0));
          p.z += cos(uSkTime * 0.17 + position.x * 3.0) * 0.5;
          p = mod(p - uCenter + box * 0.5, box) - box * 0.5 + uCenter;
          p.y = mod(p.y, 5.0) + 0.15;
          vW = p;
          vTw = 0.6 + 0.4 * sin(uSkTime * 1.3 + position.x * 40.0);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * 0.05 * uPx;
        }`,
      fragmentShader: /* glsl */ `
        ${COOKIE_GLSL}
        varying vec3 vW;
        varying float vTw;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.0, length(d));
          float sunlit = skCookie(vW);
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * a * a * sunlit * vTw * 1.6, 1.0);
        }`,
    }),
  )
  dust.frustumCulled = false
  scene.add(dust)

  // Send every texture to the GPU now, so nothing hitches the first time it scrolls into view.
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture && v.image) renderer.initTexture(v)
    }
  })

  const focusSnap = new THREE.Vector3()
  return {
    sun,
    update(focus, time, pxPerUnit) {
      lightUniforms.uSkTime.value = time
      // Keep the shadow map over what the camera sees, moving it in whole texels so shadows don't swim.
      const texel = 22 / sun.shadow.mapSize.y
      focusSnap.set(Math.round(focus.x / texel) * texel, 0, Math.round(focus.z / texel) * texel)
      sun.target.position.copy(focusSnap)
      sun.position.copy(focusSnap).addScaledVector(SUN, 30)
      sun.target.updateMatrixWorld()
      dustU.uCenter.value.copy(focus)
      dustU.uPx.value = pxPerUnit
    },
    setShadowSize(n) {
      if (sun.shadow.mapSize.x === n) return
      sun.shadow.mapSize.set(n, n)
      sun.shadow.map?.dispose()
      sun.shadow.map = null
    },
  }
}
