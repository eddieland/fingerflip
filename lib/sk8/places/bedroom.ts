// The first place: a bedroom floor on a Saturday afternoon in 2003, with the sun coming through the blinds. A toy ramp
// set down the middle of the rug, a stack of books for stairs, a real skateboard lying in the corner, and a lot of
// litter to clear.

import { E, N, rail, S, W } from '../park'
import { specials } from '../tricks'
import type { Place } from './types'

export const bedroom: Place = {
  id: 'bedroom',
  name: 'Bedroom Floor',
  tag: 'bedroom floor sessions · est. 2003',
  blurb: 'Where it started. Saturday, 4 pm, homework not done.',
  needs: 0,
  room: { x: 18, z: 13 },
  start: { x: 2.9, z: 9.6, heading: 0 },
  show: { x: 5.4, z: 5.6 },
  // The play rug.
  soft: [{ x: 0, z: 1, w: 8.6, d: 14.4 }],
  solids: [
    // The toy ramp set on the play rug: quarter, kicker, box, kicker, quarter, in a line down the screen.
    { id: 'funbox', shape: 'box', x: 0, z: 1, r: N, w: 2.6, d: 1.8, h: 0.45, look: 'toybox', edges: 'long', gap: { name: 'Funbox Clear', pts: 250 } },
    { id: 'funbox-s', shape: 'wedge', x: 0, z: 3.2, r: N, w: 1.8, d: 1.8, h: 0.45, look: 'toywedge' },
    { id: 'funbox-n', shape: 'wedge', x: 0, z: -1.2, r: S, w: 1.8, d: 1.8, h: 0.45, look: 'toywedge' },
    { id: 'quarter-s', shape: 'quarter', x: 0, z: 6.6, r: S, w: 2.2, d: 3.2, h: 1.0, deck: 0.6, look: 'toyquarter', edges: 'lip' },
    { id: 'quarter-n', shape: 'quarter', x: 0, z: -4.4, r: N, w: 2.2, d: 3.2, h: 1.0, deck: 0.6, look: 'toyquarter', edges: 'lip' },

    // Your real skateboard, lying in the corner: a long high ledge with a kicker at each end, and a binder to get up.
    { id: 'deck', shape: 'box', x: -9.5, z: -8.5, r: E, w: 5.6, d: 2.0, h: 1.05, look: 'realdeck', edges: 'long' },
    { id: 'deck-e', shape: 'wedge', x: -5.95, z: -8.5, r: E, w: 1.5, d: 2.0, h: 1.4, h0: 1.05, look: 'none' },
    { id: 'deck-w', shape: 'wedge', x: -13.05, z: -8.5, r: W, w: 1.5, d: 2.0, h: 1.4, h0: 1.05, look: 'none' },
    { id: 'binder', shape: 'wedge', x: -9.5, z: -6.1, r: N, w: 2.8, d: 2.6, h: 1.05, look: 'binder' },

    // Book stairs: a notebook ramp up, a stack to roll across, three steps down, with a ruler for a handrail.
    { id: 'stairs-ramp', shape: 'wedge', x: 2.2, z: -9.5, r: E, w: 2.4, d: 2.4, h: 0.9, look: 'notebook' },
    { id: 'stairs-top', shape: 'box', x: 4.6, z: -9.5, r: E, w: 2.4, d: 2.4, h: 0.9, look: 'books3' },
    { id: 'stairs-2', shape: 'box', x: 6.25, z: -9.5, r: E, w: 0.9, d: 2.4, h: 0.6, look: 'books2' },
    { id: 'stairs-1', shape: 'box', x: 7.15, z: -9.5, r: E, w: 0.9, d: 2.4, h: 0.3, look: 'books1', gap: { name: 'Book Stairs', pts: 200 } },

    { id: 'textbook', shape: 'box', x: -2.6, z: -10.4, r: 0.2, w: 3.0, d: 2.2, h: 0.3, look: 'textbook', edges: 'long', gap: { name: 'Homework Hop', pts: 150 } },

    // East: the pizza box, and a cardboard kicker aimed over it.
    { id: 'pizza', shape: 'box', x: 12.5, z: 2.5, r: 0.12, w: 4, d: 4, h: 0.42, look: 'pizza', edges: 'all', gap: { name: 'Pizza Party', pts: 600 } },
    { id: 'pizza-kicker', shape: 'wedge', x: 12.3, z: 6.5, r: N, w: 1.8, d: 1.6, h: 0.55, look: 'cardboard' },

    // South-east: two kickers with a pile of magazines between them.
    { id: 'gap-a', shape: 'wedge', x: 5.5, z: 9.6, r: E, w: 1.8, d: 1.6, h: 0.55, look: 'cardboard' },
    { id: 'gap-mags', shape: 'box', x: 7.8, z: 9.6, r: 0.06, w: 2.0, d: 2.7, h: 0.22, look: 'mags', gap: { name: 'Mag Gap', pts: 300 } },
    { id: 'gap-b', shape: 'wedge', x: 10.1, z: 9.6, r: W, w: 1.8, d: 1.6, h: 0.55, look: 'cardboard' },
    { id: 'shoebox', shape: 'box', x: 16.4, z: 8.5, r: 0.05, w: 2.0, d: 3.4, h: 1.15, look: 'shoebox' },
    { id: 'shoelid', shape: 'box', x: 13.3, z: 10.9, r: -0.1, w: 3.4, d: 2.1, h: 0.16, look: 'shoelid', edges: 'long' },

    // South-west: skate tapes in a row, and the big cardboard ramp against the wall.
    { id: 'vhs-1', shape: 'box', x: -12.2, z: 7.3, r: 0.1, w: 1.9, d: 1.05, h: 0.25, look: 'vhs', edges: 'long', gap: { name: 'Be Kind, Rewind', pts: 100 } },
    { id: 'vhs-2', shape: 'box', x: -9.3, z: 7.7, r: -0.06, w: 1.9, d: 1.05, h: 0.25, look: 'vhs', edges: 'long' },
    { id: 'vhs-3', shape: 'box', x: -6.5, z: 7.5, r: 0.04, w: 1.9, d: 1.05, h: 0.5, look: 'vhs2', edges: 'long' },
    { id: 'mega', shape: 'wedge', x: -15.3, z: 4.6, r: E, w: 2.6, d: 2.6, h: 0.9, look: 'cardboard' },

    // North-east corner.
    { id: 'mags', shape: 'box', x: 13.4, z: -5.6, r: 0.25, w: 2.1, d: 2.8, h: 0.3, look: 'mags', edges: 'long' },
    { id: 'discman', shape: 'cyl', x: 15, z: -10.2, r: 0.5, w: 1.5, d: 1.5, h: 0.28, look: 'discman' },

    // Cans to carve around (or, one day, to clear).
    { id: 'can-1', shape: 'cyl', x: 16.4, z: -1.8, r: 0.4, w: 0.66, d: 0.66, h: 1.22, look: 'can', gap: { name: 'Can Opener', pts: 500 } },
    { id: 'can-2', shape: 'cyl', x: -16.6, z: -11.6, r: 2.1, w: 0.66, d: 0.66, h: 1.22, look: 'can' },
    { id: 'can-3', shape: 'cyl', x: 9.6, z: -3.4, r: 1.2, w: 0.66, d: 0.66, h: 1.22, look: 'can', gap: { name: 'Can Opener', pts: 500 } },
    { id: 'can-4', shape: 'cyl', x: -4.4, z: 11.5, r: 4, w: 0.66, d: 0.66, h: 1.22, look: 'can', gap: { name: 'Can Opener', pts: 500 } },

    // CD cases: low enough to roll up.
    { id: 'jewel-1', shape: 'box', x: -6.3, z: 4.2, r: 0.5, w: 1.42, d: 1.25, h: 0.1, look: 'jewel' },
    { id: 'jewel-2', shape: 'box', x: 8.2, z: -5.6, r: -0.3, w: 1.42, d: 1.25, h: 0.1, look: 'jewel' },
    { id: 'jewel-3', shape: 'box', x: -15.6, z: -4.6, r: 1.2, w: 1.42, d: 1.25, h: 0.1, look: 'jewel' },  ],
  rails: [
    rail('handrail', 'ruler', 5.7, -8.62, 1.22, 8.3, -8.62, 0.3),
    rail('ruler-e', 'ruler', 9.0, 0.6, 0.3, 9.0, 3.6, 0.3),
    rail('ruler-w', 'ruler', -8.6, 0.2, 0.3, -6.4, 2.3, 0.3),
    rail('yardstick', 'yardstick', -15.6, 10.9, 0.36, -6.5, 10.9, 0.36),
    rail('toyrail', 'toy', -13, -4.2, 0.34, -13, -0.6, 0.34),
    rail('pencil-1', 'pencil', -3.4, 9.3, 0.075, -1.6, 10.0, 0.075),
    rail('pencil-2', 'pencil', 9.4, -11.6, 0.075, 11.2, -11.3, 0.075),
    rail('pencil-3', 'pencil', -16.2, 0.6, 0.075, -15.4, 2.3, 0.075),  ],
  // Checked by playing them: see places.test.ts.
  gaps: [
    { name: 'Rug Burn', pts: 250, from: ['funbox', 'funbox-s', 'funbox-n'], to: ['quarter-s', 'quarter-n'] },
    { name: 'Off the Deep End', pts: 250, from: ['quarter-s', 'quarter-n'], to: ['funbox-s', 'funbox-n'] },
    { name: 'Rewind to Play', pts: 350, from: ['vhs-1', 'vhs-2', 'vhs-3'], to: ['vhs-1', 'vhs-2', 'vhs-3'] },
    { name: 'Second Shelf', pts: 300, from: ['stairs-top'], to: ['handrail'] },
  ],
  goals: [
    { id: 'score-1', t: 'score', pts: 3_000, text: 'Score 3,000' },
    { id: 'score-2', t: 'score', pts: 20_000, text: 'Score 20,000' },
    { id: 'combo', t: 'combo', pts: 5_000, text: 'Land a 5,000 point combo' },
    { id: 'special', t: 'special', text: 'Get stoked and land a special' },
    { id: 'items', t: 'items', text: 'Find your 5 lost marbles' },
    { id: 'stairs', t: 'gap', name: 'Book Stairs', text: 'Clear the Book Stairs' },
    { id: 'rail', t: 'grind', secs: 0.4, on: ['handrail'], text: 'Grind the ruler down the book stairs' },
    { id: 'pizza', t: 'trick', names: ['Kickflip', 'Heelflip', 'Varial Kickflip', 'Varial Heelflip', '360 Flip', 'Hardflip', ...specials.map((s) => s.name)], on: ['pizza'], text: 'Flip on to, or off, the pizza box' },
    { id: 'yard', t: 'grind', secs: 1.5, on: ['yardstick'], text: 'Grind the yardstick for 1.5 seconds' },
    { id: 'secret', t: 'secret', text: 'Take the little board up on the big one' },
  ],
  itemName: ['marble', 'marbles'],
  items: [
    { x: 16.4, z: 11.6, y: 0.2 },
    { x: -14.6, z: -11.2, y: 0.2 },
    { x: 0, z: 1, y: 1.05 },
    { x: 11.6, z: -10, y: 0.2 },
    { x: -11, z: 10, y: 0.2 },
  ],
  secret: { x: -9.5, z: -8.5, y: 1, r: 1.2, name: 'The Real Thing' },
}
