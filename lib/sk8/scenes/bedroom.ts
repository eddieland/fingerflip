// The bedroom, drawn: the floorboards, the rug, the walls, a model for each thing on the floor, the litter of paper,
// stickers and burned CDs, and the afternoon sun through the blinds. The windows are in the north wall (the top of the
// screen).

import * as THREE from 'three'
import { Board } from '../board'
import { std, type Look } from '../kit'
import * as T from '../textures'
import type { SceneDef } from './types'

const words = ['KICKER', 'SEND IT', 'MEGA RAMP', 'GAP!!']

export const looks: Record<string, Look> = {
  none() {},
  toybox(s, k) {
    k.box(s, k.plastic('#ffc928', T.toyTex(k.F, '#ffc928', 'box')), k.plastic('#f2b705'))
    k.coping(s, 0, 'x', s.w, -s.d / 2)
    k.coping(s, 0, 'x', s.w, s.d / 2)
  },
  toywedge(s, k) {
    k.wedge(s, k.plastic('#e8322d', T.toyTex(k.F, '#e8322d', 'ramp')), k.plastic('#c9211d'), false)
  },
  toyquarter(s, k) {
    k.quarter(s, k.plastic('#2f7fe8', T.toyTex(k.F, '#2f7fe8', 'quarter')), k.plastic('#1f5fc0'))
    k.coping(s, s.w / 2 - (s.deck ?? 0), 'z', s.d)
  },
  realdeck(s, k) {
    const big = new Board(8.6, s.d, 7)
    big.dress(T.realGripTex(k.F), T.deckTex(k.F, 'deck-flames'), '#f1ead8', '#c9ced6')
    big.root.position.set(s.x, 0, s.z)
    k.add(big.root)
  },
  binder(s, k) {
    k.wedge(s, std({ map: T.binderTex(k.F), roughness: 0.45 }), std({ color: '#163f96', roughness: 0.5 }))
  },
  notebook(s, k) {
    k.wedge(s, std({ map: T.notebookTex(k.F), roughness: 0.7 }), k.stack(3))
  },
  books3(s, k) {
    k.box(s, std({ map: T.bookTex(k.F, 'science'), roughness: 0.55 }), k.stack(3))
  },
  books2(s, k) {
    k.box(s, std({ map: T.bookTex(k.F, 'spelling'), roughness: 0.55 }), k.stack(2))
  },
  books1(s, k) {
    k.box(s, std({ map: T.bookTex(k.F, 'spooky'), roughness: 0.55 }), k.stack(1))
  },
  textbook(s, k) {
    k.box(s, std({ map: T.bookTex(k.F, 'math'), roughness: 0.5 }), k.stack(1))
  },
  pizza(s, k) {
    k.box(s, std({ map: T.pizzaTex(k.F), roughness: 0.85 }), std({ color: '#e6dfd0', roughness: 0.9 }))
  },
  cardboard(s, k) {
    const n = k.next('cardboard') % words.length
    const top = k.once(`cardboard-${n}`, () => std({ map: T.cardboardTex(k.F, words[n], n + 1), roughness: 0.95 }))
    k.wedge(s, top, k.once('cardboard', () => std({ color: '#a37c4a', roughness: 0.95 })))
  },
  mags(s, k) {
    k.box(s, std({ map: T.magTex(k.F, s.id === 'mags' ? 1 : 0), roughness: 0.28 }), k.stack(3))
  },
  shoebox(s, k) {
    k.box(s, std({ map: T.shoeboxTex(k.F, false), roughness: 0.7 }), std({ color: '#16161a', roughness: 0.7 }))
  },
  shoelid(s, k) {
    k.box(s, std({ map: T.shoeboxTex(k.F, true), roughness: 0.95 }), std({ color: '#ff5a00', roughness: 0.7 }))
  },
  vhs(s, k) {
    k.box(s, std({ map: T.vhsTex(k.F, (k.next('vhs') % 2) as 0 | 1), roughness: 0.5 }), std({ color: '#141416', roughness: 0.45 }))
  },
  vhs2(s, k) {
    looks.vhs(s, k)
  },
  jewel(s, k) {
    k.box(s, std({ map: T.jewelTex(k.F, k.next('jewel')), roughness: 0.12, envMapIntensity: 2 }), std({ color: '#b9c4cf', roughness: 0.1, transparent: true, opacity: 0.6 }))
  },
  can(s, k) {
    const top = std({ map: k.once('can-top', T.canTopTex), roughness: 0.3, metalness: 0.9 })
    const m = new THREE.Mesh(new THREE.CylinderGeometry(s.w / 2, s.w / 2, s.h, 28), [std({ map: T.canTex(k.F, k.next('can')), roughness: 0.3, metalness: 0.6 }), top, top])
    m.position.set(s.x, s.h / 2, s.z)
    m.rotation.y = s.r
    k.add(m)
  },
  discman(s, k) {
    const body = k.plastic('#1f3f8f')
    const m = new THREE.Mesh(new THREE.CylinderGeometry(s.w / 2, s.w / 2 + 0.03, s.h, 40), [body, std({ map: T.discmanTex(k.F), roughness: 0.22, envMapIntensity: 2 }), body])
    m.position.set(s.x, s.h / 2, s.z)
    m.rotation.y = s.r
    k.add(m)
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
    k.add(wire)
    for (const [dx, dz] of [
      [-2.3, 1.4],
      [-2.75, 1.0],
    ]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.12, 20), std({ color: '#22242a', roughness: 0.5 }))
      cup.position.set(s.x + dx, 0.06, s.z + dz)
      k.add(cup)
    }
  },
}

const cd = { roughness: 0.16, metalness: 0.9, envMapIntensity: 2.4 }

