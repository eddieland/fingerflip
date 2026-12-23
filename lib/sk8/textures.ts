// Every texture in the game, drawn on 2D canvases when it loads: no image
// files. The floorboards, the play rug, the covers of everything lying on the
// floor, and the board's own graphics and grip tape.

import * as THREE from 'three'

export type Fonts = { marker: string; head: string; mono: string }
export type Ctx = CanvasRenderingContext2D

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function canvas(w: number, h: number, draw: (c: Ctx, w: number, h: number) => void) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  draw(cv.getContext('2d')!, w, h)
  return cv
}

let maxAniso = 4
export const setAnisotropy = (n: number) => {
  maxAniso = Math.min(8, n)
}

export function tex(cv: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(cv)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = maxAniso
  return t
}

// ---- shapes a third-grader draws on everything ----

/** A rounded rectangle, or a plain one where the browser has no roundRect. */
export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  if (c.roundRect) c.roundRect(x, y, w, h, r)
  else c.rect(x, y, w, h)
}

export function star(c: Ctx, x: number, y: number, R: number, r: number, n: number, rot = -Math.PI / 2) {
  c.beginPath()
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n
    const d = i % 2 ? r : R
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  c.closePath()
}

function skull(c: Ctx, x: number, y: number, s: number, bone: string, dark: string) {
  c.fillStyle = bone
  c.beginPath()
  c.ellipse(x, y - s * 0.12, s * 0.5, s * 0.46, 0, 0, Math.PI * 2)
  c.fill()
  c.fillRect(x - s * 0.27, y + s * 0.15, s * 0.54, s * 0.3)
  c.fillStyle = dark
  for (const d of [-1, 1]) {
    c.beginPath()
    c.ellipse(x + d * s * 0.2, y - s * 0.1, s * 0.13, s * 0.15, d * 0.3, 0, Math.PI * 2)
    c.fill()
  }
  c.beginPath()
  c.moveTo(x, y + s * 0.04)
  c.lineTo(x - s * 0.06, y + s * 0.17)
  c.lineTo(x + s * 0.06, y + s * 0.17)
  c.fill()
  for (let i = -2; i <= 2; i++) c.fillRect(x + i * s * 0.1 - s * 0.012, y + s * 0.27, s * 0.024, s * 0.18)
}

/** The pointy S. Nobody knows who drew it first. */
function coolS(c: Ctx, x: number, y: number, s: number, color: string) {
  c.strokeStyle = color
  c.lineWidth = s * 0.09
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const u = s * 0.25
  c.beginPath()
  for (const dx of [-u, 0, u]) {
    c.moveTo(x + dx, y - u * 2)
    c.lineTo(x + dx, y - u)
    c.moveTo(x + dx, y + u)
    c.lineTo(x + dx, y + u * 2)
  }
  c.moveTo(x - u, y - u * 2)
  c.lineTo(x, y - u * 3)
  c.lineTo(x + u, y - u * 2)
  c.moveTo(x - u, y + u * 2)
  c.lineTo(x, y + u * 3)
  c.lineTo(x + u, y + u * 2)
  c.moveTo(x - u, y - u)
  c.lineTo(x + u, y + u)
  c.moveTo(x, y - u)
  c.lineTo(x + u * 0.5, y - u * 0.5)
  c.moveTo(x + u, y - u)
  c.lineTo(x + u, y - u)
  c.moveTo(x, y + u)
  c.lineTo(x - u * 0.5, y + u * 0.5)
  c.moveTo(x - u, y + u)
  c.lineTo(x - u, y + u)
  c.moveTo(x + u, y - u)
  c.lineTo(x + u * 0.5, y - u * 0.5)
  c.moveTo(x - u, y + u)
  c.lineTo(x - u * 0.5, y + u * 0.5)
  c.stroke()
}

export function bolt(c: Ctx, x: number, y: number, s: number, rot = 0) {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.beginPath()
  c.moveTo(s * 0.15, -s)
  c.lineTo(-s * 0.45, s * 0.1)
  c.lineTo(-s * 0.05, s * 0.1)
  c.lineTo(-s * 0.2, s)
  c.lineTo(s * 0.45, -s * 0.2)
  c.lineTo(s * 0.05, -s * 0.2)
  c.closePath()
  c.restore()
}

/** A row of flame tongues licking from x toward +x. */
export function flames(c: Ctx, x: number, y: number, len: number, h: number, color: string, seed: number) {
  const r = rng(seed)
  c.fillStyle = color
  c.beginPath()
  c.moveTo(x, y)
  const n = 7
  for (let i = 0; i < n; i++) {
    const y0 = y + (h * i) / n
    const y1 = y + (h * (i + 1)) / n
    const tip = x + len * (0.45 + r() * 0.55) * (1 - Math.abs((i + 0.5) / n - 0.5) * 0.9)
    c.bezierCurveTo(x + len * 0.25, y0, tip - len * 0.3, y0 - h * 0.04, tip, (y0 + y1) / 2 + (r() - 0.5) * h * 0.06)
    c.bezierCurveTo(tip - len * 0.35, y1 - h * 0.02, x + len * 0.2, y1 - h * 0.05, x + len * 0.08, y1)
  }
  c.lineTo(x, y + h)
  c.closePath()
  c.fill()
}

export function checker(c: Ctx, x: number, y: number, w: number, h: number, cols: number, rows: number, a: string, b: string) {
  c.fillStyle = a
  c.fillRect(x, y, w, h)
  c.fillStyle = b
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if ((i + j) % 2) c.fillRect(x + (w * i) / cols, y + (h * j) / rows, w / cols + 0.5, h / rows + 0.5)
}

export function label(c: Ctx, s: string, x: number, y: number, font: string, color: string, rot = 0, align: CanvasTextAlign = 'center', stroke?: string, sw = 6) {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.font = font
  c.textAlign = align
  c.textBaseline = 'middle'
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = sw
    c.lineJoin = 'round'
    c.strokeText(s, 0, 0)
  }
  c.fillStyle = color
  c.fillText(s, 0, 0)
  c.restore()
}

export function speckle(c: Ctx, w: number, h: number, n: number, color: string, a0: number, a1: number, seed: number, size = 1.6) {
  const r = rng(seed)
  c.fillStyle = color
  for (let i = 0; i < n; i++) {
    c.globalAlpha = a0 + r() * (a1 - a0)
    c.fillRect(r() * w, r() * h, r() * size + 0.4, r() * size + 0.4)
  }
  c.globalAlpha = 1
}

function eyeball(c: Ctx, x: number, y: number, s: number) {
  c.fillStyle = '#fff'
  c.beginPath()
  c.arc(x, y, s, 0, 7)
  c.fill()
  c.fillStyle = '#d11'
  c.beginPath()
  c.arc(x + s * 0.2, y, s * 0.5, 0, 7)
  c.fill()
  c.fillStyle = '#000'
  c.beginPath()
  c.arc(x + s * 0.28, y, s * 0.24, 0, 7)
  c.fill()
}

// ---- the floor ----

