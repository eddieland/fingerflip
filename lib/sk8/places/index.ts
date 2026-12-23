// Every place, in the order they open.

import { bedroom } from './bedroom'
import { kitchen } from './kitchen'
import type { Place } from './types'

export type { Item, Place, Secret } from './types'

export const places: Place[] = [bedroom, kitchen]

export const placeById = (id: string): Place => places.find((p) => p.id === id) ?? bedroom
