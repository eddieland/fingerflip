// The second place: the kitchen counter at 7:40 on a school day. It runs up the screen between the tiles and a long
// front edge with nothing beside it but the floor, a long way down. Breakfast is the park: a chopping board propped up
// for a ramp, a cereal box to land on, a baking tray with rolled ends, and the toaster.

import { N, rail, S } from '../park'
import type { Place } from './types'

export const kitchen: Place = {
  id: 'kitchen',
  name: 'Kitchen Counter',
  tag: 'kitchen counter sessions · bus at 7:52',
  blurb: '7:40 on a school day. Eat something. Mind the edge.',
  needs: 3,
  room: { x: 8, z: 21 },
  drops: ['e'],
  start: { x: 1.6, z: 18.7, heading: 0 },
  show: { x: 4.9, z: 3.4 },
  // A tea towel, folded over the front edge.
  soft: [{ x: 6.3, z: 0, w: 3.4, d: 1.4 }],
  solids: [
    // The middle line, up the screen: chopping board, cereal, baking tray, toaster, eggs.
    { id: 'chop', shape: 'wedge', x: 1.6, z: 13.4, r: N, w: 3.2, d: 2.3, h: 0.8, look: 'chop' },
    { id: 'cereal', shape: 'box', x: 1.6, z: 7.5, r: N, w: 4.6, d: 2.8, h: 0.5, look: 'cereal', edges: 'long' },
    { id: 'tray-s', shape: 'quarter', x: 1.6, z: 2.7, r: S, w: 1.8, d: 3.2, h: 0.7, deck: 0.3, look: 'tray', edges: 'lip' },
    { id: 'tray-n', shape: 'quarter', x: 1.6, z: -0.5, r: N, w: 1.8, d: 3.2, h: 0.7, deck: 0.3, look: 'tray', edges: 'lip' },
    { id: 'toaster', shape: 'box', x: 1.6, z: -4.4, r: 0, w: 1.8, d: 2.8, h: 1.4, look: 'toaster', edges: 'all' },
    { id: 'eggs', shape: 'box', x: 1.6, z: -8.1, r: 0, w: 1.15, d: 3, h: 0.7, look: 'eggs', edges: 'all' },
    // And back down it from the far end: the grater, over a slice of toast, to the eggs.
    { id: 'toast', shape: 'box', x: 1.7, z: -10.7, r: 0.12, w: 1.1, d: 1.1, h: 0.15, look: 'toast', gap: { name: 'Toast of the Town', pts: 150 } },
    { id: 'grater', shape: 'wedge', x: 1.6, z: -12.85, r: S, w: 2.2, d: 1.3, h: 0.65, look: 'grater' },

    // Along the tiles: butter with a knife leant on it, down to a plate; the lunchbox, still to be packed.
    { id: 'butter', shape: 'box', x: -4.4, z: 6.6, r: 0, w: 1.2, d: 1.9, h: 0.5, look: 'butter', edges: 'long' },
    { id: 'plate', shape: 'cyl', x: -4.4, z: 1.8, r: 0, w: 2.4, d: 2.4, h: 0.1, look: 'plate' },
    { id: 'lunchbox', shape: 'box', x: -6.1, z: 12.2, r: 0, w: 1.9, d: 2.6, h: 0.65, look: 'lunchbox', edges: 'all' },
    { id: 'sponge', shape: 'box', x: -2.3, z: 10.2, r: 0.35, w: 1.15, d: 0.75, h: 0.32, look: 'sponge', gap: { name: 'Scrub Up', pts: 150 } },

    // A wedge of cheese is a wedge.
    { id: 'cheese', shape: 'wedge', x: -6.3, z: -1.6, r: N, w: 1.7, d: 1.4, h: 0.6, look: 'cheese' },
    { id: 'mug', shape: 'cyl', x: -6.3, z: -3.7, r: 0.6, w: 0.85, d: 0.85, h: 0.95, look: 'mug', gap: { name: 'Mug Shot', pts: 350 } },

    // The hob: a kettle on the ring that is on, and the biggest pancake of the week.
    { id: 'pan', shape: 'cyl', x: -3.4, z: -13.8, r: 0, w: 1.9, d: 1.9, h: 0.24, look: 'pan', gap: { name: 'Flapjack', pts: 300 } },
    { id: 'kettle', shape: 'cyl', x: -5.9, z: -17.6, r: 0.5, w: 1.9, d: 1.9, h: 1.7, look: 'kettle' },

    // By the edge: the milk, on its side; jam, and more cheese to clear it from.
    { id: 'milk', shape: 'box', x: 5.0, z: 9.6, r: 0, w: 0.72, d: 2.2, h: 0.7, look: 'milk', edges: 'long' },
    { id: 'juice', shape: 'cyl', x: 4.9, z: -4.6, r: 0, w: 0.7, d: 0.7, h: 1.2, look: 'juice' },
    { id: 'cheese-2', shape: 'wedge', x: 5.4, z: -17.7, r: S, w: 1.7, d: 1.4, h: 0.6, look: 'cheese' },
    { id: 'jam', shape: 'cyl', x: 5.4, z: -15.6, r: 0, w: 0.78, d: 0.78, h: 0.9, look: 'jam', gap: { name: 'Jam Session', pts: 350 } },
  ],
  rails: [
    // The front of the counter, all of it but where the towel hangs over.
    rail('front-s', 'edge', 7.94, 18.5, 0, 7.94, 0.6, 0),
    rail('front-n', 'edge', 7.94, -0.6, 0, 7.94, -18.5, 0),
    { ...rail('pin', 'pin', -3.4, 18.2, 0.42, -3.4, 14, 0.42), wide: 0.42, over: 0.2 },
    { ...rail('knife', 'knife', -4.4, 5.95, 0.58, -4.4, 3.1, 0.2), wide: 0.2, over: 0.1 },
    { ...rail('spoon', 'spoon', -1.9, -4.4, 0.3, -2.9, -7.9, 0.3), wide: 0.16, over: 0.12 },
    { ...rail('handle', 'handle', -2.76, -13.16, 0.26, -1.3, -11.7, 0.3), wide: 0.24, over: 0.05 },
  ],
  // Checked by playing them: see places.test.ts.
  gaps: [
    { name: 'Cereal Offender', pts: 300, from: ['chop'], to: ['cereal'] },
    { name: 'Into the Oven', pts: 300, from: ['cereal'], to: ['tray-s'] },
    { name: 'Half Baked', pts: 250, from: ['tray-s', 'tray-n'], to: ['tray-s', 'tray-n'] },
    { name: 'Slot Machine', pts: 500, from: ['tray-n'], to: ['toaster'] },
    { name: 'Over Easy', pts: 400, from: ['eggs'], to: ['toaster'] },
    { name: 'The Grate Escape', pts: 400, from: ['grater'], to: ['eggs'] },
    { name: 'Butter Side Down', pts: 300, from: ['butter'], to: ['knife'] },
    { name: 'Hang It Out to Dry', pts: 600, from: ['front-s', 'front-n'], to: ['front-s', 'front-n'] },
  ],
  goals: [
    { id: 'score-1', t: 'score', pts: 6_000, text: 'Score 6,000' },
    { id: 'score-2', t: 'score', pts: 40_000, text: 'Score 40,000' },
    { id: 'combo', t: 'combo', pts: 10_000, text: 'Land a 10,000 point combo' },
    { id: 'items', t: 'items', text: 'Find the 5 toys from the cereal' },
    { id: 'offender', t: 'gap', name: 'Cereal Offender', text: 'Jump from the chopping board to the cereal box' },
    { id: 'pad', t: 'manual', secs: 0.8, on: ['cereal'], text: 'Manual the cereal box for 0.8 seconds' },
    { id: 'knife', t: 'line', on: ['butter', 'knife'], text: 'Jump on the butter and grind off down the knife' },
    { id: 'tray', t: 'line', on: ['cereal', 'tray-s', 'tray-n'], text: 'Cereal box to both ends of the baking tray, in one combo' },
    { id: 'edge', t: 'grind', secs: 3, on: ['front-s', 'front-n'], text: 'Grind the front edge for 3 seconds. Don\u2019t look down' },
    { id: 'secret', t: 'secret', text: 'Get up on the toaster' },
  ],
  itemName: ['cereal toy', 'cereal toys'],
  items: [
    { x: 1.6, z: 11, y: 1 },
    { x: 1.6, z: 1.1, y: 0.25 },
    { x: -4.4, z: 1.8, y: 0.4 },
    { x: -3.4, z: -13.8, y: 0.55 },
    { x: 7.3, z: -10.5, y: 0.25 },
  ],
  secret: { x: 1.6, z: -4.4, y: 1.4, r: 1.3, name: 'Breakfast Is Served' },
}
