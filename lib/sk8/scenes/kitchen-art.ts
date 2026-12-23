// The kitchen's canvas art: the laminate, the tiles, what is printed on breakfast, and what has been spilled. Drawn
// with the same helpers as the rest of the game's (`textures.ts`), and kept apart because only the kitchen needs it.

import * as THREE from 'three'
import { canvas, checker, flames, label, rng, rr, speckle, star, tex, type Ctx, type Fonts } from '../textures'

const TAU = Math.PI * 2

const ellipse = (c: Ctx, x: number, y: number, rx: number, ry: number, rot = 0) => {
  c.beginPath()
  c.ellipse(x, y, rx, ry, rot, 0, TAU)
}

/** A lumpy closed blob, for anything spilled. */
function blob(c: Ctx, x: number, y: number, rx: number, ry: number, seed: number, lumps = 9, rough = 0.28) {
  const r = rng(seed)
  const pts = Array.from({ length: lumps }, (_, i) => {
    const a = (i / lumps) * TAU
    const k = 1 - rough + r() * rough * 2
    return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]
  })
  c.beginPath()
  const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const [sx, sy] = mid(pts[lumps - 1], pts[0])
  c.moveTo(sx, sy)
  for (let i = 0; i < lumps; i++) {
    const [mx, my] = mid(pts[i], pts[(i + 1) % lumps])
    c.quadraticCurveTo(pts[i][0], pts[i][1], mx, my)
  }
  c.closePath()
}

const repeat = (t: THREE.Texture, x: number, y: number) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(x, y)
  return t
}

/** Speckled laminate, four units a side, wrapping at its edges. */
export function laminateTex(w: number, d: number) {
  const S = 1024
  return repeat(
    tex(
      canvas(S, S, (c) => {
        const r = rng(740)
        c.fillStyle = '#a5cdb6'
        c.fillRect(0, 0, S, S)
        // Fine grain first, then the chips: pale, dark, and a few of the colour the kitchen was in 1978.
        speckle(c, S, S, 4500, '#ffffff', 0.02, 0.07, 1, 2.4)
        speckle(c, S, S, 4500, '#1d4a48', 0.02, 0.07, 2, 2.4)
        // Quiet, so it is the obstacles that stand out: one chip in twenty is near white.
        for (const [n, color, a] of [
          [180, '#dcebdc', 0.4],
          [170, '#5f918a', 0.4],
          [50, '#d98d6c', 0.45],
          [40, '#e6c878', 0.45],
          [22, '#fbfdf2', 0.9],
        ] as const) {
          c.fillStyle = color
          for (let i = 0; i < n; i++) {
            const x = r() * S
            const y = r() * S
            const s = 1.6 + r() * r() * 7
            const rot = r() * 3
            c.globalAlpha = a * (0.5 + r() * 0.5)
            for (const ox of [0, S, -S])
              for (const oy of [0, S, -S]) {
                if (Math.abs(x + ox - S / 2) > S / 2 + 12 || Math.abs(y + oy - S / 2) > S / 2 + 12) continue
                c.save()
                c.translate(x + ox, y + oy)
                c.rotate(rot)
                c.beginPath()
                c.moveTo(-s, -s * 0.5)
                c.lineTo(s * 0.4, -s * 0.8)
                c.lineTo(s, s * 0.3)
                c.lineTo(-s * 0.3, s * 0.8)
                c.fill()
                c.restore()
              }
          }
        }
        // Years of knives.
        c.globalAlpha = 1
        for (let i = 0; i < 18; i++) {
          const x = 60 + r() * (S - 120)
          const y = 60 + r() * (S - 120)
          const a = r() * TAU
          const l = 14 + r() * 44
          c.strokeStyle = 'rgba(20,50,50,0.14)'
          c.lineWidth = 0.8 + r()
          c.beginPath()
          c.moveTo(x, y)
          c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
          c.stroke()
        }
      }),
    ),
    w / 4,
    d / 4,
  )
}

/** Four by four glazed wall tiles, one row of them the colour of a flowerpot. */
export function tileTex(w: number, h: number) {
  const S = 512
  return repeat(
    tex(
      canvas(S, S, (c) => {
        const r = rng(12)
        c.fillStyle = '#a89f8c'
        c.fillRect(0, 0, S, S)
        const n = S / 4
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 4; j++) {
            const l = 88 + r() * 6
            c.fillStyle = j === 1 ? `hsl(${i % 2 ? 12 : 200} 58% ${46 + r() * 5}%)` : `hsl(44 52% ${l}%)`
            c.beginPath()
            rr(c, i * n + 4, j * n + 4, n - 8, n - 8, 7)
            c.fill()
            const g = c.createLinearGradient(i * n, j * n, i * n + n, j * n + n)
            g.addColorStop(0, 'rgba(255,255,255,0.45)')
            g.addColorStop(0.35, 'rgba(255,255,255,0)')
            g.addColorStop(1, 'rgba(60,40,10,0.18)')
            c.fillStyle = g
            c.fill()
          }
      }),
    ),
    w / 6,
    h / 6,
  )
}

/** The kitchen floor, a long way down and out of the sun: lino squares three units across. */
/**
 * The floor, all of it, down past the counter: lino in cream and dusty red, a long slab of window light, and the dark
 * along the foot of the cupboards. A few pixels to the unit, so it is out of focus, as anything that far down is.
 */
export function linoTex(w: number, d: number) {
  const P = 5
  return tex(
    canvas(w * P, d * P, (c, W, H) => {
      checker(c, 0, 0, W, H, w / 3, d / 3, '#6b614e', '#743c37')
      c.strokeStyle = 'rgba(255,214,140,0.17)'
      c.lineCap = 'butt'
      for (let z = -20; z < d; z += 21)
        for (const lw of [30, 24, 18]) {
          c.lineWidth = lw
          c.beginPath()
          c.moveTo(-20, z * P)
          c.lineTo(W, (z + 15) * P)
          c.stroke()
        }
      const g = c.createLinearGradient(0, 0, 2 * P, 0)
      g.addColorStop(0, 'rgba(6,8,18,0.97)')
      g.addColorStop(0.45, 'rgba(6,8,18,0.85)')
      g.addColorStop(1, 'rgba(6,8,18,0)')
      c.fillStyle = g
      c.fillRect(0, 0, 2 * P, H)
    }),
  )
}

