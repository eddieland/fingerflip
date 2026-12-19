// The kid's two fingers on the deck: an index finger toward the nose and a
// middle finger on the tail, coming in from the board's right and fading out
// toward the knuckles (the hand is somewhere above, out of shot). They ride
// with the board but not its flips, and `game.ts` poses them every frame from
// what the sim is doing: resting, kicking it off, snapping the tail, flicking
// the board out from under them, picking it up after a bail.

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lit } from './light'

/** Where a fingertip is: along the board (+ toward the nose), across it (+ to the right) and above the grip, in board units. */
export type Tip = { a: number; c: number; h: number }

/** The deck's grip, above the board's pivot. */
const GRIP = 0.04
const R = 0.066
const LONG = 1.1
/** How the fingers lean in from the hand: out to the right and a little back. */
const LEAN = 0.62
const RAKE = 0.22

const SKIN = new THREE.Color('#d9906c')
const NAIL = new THREE.Color('#f6d3cb')
const PLASTER = new THREE.Color('#d8a06f')

/** A finger standing on its tip at the origin, along +y, nail toward -x, fading out toward its far end. */
function fingerGeometry(plaster: boolean) {
  const parts: THREE.BufferGeometry[] = []
  const paint = (g: THREE.BufferGeometry, c: THREE.Color) => {
    const pos = g.attributes.position
    const col = new Float32Array(pos.count * 4)
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      col.set([c.r, c.g, c.b, THREE.MathUtils.clamp(1 - (y - LONG * 0.55) / (LONG * 0.4), 0, 1)], i * 4)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4))
    parts.push(g.toNonIndexed())
  }
  paint(new THREE.CapsuleGeometry(R, LONG - 2 * R, 4, 10).translate(0, LONG / 2, 0), SKIN)
  paint(new THREE.SphereGeometry(1, 10, 6).scale(R * 0.32, R * 1.5, R * 0.85).translate(-R * 0.8, R * 1.55, 0), NAIL)
  if (plaster) paint(new THREE.CylinderGeometry(R * 1.12, R * 1.12, 0.11, 12, 1, true).translate(0, 0.3, 0), PLASTER)
  for (const p of parts) {
    p.deleteAttribute('uv')
  }
  return mergeGeometries(parts)!
}

export class Fingers {
  readonly root = new THREE.Group()
  /** The index finger (nearer the nose) and the middle finger (on the tail). */
  private fingers: THREE.Mesh[]
  /** Where each tip is now, easing toward where it is asked to be. */
  private now: Tip[] = [
    { a: 0.2, c: 0.02, h: 0.5 },
    { a: -0.3, c: 0.04, h: 0.5 },
  ]

  constructor() {
    const mat = lit(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.55 }))
    this.fingers = [fingerGeometry(true), fingerGeometry(false)].map((g) => {
      const m = new THREE.Mesh(g, mat)
      m.rotation.order = 'ZXY'
      m.rotation.z = -LEAN
      m.rotation.x = RAKE
      m.castShadow = true
      this.root.add(m)
      return m
    })
    this.root.rotation.order = 'YXZ'
  }

  /**
   * Put the fingers on a board at this place and turn (its pivot, without the flips), with the tips easing toward
   * `want` (index finger first) at `rate` a second; `rate` of Infinity puts them straight there.
   */
  pose(x: number, y: number, z: number, heading: number, pitch: number, roll: number, want: [Tip, Tip], dt: number, rate = 28) {
    this.root.position.set(x, y, z)
    this.root.rotation.set(pitch, -heading, roll)
    const k = rate === Infinity ? 1 : 1 - Math.exp(-rate * dt)
    for (let i = 0; i < 2; i++) {
      const n = this.now[i]
      const w = want[i]
      n.a += (w.a - n.a) * k
      n.c += (w.c - n.c) * k
      n.h += (w.h - n.h) * k
      // Forward is -z in the board's frame, right is +x.
      this.fingers[i].position.set(n.c, GRIP + n.h, -n.a)
    }
  }
}
