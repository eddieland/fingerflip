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
  show: { x: 4.1, z: -2.1 },
  // A tea towel, folded over the front edge, and no further in than it needs to be to break it.
  soft: [{ x: 7.2, z: 0, w: 1.6, d: 1.4 }],
  solids: [
    // The middle line, up the screen: chopping board, cereal, baking tray. There it forks: the right half of the tray
    // launches at the toaster and the eggs, and the left half on to open counter, toward the spoon.
    { id: 'chop', shape: 'wedge', x: 1.6, z: 12.9, r: N, w: 3.2, d: 2.3, h: 0.7, look: 'chop' },
    { id: 'cereal', shape: 'box', x: 1.6, z: 7.5, r: N, w: 4.6, d: 2.8, h: 0.5, look: 'cereal', edges: 'long' },
    { id: 'tray-s', shape: 'quarter', x: 1.6, z: 2.7, r: S, w: 1.8, d: 3.2, h: 0.7, deck: 0.3, look: 'tray', edges: 'lip' },
    { id: 'tray-n', shape: 'quarter', x: 1.6, z: -0.5, r: N, w: 1.8, d: 3.2, h: 0.75, deck: 0.3, look: 'tray', edges: 'lip' },
    { id: 'toaster', shape: 'box', x: 2.4, z: -4.3, r: 0, w: 1.8, d: 2.8, h: 1.4, look: 'toaster', edges: 'all' },
    { id: 'eggs', shape: 'box', x: 2.4, z: -8.1, r: 0, w: 1.15, d: 3, h: 0.7, look: 'eggs', edges: 'all' },
    // And back down it from the far end: the grater, over a slice of toast, to the eggs.
    { id: 'toast', shape: 'box', x: 2.5, z: -10.7, r: 0.12, w: 1.1, d: 1.1, h: 0.15, look: 'toast', gap: { name: 'Toast of the Town', pts: 150 } },
    { id: 'grater', shape: 'wedge', x: 2.4, z: -12.85, r: S, w: 2.2, d: 1.3, h: 0.65, look: 'grater' },
    // Something to turn round on: a roasting tin, up against the tiles.
    { id: 'tin', shape: 'quarter', x: 1.6, z: -20.1, r: N, w: 1.8, d: 3.2, h: 0.7, deck: 0.3, look: 'tin', edges: 'lip' },

    // Along the tiles, one lane from end to end: rolling pin, sponge, butter with a knife leant on it, down to a plate; the lunchbox, still to be packed.
    { id: 'butter', shape: 'box', x: -4.4, z: 6.6, r: N, w: 1.9, d: 1.2, h: 0.5, look: 'butter', edges: 'long' },
    { id: 'plate', shape: 'cyl', x: -4.4, z: 1.8, r: 0, w: 2.4, d: 2.4, h: 0.1, look: 'plate' },
    { id: 'lunchbox', shape: 'box', x: -6.4, z: 12.2, r: 0, w: 1.9, d: 2.6, h: 0.65, look: 'lunchbox', edges: 'all' },
    { id: 'sponge', shape: 'box', x: -4.2, z: 10.9, r: 0.35, w: 1.15, d: 0.75, h: 0.32, look: 'sponge', gap: { name: 'Scrub Up', pts: 150 } },

    // A wedge of cheese is a wedge.
    { id: 'cheese', shape: 'wedge', x: -5.6, z: -1.6, r: N, w: 1.7, d: 1.4, h: 0.6, look: 'cheese' },
    { id: 'mug', shape: 'cyl', x: -5.6, z: -3.7, r: 0.6, w: 0.85, d: 0.85, h: 0.95, look: 'mug', gap: { name: 'Mug Shot', pts: 350 } },

    // The hob: a kettle on the ring that is on, and the biggest pancake of the week.
    { id: 'pan', shape: 'cyl', x: -3.4, z: -13.8, r: 0, w: 1.9, d: 1.9, h: 0.24, look: 'pan', gap: { name: 'Flapjack', pts: 300 } },
    { id: 'kettle', shape: 'cyl', x: -5.9, z: -17.6, r: 0.5, w: 1.9, d: 1.9, h: 1.7, look: 'kettle' },

    // By the edge: an exercise book propped up at it, for whoever dares; the milk, on its side; jam, and more cheese to clear it from.
    { id: 'homework', shape: 'wedge', x: 6.6, z: 16.2, r: N - 0.3, w: 1.8, d: 1.6, h: 0.55, look: 'homework' },
    { id: 'milk', shape: 'box', x: 5, z: 9.4, r: N, w: 1.8, d: 0.72, h: 0.7, look: 'milk', edges: 'long' },
    { id: 'milk-top', shape: 'box', x: 5, z: 10.5, r: N, w: 0.4, d: 0.4, h: 0.7, look: 'gable' },
    { id: 'juice', shape: 'cyl', x: 4.9, z: -4.6, r: 0, w: 0.7, d: 0.7, h: 1.2, look: 'juice' },
    { id: 'cheese-2', shape: 'wedge', x: 5.4, z: -17.7, r: S, w: 1.7, d: 1.4, h: 0.6, look: 'cheese' },
    { id: 'jam', shape: 'cyl', x: 5.4, z: -15.6, r: 0, w: 0.78, d: 0.78, h: 0.9, look: 'jam', gap: { name: 'Jam Session', pts: 350 } },
  ],
  rails: [
    // The front of the counter, all of it but where the towel hangs over.
    rail('front-s', 'edge', 7.94, 18.5, 0, 7.94, 0.6, 0),
    rail('front-n', 'edge', 7.94, -0.6, 0, 7.94, -18.5, 0),
    { ...rail('pin', 'pin', -4.4, 18.2, 0.42, -4.4, 14, 0.42), wide: 0.42, over: 0.2 },
    { ...rail('knife', 'knife', -4.4, 5.95, 0.58, -4.4, 3.1, 0.2), wide: 0.2, over: 0.1 },
    { ...rail('spoon', 'spoon', -2.9, -4.4, 0.3, -1.9, -7.9, 0.3), wide: 0.16, over: 0.12 },
    { ...rail('handle', 'handle', -2.76, -13.16, 0.26, -1.3, -11.7, 0.3), wide: 0.24, over: 0.05 },
  ],
  // Checked by playing them: see places.test.ts.
  gaps: [
    { name: 'Cereal Offender', pts: 300, from: ['chop'], to: ['cereal'] },
    { name: 'Into the Oven', pts: 300, from: ['cereal'], to: ['tray-s'] },
    { name: 'Seconds', pts: 300, from: ['tray-s'], to: ['cereal'] },
    { name: 'Half Baked', pts: 250, from: ['tray-s', 'tray-n'], to: ['tray-s', 'tray-n'] },
    { name: 'Slot Machine', pts: 500, from: ['tray-n'], to: ['toaster'] },
    { name: 'Over Easy', pts: 400, from: ['eggs'], to: ['toaster'] },
    { name: 'The Grate Escape', pts: 400, from: ['grater'], to: ['eggs'] },
    { name: 'Butter Side Down', pts: 300, from: ['butter'], to: ['knife'] },
    { name: 'Living on the Edge', pts: 400, from: ['homework'], to: ['front-s'] },
    { name: 'Hang It Out to Dry', pts: 600, from: ['front-s', 'front-n'], to: ['front-s', 'front-n'] },
  ],
  goals: [
    { id: 'score', t: 'score', pts: 6_000, text: 'Score 6,000' },
    { id: 'items', t: 'items', text: 'Find the 5 toys from the cereal' },
    { id: 'offender', t: 'gap', name: 'Cereal Offender', text: 'Jump from the chopping board to the cereal box' },
    { id: 'flip', t: 'trick', names: ['Kickflip', 'Heelflip', 'Varial Kickflip', 'Varial Heelflip', '360 Flip', 'Hardflip'], on: ['cereal'], text: 'Flip on to, or off, the cereal box' },
    { id: 'grate', t: 'gap', name: 'The Grate Escape', text: 'Jump from the cheese grater to the eggs' },
    { id: 'knife', t: 'line', on: ['butter', 'knife'], text: 'Get up on the butter, then grind the knife down to the plate' },
    { id: 'edge', t: 'grind', secs: 2.5, on: ['front-s', 'front-n'], text: 'Grind the front edge for 2.5 seconds. Don\u2019t look down' },
    { id: 'tray', t: 'line', on: ['cereal', 'tray-s', 'tray-n'], text: 'Cereal box, then both ends of the baking tray, in one combo. Manual the middle' },
    { id: 'towel', t: 'gap', name: 'Hang It Out to Dry', text: 'Grind the front edge past the tea towel' },
    { id: 'secret', t: 'secret', text: 'Get up on the toaster' },
  ],
  itemName: ['cereal toy', 'cereal toys'],
  items: [
    { x: 1.6, z: 10.6, y: 1 },
    { x: 1.6, z: 1.1, y: 0.25 },
    { x: -4.4, z: 1.8, y: 0.4 },
    { x: -3.4, z: -13.8, y: 0.55 },
    { x: 7.3, z: -10.5, y: 0.25 },
  ],
  secret: { x: 2.4, z: -4.3, y: 1.3, r: 1.7, name: 'Breakfast Is Served' },
}