/** The cat, from above, waiting for something to fall. */
export function catTex() {
  return tex(
    // Drawn small, so that it is as far out of focus as the floor it sits on.
    canvas(64, 77, (c) => {
      c.scale(0.2, 0.2)
      c.clearRect(0, 0, 320, 384)
      const shade = c.createRadialGradient(182, 280, 40, 182, 280, 118)
      shade.addColorStop(0, 'rgba(4,6,16,0.75)')
      shade.addColorStop(0.6, 'rgba(4,6,16,0.5)')
      shade.addColorStop(1, 'rgba(4,6,16,0)')
      c.fillStyle = shade
      c.fillRect(0, 0, 320, 384)
      const fur = '#d9822b'
      const dark = '#8c4a14'
      // Tail, body, then the head turned up to look.
      c.strokeStyle = fur
      c.lineWidth = 34
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(190, 330)
      c.bezierCurveTo(300, 380, 320, 250, 268, 226)
      c.stroke()
      c.fillStyle = fur
      ellipse(c, 160, 250, 98, 118)
      c.fill()
      c.strokeStyle = dark
      c.lineWidth = 13
      for (let i = 0; i < 5; i++) {
        c.beginPath()
        c.moveTo(82 + i * 3, 214 + i * 32)
        c.quadraticCurveTo(160, 232 + i * 32, 238 - i * 3, 214 + i * 32)
        c.stroke()
      }
      c.fillStyle = fur
      for (const s of [-1, 1]) {
        c.beginPath()
        c.moveTo(160 + s * 82, 24)
        c.lineTo(160 + s * 26, 60)
        c.lineTo(160 + s * 84, 104)
        c.fill()
      }
      ellipse(c, 160, 112, 86, 74)
      c.fill()
      c.lineWidth = 8
      for (const x of [-22, 0, 22]) {
        c.beginPath()
        c.moveTo(160 + x, 44)
        c.lineTo(160 + x * 0.7, 74)
        c.stroke()
      }
      // Lit from the window's side, and darker the further down it goes.
      c.globalCompositeOperation = 'source-atop'
      c.fillStyle = 'rgba(66,30,26,0.36)'
      c.fillRect(0, 0, 320, 384)
      const warm = c.createLinearGradient(50, 60, 290, 170)
      warm.addColorStop(0, 'rgba(255,214,130,0.4)')
      warm.addColorStop(0.45, 'rgba(255,214,130,0)')
      warm.addColorStop(1, 'rgba(20,16,50,0.45)')
      c.fillStyle = warm
      c.fillRect(0, 0, 320, 384)
      const low = c.createLinearGradient(0, 170, 0, 370)
      low.addColorStop(0, 'rgba(14,12,40,0)')
      low.addColorStop(1, 'rgba(14,12,40,0.7)')
      c.fillStyle = low
      c.fillRect(0, 0, 320, 384)
      c.globalCompositeOperation = 'source-over'
      for (const s of [-1, 1]) {
        c.fillStyle = '#d8ff5a'
        ellipse(c, 160 + s * 36, 108, 23, 25)
        c.fill()
        c.fillStyle = '#0c0f08'
        ellipse(c, 160 + s * 36, 106, 14, 19)
        c.fill()
        c.fillStyle = '#fff'
        ellipse(c, 160 + s * 36 - 5, 98, 5, 5)
        c.fill()
      }
      c.fillStyle = '#b98f78'
      ellipse(c, 160, 152, 30, 20)
      c.fill()
      c.fillStyle = '#8f3a42'
      ellipse(c, 160, 142, 8, 6)
      c.fill()
    }),
  )
}

/** Planks of beech glued up into a chopping board, with a groove round it and a life of toast behind it. */
export function chopTex(F: Fonts) {
  return tex(
    canvas(660, 460, (c, w, h) => {
      const r = rng(31)
      for (let i = 0; i < 6; i++) {
        c.fillStyle = `hsl(${31 + r() * 6} ${50 + r() * 10}% ${64 + r() * 9}%)`
        c.fillRect(0, (h * i) / 6, w, h / 6 + 1)
        for (let k = 0; k < 22; k++) {
          c.strokeStyle = `rgba(96,48,12,${0.05 + r() * 0.12})`
          c.lineWidth = 0.6 + r() * 1.8
          const y = (h * (i + r())) / 6
          c.beginPath()
          c.moveTo(0, y)
          c.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 9, w * 0.7, y + (r() - 0.5) * 9, w, y)
          c.stroke()
        }
        c.fillStyle = 'rgba(70,32,8,0.4)'
        c.fillRect(0, (h * i) / 6 - 1, w, 2)
      }
      // From straight above, a slope is only told by its light: deep at the foot, pale at the lip.
      const up = c.createLinearGradient(0, 0, w, 0)
      up.addColorStop(0, 'rgba(118,60,12,0.66)')
      up.addColorStop(0.45, 'rgba(150,84,20,0.34)')
      up.addColorStop(0.72, 'rgba(255,226,160,0.12)')
      up.addColorStop(1, 'rgba(255,240,196,0.8)')
      c.fillStyle = up
      c.fillRect(0, 0, w, h)
      // The groove.
      for (const [o, col, lw] of [
        [27, 'rgba(70,34,8,0.5)', 11],
        [30, 'rgba(255,228,180,0.4)', 3],
      ] as const) {
        c.strokeStyle = col
        c.lineWidth = lw
        c.beginPath()
        rr(c, o, o, w - o * 2, h - o * 2, 26)
        c.stroke()
      }
      for (let i = 0; i < 40; i++) {
        const x = 90 + r() * (w - 180)
        const y = 70 + r() * (h - 140)
        const a = 1.2 + r() * 0.8
        const l = 20 + r() * 80
        c.strokeStyle = 'rgba(80,40,12,0.22)'
        c.lineWidth = 1 + r()
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
        c.stroke()
      }
      // Burnt on with a magnifying glass, by somebody: which way is up.
      c.save()
      c.translate(118, h / 2)
      c.rotate(Math.PI / 2)
      label(c, 'LAUNCH', 0, 0, `88px ${F.marker}`, 'rgba(48,18,4,0.88)', -0.03)
      c.restore()
      c.lineJoin = 'miter'
      for (let i = 0; i < 3; i++) {
        const x = 236 + i * 116
        for (const [col, lw] of [
          ['rgba(96,42,8,0.35)', 46],
          ['rgba(58,22,4,0.85)', 32],
        ] as const) {
          c.strokeStyle = col
          c.lineWidth = lw
          c.beginPath()
          c.moveTo(x, h / 2 - 132)
          c.lineTo(x + 74, h / 2)
          c.lineTo(x, h / 2 + 132)
          c.stroke()
        }
      }
      // The lip, worn white, over its own dark edge.
      c.fillStyle = 'rgba(60,26,6,0.55)'
      c.fillRect(w - 22, 0, 8, h)
      c.fillStyle = '#fffdf0'
      c.fillRect(w - 14, 0, 14, h)
    }),
  )
}

/** One ring of the cereal, drawn flat. */
function loop(c: Ctx, x: number, y: number, r: number, color: string, rot = 0) {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.strokeStyle = 'rgba(60,10,40,0.35)'
  c.lineWidth = r * 0.72
  ellipse(c, 3, 5, r, r * 0.92)
  c.stroke()
  c.strokeStyle = color
  c.lineWidth = r * 0.66
  ellipse(c, 0, 0, r, r * 0.92)
  c.stroke()
  c.strokeStyle = 'rgba(255,255,255,0.45)'
  c.lineWidth = r * 0.16
  c.beginPath()
  c.arc(-1, -2, r, 3.4, 5.1)
  c.stroke()
  c.restore()
}

export const LOOPS = ['#ff4f8b', '#ffb52e', '#39c26d', '#3f8cff', '#a45cff']

