// The scene for each place, and the models every place can use.

import type { Look } from '../kit'
import { bedroom, looks as bedroomLooks } from './bedroom'
import { kitchen, looks as kitchenLooks } from './kitchen'
import type { SceneDef } from './types'

export type { Living, SceneDef } from './types'

/** By place id. */
export const scenes: Record<string, SceneDef> = { bedroom, kitchen }

/** Every model a solid can have, by the park's `look`. Any of them can stand in any place. */
export const looks: Record<string, Look> = { ...bedroomLooks, ...kitchenLooks }