export const bedroom: SceneDef = {
  light: {
    id: 'bedroom',
    sun: new THREE.Vector3(-0.36, 0.56, -0.74).normalize(),
    color: '#ffdcae',
    power: 3.6,
    sky: '#a9c1ff',
    ground: '#5c3d22',
    fill: 0.62,
    env: 0.32,
    back: '#050407',
    // Three tall windows, their slats, and leaves moving outside.
    cookie: `  float v = f.y + 13.0;
  float u = f.x - (L.x / L.z) * v;
  float soft = 0.05 + v * 0.012;
  float cu = abs(mod(u + 6.0, 12.0) - 6.0);
  float win = 1.0 - smoothstep(4.5 - soft, 4.5 + soft, cu);
  float sv = fract(v / 1.25);
  float e = 0.03 + v * 0.004;
  float slat = smoothstep(0.0, e * 2.0, sv) * (1.0 - smoothstep(0.7 - e, 0.7 + e, sv));
  float ext = smoothstep(1.0, 2.0, v) * (1.0 - smoothstep(24.5, 26.5, v));
  float leaf = sin(f.x * 0.9 + t * 0.5 + sin(f.y * 0.7 + t * 0.33) * 1.7) * sin(f.y * 1.1 - t * 0.41 + sin(f.x * 0.8 - t * 0.2) * 1.3);
  float dapple = mix(0.45, 1.0, smoothstep(-0.55, 0.1, leaf));
  return win * mix(0.06, 1.0, slat) * ext * dapple;`,
    dust: { color: '#ffdb9e', amount: 1.6 },
  },
  sound: {
    roll: { floor: { vol: 0.3, from: 500, to: 2000 }, soft: { vol: 0.1, from: 260, to: 260 } },
    // E, B, C#m, A: the only four chords there were in 2003.
    song: {
      bpm: 172,
      roots: [40, 47, 49, 45],
      lead: [
        [71, 0, 68, 71, 0, 76, 0, 71],
        [71, 0, 66, 71, 0, 75, 73, 71],
        [73, 0, 68, 73, 0, 76, 0, 73],
        [73, 0, 69, 73, 76, 0, 78, 76],
      ],
    },
  },
  item(k, i) {
    // A glass marble with a twist of colour in it.
    const twist = ['#ff5a1f', '#2f9bff', '#58e02c', '#ffc531', '#e83fb0'][i % 5]
    const g = new THREE.Group()
    const glass = k.once('marble', () => std({ color: '#cfeee6', roughness: 0.04, metalness: 0.1, envMapIntensity: 3, transparent: true, opacity: 0.42 }))
    const ball = k.once('marble-ball', () => new THREE.SphereGeometry(0.17, 20, 14))
    const core = k.once('marble-core', () => new THREE.TorusKnotGeometry(0.062, 0.026, 40, 6, 1, 3))
    g.add(new THREE.Mesh(core, std({ color: twist, roughness: 0.3, emissive: twist, emissiveIntensity: 0.5 })), new THREE.Mesh(ball, glass))
    return g
  },
  build(k) {
    k.ground(std({ ...T.floorMaps(), roughness: 1, normalScale: new THREE.Vector2(0.7, 0.7), envMapIntensity: 1.4 }))
    k.walls(std({ color: '#31486b', roughness: 0.92 }), std({ color: '#e9e4d6', roughness: 0.5 }), new THREE.MeshBasicMaterial({ color: '#0d1422' }))

    const [r] = k.park.soft
    const pile = std({ color: '#27457e', roughness: 1 })
    const rug = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.03, r.d), [pile, pile, std({ map: T.rugTex(k.F), roughness: 1 }), pile, pile, pile])
    rug.position.set(r.x, 0.012, r.z)
    k.add(rug, true, false)

    k.rails()

    const { start } = k.park
    k.flat(T.sheetTex(k.F, 0), -4.2, 6.3, 0.3, 2.1, 2.75)
    k.flat(T.sheetTex(k.F, 1), 6.6, 4.4, -0.5, 2.1, 2.75)
    k.flat(T.sheetTex(k.F, 2), -13.4, -11.2, 0.15, 2.1, 2.75)
    k.flat(T.stickerTex(k.F, 0), 10.6, -7.6, 0.3, 0.9, 0.9, { roughness: 0.35 })
    k.flat(T.stickerTex(k.F, 1), -5.3, -3.1, -0.4, 0.8, 0.8, { roughness: 0.35 })
    k.flat(T.stickerTex(k.F, 2), 14.2, 12.2, 0.1, 1.3, 1.3, { roughness: 0.35 })
    k.flat(T.stickerTex(k.F, 3), -16.6, 9.2, 0.7, 0.8, 0.8, { roughness: 0.35 })
    k.flat(T.stickerTex(k.F, 0), 3.2, -12.2, -0.2, 0.7, 0.7, { roughness: 0.35 })
    k.flat(T.tapeLineTex(k.F), start.x, start.z + 1.1, 0.02, 2.7, 0.5, { roughness: 0.9 })
    k.flat(T.cdTex(k.F, 0), 7.3, 6.4, 0.4, 1.2, 1.2, cd, 'disc')
    k.flat(T.cdTex(k.F, 1), -11.2, 3.2, 2.1, 1.2, 1.2, cd, 'disc')
    k.flat(T.cdTex(k.F, 2), 15.7, -6.9, -1, 1.2, 1.2, cd, 'disc')
    k.flat(T.cdTex(k.F, 0), -1.7, -7.7, 1.3, 1.2, 1.2, cd, 'disc')
    k.flat(T.cdTex(k.F, 1), 5.7, -1.4, -2.2, 1.2, 1.2, cd, 'disc')
    k.flat(T.cdTex(k.F, 2), -16.2, 12, 0.2, 1.2, 1.2, cd, 'disc')
  },
}
