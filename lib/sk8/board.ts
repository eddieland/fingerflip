// The board, modelled part by part: a deck with a kicked nose and tail and a
// little concave, grip tape on top and a graphic underneath, seven plies on its
// edge, two trucks and four wheels that turn. The same builder makes the
// fingerboard you ride and, seven times the size, the real skateboard lying in
// the corner of the room.

import * as THREE from 'three'
import { lit } from './light'
import { partById, type Slot } from './progress'
import { deckTex, gripTex, plyTex, type Fonts } from './textures'

/** Height of the deck's top above the floor, for a board of hardware scale 1. */
export const DECK_TOP = 0.15

function surface(nx: number, nz: number, at: (i: number, j: number) => [number, number, number, number, number], up: boolean) {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      const [x, y, z, u, v] = at(i, j)
      pos.push(x, y, z)
      uv.push(u, v)
    }
  const n = nz + 1
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const a = i * n + j
      const b = a + n
      if (up) idx.push(a, a + 1, b, b, a + 1, b + 1)
      else idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function deckGeometry(L: number, W: number, hs: number) {
  const thick = 0.025 * hs
  const yb = DECK_TOP * hs - thick
  const kickLen = L * 0.17
  const kickRise = 0.05 * hs
  const rEnd = W * 0.6
  const nx = 40
  const nz = 8
  const xAt = (i: number) => (L / 2) * Math.sin(((i / nx) * 2 - 1) * (Math.PI / 2))
  const half = (x: number) => {
    const a = Math.abs(x)
    const x0 = L / 2 - rEnd
    if (a <= x0) return W / 2
    const t = Math.min(1, (a - x0) / rEnd)
    return (W / 2) * Math.pow(Math.max(0, 1 - t * t), 0.45)
  }
  const lift = (x: number, zf: number) => {
    const a = Math.abs(x)
    const xk = L / 2 - kickLen
    const k = a > xk ? Math.pow((a - xk) / kickLen, 1.6) * kickRise : 0
    return k + 0.012 * hs * zf * zf
  }
  const at = (dy: number, flipV: boolean) => (i: number, j: number) => {
    const x = xAt(i)
    const zf = (j / nz) * 2 - 1
    const v = j / nz
    return [x, yb + dy + lift(x, zf), zf * half(x), x / L + 0.5, flipV ? 1 - v : v] as [number, number, number, number, number]
  }
  const top = surface(nx, nz, at(thick, true), true)
  const bottom = surface(nx, nz, at(0, false), false)
  // The edge: a strip down each side, meeting at the tips.
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (const side of [-1, 1]) {
    const base = pos.length / 3
    for (let i = 0; i <= nx; i++) {
      const x = xAt(i)
      const z = side * half(x)
      const y = yb + lift(x, 1)
      pos.push(x, y + thick, z, x, y, z)
      uv.push((i / nx) * 10, 0, (i / nx) * 10, 1)
    }
    for (let i = 0; i < nx; i++) {
      const a = base + i * 2
      if (side > 0) idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
      else idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1)
    }
  }
  const edge = new THREE.BufferGeometry()
  edge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  edge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  edge.setIndex(idx)
  edge.computeVertexNormals()
  return { top, bottom, edge }
}

function wheelGeometry(hs: number) {
  const r = 0.045 * hs
  const w = 0.029 * hs
  const pts = [
    [0.012, -1],
    [0.03, -1],
    [0.041, -0.86],
    [0.045, -0.5],
    [0.045, 0.5],
    [0.041, 0.86],
    [0.03, 1],
    [0.012, 1],
  ].map(([x, y]) => new THREE.Vector2((x / 0.045) * r, y * w))
  const g = new THREE.LatheGeometry(pts, 20)
  g.rotateX(Math.PI / 2)
  return g
}

export type BoardTextures = { deck: THREE.Texture; grip: THREE.Texture }

