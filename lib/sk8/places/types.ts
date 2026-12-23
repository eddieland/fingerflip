// A place to skate, as data: the park the physics rides, what there is to do in it, and what it takes to open it.
// Nothing here draws or makes a sound (`scenes/` does both), so a script, a replay or a link can use a place without
// a browser.

import type { Goal } from '../goals'
import type { ParkDef } from '../park'

/** Something to pick up by riding through it. */
export type Item = { x: number; z: number; /** Height of its middle off the floor: a high one wants an ollie. */ y: number }

/** Somewhere that rewards getting to it: be inside `r` of it, no lower than `y`, on the wheels or a rail. */
export type Secret = { x: number; z: number; y: number; r: number; name: string }

export type Place = ParkDef & {
  id: string
  name: string
  /** The strip of tape under the title. */
  tag: string
  /** A line about it on the card you choose it from. */
  blurb: string
  /** Where the board sits on show behind the title and in the shop. */
  show: { x: number; z: number }
  /** How many goals, done in any place, open it. */
  needs: number
  goals: Goal[]
  /** What the items are called, one and several. */
  itemName: [string, string]
  items: Item[]
  secret: Secret
}