/** The front of the box. Nothing in it is a colour found in nature. */
export function cerealTex(F: Fonts) {
  return tex(
    canvas(640, 1052, (c, w, h) => {
      const r = rng(9)
      c.fillStyle = '#ff5a1f'
      c.fillRect(0, 0, w, h)
      // Rays from behind the bowl.
      c.fillStyle = '#ffb000'
      const cx = w / 2
      const cy = 640
      for (let i = 0; i < 22; i += 2) {
        const a = (i / 22) * TAU
        c.beginPath()
        c.moveTo(cx, cy)
        c.lineTo(cx + Math.cos(a) * 1300, cy + Math.sin(a) * 1300)
        c.lineTo(cx + Math.cos(a + TAU / 22) * 1300, cy + Math.sin(a + TAU / 22) * 1300)
        c.fill()
      }
      // The name.
      c.save()
      c.translate(cx, 190)
      c.rotate(-0.06)
      label(c, 'DIZZY', 0, -62, `190px ${F.head}`, '#fff', 0, 'center', '#5b1390', 34)
      label(c, 'HOOPS', 0, 108, `176px ${F.head}`, '#ffe600', 0, 'center', '#5b1390', 34)
      c.restore()
      label(c, 'now 40% dizzier', cx + 60, 392, `42px ${F.marker}`, '#5b1390', -0.05)
      // The mascot: a goat who has had a bowl already.
      c.fillStyle = '#5b1390'
      ellipse(c, cx, 566, 150, 134)
      c.fill()
      c.strokeStyle = '#e8d6a8'
      c.lineWidth = 30
      c.lineCap = 'round'
      for (const s of [-1, 1]) {
        c.beginPath()
        c.moveTo(cx + s * 56, 474)
        c.bezierCurveTo(cx + s * 84, 420, cx + s * 170, 410, cx + s * 176, 486)
        c.stroke()
      }
      c.fillStyle = '#f7f1e4'
      ellipse(c, cx, 560, 112, 118)
      c.fill()
      for (const s of [-1, 1]) {
        ellipse(c, cx + s * 132, 540, 48, 20, s * 0.35)
        c.fill()
      }
      for (const s of [-1, 1]) {
        c.fillStyle = '#fff'
        ellipse(c, cx + s * 48, 538, 42, 42)
        c.fill()
        c.strokeStyle = '#111'
        c.lineWidth = 5
        c.stroke()
        c.beginPath()
        for (let a = 0; a < 15; a += 0.3) c.lineTo(cx + s * 48 + Math.cos(a * s) * a * 2.4, 538 + Math.sin(a * s) * a * 2.4)
        c.stroke()
      }
      c.fillStyle = '#f2a9b8'
      ellipse(c, cx, 620, 52, 36)
      c.fill()
      c.fillStyle = '#d8203c'
      c.beginPath()
      rr(c, cx - 4, 634, 44, 66, 20)
      c.fill()
      // The bowl, overflowing.
      c.fillStyle = '#fff'
      ellipse(c, cx, 800, 262, 92)
      c.fill()
      c.save()
      ellipse(c, cx, 800, 240, 78)
      c.clip()
      c.fillStyle = '#eef4ff'
      c.fillRect(0, 700, w, 200)
      for (let i = 0; i < 90; i++) loop(c, cx + (r() - 0.5) * 480, 800 + (r() - 0.5) * 160, 19, LOOPS[Math.floor(r() * 5)], r() * 3)
      c.restore()
      c.fillStyle = '#2f7fe8'
      c.beginPath()
      c.moveTo(cx - 262, 806)
      c.bezierCurveTo(cx - 240, 960, cx - 130, 1000, cx, 1000)
      c.bezierCurveTo(cx + 130, 1000, cx + 240, 960, cx + 262, 806)
      c.bezierCurveTo(cx + 150, 920, cx - 150, 920, cx - 262, 806)
      c.fill()
      // FREE TOY, the only reason anybody bought it.
      c.fillStyle = '#ffe600'
      star(c, 536, 906, 104, 80, 15)
      c.fill()
      c.strokeStyle = '#d8203c'
      c.lineWidth = 7
      c.stroke()
      label(c, 'FREE', 536, 880, `56px ${F.head}`, '#d8203c', -0.14)
      label(c, 'TOYS!', 541, 932, `50px ${F.head}`, '#d8203c', -0.14)
      label(c, 'part of a breakfast', 22, 1026, `28px ${F.mono}`, '#fff', 0, 'left')
      // Corners gone soft, and a scuff where it has been landed on.
      speckle(c, w, h, 700, '#fff', 0.1, 0.4, 3, 3)
      c.strokeStyle = 'rgba(255,255,255,0.35)'
      c.lineWidth = 5
      c.strokeRect(2, 2, w - 4, h - 4)
    }),
  )
}

