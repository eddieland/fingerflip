// How a place looks and sounds. `places/` says what is in it.

import type * as THREE from 'three'
import type { PlaceSound } from '../audio'
import type { Kit } from '../kit'
import type { Light } from '../light'
import type { Place } from '../places'

/** What moves in a built scene. All of it optional. */
export type Living = {
  /** Every frame. */
  update?(dt: number, time: number): void
  /** The secret has been found: do something worth finding. */
  secret?(): void
}

export type SceneDef = {
  light: Light
  sound: PlaceSound
  /** The i-th thing to pick up, about 0.35 across, centred on its own origin. The world floats, turns and hides it. */
  item(k: Kit, i: number): THREE.Object3D
  /** Draw everything but the solids, which `looks` draws: the floor, the walls, the rails (`k.rails()`), whatever is lying about. */
  build(k: Kit, place: Place): Living | void
}