export class Board {
  /** Long axis along x, wheels on y = 0. */
  readonly root = new THREE.Group()
  readonly wheels: THREE.Mesh[] = []
  private gripMat = lit(new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 }))
  private deckMat = lit(new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0 }))
  private foilMat = lit(new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0.75 }), 'sheet')
  private truckMat = lit(new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 1 }))
  private wheelMat = lit(new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0 }))
  private bottom: THREE.Mesh
  private cache = new Map<string, THREE.Texture>()

  constructor(L = 1, W = 0.29, hs = 1, private fonts?: Fonts) {
    const geo = deckGeometry(L, W, hs)
    const ply = plyTex()
    ply.wrapS = THREE.RepeatWrapping
    const top = new THREE.Mesh(geo.top, this.gripMat)
    this.bottom = new THREE.Mesh(geo.bottom, this.deckMat)
    const edge = new THREE.Mesh(geo.edge, lit(new THREE.MeshStandardMaterial({ map: ply, roughness: 0.6 })))
    this.root.add(top, this.bottom, edge)

    const wheelGeo = wheelGeometry(hs)
    const axleGeo = new THREE.CylinderGeometry(0.007 * hs, 0.007 * hs, W, 8).rotateX(Math.PI / 2)
    const hangerGeo = new THREE.CylinderGeometry(0.021 * hs, 0.026 * hs, W * 0.62, 10).rotateX(Math.PI / 2)
    const blockGeo = new THREE.BoxGeometry(0.06 * hs, 0.065 * hs, 0.075 * hs)
    const plateGeo = new THREE.BoxGeometry(0.14 * hs, 0.012 * hs, 0.105 * hs)
    const yb = (DECK_TOP - 0.025) * hs
    for (const sx of [-1, 1]) {
      const truck = new THREE.Group()
      truck.position.x = sx * L * 0.28
      const plate = new THREE.Mesh(plateGeo, this.truckMat)
      plate.position.y = yb - 0.006 * hs
      const block = new THREE.Mesh(blockGeo, this.truckMat)
      block.position.y = yb - 0.044 * hs
      const hanger = new THREE.Mesh(hangerGeo, this.truckMat)
      hanger.position.set(sx * 0.012 * hs, 0.05 * hs, 0)
      const axle = new THREE.Mesh(axleGeo, this.truckMat)
      axle.position.set(sx * 0.012 * hs, 0.045 * hs, 0)
      truck.add(plate, block, hanger, axle)
      for (const sz of [-1, 1]) {
        const wheel = new THREE.Mesh(wheelGeo, this.wheelMat)
        wheel.position.set(sx * 0.012 * hs, 0.045 * hs, sz * (W / 2 - 0.022 * hs))
        truck.add(wheel)
        this.wheels.push(wheel)
      }
      this.root.add(truck)
    }
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true
    })
  }

  private texFor(id: string) {
    let t = this.cache.get(id)
    if (!t && this.fonts) {
      t = id.startsWith('grip') ? gripTex(id) : deckTex(this.fonts, id)
      this.cache.set(id, t)
    }
    return t ?? null
  }

  /** Dress the board in the parts that are equipped. */
  equip(equipped: Record<Slot, string>) {
    this.gripMat.map = this.texFor(equipped.grip)
    this.gripMat.needsUpdate = true
    const foil = equipped.deck === 'deck-holo'
    const mat = foil ? this.foilMat : this.deckMat
    mat.map = this.texFor(equipped.deck)
    mat.needsUpdate = true
    this.bottom.material = mat
    this.truckMat.color.set(partById(equipped.trucks).color)
    const w = partById(equipped.wheels)
    this.wheelMat.color.set(w.color)
    this.wheelMat.metalness = w.id === 'wheels-gold' ? 1 : 0
    this.wheelMat.roughness = w.id === 'wheels-gold' ? 0.25 : w.id === 'wheels-ice' ? 0.12 : 0.42
    this.wheelMat.emissive.set(w.id === 'wheels-green' ? '#3dff1a' : '#000')
    this.wheelMat.emissiveIntensity = w.id === 'wheels-green' ? 0.9 : 0
    this.wheelMat.transparent = w.id === 'wheels-ice'
    this.wheelMat.opacity = w.id === 'wheels-ice' ? 0.72 : 1
    this.wheelMat.needsUpdate = true
  }

  /** Use given textures instead of the catalogue's (the big board in the corner). */
  dress(grip: THREE.Texture, deck: THREE.Texture, wheel: string, truck: string) {
    this.gripMat.map = grip
    this.deckMat.map = deck
    this.wheelMat.color.set(wheel)
    this.truckMat.color.set(truck)
  }

  spin(angle: number) {
    for (const w of this.wheels) w.rotation.z = -angle
  }
}