export function floorMaps() {
  const S = 2048
  const cols = 14
  const pw = S / cols
  const r = rng(2003)
  const boards: { x: number; y: number; h: number; l: number }[] = []
  for (let i = 0; i < cols; i++) {
    let y = 0
    while (y < S) {
      let h = 500 + r() * 700
      if (S - (y + h) < 360) h = S - y
      boards.push({ x: i * pw, y, h, l: r() })
      y += h
    }
  }
  const map = canvas(S, S, (c) => {
    for (const b of boards) {
      const hue = 24 + b.l * 9
      const lit = 30 + ((b.l * 7919) % 1) * 15
      c.fillStyle = `hsl(${hue} ${42 + b.l * 14}% ${lit}%)`
      c.fillRect(b.x, b.y, pw, b.h)
      // Grain: long streaks, a few of them wandering.
      for (let k = 0; k < 46; k++) {
        const gx = b.x + r() * pw
        c.strokeStyle = r() < 0.6 ? `rgba(40,18,4,${0.05 + r() * 0.12})` : `rgba(255,214,150,${0.04 + r() * 0.08})`
        c.lineWidth = 0.6 + r() * 2.2
        c.beginPath()
        c.moveTo(gx, b.y)
        const bend = (r() - 0.5) * 16
        c.bezierCurveTo(gx + bend, b.y + b.h * 0.3, gx - bend, b.y + b.h * 0.7, gx + (r() - 0.5) * 8, b.y + b.h)
        c.stroke()
      }
      if (r() < 0.3) {
        const kx = b.x + pw * (0.25 + r() * 0.5)
        const ky = b.y + b.h * (0.2 + r() * 0.6)
        for (let k = 5; k > 0; k--) {
          c.strokeStyle = `rgba(30,12,2,${0.1 + (5 - k) * 0.07})`
          c.lineWidth = 2
          c.beginPath()
          c.ellipse(kx, ky, k * 3.2, k * 6, 0, 0, 7)
          c.stroke()
        }
      }
    }
    c.fillStyle = 'rgba(12,5,1,0.8)'
    for (const b of boards) {
      c.fillRect(b.x - 1.5, b.y, 3, b.h)
      c.fillRect(b.x, b.y - 1.5, pw, 3)
    }
  })
  const R = 1024
  const k = R / S
  const rough = canvas(R, R, (c) => {
    for (const b of boards) {
      const v = Math.round(255 * (0.3 + ((b.l * 104729) % 1) * 0.22))
      c.fillStyle = `rgb(${v},${v},${v})`
      c.fillRect(b.x * k, b.y * k, pw * k + 1, b.h * k + 1)
    }
    // Scuffs where the finish has gone dull.
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.08})`
      c.beginPath()
      c.ellipse(r() * R, r() * R, 6 + r() * 50, 3 + r() * 16, r() * 3, 0, 7)
      c.fill()
    }
    c.fillStyle = '#ddd'
    for (const b of boards) {
      c.fillRect(b.x * k - 1, b.y * k, 2, b.h * k)
      c.fillRect(b.x * k, b.y * k - 1, pw * k, 2)
    }
  })
  const height = canvas(R, R, (c) => {
    c.fillStyle = '#808080'
    c.fillRect(0, 0, R, R)
    for (const b of boards) {
      for (let j = 0; j < 14; j++) {
        c.strokeStyle = `rgba(${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 255},0,0)`
        c.strokeStyle = r() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)'
        c.lineWidth = 1 + r() * 2
        const gx = (b.x + r() * pw) * k
        c.beginPath()
        c.moveTo(gx, b.y * k)
        c.lineTo(gx + (r() - 0.5) * 4, (b.y + b.h) * k)
        c.stroke()
      }
    }
    c.fillStyle = '#202020'
    for (const b of boards) {
      c.fillRect(b.x * k - 1.5, b.y * k, 3, b.h * k)
      c.fillRect(b.x * k, b.y * k - 1.5, pw * k, 3)
    }
  })
  const out = [tex(map), tex(rough, false), tex(normalFrom(height, 2.2), false)]
  for (const t of out) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(36 / 12, 26 / 12)
  }
  return { map: out[0], roughnessMap: out[1], normalMap: out[2] }
}

/** A tangent-space normal map from a greyscale height canvas (wrapping at the edges). */
function normalFrom(src: HTMLCanvasElement, strength: number) {
  const w = src.width
  const h = src.height
  const data = src.getContext('2d')!.getImageData(0, 0, w, h).data
  return canvas(w, h, (c) => {
    const img = c.createImageData(w, h)
    const at = (x: number, y: number) => data[(((y + h) % h) * w + ((x + w) % w)) * 4]
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = ((at(x + 1, y) - at(x - 1, y)) / 255) * strength
        const dy = ((at(x, y + 1) - at(x, y - 1)) / 255) * strength
        const l = 1 / Math.hypot(dx, dy, 1)
        const i = (y * w + x) * 4
        img.data[i] = (-dx * l * 0.5 + 0.5) * 255
        img.data[i + 1] = (dy * l * 0.5 + 0.5) * 255
        img.data[i + 2] = (l * 0.5 + 0.5) * 255
        img.data[i + 3] = 255
      }
    }
    c.putImageData(img, 0, 0)
  })
}

/** The town-map play rug: roads to drive toy cars on, and to land tricks on. */
export function rugTex(F: Fonts) {
  const W = 768
  const H = 1286
  return tex(
    canvas(W, H, (c) => {
      const r = rng(77)
      c.fillStyle = '#4f9a3e'
      c.fillRect(0, 0, W, H)
      // Blocks of colour between the roads.
      const lots: [number, number, number, number, string][] = [
        [60, 60, 250, 300, '#62b04a'],
        [430, 60, 280, 240, '#d9c58a'],
        [60, 480, 220, 300, '#7fc6e8'],
        [450, 430, 260, 360, '#62b04a'],
        [60, 900, 260, 320, '#c9b79a'],
        [450, 920, 260, 300, '#62b04a'],
      ]
      for (const [x, y, w, h, col] of lots) {
        c.fillStyle = col
        c.fillRect(x, y, w, h)
      }
      // Roads.
      const road = (pts: [number, number][], closed = false) => {
        for (const [lw, col, dash] of [
          [64, '#e8e2d2', []],
          [54, '#5b5f66', []],
          [3, '#f4d23c', [16, 14]],
        ] as [number, string, number[]][]) {
          c.strokeStyle = col
          c.lineWidth = lw
          c.setLineDash(dash)
          c.lineJoin = 'round'
          c.beginPath()
          pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
          if (closed) c.closePath()
          c.stroke()
        }
        c.setLineDash([])
      }
      road([[28, 28], [W - 28, 28], [W - 28, H - 28], [28, H - 28]], true)
      road([[28, 400], [W - 28, 400]])
      road([[28, 850], [W - 28, 850]])
      road([[370, 28], [370, H - 28]])
      // A pond, a park, and the places a kid needs.
      c.fillStyle = '#3f8fd0'
      c.beginPath()
      c.ellipse(170, 630, 80, 110, 0.2, 0, 7)
      c.fill()
      c.strokeStyle = '#bfe6ff'
      c.lineWidth = 4
      c.stroke()
      const building = (x: number, y: number, w: number, h: number, col: string, name: string) => {
        c.fillStyle = 'rgba(0,0,0,0.18)'
        c.fillRect(x + 6, y + 6, w, h)
        c.fillStyle = col
        c.fillRect(x, y, w, h)
        c.strokeStyle = 'rgba(0,0,0,0.35)'
        c.lineWidth = 3
        c.strokeRect(x, y, w, h)
        label(c, name, x + w / 2, y + h / 2, `${Math.min(30, (w / name.length) * 1.5)}px ${F.head}`, '#fff', 0, 'center', 'rgba(0,0,0,0.5)', 5)
      }
      building(470, 90, 200, 80, '#d6402b', 'SK8 SHOP')
      building(470, 195, 90, 80, '#e8922a', 'PIZZA')
      building(580, 195, 90, 80, '#7a4bc4', 'ARCADE')
      building(90, 95, 190, 100, '#2f6fd0', 'SKOOL')
      building(85, 930, 100, 90, '#d6402b', 'FIRE')
      building(200, 930, 100, 90, '#e9e9e9', 'H')
      building(85, 1100, 215, 90, '#3a3f4a', 'MEGA MART')
      // Trees.
      for (const [x0, y0, w0, h0] of [
        [450, 430, 260, 360],
        [60, 220, 250, 130],
        [450, 920, 260, 300],
      ]) {
        for (let i = 0; i < 22; i++) {
          const tx = x0 + 20 + r() * (w0 - 40)
          const ty = y0 + 20 + r() * (h0 - 40)
          c.fillStyle = `hsl(${105 + r() * 30} 50% ${22 + r() * 12}%)`
          c.beginPath()
          c.arc(tx, ty, 9 + r() * 9, 0, 7)
          c.fill()
        }
      }
      // The skatepark, obviously.
      c.fillStyle = '#b9bcc2'
      c.fillRect(480, 960, 200, 220)
      c.strokeStyle = '#7d8087'
      c.lineWidth = 5
      c.strokeRect(480, 960, 200, 220)
      c.beginPath()
      c.ellipse(580, 1040, 60, 40, 0, 0, 7)
      c.stroke()
      c.strokeRect(520, 1110, 120, 36)
      label(c, 'SKATE PARK', 580, 1165, `20px ${F.head}`, '#3b3d42')
      // Woven pile and a worn border.
      speckle(c, W, H, 60000, '#000', 0.02, 0.09, 5, 2.4)
      speckle(c, W, H, 30000, '#fff', 0.02, 0.07, 6, 2.4)
      c.strokeStyle = '#27457e'
      c.lineWidth = 14
      c.strokeRect(0, 0, W, H)
    }),
  )
}

// ---- things lying on the floor ----

const paper = (c: Ctx, w: number, h: number, seed: number) => {
  c.fillStyle = '#f6f1e3'
  c.fillRect(0, 0, w, h)
  speckle(c, w, h, 600, '#8a7', 0.03, 0.08, seed, 3)
}

/** Moulded plastic for the toy ramp set: chevrons point up the slope, a sticker on the box. */
export function toyTex(F: Fonts, color: string, kind: 'ramp' | 'box' | 'quarter') {
  return tex(
    canvas(512, 512, (c, w, h) => {
      c.fillStyle = color
      c.fillRect(0, 0, w, h)
      // A lip moulded round the edge, and ribs for grip.
      c.strokeStyle = 'rgba(0,0,0,0.22)'
      c.lineWidth = 10
      c.strokeRect(14, 14, w - 28, h - 28)
      c.strokeStyle = 'rgba(255,255,255,0.28)'
      c.lineWidth = 3
      c.strokeRect(22, 22, w - 44, h - 44)
      if (kind === 'box') {
        c.fillStyle = 'rgba(0,0,0,0.12)'
        for (let y = 60; y < h - 40; y += 26) c.fillRect(50, y, w - 100, 6)
        c.save()
        c.translate(256, 256)
        c.rotate(Math.PI / 2 - 0.06)
        c.fillStyle = '#fff'
        c.beginPath()
        rr(c, -150, -62, 300, 124, 18)
        c.fill()
        c.fillStyle = '#111'
        c.beginPath()
        rr(c, -140, -52, 280, 104, 12)
        c.fill()
        label(c, 'X-TREME', 0, -18, `54px ${F.head}`, '#ffe600')
        label(c, 'FINGER PARK · SET 3', 0, 28, `22px ${F.head}`, '#fff')
        c.restore()
      } else {
        // The image's right-hand side is the top of the ramp.
        c.strokeStyle = 'rgba(0,0,0,0.2)'
        c.lineWidth = 16
        c.lineJoin = 'miter'
        for (let x = 70; x < w - 60; x += kind === 'quarter' ? 64 : 84) {
          c.beginPath()
          c.moveTo(x, 70)
          c.lineTo(x + 46, h / 2)
          c.lineTo(x, h - 70)
          c.stroke()
        }
        c.fillStyle = 'rgba(255,255,255,0.5)'
        for (const y of [40, h - 40]) for (const x of [40, w - 40]) {
          c.beginPath()
          c.arc(x, y, 9, 0, 7)
          c.fill()
        }
      }
      speckle(c, w, h, 2500, '#fff', 0.02, 0.07, 17, 2)
    }),
  )
}

export function pizzaTex(F: Fonts) {
  return tex(
    canvas(512, 512, (c, w, h) => {
      c.fillStyle = '#efe9dc'
      c.fillRect(0, 0, w, h)
      speckle(c, w, h, 3000, '#7a6a50', 0.03, 0.1, 11, 3)
      c.strokeStyle = '#c8281e'
      c.lineWidth = 10
      c.strokeRect(22, 22, w - 44, h - 44)
      checker(c, 40, 40, w - 80, 36, 18, 2, '#c8281e', '#efe9dc')
      checker(c, 40, h - 76, w - 80, 36, 18, 2, '#c8281e', '#efe9dc')
      // A pizza with a slice gone.
      c.fillStyle = '#d9a14a'
      c.beginPath()
      c.moveTo(256, 250)
      c.arc(256, 250, 118, 0.5, Math.PI * 2 - 0.1)
      c.fill()
      c.fillStyle = '#e8c23c'
      c.beginPath()
      c.moveTo(256, 250)
      c.arc(256, 250, 100, 0.5, Math.PI * 2 - 0.1)
      c.fill()
      const r = rng(4)
      c.fillStyle = '#b3261c'
      for (let i = 0; i < 13; i++) {
        const a = 0.7 + r() * 5.2
        const d = 20 + r() * 66
        c.beginPath()
        c.arc(256 + Math.cos(a) * d, 250 + Math.sin(a) * d, 13, 0, 7)
        c.fill()
      }
      label(c, 'HOT & FRESH', 256, 110, `44px ${F.head}`, '#c8281e')
      label(c, "RADICAL RAY'S PIZZA", 256, 408, `38px ${F.head}`, '#1c6a2c')
      label(c, 'party size · extra cheese', 256, 372, `20px ${F.marker}`, '#c8281e')
      // Grease.
      c.fillStyle = 'rgba(160,120,40,0.16)'
      c.beginPath()
      c.ellipse(120, 330, 40, 26, 0.4, 0, 7)
      c.fill()
    }),
  )
}

export function cardboardTex(F: Fonts, word: string, seed: number) {
  return tex(
    canvas(512, 512, (c, w, h) => {
      const r = rng(seed)
      c.fillStyle = '#b58a55'
      c.fillRect(0, 0, w, h)
      // Corrugation showing through.
      for (let x = 0; x < w; x += 9) {
        c.fillStyle = `rgba(70,40,10,${0.05 + r() * 0.06})`
        c.fillRect(x, 0, 4, h)
      }
      speckle(c, w, h, 5000, '#3a2208', 0.03, 0.1, seed, 3)
      // Duct tape holding it together.
      for (const [x, y, tw, th, rot] of [
        [40, 250, 430, 46, 0.03],
        [250, 30, 46, 450, -0.02],
      ]) {
        c.save()
        c.translate(x, y)
        c.rotate(rot)
        c.fillStyle = '#9aa0a6'
        c.fillRect(0, 0, tw, th)
        c.fillStyle = 'rgba(255,255,255,0.18)'
        c.fillRect(0, 2, tw, 5)
        for (let i = 0; i < 40; i++) {
          c.fillStyle = `rgba(0,0,0,${r() * 0.08})`
          if (tw > th) c.fillRect((i * tw) / 40, 0, 2, th)
          else c.fillRect(0, (i * th) / 40, tw, 2)
        }
        c.restore()
      }
      label(c, word, 256, 130, `76px ${F.marker}`, '#141414', -0.08)
      coolS(c, 410, 400, 90, '#141414')
      c.fillStyle = '#141414'
      bolt(c, 130, 410, 70, 0.4)
      c.fill()
    }),
  )
}

export function binderTex(F: Fonts) {
  return tex(
    canvas(512, 512, (c, w, h) => {
      c.fillStyle = '#1d4fb8'
      c.fillRect(0, 0, w, h)
      const g = c.createLinearGradient(0, 0, w, h)
      g.addColorStop(0, 'rgba(255,255,255,0.14)')
      g.addColorStop(1, 'rgba(0,0,0,0.2)')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      c.strokeStyle = 'rgba(0,0,0,0.3)'
      c.lineWidth = 3
      c.strokeRect(14, 14, w - 28, h - 28)
      // Stickers, slapped on crooked.
      c.save()
      c.translate(140, 150)
      c.rotate(-0.2)
      c.fillStyle = '#111'
      star(c, 0, 0, 96, 70, 14)
      c.fill()
      c.fillStyle = '#ffe600'
      star(c, 0, 0, 86, 62, 14)
      c.fill()
      label(c, 'SK8', 0, 0, `72px ${F.head}`, '#e3202a', 0, 'center', '#111', 8)
      c.restore()
      c.save()
      c.translate(370, 330)
      c.rotate(0.15)
      c.fillStyle = '#f4f4f4'
      c.beginPath()
      c.arc(0, 0, 84, 0, 7)
      c.fill()
      skull(c, 0, 4, 110, '#111', '#f4f4f4')
      c.restore()
      c.save()
      c.translate(360, 110)
      c.rotate(0.1)
      checker(c, -90, -28, 180, 56, 8, 2, '#111', '#fff')
      c.restore()
      c.fillStyle = '#ff6a00'
      bolt(c, 120, 380, 80, 0.3)
      c.fill()
      c.strokeStyle = '#111'
      c.lineWidth = 6
      c.stroke()
      // Sharpie.
      label(c, "EDDIE'S", 250, 240, `46px ${F.marker}`, '#0b0b0b', -0.06)
      label(c, 'KEEP OUT!!', 150, 470, `34px ${F.marker}`, '#0b0b0b', 0.04)
      coolS(c, 450, 460, 60, '#0b0b0b')
    }),
  )
}

export function notebookTex(F: Fonts) {
  return tex(
    canvas(512, 512, (c, w, h) => {
      const r = rng(31)
      c.fillStyle = '#111'
      c.fillRect(0, 0, w, h)
      // Composition-book marble.
      c.fillStyle = '#f2f2f2'
      for (let i = 0; i < 2600; i++) {
        c.beginPath()
        c.ellipse(r() * w, r() * h, 1 + r() * 6, 1 + r() * 3, r() * 3, 0, 7)
        c.fill()
      }
      c.fillStyle = '#111'
      c.fillRect(0, 0, 50, h)
      c.fillStyle = '#f6f6f0'
      c.fillRect(130, 150, 300, 190)
      c.strokeStyle = '#111'
      c.lineWidth = 5
      c.strokeRect(140, 160, 280, 170)
      label(c, 'COMPOSITION', 280, 190, `30px ${F.head}`, '#111')
      label(c, 'Eddie J.', 280, 240, `38px ${F.marker}`, '#1b3fae', -0.03)
      label(c, 'Rm 12 · 3rd grade', 280, 285, `26px ${F.marker}`, '#1b3fae', 0.02)
      label(c, 'TOP SECRET TRICK LIST', 280, 400, `26px ${F.marker}`, '#ffe600', -0.04, 'center', '#111', 6)
    }),
  )
}

const bookCover = (F: Fonts, bg: string, fg: string, title: string, sub: string, art: (c: Ctx) => void) =>
  tex(
    canvas(512, 512, (c, w, h) => {
      c.fillStyle = bg
      c.fillRect(0, 0, w, h)
      const g = c.createLinearGradient(0, 0, w, 0)
      g.addColorStop(0, 'rgba(0,0,0,0.35)')
      g.addColorStop(0.06, 'rgba(0,0,0,0)')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      art(c)
      label(c, title, 256, 120, `90px ${F.head}`, fg, 0, 'center', 'rgba(0,0,0,0.4)', 8)
      label(c, sub, 256, 440, `28px ${F.head}`, fg)
      speckle(c, w, h, 900, '#fff', 0.02, 0.08, 3, 4)
    }),
  )

export function bookTex(F: Fonts, which: 'math' | 'science' | 'spelling' | 'spooky') {
  if (which === 'math')
    return bookCover(F, '#c23a1e', '#ffe9b0', 'MATH', 'GRADE 3 · STUDENT EDITION', (c) => {
      c.strokeStyle = '#ffe9b0'
      c.lineWidth = 10
      c.strokeRect(150, 200, 90, 90)
      c.beginPath()
      c.arc(330, 250, 55, 0, 7)
      c.stroke()
      c.beginPath()
      c.moveTo(200, 400)
      c.lineTo(260, 310)
      c.lineTo(320, 400)
      c.closePath()
      c.stroke()
    })
  if (which === 'science')
    return bookCover(F, '#1f7a5a', '#eafff2', 'SCIENCE', 'EXPLORING OUR WORLD', (c) => {
      c.strokeStyle = '#eafff2'
      c.lineWidth = 8
      for (const a of [0, 1.05, 2.1]) {
        c.beginPath()
        c.ellipse(256, 280, 120, 44, a, 0, 7)
        c.stroke()
      }
      c.fillStyle = '#ffd23c'
      c.beginPath()
      c.arc(256, 280, 22, 0, 7)
      c.fill()
    })
  if (which === 'spelling')
    return bookCover(F, '#2f58c9', '#fff', 'SPELL!', 'WORDS FOR WINNERS · LEVEL C', (c) => {
      c.fillStyle = '#ffd23c'
      star(c, 256, 285, 110, 50, 5)
      c.fill()
    })
  return bookCover(F, '#2a1247', '#9dff3a', 'SPOOKY', 'TALES TO READ UNDER THE COVERS #27', (c) => {
    c.fillStyle = '#ffd23c'
    c.beginPath()
    c.arc(256, 290, 90, 0, 7)
    c.fill()
    skull(c, 256, 290, 130, '#f2f2f2', '#2a1247')
  })
}

/** Page edges for the sides of a book (tile it once per book in a stack). */
export function pagesTex() {
  const t = tex(
    canvas(64, 64, (c, w, h) => {
      c.fillStyle = '#ece5d2'
      c.fillRect(0, 0, w, h)
      for (let y = 8; y < h - 8; y += 2) {
        c.fillStyle = `rgba(90,70,40,${0.08 + ((y * 37) % 7) * 0.02})`
        c.fillRect(0, y, w, 1)
      }
      c.fillStyle = '#2b2b33'
      c.fillRect(0, 0, w, 7)
      c.fillRect(0, h - 7, w, 7)
    }),
  )
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

export function magTex(F: Fonts, which: 0 | 1) {
  return tex(
    canvas(512, 660, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h)
      if (which === 0) {
        g.addColorStop(0, '#ff7a1a')
        g.addColorStop(1, '#d1123a')
      } else {
        g.addColorStop(0, '#19c8e6')
        g.addColorStop(1, '#2a2f9e')
      }
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      // The cover shot: a board mid-flip against a sunburst.
      c.save()
      c.translate(256, 370)
      c.fillStyle = 'rgba(255,255,255,0.16)'
      for (let i = 0; i < 12; i++) {
        c.rotate(Math.PI / 6)
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(-50, -520)
        c.lineTo(50, -520)
        c.fill()
      }
      c.rotate(-0.5)
      c.fillStyle = '#111'
      c.beginPath()
      rr(c, -150, -34, 300, 68, 34)
      c.fill()
      c.fillStyle = which === 0 ? '#ffe600' : '#ff3d8b'
      c.beginPath()
      rr(c, -140, -26, 280, 52, 26)
      c.fill()
      c.fillStyle = '#eee'
      for (const x of [-96, 96]) for (const y of [-44, 44]) c.fillRect(x - 16, y - 9, 32, 18)
      c.restore()
      label(c, which === 0 ? 'GNAR' : 'SLAMMED', 256, 92, `${which === 0 ? 170 : 118}px ${F.head}`, '#fff', 0, 'center', '#111', 12)
      label(c, which === 0 ? 'SKATE MAG' : 'THE ZINE FOR GROMS', 256, 180, `30px ${F.head}`, '#111')
      label(c, '101 TRICK TIPS!', 130, 560, `34px ${F.head}`, '#ffe600', -0.06, 'center', '#111', 8)
      label(c, 'IS YOUR MOM', 390, 540, `28px ${F.head}`, '#fff', 0.05, 'center', '#111', 7)
      label(c, 'A POSER?', 390, 576, `36px ${F.head}`, '#fff', 0.05, 'center', '#111', 7)
      c.fillStyle = '#ffe600'
      star(c, 430, 250, 62, 46, 12)
      c.fill()
      label(c, 'FREE', 430, 240, `24px ${F.head}`, '#d1123a')
      label(c, 'STICKERS', 430, 262, `18px ${F.head}`, '#d1123a')
      label(c, which === 0 ? 'JUNE 2003 · $3.99' : 'SUMMER 03 · $2.50', 256, 632, `20px ${F.mono}`, '#fff')
    }),
  )
}

export function vhsTex(F: Fonts, which: 0 | 1) {
  return tex(
    canvas(512, 284, (c, w, h) => {
      c.fillStyle = '#17171a'
      c.fillRect(0, 0, w, h)
      speckle(c, w, h, 1500, '#fff', 0.01, 0.05, 8, 2)
      // Reel windows.
      c.fillStyle = '#2c2c33'
      c.beginPath()
      rr(c, 70, 150, 372, 104, 12)
      c.fill()
      for (const x of [165, 347]) {
        c.fillStyle = '#0b0b0d'
        c.beginPath()
        c.arc(x, 202, 40, 0, 7)
        c.fill()
        c.fillStyle = '#e8e8e8'
        c.beginPath()
        c.arc(x, 202, 17, 0, 7)
        c.fill()
      }
      // The label, written on, crossed out, written on again.
      c.fillStyle = '#f3efe2'
      c.fillRect(46, 26, 420, 98)
      c.fillStyle = which === 0 ? '#e3202a' : '#2f58c9'
      c.fillRect(46, 26, 420, 14)
      if (which === 0) {
        label(c, 'SK8 VID #3', 256, 70, `44px ${F.marker}`, '#111', -0.02)
        label(c, 'DO NOT TAPE OVER!!!', 256, 106, `24px ${F.marker}`, '#c1121c', 0.01)
      } else {
        label(c, 'cartoons', 180, 66, `30px ${F.marker}`, '#777', 0)
        c.strokeStyle = '#111'
        c.lineWidth = 4
        c.beginPath()
        c.moveTo(100, 70)
        c.lineTo(262, 62)
        c.stroke()
        label(c, 'BAILS + SLAMS 03', 256, 102, `32px ${F.marker}`, '#111', -0.02)
      }
    }),
  )
}

export function jewelTex(F: Fonts, which: number) {
  return tex(
    canvas(256, 226, (c, w, h) => {
      const bg = ['#0e0e12', '#f4f1e6', '#16324f'][which % 3]
      c.fillStyle = bg
      c.fillRect(0, 0, w, h)
      if (which % 3 === 0) {
        c.fillStyle = '#e3202a'
        star(c, 138, 113, 86, 36, 5)
        c.fill()
        label(c, 'LOUD', 138, 40, `36px ${F.head}`, '#fff')
        label(c, 'FAST SONGS FOR SHORT KIDS', 138, 200, `13px ${F.mono}`, '#fff')
      } else if (which % 3 === 1) {
        // A burned CD in a clear case.
        c.fillStyle = '#cfd4da'
        c.beginPath()
        c.arc(138, 113, 96, 0, 7)
        c.fill()
        c.fillStyle = bg
        c.beginPath()
        c.arc(138, 113, 16, 0, 7)
        c.fill()
        label(c, 'SK8 MIX', 138, 78, `28px ${F.marker}`, '#111', -0.1)
        label(c, 'vol. 2', 150, 150, `24px ${F.marker}`, '#111', -0.1)
      } else {
        checker(c, 30, 20, 216, 186, 6, 6, '#16324f', '#ffe600')
        label(c, 'SKA', 138, 113, `80px ${F.head}`, '#fff', -0.1, 'center', '#111', 10)
      }
      // The hinge strip and a glint.
      c.fillStyle = 'rgba(20,20,24,0.9)'
      c.fillRect(0, 0, 22, h)
      c.fillStyle = 'rgba(255,255,255,0.1)'
      c.beginPath()
      c.moveTo(60, 0)
      c.lineTo(120, 0)
      c.lineTo(40, h)
      c.lineTo(0, h)
      c.fill()
    }),
  )
}

export function shoeboxTex(F: Fonts, lid: boolean) {
  return tex(
    canvas(512, lid ? 316 : 300, (c, w, h) => {
      if (lid) {
        // Upside down: bare cardboard, with a rule written in it.
        c.fillStyle = '#a98352'
        c.fillRect(0, 0, w, h)
        speckle(c, w, h, 3000, '#3a2208', 0.03, 0.1, 9, 3)
        c.strokeStyle = 'rgba(60,35,10,0.5)'
        c.lineWidth = 12
        c.strokeRect(6, 6, w - 12, h - 12)
        label(c, 'MANUAL PAD', 256, 130, `60px ${F.marker}`, '#141414', -0.03)
        label(c, 'no posers', 256, 220, `36px ${F.marker}`, '#141414', 0.03)
        return
      }
      c.fillStyle = '#16161a'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#ff5a00'
      c.fillRect(0, h * 0.62, w, h * 0.38)
      label(c, 'CHUNK', 256, 96, `120px ${F.head}`, '#ff5a00', -0.04, 'center', '#fff', 8)
      label(c, 'FAT TONGUE SKATE SHOES', 256, 232, `30px ${F.head}`, '#16161a')
      label(c, 'YOUTH SIZE 4 · BLK/GUM', 256, 268, `20px ${F.mono}`, '#16161a')
    }),
  )
}

/** A can's label, wrapped round it. */
export function canTex(F: Fonts, which: number) {
  return tex(
    canvas(512, 256, (c, w, h) => {
      const [a, b, name, sub] = [
        ['#0a8f3c', '#d8ff2a', 'VOLT', 'CITRUS BLAST'],
        ['#12122a', '#ff2a6d', 'BLAST!', 'EXTREME COLA'],
        ['#d61f26', '#ffffff', 'RAD', 'CHERRY SODA'],
      ][which % 3]
      c.fillStyle = a
      c.fillRect(0, 0, w, h)
      c.fillStyle = b
      for (let i = 0; i < 2; i++) {
        bolt(c, 128 + i * 256, 128, 110, 0.2)
        c.fill()
      }
      for (let i = 0; i < 2; i++) label(c, name, 128 + i * 256, 118, `86px ${F.head}`, '#fff', -0.12, 'center', '#111', 10)
      for (let i = 0; i < 2; i++) label(c, sub, 128 + i * 256, 196, `20px ${F.head}`, '#fff')
      c.fillStyle = '#c9ced4'
      c.fillRect(0, 0, w, 14)
      c.fillRect(0, h - 14, w, 14)
    }),
  )
}

export function canTopTex() {
  return tex(
    canvas(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 4, 64, 64, 64)
      g.addColorStop(0, '#f0f3f6')
      g.addColorStop(0.8, '#aeb5bd')
      g.addColorStop(1, '#7d848c')
      c.fillStyle = g
      c.fillRect(0, 0, 128, 128)
      c.strokeStyle = '#6e757d'
      c.lineWidth = 3
      c.beginPath()
      c.arc(64, 64, 50, 0, 7)
      c.stroke()
      c.fillStyle = '#1d1f22'
      c.beginPath()
      c.ellipse(64, 80, 15, 20, 0, 0, 7)
      c.fill()
      c.fillStyle = '#d5dade'
      c.beginPath()
      rr(c, 52, 30, 24, 44, 10)
      c.fill()
      c.stroke()
    }),
  )
}

export function discmanTex(F: Fonts) {
  return tex(
    canvas(256, 256, (c) => {
      const g = c.createRadialGradient(100, 90, 10, 128, 128, 128)
      g.addColorStop(0, '#5a8fe6')
      g.addColorStop(1, '#1b3a86')
      c.fillStyle = g
      c.fillRect(0, 0, 256, 256)
      c.fillStyle = 'rgba(10,14,30,0.75)'
      c.beginPath()
      c.arc(128, 128, 86, 0, 7)
      c.fill()
      // The disc through the window.
      if (c.createConicGradient) {
        const cg = c.createConicGradient(0.6, 128, 128)
        for (let i = 0; i <= 12; i++) cg.addColorStop(i / 12, `hsl(${(i * 60) % 360} 80% ${i % 2 ? 62 : 78}%)`)
        c.fillStyle = cg
      } else c.fillStyle = '#cfd6e6'
      c.beginPath()
      c.arc(128, 128, 78, 0, 7)
      c.fill()
      c.fillStyle = '#0e1220'
      c.beginPath()
      c.arc(128, 128, 20, 0, 7)
      c.fill()
      label(c, 'ANTI-SKIP 45 SEC', 128, 236, `13px ${F.mono}`, '#dfe9ff')
      label(c, 'DISC-GO', 128, 20, `16px ${F.head}`, '#dfe9ff')
    }),
  )
}

export function rulerTex(F: Fonts, inches: number) {
  const W = inches > 12 ? 2048 : 1024
  return tex(
    canvas(W, 64, (c, w, h) => {
      c.fillStyle = '#e3b65a'
      c.fillRect(0, 0, w, h)
      const r = rng(inches)
      for (let i = 0; i < 80; i++) {
        c.fillStyle = `rgba(120,70,10,${0.04 + r() * 0.08})`
        c.fillRect(0, r() * h, w, 1 + r() * 2)
      }
      c.fillStyle = '#2b1c06'
      const per = (w - 20) / inches
      for (let i = 0; i <= inches * 8; i++) {
        const x = 10 + (i * per) / 8
        const len = i % 8 === 0 ? 30 : i % 4 === 0 ? 20 : i % 2 === 0 ? 13 : 8
        c.fillRect(x - 1, 0, 2, len)
      }
      for (let i = 1; i < inches; i++) label(c, String(i), 10 + i * per, 44, `22px ${F.head}`, '#2b1c06')
      if (inches > 12) label(c, "MILLER'S HARDWARE · MEASURE TWICE", w / 2, 52, `13px ${F.mono}`, '#7a1c10')
    }),
  )
}

/** Notebook paper, three ways. Transparent outside the sheet, so it lies on the floor as a decal. */
export function sheetTex(F: Fonts, which: number) {
  return tex(
    canvas(384, 496, (c, w, h) => {
      paper(c, w, h, which + 20)
      c.strokeStyle = 'rgba(70,120,220,0.45)'
      c.lineWidth = 1.5
      for (let y = 70; y < h; y += 24) {
        c.beginPath()
        c.moveTo(0, y)
        c.lineTo(w, y)
        c.stroke()
      }
      c.strokeStyle = 'rgba(230,60,60,0.6)'
      c.beginPath()
      c.moveTo(50, 0)
      c.lineTo(50, h)
      c.stroke()
      c.fillStyle = 'rgba(0,0,0,0.5)'
      for (const y of [60, 248, 436]) {
        c.beginPath()
        c.arc(24, y, 9, 0, 7)
        c.fill()
      }
      const ink = '#243b8f'
      if (which === 0) {
        label(c, 'Spelling Test', 200, 40, `30px ${F.marker}`, ink)
        const words = ['1. becuase', '2. friend', '3. skatebord', '4. tommorow', '5. awesome', '6. definately']
        words.forEach((s, i) => label(c, s, 70, 100 + i * 48, `26px ${F.marker}`, ink, 0, 'left'))
        label(c, '2/6', 300, 110, `60px ${F.marker}`, '#d1121c', -0.2)
        label(c, 'see me', 300, 170, `30px ${F.marker}`, '#d1121c', -0.2)
      } else if (which === 1) {
        label(c, 'TRICKS I CAN DO', 200, 40, `28px ${F.marker}`, ink)
        const list = ['ollie (kinda)', 'kickflip!!!', 'shove-it', 'grind the ruler', '900 (soon)']
        list.forEach((s, i) => label(c, `☐ ${s}`, 70, 100 + i * 48, `26px ${F.marker}`, ink, 0, 'left'))
        coolS(c, 300, 400, 100, ink)
      } else {
        // A drawing of the dream ramp.
        label(c, 'MY RAMP (ask dad)', 200, 40, `28px ${F.marker}`, ink)
        c.strokeStyle = ink
        c.lineWidth = 4
        c.beginPath()
        c.moveTo(60, 380)
        c.lineTo(60, 200)
        c.quadraticCurveTo(70, 370, 190, 380)
        c.lineTo(230, 380)
        c.quadraticCurveTo(340, 370, 350, 200)
        c.lineTo(350, 380)
        c.closePath()
        c.stroke()
        label(c, '100 feet', 205, 420, `24px ${F.marker}`, ink)
        c.fillStyle = '#d1121c'
        flames(c, 240, 130, 90, 60, '#e8541a', 3)
      }
    }),
  )
}

/** Stickers stuck to the floorboards (mom is going to be so mad). */
export function stickerTex(F: Fonts, which: number) {
  return tex(
    canvas(256, 256, (c) => {
      c.clearRect(0, 0, 256, 256)
      if (which === 0) {
        c.fillStyle = '#fff'
        star(c, 128, 128, 124, 92, 16)
        c.fill()
        c.fillStyle = '#e3202a'
        star(c, 128, 128, 112, 82, 16)
        c.fill()
        label(c, 'RAD', 128, 128, `92px ${F.head}`, '#ffe600', -0.1, 'center', '#111', 10)
      } else if (which === 1) {
        c.fillStyle = '#fff'
        c.beginPath()
        c.arc(128, 128, 120, 0, 7)
        c.fill()
        c.fillStyle = '#111'
        c.beginPath()
        c.arc(128, 128, 108, 0, 7)
        c.fill()
        skull(c, 128, 132, 150, '#9dff3a', '#111')
      } else if (which === 2) {
        c.fillStyle = '#fff'
        c.beginPath()
        rr(c, 4, 70, 248, 116, 16)
        c.fill()
        checker(c, 14, 80, 228, 96, 10, 4, '#111', '#fff')
        label(c, 'SK8 OR CRY', 128, 128, `46px ${F.head}`, '#ffe600', 0, 'center', '#111', 10)
      } else {
        c.fillStyle = '#fff'
        c.beginPath()
        c.arc(128, 128, 120, 0, 7)
        c.fill()
        c.fillStyle = '#ff7a1a'
        c.beginPath()
        c.arc(128, 128, 108, 0, 7)
        c.fill()
        c.fillStyle = '#ffe600'
        bolt(c, 128, 128, 90, 0.2)
        c.fill()
        c.strokeStyle = '#111'
        c.lineWidth = 8
        c.stroke()
      }
    }),
  )
}

/** A burned CD's label side: the foil shader adds the rainbow. */
export function cdTex(F: Fonts, which: number) {
  return tex(
    canvas(256, 256, (c) => {
      c.clearRect(0, 0, 256, 256)
      c.fillStyle = '#d9dee4'
      c.beginPath()
      c.arc(128, 128, 126, 0, 7)
      c.fill()
      c.globalCompositeOperation = 'destination-out'
      c.beginPath()
      c.arc(128, 128, 16, 0, 7)
      c.fill()
      c.globalCompositeOperation = 'source-over'
      c.strokeStyle = 'rgba(0,0,0,0.25)'
      c.lineWidth = 2
      c.beginPath()
      c.arc(128, 128, 38, 0, 7)
      c.stroke()
      label(c, ['PUNK MIX 03', 'SK8 JAMZ', "EDDIE'S - NO TOUCH"][which % 3], 128, 70, `${which % 3 === 2 ? 17 : 24}px ${F.marker}`, '#141414', -0.15)
      label(c, ['track 4 skips', 'burned by Kev', 'vol 1'][which % 3], 128, 196, `18px ${F.marker}`, '#141414', -0.15)
    }),
  )
}

export function tapeLineTex(F: Fonts) {
  return tex(
    canvas(512, 96, (c, w, h) => {
      c.fillStyle = '#e9dfb8'
      c.fillRect(0, 12, w, h - 24)
      speckle(c, w, h, 800, '#6b5d2a', 0.04, 0.12, 2, 3)
      label(c, 'DROP IN HERE →', w / 2, h / 2, `44px ${F.marker}`, '#141414', -0.01)
    }),
  )
}

/** The grip tape on the real skateboard in the corner. */
export function realGripTex(F: Fonts) {
  return tex(
    canvas(1024, 256, (c, w, h) => {
      c.fillStyle = '#18181a'
      c.fillRect(0, 0, w, h)
      speckle(c, w, h, 30000, '#fff', 0.03, 0.16, 12, 1.6)
      speckle(c, w, h, 12000, '#000', 0.1, 0.4, 13, 2)
      // Scuffs where the feet go.
      for (const x of [250, 760]) {
        c.fillStyle = 'rgba(190,170,140,0.12)'
        c.beginPath()
        c.ellipse(x, 128, 90, 70, 0, 0, 7)
        c.fill()
      }
      c.save()
      c.translate(520, 128)
      c.rotate(-0.12)
      c.fillStyle = '#fff'
      c.fillRect(-110, -44, 220, 88)
      c.fillStyle = '#e3202a'
      c.fillRect(-102, -36, 204, 72)
      label(c, 'HELLO my name is', 0, -20, `17px ${F.head}`, '#fff')
      c.fillStyle = '#fff'
      c.fillRect(-94, -6, 188, 36)
      label(c, 'EDDIE', 0, 12, `32px ${F.marker}`, '#141414')
      c.restore()
      c.fillStyle = '#c9ccd1'
      for (const x of [205, 258, 766, 819]) for (const y of [92, 164]) {
        c.beginPath()
        c.arc(x, y, 7, 0, 7)
        c.fill()
      }
    }),
  )
}

// ---- the board ----

const DW = 512
const DH = 152

export function deckTex(F: Fonts, id: string) {
  return tex(
    canvas(DW, DH, (c, w, h) => {
      const mid = h / 2
      if (id === 'deck-flames') {
        c.fillStyle = '#0c0c0e'
        c.fillRect(0, 0, w, h)
        flames(c, 0, 0, 470, h, '#c81414', 1)
        flames(c, 0, 12, 380, h - 24, '#ff6a00', 2)
        flames(c, 0, 30, 270, h - 60, '#ffd400', 3)
        flames(c, 0, 52, 150, h - 104, '#fff7c2', 4)
      } else if (id === 'deck-checker') {
        checker(c, 0, 0, w, h, 14, 4, '#f4f4f4', '#0c0c0e')
        c.fillStyle = '#e3202a'
        c.fillRect(0, mid - 16, w, 32)
        c.fillStyle = '#0c0c0e'
        c.beginPath()
        c.arc(w / 2, mid, 58, 0, 7)
        c.fill()
        skull(c, w / 2, mid + 2, 84, '#f4f4f4', '#0c0c0e')
      } else if (id === 'deck-slime') {
        c.fillStyle = '#3b0f6b'
        c.fillRect(0, 0, w, h)
        const r = rng(9)
        c.fillStyle = '#7dff3a'
        c.beginPath()
        c.moveTo(0, 0)
        for (let x = 0; x <= w; x += 32) {
          const d = 30 + r() * 90
          c.bezierCurveTo(x + 4, d, x + 28, d, x + 32, 26 + r() * 14)
        }
        c.lineTo(w, 0)
        c.fill()
        c.fillStyle = 'rgba(255,255,255,0.5)'
        for (let i = 0; i < 12; i++) {
          c.beginPath()
          c.ellipse(20 + i * 42, 14, 9, 4, 0, 0, 7)
          c.fill()
        }
        eyeball(c, 150, 104, 22)
        eyeball(c, 372, 112, 17)
        label(c, 'TOXIC', 262, 108, `52px ${F.head}`, '#7dff3a', -0.05, 'center', '#0c0c0e', 8)
      } else if (id === 'deck-skull') {
        const g = c.createLinearGradient(0, 0, w, 0)
        g.addColorStop(0, '#12071f')
        g.addColorStop(0.5, '#5b1fa8')
        g.addColorStop(1, '#12071f')
        c.fillStyle = g
        c.fillRect(0, 0, w, h)
        c.fillStyle = '#ffe600'
        for (const [x, rot] of [
          [96, 1.2],
          [416, -1.9],
        ]) {
          bolt(c, x, mid, 60, rot)
          c.fill()
        }
        c.strokeStyle = '#f4f4f4'
        c.lineWidth = 12
        c.lineCap = 'round'
        for (const d of [-1, 1]) {
          c.beginPath()
          c.moveTo(w / 2 - 80, mid - 50 * d)
          c.lineTo(w / 2 + 80, mid + 50 * d)
          c.stroke()
        }
        skull(c, w / 2, mid + 2, 100, '#f4f4f4', '#12071f')
        label(c, 'KRUSHER', w / 2, 20, `22px ${F.head}`, '#ffe600')
      } else if (id === 'deck-holo') {
        // Pale, so the foil shader's rainbow has something to tint.
        c.fillStyle = '#e8eef5'
        c.fillRect(0, 0, w, h)
        const r = rng(21)
        for (let i = 0; i < 60; i++) {
          c.fillStyle = `rgba(${150 + r() * 100},${170 + r() * 80},255,${0.35 + r() * 0.4})`
          star(c, r() * w, r() * h, 6 + r() * 20, 2 + r() * 6, 4, r() * 3)
          c.fill()
        }
        c.fillStyle = '#0c0c0e'
        star(c, w / 2, mid, 70, 30, 5)
        c.fill()
        c.fillStyle = '#fff'
        star(c, w / 2, mid, 54, 22, 5)
        c.fill()
        label(c, 'ULTRA', 120, mid, `44px ${F.head}`, '#0c0c0e', -0.04)
        label(c, 'RARE', 400, mid, `44px ${F.head}`, '#0c0c0e', 0.04)
      } else {
        // The hand-me-down: bare maple, scratched to bits, signed.
        c.fillStyle = '#d2ac72'
        c.fillRect(0, 0, w, h)
        const r = rng(14)
        for (let i = 0; i < 90; i++) {
          c.fillStyle = `rgba(110,60,10,${0.04 + r() * 0.1})`
          c.fillRect(0, r() * h, w, 1 + r() * 2)
        }
        c.strokeStyle = 'rgba(255,240,210,0.5)'
        for (let i = 0; i < 46; i++) {
          c.lineWidth = 1 + r() * 3
          const x = 140 + r() * 230
          c.beginPath()
          c.moveTo(x, r() * h)
          c.lineTo(x + (r() - 0.5) * 80, r() * h)
          c.stroke()
        }
        label(c, "EDDIE'S", 110, mid - 8, `40px ${F.marker}`, '#141414', -0.08)
        label(c, 'DO NOT STEAL', 110, mid + 34, `19px ${F.marker}`, '#141414', -0.05)
        coolS(c, 420, mid, 64, '#141414')
      }
    }),
  )
}

export function gripTex(id: string) {
  return tex(
    canvas(DW, DH, (c, w, h) => {
      const mid = h / 2
      c.fillStyle = '#19191b'
      c.fillRect(0, 0, w, h)
      if (id === 'grip-checker') checker(c, 0, mid - 19, w, 38, 27, 2, '#f2f2f2', '#19191b')
      if (id === 'grip-flame') {
        flames(c, 300, 8, 200, h - 16, '#ff5a00', 6)
        flames(c, 330, 30, 150, h - 60, '#ffd400', 7)
      }
      if (id === 'grip-bolt') {
        c.fillStyle = '#ffe600'
        c.beginPath()
        c.moveTo(60, mid - 18)
        c.lineTo(250, mid - 34)
        c.lineTo(232, mid - 4)
        c.lineTo(460, mid - 10)
        c.lineTo(250, mid + 36)
        c.lineTo(270, mid + 6)
        c.lineTo(60, mid + 18)
        c.fill()
      }
      speckle(c, w, h, 14000, '#fff', 0.04, 0.2, 40, 1.5)
      speckle(c, w, h, 9000, '#000', 0.1, 0.5, 41, 1.8)
      // Truck bolts.
      c.fillStyle = '#b9bdc4'
      for (const u of [0.22, 0.78]) for (const du of [-0.035, 0.035]) for (const dv of [-0.17, 0.17]) {
        c.beginPath()
        c.arc((u + du) * w, mid + dv * h, 3.4, 0, 7)
        c.fill()
      }
    }),
  )
}

/** The seven plies you can count on the deck's edge. */
export function plyTex() {
  return tex(
    canvas(8, 32, (c) => {
      const cols = ['#d9b47c', '#b98d52', '#d9b47c', '#c93a2a', '#d9b47c', '#b98d52', '#d9b47c']
      cols.forEach((col, i) => {
        c.fillStyle = col
        c.fillRect(0, (i * 32) / 7, 8, 32 / 7 + 1)
      })
    }),
  )
}

/** A soft round dot for sparks, dust and motes. */
export function dotTex() {
  return tex(
    canvas(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      g.addColorStop(0, 'rgba(255,255,255,1)')
      g.addColorStop(0.35, 'rgba(255,255,255,0.55)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    }),
    false,
  )
}