/** Steel that has been in the oven a few hundred times. */
/** The baking tray: its flat middle, or (`curve`) a rolled end, foot at the left and lip at the right. */
export function trayTex(curve: boolean) {
  return tex(
    canvas(curve ? 320 : 384, 384, (c, w, h) => {
      const r = rng(55)
      if (curve) {
        // The roll is shaded here, because light from one side alone leaves both ends looking flat.
        const g = c.createLinearGradient(0, 0, w, 0)
        g.addColorStop(0, '#76828d')
        g.addColorStop(0.3, '#87939d')
        g.addColorStop(0.62, '#c3cad0')
        g.addColorStop(0.8, '#f1f3f2')
        g.addColorStop(0.86, '#d3d8dc')
        g.addColorStop(1, '#c6ccd1')
        c.fillStyle = g
      } else c.fillStyle = '#939fa9'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 420; i++) {
        c.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.1})` : `rgba(30,36,44,${r() * 0.07})`
        if (curve) c.fillRect(r() * w, 0, 0.6 + r() * 1.4, h)
        else c.fillRect(0, r() * h, w, 0.6 + r() * 1.4)
      }
      // Scorched, faintly, and never across a seam, where half a mark would show.
      const spots = curve
        ? [
            [150, 74, 44],
            [128, 300, 34],
          ]
        : [
            [84, 150, 52],
            [306, 246, 44],
          ]
      for (const [x, y, R] of spots) {
        const g = c.createRadialGradient(x, y, 0, x, y, R)
        g.addColorStop(0, 'rgba(112,66,26,0.2)')
        g.addColorStop(0.6, 'rgba(112,66,26,0.11)')
        g.addColorStop(1, 'rgba(112,66,26,0)')
        c.fillStyle = g
        c.fillRect(x - R, y - R, R * 2, R * 2)
      }
      speckle(c, w, h, 26, '#5a2c0a', 0.4, 0.8, 7, 4)
      if (curve) {
        c.fillStyle = '#ffffff'
        c.fillRect(w * 0.8, 0, 5, h)
      }
    }),
  )
}

/** The top of the toaster: chrome, two slots, and the wear of a lot of mornings. */
export function toasterTex(F: Fonts) {
  return tex(
    canvas(360, 560, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, 0)
      g.addColorStop(0, '#8d949c')
      g.addColorStop(0.2, '#eef2f5')
      g.addColorStop(0.5, '#b9c0c7')
      g.addColorStop(0.8, '#f4f7f9')
      g.addColorStop(1, '#8d949c')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      for (const x of [98, 262]) {
        c.fillStyle = '#e6ebef'
        c.beginPath()
        rr(c, x - 47, 78, 94, h - 156, 20)
        c.fill()
        c.strokeStyle = '#5d646c'
        c.lineWidth = 4
        c.stroke()
        c.fillStyle = '#140b08'
        c.beginPath()
        rr(c, x - 31, 96, 62, h - 192, 10)
        c.fill()
        // The wires, lit.
        c.strokeStyle = '#ff5a1c'
        c.lineWidth = 3
        for (const d of [-24, 24]) {
          c.beginPath()
          c.moveTo(x + d, 104)
          c.lineTo(x + d, h - 104)
          c.stroke()
        }
      }
      label(c, 'CAUTION: TOAST', w / 2, h - 34, `28px ${F.head}`, '#3b4148')
      speckle(c, w, h, 160, '#6b3a12', 0.4, 0.9, 5, 5)
    }),
  )
}

/** The label on the egg box, stuck across the middle of its lid. */
export function eggLabelTex(F: Fonts) {
  return tex(
    canvas(300, 256, (c, w, h) => {
      c.fillStyle = '#ffe066'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#d8203c'
      c.fillRect(0, 0, w, 22)
      c.fillRect(0, h - 22, w, 22)
      label(c, '12 BIG', w / 2, 82, `84px ${F.head}`, '#d8203c')
      label(c, 'EGGS', w / 2, 162, `84px ${F.head}`, '#2a1a10')
      label(c, 'hens not included', w / 2, 216, `25px ${F.marker}`, '#2a1a10')
    }),
  )
}

/** Toast, seen from above. The crust is the mesh's own side. */
export function toastTex(buttered: boolean) {
  return tex(
    canvas(256, 256, (c, w, h) => {
      const r = rng(buttered ? 6 : 8)
      c.fillStyle = '#9a5a20'
      c.fillRect(0, 0, w, h)
      const g = c.createRadialGradient(128, 136, 20, 128, 132, 128)
      g.addColorStop(0, '#c98a3c')
      g.addColorStop(0.72, '#d79c4c')
      g.addColorStop(0.9, '#8a4a16')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 520; i++) {
        c.fillStyle = r() < 0.55 ? `rgba(84,38,8,${0.1 + r() * 0.35})` : `rgba(255,220,150,${0.1 + r() * 0.3})`
        ellipse(c, r() * w, r() * h, 1 + r() * 4, 1 + r() * 2.6, r() * 3)
        c.fill()
      }
      if (buttered) {
        c.fillStyle = 'rgba(255,214,84,0.55)'
        blob(c, 128, 140, 84, 80, 5, 11)
        c.fill()
        c.fillStyle = '#ffe784'
        c.save()
        c.translate(120, 128)
        c.rotate(0.4)
        c.fillRect(-30, -26, 60, 52)
        c.fillStyle = 'rgba(255,255,255,0.6)'
        c.fillRect(-30, -26, 60, 8)
        c.restore()
      }
    }),
  )
}

/** The side of the grater nobody admits to using. */
export function graterTex() {
  return tex(
    canvas(440, 260, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, '#9aa2aa')
      g.addColorStop(0.5, '#dfe5ea')
      g.addColorStop(1, '#9aa2aa')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      for (let j = 0; j < 7; j++)
        for (let i = 0; i < 12; i++) {
          const x = 40 + i * 33 + (j % 2) * 16
          const y = 34 + j * 32
          if (x > w - 26) continue
          c.fillStyle = '#20262c'
          ellipse(c, x, y, 9, 7)
          c.fill()
          c.strokeStyle = '#fff'
          c.lineWidth = 3.5
          c.beginPath()
          c.arc(x, y, 9, 2, 4.4)
          c.stroke()
        }
      c.fillStyle = 'rgba(255,190,50,0.95)'
      const r = rng(3)
      for (let i = 0; i < 26; i++) {
        c.save()
        c.translate(30 + r() * (w - 60), 20 + r() * (h - 40))
        c.rotate(r() * 3)
        c.fillRect(-9, -2, 18, 4)
        c.restore()
      }
    }),
  )
}

/** Butter in its paper, opened at one end, with a corner missing. */
export function butterTex(F: Fonts) {
  return tex(
    canvas(240, 380, (c, w, h) => {
      c.fillStyle = '#ffcf3a'
      c.fillRect(0, 0, w, h)
      // Where the knife has been.
      for (let i = 0; i < 9; i++) {
        c.fillStyle = i % 2 ? 'rgba(255,246,200,0.55)' : 'rgba(214,150,20,0.28)'
        c.fillRect(0, 8 + i * 15, w, 8)
      }
      c.fillStyle = '#f3f6f8'
      c.beginPath()
      c.moveTo(0, 168)
      for (let i = 0; i <= 8; i++) c.lineTo((w * i) / 8, 160 + (i % 2) * 24)
      c.lineTo(w, h)
      c.lineTo(0, h)
      c.fill()
      c.fillStyle = '#2f62c9'
      c.fillRect(0, 214, w, 130)
      label(c, 'BUTTER', w / 2, 262, `60px ${F.head}`, '#fff')
      label(c, '(probably)', w / 2, 314, `32px ${F.marker}`, '#ffe066')
    }),
  )
}

/** The plate with the rabbit on it, which is the only acceptable plate. */
export function plateTex() {
  return tex(
    canvas(400, 400, (c) => {
      c.fillStyle = '#f7f5ee'
      c.fillRect(0, 0, 400, 400)
      c.strokeStyle = '#2f62c9'
      c.lineWidth = 9
      ellipse(c, 200, 200, 186, 186)
      c.stroke()
      c.lineWidth = 3
      ellipse(c, 200, 200, 172, 172)
      c.stroke()
      c.strokeStyle = 'rgba(80,80,110,0.28)'
      c.lineWidth = 7
      ellipse(c, 200, 200, 132, 132)
      c.stroke()
      c.fillStyle = '#2f62c9'
      for (const s of [-1, 1]) {
        ellipse(c, 200 + s * 24, 122, 15, 50, s * 0.18)
        c.fill()
      }
      ellipse(c, 200, 206, 58, 54)
      c.fill()
      c.fillStyle = '#f7f5ee'
      for (const s of [-1, 1]) {
        ellipse(c, 200 + s * 21, 198, 8, 11)
        c.fill()
      }
      ellipse(c, 200, 220, 7, 5)
      c.fill()
      // Egg, mostly eaten.
      c.fillStyle = 'rgba(255,176,16,0.9)'
      blob(c, 118, 262, 34, 18, 3)
      c.fill()
      c.fillStyle = 'rgba(255,176,16,0.6)'
      blob(c, 160, 284, 26, 7, 4)
      c.fill()
      speckle(c, 400, 400, 80, '#8a4a16', 0.5, 1, 6, 7)
    }),
  )
}

/** The lunchbox: a newt, going very fast. */
export function lunchboxTex(F: Fonts) {
  return tex(
    canvas(420, 576, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, '#2a1a6b')
      g.addColorStop(0.65, '#d6336c')
      g.addColorStop(1, '#ff9a3c')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#fff'
      const r = rng(4)
      for (let i = 0; i < 60; i++) c.fillRect(r() * w, r() * h * 0.5, 2 + r() * 3, 2 + r() * 3)
      flames(c, 14, 300, 250, 150, '#ffe600', 6)
      flames(c, 14, 326, 170, 96, '#ff5a1f', 7)
      // The newt.
      c.save()
      c.translate(226, 350)
      c.rotate(-0.14)
      c.strokeStyle = '#1e9e4a'
      c.lineWidth = 34
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(-60, 10)
      c.bezierCurveTo(-130, 0, -120, -70, -160, -60)
      c.stroke()
      c.fillStyle = '#35d06a'
      ellipse(c, 0, 8, 88, 42)
      c.fill()
      ellipse(c, 92, -30, 62, 48)
      c.fill()
      c.lineWidth = 17
      for (const [x0, y0, x1, y1] of [
        [-44, 34, -66, 78],
        [36, 36, 58, 78],
        [52, 0, 112, 40],
      ]) {
        c.beginPath()
        c.moveTo(x0, y0)
        c.lineTo(x1, y1)
        c.stroke()
      }
      c.fillStyle = '#111'
      c.beginPath()
      rr(c, 62, -66, 92, 36, 16)
      c.fill()
      c.fillStyle = '#7ff0ff'
      c.beginPath()
      rr(c, 70, -60, 34, 24, 10)
      rr(c, 110, -60, 34, 24, 10)
      c.fill()
      c.strokeStyle = '#111'
      c.lineWidth = 5
      c.beginPath()
      c.arc(108, -14, 24, 0.2, 2.6)
      c.stroke()
      c.fillStyle = '#ffe600'
      c.beginPath()
      rr(c, -110, 84, 220, 17, 8)
      c.fill()
      c.fillStyle = '#fff'
      for (const x of [-72, 72]) {
        ellipse(c, x, 110, 13, 13)
        c.fill()
      }
      c.restore()
      label(c, 'TURBO', w / 2, 82, `118px ${F.head}`, '#ffe600', -0.05, 'center', '#111', 18)
      label(c, 'NEWT', w / 2, 186, `118px ${F.head}`, '#fff', -0.05, 'center', '#111', 18)
      c.strokeStyle = '#c6ccd2'
      c.lineWidth = 12
      c.strokeRect(6, 6, w - 12, h - 12)
      c.fillStyle = '#fff'
      c.fillRect(44, 506, 250, 44)
      label(c, 'if found: EDDIE', 169, 529, `28px ${F.marker}`, '#1b2f8f')
      speckle(c, w, h, 240, '#c9ced4', 0.3, 0.9, 5, 4)
    }),
  )
}

export function spongeTex() {
  return tex(
    canvas(240, 160, (c, w, h) => {
      c.fillStyle = '#2c8a46'
      c.fillRect(0, 0, w, h)
      const r = rng(5)
      for (let i = 0; i < 1500; i++) {
        c.strokeStyle = r() < 0.5 ? 'rgba(8,50,20,0.4)' : 'rgba(140,230,150,0.35)'
        c.lineWidth = 1
        const x = r() * w
        const y = r() * h
        c.beginPath()
        c.moveTo(x, y)
        c.quadraticCurveTo(x + r() * 12, y - r() * 12, x + (r() - 0.5) * 22, y + (r() - 0.5) * 22)
        c.stroke()
      }
    }),
  )
}

/** Cheese has holes in it. So does this. */
export function cheeseTex() {
  return tex(
    canvas(340, 280, (c, w, h) => {
      c.fillStyle = '#ffc436'
      c.fillRect(0, 0, w, h)
      speckle(c, w, h, 600, '#fff2b8', 0.1, 0.4, 3, 4)
      const r = rng(41)
      for (let i = 0; i < 15; i++) {
        const x = 20 + r() * (w - 40)
        const y = 20 + r() * (h - 40)
        const R = 9 + r() * r() * 34
        c.fillStyle = '#c97e0c'
        ellipse(c, x, y, R, R * 0.9)
        c.fill()
        c.fillStyle = '#e59e1c'
        ellipse(c, x + R * 0.16, y + R * 0.18, R * 0.8, R * 0.7)
        c.fill()
        c.strokeStyle = 'rgba(255,244,190,0.9)'
        c.lineWidth = 3
        c.beginPath()
        c.arc(x, y, R, 0.2, 2.2)
        c.stroke()
      }
      c.fillStyle = '#d8203c'
      c.fillRect(w - 12, 0, 12, h)
    }),
  )
}

/** Round the mug. */
export function mugTex(F: Fonts) {
  return tex(
    canvas(512, 180, (c, w, h) => {
      c.fillStyle = '#e8322d'
      c.fillRect(0, 0, w, h)
      for (const x of [128, 384]) {
        label(c, "WORLD'S", x, 52, `44px ${F.head}`, '#fff')
        label(c, 'OKAYEST DAD', x, 104, `44px ${F.head}`, '#ffe600')
      }
    }),
  )
}

/** The milk carton, on its side, with somebody's appeal on the back. */
export function milkTex(F: Fonts) {
  return tex(
    canvas(200, 640, (c, w, h) => {
      c.fillStyle = '#f8fbff'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#2f7fe8'
      c.fillRect(0, 0, w, 96)
      c.beginPath()
      c.moveTo(0, 96)
      for (let i = 0; i <= 5; i++) c.quadraticCurveTo((w * (i - 0.5)) / 5, 132, (w * i) / 5, 96)
      c.fill()
      c.save()
      c.translate(w / 2, 290)
      c.rotate(-Math.PI / 2)
      label(c, 'MILK', 0, 0, `160px ${F.head}`, '#2f7fe8')
      c.restore()
      label(c, 'MISSING', w / 2, 452, `44px ${F.head}`, '#d8203c')
      c.fillStyle = '#d9e2ec'
      c.fillRect(38, 478, w - 76, 74)
      c.fillStyle = '#4a4f58'
      c.beginPath()
      rr(c, 52, 504, 96, 15, 7)
      c.fill()
      for (const x of [70, 130]) {
        ellipse(c, x, 524, 6, 6)
        c.fill()
      }
      label(c, 'one skateboard', w / 2, 572, `21px ${F.marker}`, '#222')
      label(c, 'last seen: roof', w / 2, 596, `21px ${F.marker}`, '#222')
    }),
  )
}

/** Gingham, and what is under it. */
export function jamTex(F: Fonts) {
  return tex(
    canvas(160, 160, (c) => {
      c.fillStyle = '#fff'
      c.fillRect(0, 0, 160, 160)
      c.fillStyle = 'rgba(216,32,60,0.5)'
      for (let i = 0; i < 5; i++) {
        c.fillRect(i * 32, 0, 16, 160)
        c.fillRect(0, i * 32, 160, 16)
      }
      c.fillStyle = '#fff'
      ellipse(c, 80, 80, 44, 44)
      c.fill()
      label(c, 'JAM', 80, 74, `42px ${F.head}`, '#d8203c')
      label(c, 'ish', 80, 102, `20px ${F.marker}`, '#222')
    }),
  )
}

/** The hob, `w` by `d` units: black glass, four rings, one of them on. */
export function hobTex(F: Fonts, rings: { x: number; y: number; r: number; on?: boolean }[], w: number, d: number) {
  const P = 110
  return tex(
    canvas(Math.round(w * P), Math.round(d * P), (c, W, H) => {
      c.fillStyle = '#c4cad0'
      c.fillRect(0, 0, W, H)
      c.fillStyle = '#4d6377'
      c.beginPath()
      rr(c, 9, 9, W - 18, H - 18, 14)
      c.fill()
      // The window, in the glass: faint, and the same slant as its light on the counter.
      c.save()
      c.beginPath()
      rr(c, 9, 9, W - 18, H - 18, 14)
      c.clip()
      c.transform(1, 0.36, -0.18, 1, 0, 0)
      for (const [x, y, w, h] of [
        [0.54, 0.19, 0.15, 0.13],
        [0.72, 0.19, 0.15, 0.13],
        [0.54, 0.35, 0.15, 0.08],
        [0.72, 0.35, 0.15, 0.08],
      ])
        for (const grow of [5, 2.5, 0]) {
          c.fillStyle = 'rgba(206,226,238,0.045)'
          c.fillRect(W * x - grow, H * y - grow, W * w + grow * 2, H * h + grow * 2)
        }
      c.restore()
      for (const q of rings) {
        const x = q.x * P
        const y = q.y * P
        if (q.on) {
          const g = c.createRadialGradient(x, y, q.r * P * 0.96, x, y, q.r * P * 1.2)
          g.addColorStop(0, 'rgba(255,66,8,1)')
          g.addColorStop(0.35, 'rgba(255,48,4,0.5)')
          g.addColorStop(1, 'rgba(255,40,0,0)')
          c.fillStyle = g
          ellipse(c, x, y, q.r * P * 1.2, q.r * P * 1.2)
          c.fill()
        }
        c.strokeStyle = q.on ? '#ffb27a' : '#c3cad2'
        for (const [k, lw] of [
          [1, 5],
          [0.93, 2],
          [0.45, 2],
        ]) {
          c.lineWidth = lw
          ellipse(c, x, y, q.r * P * k, q.r * P * k)
          c.stroke()
        }
      }
      label(c, 'YES IT IS HOT', W * 0.27, H * 0.5, `28px ${F.mono}`, '#cfd6de')
    }),
  )
}

/** The whole pan, from above: a pancake the shape of nowhere, syrup, butter. */
export function panTex() {
  return tex(
    canvas(300, 300, (c) => {
      c.fillStyle = '#17181b'
      c.fillRect(0, 0, 300, 300)
      const g = c.createRadialGradient(150, 150, 20, 150, 150, 128)
      g.addColorStop(0, '#c37a2c')
      g.addColorStop(0.8, '#d3903f')
      g.addColorStop(0.92, '#f0cf8e')
      g.addColorStop(1, '#e9c37c')
      c.fillStyle = g
      blob(c, 150, 150, 126, 126, 9, 12, 0.06)
      c.fill()
      const r = rng(2)
      for (let i = 0; i < 120; i++) {
        const a = r() * TAU
        const R = Math.sqrt(r()) * 108
        c.fillStyle = `rgba(110,54,12,${0.1 + r() * 0.3})`
        ellipse(c, 150 + Math.cos(a) * R, 150 + Math.sin(a) * R, 2 + r() * 8, 2 + r() * 6, r() * 3)
        c.fill()
      }
      c.fillStyle = 'rgba(110,44,4,0.72)'
      blob(c, 158, 146, 66, 58, 21, 8, 0.4)
      c.fill()
      c.fillStyle = '#ffe784'
      c.save()
      c.translate(146, 140)
      c.rotate(0.5)
      c.fillRect(-22, -20, 44, 40)
      c.restore()
    }),
  )
}

/** A tea towel's stripes: long way up the image. */
export function towelTex(F: Fonts) {
  return tex(
    canvas(256, 768, (c, w, h) => {
      c.fillStyle = '#f4efe2'
      c.fillRect(0, 0, w, h)
      for (const [x, cw, col] of [
        [16, 22, '#d8203c'],
        [46, 6, '#d8203c'],
        [w - 38, 22, '#d8203c'],
        [w - 52, 6, '#d8203c'],
      ] as const) {
        c.fillStyle = col
        c.fillRect(x, 0, cw, h)
      }
      c.save()
      c.translate(w / 2, h * 0.36)
      c.rotate(Math.PI / 2)
      label(c, 'NOT A NAPKIN', 0, 0, `62px ${F.head}`, '#2f62c9')
      c.restore()
      // The weave.
      for (let y = 0; y < h; y += 4) {
        c.fillStyle = 'rgba(80,60,40,0.10)'
        c.fillRect(0, y, w, 1.5)
      }
      for (let x = 0; x < w; x += 4) {
        c.fillStyle = 'rgba(80,60,40,0.07)'
        c.fillRect(x, 0, 1.5, h)
      }
      c.fillStyle = 'rgba(120,50,10,0.22)'
      blob(c, 160, 150, 26, 20, 8)
      c.fill()
    }),
  )
}

/** Turned wood: long streaks. */
export function pinTex() {
  return tex(
    canvas(512, 64, (c, w, h) => {
      c.fillStyle = '#dfb274'
      c.fillRect(0, 0, w, h)
      const r = rng(14)
      for (let i = 0; i < 90; i++) {
        c.fillStyle = r() < 0.6 ? `rgba(120,66,20,${0.08 + r() * 0.16})` : `rgba(255,240,210,${0.1 + r() * 0.2})`
        c.fillRect(r() * w, r() * h, 60 + r() * 200, 0.8 + r() * 1.6)
      }
      // Flour, where it has been rolling.
      const g = c.createLinearGradient(0, 0, w, 0)
      g.addColorStop(0.15, 'rgba(255,255,255,0)')
      g.addColorStop(0.5, 'rgba(255,255,255,0.5)')
      g.addColorStop(0.85, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
    }),
  )
}

// ---- lying about ----

/** The slip that had to be signed by today. */
export function slipTex(F: Fonts) {
  return tex(
    canvas(380, 500, (c, w, h) => {
      c.fillStyle = '#fbf8ea'
      c.fillRect(0, 0, w, h)
      label(c, 'PERMISSION SLIP', w / 2, 48, `44px ${F.head}`, '#20242c')
      label(c, 'Field trip: the sewage works', w / 2, 96, `25px ${F.mono}`, '#20242c')
      c.fillStyle = '#9aa3ad'
      const r = rng(8)
      for (let i = 0; i < 7; i++) c.fillRect(34, 134 + i * 24, 220 + r() * 92, 5)
      label(c, 'Signed:', 34, 354, `28px ${F.mono}`, '#20242c', 0, 'left')
      c.fillStyle = '#20242c'
      c.fillRect(120, 368, 226, 2)
      label(c, 'eddies mom', 232, 344, `40px ${F.marker}`, '#e0402a', -0.05)
      label(c, 'DUE TODAY!!', w / 2, 436, `46px ${F.marker}`, '#1b2f8f', -0.06)
      c.strokeStyle = 'rgba(120,70,20,0.45)'
      c.lineWidth = 8
      c.beginPath()
      c.arc(300, 200, 58, 0.4, 5.9)
      c.stroke()
    }),
  )
}

export function noteTex(F: Fonts) {
  return tex(
    canvas(256, 256, (c, w, h) => {
      c.fillStyle = '#ffe14d'
      c.fillRect(0, 0, w, h)
      c.fillStyle = 'rgba(120,90,0,0.12)'
      c.fillRect(0, 0, w, 40)
      ;['BUS 7:52', 'lunch in fridge', 'NOT ON THE', 'COUNTER!!', '♥ mom'].forEach((s, i) => label(c, s, w / 2, 50 + i * 42, `${i === 1 ? 29 : 37}px ${F.marker}`, '#1b2f8f', -0.03))
    }),
  )
}

/** The sticker off a banana. */
export function fruitTex(F: Fonts) {
  return tex(
    canvas(160, 160, (c) => {
      c.clearRect(0, 0, 160, 160)
      c.fillStyle = '#fff'
      ellipse(c, 80, 80, 78, 62)
      c.fill()
      c.fillStyle = '#1f5fc0'
      ellipse(c, 80, 80, 70, 54)
      c.fill()
      label(c, 'EL BENDO', 80, 66, `34px ${F.head}`, '#ffe600')
      label(c, 'ripe-ish', 80, 98, `23px ${F.marker}`, '#fff')
    }),
  )
}

/** Milk, on its way to the edge. */
export function spillTex() {
  return tex(
    canvas(512, 384, (c) => {
      c.clearRect(0, 0, 512, 384)
      const pour = (dx: number, dy: number, grow: number, fill: string) => {
        c.fillStyle = fill
        blob(c, 150 + dx, 190 + dy, 120 + grow, 110 + grow, 3, 10)
        c.fill()
        blob(c, 300 + dx, 230 + dy, 120 + grow, 70 + grow, 5, 9)
        c.fill()
        blob(c, 450 + dx, 214 + dy, 96 + grow, 38 + grow, 6, 9, 0.2)
        c.fill()
        ellipse(c, 330 + dx, 88 + dy, 22 + grow, 16 + grow)
        c.fill()
        ellipse(c, 392 + dx, 330 + dy, 16 + grow, 12 + grow)
        c.fill()
        ellipse(c, 236 + dx, 338 + dy, 11 + grow, 9 + grow)
        c.fill()
      }
      // Thin at its edge, where the counter shows through.
      pour(2, 3, 4, 'rgba(40,84,104,0.45)')
      pour(0, 0, 2, 'rgba(206,224,228,0.75)')
      pour(0, 0, -5, '#d6dfe1')
      // Flat, so what gives it away as wet is the window in it.
      c.globalCompositeOperation = 'source-atop'
      c.fillStyle = '#ffffff'
      for (const [x, y, w, h] of [
        [84, 132, 46, 34],
        [136, 151, 46, 34],
        [84, 172, 46, 22],
        [136, 191, 46, 22],
        [284, 206, 62, 14],
      ]) {
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + w, y + w * 0.36)
        c.lineTo(x + w - h * 0.2, y + w * 0.36 + h)
        c.lineTo(x - h * 0.2, y + h)
        c.fill()
      }
    }),
  )
}

/** Crumbs, a drift of them. */
export function crumbTex(seed: number, color: string, dark: string) {
  return tex(
    canvas(256, 256, (c) => {
      c.clearRect(0, 0, 256, 256)
      const r = rng(seed)
      for (let i = 0; i < 90; i++) {
        const a = r() * TAU
        const R = Math.pow(r(), 1.3) * 122
        const s = 1.5 + r() * r() * 7
        const x = 128 + Math.cos(a) * R
        const y = 128 + Math.sin(a) * R
        c.fillStyle = dark
        ellipse(c, x + 1.5, y + 2, s, s * 0.8)
        c.fill()
        c.fillStyle = color
        ellipse(c, x, y, s, s * 0.8, r() * 3)
        c.fill()
      }
    }),
  )
}

/** Flour, with a line somebody has already ridden through it. */
export function flourTex() {
  return tex(
    canvas(512, 512, (c) => {
      c.clearRect(0, 0, 512, 512)
      const r = rng(19)
      for (let i = 0; i < 2600; i++) {
        const a = r() * TAU
        const R = Math.pow(r(), 0.8) * 240
        const k = 1 - R / 250
        c.fillStyle = `rgba(255,255,255,${0.05 + k * 0.35})`
        ellipse(c, 256 + Math.cos(a) * R, 256 + Math.sin(a) * R, 1 + r() * 9 * k + 1, 1 + r() * 7 * k + 1)
        c.fill()
      }
      c.globalCompositeOperation = 'destination-out'
      c.lineWidth = 7
      for (const d of [-13, 13]) {
        c.beginPath()
        c.moveTo(60 + d, 512)
        c.bezierCurveTo(140 + d, 330, 340 + d, 260, 400 + d, 0)
        c.stroke()
      }
    }),
  )
}

/** A ring left by a mug. */
export function ringTex() {
  return tex(
    canvas(192, 192, (c) => {
      c.clearRect(0, 0, 192, 192)
      // Half dried and half wiped: three runs of it that don't join up.
      c.lineCap = 'round'
      for (const [from, to, a] of [
        [0.3, 2.5, 0.34],
        [2.9, 4.3, 0.22],
        [4.9, 5.9, 0.28],
      ])
        for (const [w, k] of [
          [12, 0.45],
          [6, 0.7],
          [2.5, 1],
        ]) {
          c.strokeStyle = `rgba(150,96,44,${a * k})`
          c.lineWidth = w
          c.beginPath()
          c.arc(96, 96, 76 + k * 3, from + k * 0.1, to - k * 0.14)
          c.stroke()
        }
    }),
  )
}

/** A soft round puff, for steam. */
export function puffTex() {
  return tex(
    canvas(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 2, 32, 32, 32)
      g.addColorStop(0, 'rgba(255,255,255,0.9)')
      g.addColorStop(0.5, 'rgba(255,255,255,0.35)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    }),
  )
}

/** A paper placemat with a maze on it, half solved in jam. */
export function placematTex(F: Fonts) {
  return tex(
    canvas(700, 500, (c, w, h) => {
      c.fillStyle = '#fff6dc'
      c.fillRect(0, 0, w, h)
      c.strokeStyle = '#ff7a1a'
      c.lineWidth = 16
      c.strokeRect(14, 14, w - 28, h - 28)
      label(c, 'HELP GARY FIND HIS PANTS', w / 2, 62, `46px ${F.head}`, '#d8203c')
      // A maze that can be done: walls knocked through from a corner, one square at a time.
      const N = 14
      const M = 8
      const q = 42
      const ox = (w - N * q) / 2
      const oy = 104
      const r = rng(21)
      const seen = new Set<number>([0])
      const open = new Set<string>()
      const trail = [0]
      const from = new Map<number, number>()
      while (trail.length) {
        const at = trail[trail.length - 1]
        const [x, y] = [at % N, Math.floor(at / N)]
        const next = [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ].filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < M && !seen.has(b * N + a))
        if (!next.length) {
          trail.pop()
          continue
        }
        const [a, b] = next[Math.floor(r() * next.length)]
        const to = b * N + a
        seen.add(to)
        from.set(to, at)
        open.add(`${Math.min(at, to)}-${Math.max(at, to)}`)
        trail.push(to)
      }
      // The answer, as far as anybody got.
      const way: number[] = []
      for (let at: number | undefined = N * M - 1; at !== undefined; at = from.get(at)) way.unshift(at)
      c.strokeStyle = 'rgba(200,16,50,0.75)'
      c.lineWidth = 13
      c.lineJoin = c.lineCap = 'round'
      c.beginPath()
      for (const at of way.slice(0, Math.ceil(way.length * 0.6))) c.lineTo(ox + ((at % N) + 0.5) * q, oy + (Math.floor(at / N) + 0.5) * q)
      c.stroke()
      c.strokeStyle = '#1b2f8f'
      c.lineWidth = 5
      c.beginPath()
      for (let y = 0; y < M; y++)
        for (let x = 0; x < N; x++) {
          const at = y * N + x
          if (x < N - 1 && !open.has(`${at}-${at + 1}`)) {
            c.moveTo(ox + (x + 1) * q, oy + y * q)
            c.lineTo(ox + (x + 1) * q, oy + (y + 1) * q)
          }
          if (y < M - 1 && !open.has(`${at}-${at + N}`)) {
            c.moveTo(ox + x * q, oy + (y + 1) * q)
            c.lineTo(ox + (x + 1) * q, oy + (y + 1) * q)
          }
        }
      c.rect(ox, oy, N * q, M * q)
      c.stroke()
      label(c, 'GARY', ox + 21, oy + 21, `17px ${F.head}`, '#111')
      label(c, 'PANTS', ox + N * q - 21, oy + M * q - 21, `14px ${F.head}`, '#111')
      speckle(c, w, h, 300, '#8a5a20', 0.1, 0.4, 9, 5)
    }),
  )
}

/** Masking tape, on top of the fridge. */
export function fridgeTex(F: Fonts) {
  return tex(
    canvas(512, 96, (c, w, h) => {
      c.fillStyle = '#e9dfb8'
      c.fillRect(0, 8, w, h - 16)
      speckle(c, w, h, 600, '#6b5d2a', 0.05, 0.14, 2, 3)
      label(c, 'TOP OF FRIDGE. NO SKATING', w / 2, h / 2, `33px ${F.marker}`, '#141414', -0.01)
    }),
  )
}

/** The front page. The milk carton should read it. */
export function paperTex(F: Fonts) {
  return tex(
    canvas(480, 620, (c, w, h) => {
      c.fillStyle = '#ece7d8'
      c.fillRect(0, 0, w, h)
      label(c, 'THE DAILY CRUMB', w / 2, 46, `58px ${F.head}`, '#1c1c1c')
      c.fillStyle = '#1c1c1c'
      c.fillRect(20, 82, w - 40, 4)
      label(c, 'KID LATE FOR BUS', w / 2, 126, `56px ${F.head}`, '#1c1c1c')
      label(c, 'AGAIN', w / 2, 186, `60px ${F.head}`, '#1c1c1c')
      // The picture: a bus, leaving.
      c.fillStyle = '#9a978c'
      c.fillRect(24, 226, w - 48, 176)
      c.fillStyle = '#6d6a62'
      c.fillRect(24, 356, w - 48, 46)
      c.fillStyle = '#e4e0d2'
      c.beginPath()
      rr(c, 84, 256, 250, 104, 14)
      c.fill()
      c.fillStyle = '#3c3b38'
      for (let i = 0; i < 5; i++) c.fillRect(98 + i * 46, 272, 34, 32)
      for (const x of [130, 288]) {
        ellipse(c, x, 362, 20, 20)
        c.fill()
      }
      // And who was not on it.
      c.strokeStyle = '#1c1c1c'
      c.lineWidth = 7
      c.lineCap = 'round'
      ellipse(c, 398, 292, 11, 11)
      c.stroke()
      c.beginPath()
      c.moveTo(398, 304)
      c.lineTo(404, 340)
      c.lineTo(388, 372)
      c.moveTo(404, 340)
      c.lineTo(424, 364)
      c.moveTo(370, 304)
      c.lineTo(400, 316)
      c.lineTo(428, 300)
      c.stroke()
      const r = rng(6)
      c.fillStyle = 'rgba(28,28,28,0.5)'
      for (let col = 0; col < 3; col++) for (let i = 0; i < 13; i++) c.fillRect(26 + col * 146, 424 + i * 14, (i % 5 === 4 ? 60 : 118) + r() * 14, 5)
      c.fillStyle = 'rgba(0,0,0,0.1)'
      c.fillRect(0, h / 2 - 3, w, 5)
      speckle(c, w, h, 900, '#6b5d2a', 0.03, 0.12, 2, 3)
    }),
  )
}

/** Masking tape with an arrow at its right-hand end: `turn` is which way it points, clockwise from up the screen. */
export function tapeTex(F: Fonts, text: string, turn: number) {
  return tex(
    canvas(512, 96, (c, w, h) => {
      c.fillStyle = '#e9dfb8'
      c.fillRect(0, 12, w, h - 24)
      speckle(c, w, h, 800, '#6b5d2a', 0.04, 0.12, 2, 3)
      label(c, text, w / 2 - 34, h / 2, `44px ${F.marker}`, '#141414', -0.01)
      c.translate(452, h / 2)
      c.rotate(turn)
      c.strokeStyle = '#141414'
      c.lineWidth = 8
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.beginPath()
      c.moveTo(-2, 25)
      c.lineTo(1, -24)
      c.moveTo(-19, -5)
      c.lineTo(1, -25)
      c.lineTo(20, -3)
      c.stroke()
    }),
  )
}

/** An exercise book, shut; drawn so that right is up the slope it makes. */
export function homeworkTex(F: Fonts) {
  return tex(
    canvas(360, 320, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, 0)
      g.addColorStop(0, '#a3242c')
      g.addColorStop(1, '#ff6a58')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      // Its spine, down one side.
      c.fillStyle = 'rgba(90,10,18,0.45)'
      c.fillRect(0, 0, w, 16)
      c.translate(w / 2, h / 2)
      c.rotate(Math.PI / 2)
      c.fillStyle = '#f6f0dc'
      c.fillRect(-104, 30, 208, 96)
      label(c, 'HOMEWORK', 0, 60, `34px ${F.head}`, '#1b1b22')
      label(c, 'not started', 0, 100, `28px ${F.marker}`, '#2a3f9e', -0.03)
      // A way up it, in correction fluid.
      c.strokeStyle = '#fffdf2'
      c.lineWidth = 20
      c.lineJoin = 'round'
      for (const y of [-14, -70]) {
        c.beginPath()
        c.moveTo(-72, y)
        c.lineTo(0, y - 44)
        c.lineTo(72, y)
        c.stroke()
      }
      c.fillStyle = '#fffdf2'
      c.fillRect(-h / 2, -w / 2, h, 9)
    }),
  )
}

export type Foot = { x: number; z: number; w: number; d: number; r: number; round?: boolean; a?: number; hollow?: boolean }

/**
 * What lies on the whole counter at once, so it is one draw: a soft dark band where each thing stands on it, a wiped
 * cloth's sheen, and the front edge worn pale by elbows. Shadows here are hard and point one way; the band is what says
 * a thing touches the counter.
 */
export function counterTex(feet: Foot[], X: number, Z: number, hob: { x: number; z: number; w: number; d: number }) {
  const P = 48
  return tex(
    canvas(X * 2 * P, Z * 2 * P, (c, w, h) => {
      const r = rng(19)
      c.clearRect(0, 0, w, h)
      // The last wipe of the cloth, in long arcs.
      c.lineCap = 'round'
      for (let i = 0; i < 26; i++) {
        const x = r() * w
        const y = r() * h
        const R = 90 + r() * 120
        for (let k = 0; k < 5; k++) {
          c.strokeStyle = `rgba(255,250,225,${0.02 + r() * 0.035})`
          c.lineWidth = 5 + r() * 12
          c.beginPath()
          c.arc(x, y, R + k * 13, 3.5 + r() * 0.2, 5.2 + r() * 0.4)
          c.stroke()
        }
      }
      // Not over the hob, which is glass.
      c.clearRect((hob.x - hob.w / 2 + X) * P, (hob.z - hob.d / 2 + Z) * P, hob.w * P, hob.d * P)
      for (let i = 0; i < 240; i++) {
        c.fillStyle = `rgba(255,248,222,${0.05 + r() * 0.12})`
        ellipse(c, w - 8 - r() * r() * 26, r() * h, 1.5 + r() * 3, 6 + r() * 34)
        c.fill()
      }
      // The gap down behind the fridge.
      c.fillStyle = 'rgba(4,14,22,0.88)'
      c.fillRect(0, h - 0.16 * P, w, P)
      // Drawn off to one side, and only its shadow lands on the canvas: a blur every phone has.
      const far = w * 2 + 200
      c.shadowOffsetX = far
      c.fillStyle = '#000'
      const band = (grow: number, blur: number, a: number) => {
        c.shadowBlur = blur * P
        for (const f of feet) {
          c.shadowColor = `rgba(5,24,40,${a * (f.a ?? 1)})`
          c.save()
          c.translate((f.x + X) * P - far, (f.z + Z) * P)
          c.rotate(-f.r)
          const [fw, fd] = [(f.w + grow * 2) * P, (f.d + grow * 2) * P]
          if (f.round) ellipse(c, 0, 0, fw / 2, fd / 2)
          else {
            c.beginPath()
            c.rect(-fw / 2, -fd / 2, fw, fd)
          }
          c.fill()
          c.restore()
        }
      }
      band(0.1, 0.55, 0.5)
      band(0.04, 0.14, 0.8)
      // And nothing under the things themselves, or it shows through where a ramp is thin and its foot looks like a step.
      c.shadowColor = 'transparent'
      c.shadowOffsetX = 0
      c.globalCompositeOperation = 'destination-out'
      for (const f of feet) {
        if (f.a) continue
        c.save()
        c.translate((f.x + X) * P, (f.z + Z) * P)
        c.rotate(-f.r)
        if (f.round) ellipse(c, 0, 0, (f.w * P) / 2, (f.d * P) / 2)
        else {
          c.beginPath()
          c.rect((-f.w * P) / 2, (-f.d * P) / 2, f.w * P, f.d * P)
        }
        c.fill()
        c.restore()
      }
      // Nothing under the tray's sheet, which lies lower than this does.
      for (const f of feet) if (f.hollow) c.clearRect((f.x - f.w / 2 + X) * P, (f.z - f.d / 2 + Z) * P, f.w * P, f.d * P)
    }),
  )
}
