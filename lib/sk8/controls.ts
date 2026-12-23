// Two thumbs. The left half of the screen is a steering stick that appears
// wherever the thumb lands, and a quick swipe of it kicks the board off that
// way; the right half is the trick thumb: down is "hold", a quick swipe is a
// flick in one of eight directions, up is a release. A keyboard works too
// (WASD or arrows, each fresh press a kick; space; and IJKL with UONM for flicks).

import type { Hand } from './hand'
import type { Input } from './sim'
import { flickAt, specialFor, TWO_STEP, type Flick } from './tricks'

export type ControlsUi = { stick: HTMLElement; knob: HTMLElement; thumb: HTMLElement; arrow: HTMLElement }

const R = 54
/** A steering thumb that gets from near the middle of the stick to near its edge in this long is a kick. */
const KICK_MS = 160
const KEY_FLICKS: Record<string, Flick> = { j: 'l', l: 'r', i: 'u', k: 'd', u: 'ul', o: 'ur', n: 'dl', m: 'dl', ',': 'dr', '.': 'dr' }

type Trail = { t: number; x: number; y: number }[]

/**
 * A thumb that has flicked at `angle` and gone on, without lifting or resting, some other way: the angle of its last
 * 26 pixels if that is far enough off the first, else null.
 */
export function turnedTo(trail: Trail, angle: number): number | null {
  const end = trail[trail.length - 1]
  for (let i = trail.length - 2; i >= 0; i--) {
    const dx = end.x - trail[i].x
    const dy = end.y - trail[i].y
    if (Math.hypot(dx, dy) < 26) continue
    const now = Math.atan2(dy, dx)
    return Math.cos(now - angle) < 0.36 ? now : null
  }
  return null
}

export class Controls {
  enabled = false
  /** Read a swipe that turns a corner as two flicks (while the player is stoked, and two make a special). */
  corners = false
  private sx = 0
  private sz = 0
  private hold = false
  /** Flicks not read yet: one a frame, so that two in one slow frame are still two. */
  private flicks: Flick[] = []
  private release = false
  private kick = false
  private kx = 0
  private kz = 0
  /** The stick's recent reach (0 middle, 1 edge), to tell a swipe from a push, and whether it will kick again. */
  private reach: { t: number; m: number }[] = []
  private kickArmed = true
  private stickDown = 0
  // Which pointer holds each thumb, or null. Not -1: iOS hands out pointer ids
  // anywhere in the 32-bit range, negative ones included.
  private stickId: number | null = null
  private ox = 0
  private oy = 0
  private trickId: number | null = null
  private armed = true
  private fired = false
  private trail: Trail = []
  /** The angle of the flick just made, until the swipe has turned its corner or the moment for it has gone. */
  private corner: { angle: number; t: number } | null = null
  private pressed = { t: 0, x: 0, y: 0 }
  private keys = new Set<string>()
  private off: (() => void)[] = []

  /** With a `hand` (the `?hand` pilot), every finger goes to it instead of to the two thumbs; the keyboard still works. */
  constructor(
    private el: HTMLElement,
    private ui: ControlsUi,
    private hand: Hand | null = null,
  ) {
    const on = <K extends keyof HTMLElementEventMap>(target: HTMLElement | Window, type: K | 'keydown' | 'keyup' | 'blur', fn: (e: never) => void, opts?: AddEventListenerOptions) => {
      target.addEventListener(type, fn as EventListener, opts)
      this.off.push(() => target.removeEventListener(type, fn as EventListener, opts))
    }
    on(el, 'pointerdown', (e: PointerEvent) => this.down(e))
    on(el, 'pointermove', (e: PointerEvent) => this.move(e))
    on(el, 'pointerup', (e: PointerEvent) => this.up(e, true))
    on(el, 'pointercancel', (e: PointerEvent) => this.up(e, false))
    on(el, 'contextmenu', (e: Event) => e.preventDefault())
    on(window, 'keydown', (e: KeyboardEvent) => this.key(e, true))
    on(window, 'keyup', (e: KeyboardEvent) => this.key(e, false))
    on(window, 'blur', () => this.clear())
  }

  dispose() {
    for (const f of this.off) f()
  }

  clear() {
    this.sx = this.sz = 0
    this.hold = false
    this.flicks.length = 0
    this.release = false
    this.kick = false
    this.stickId = this.trickId = null
    this.keys.clear()
    this.hand?.clear()
    this.ui.stick.style.opacity = '0'
    this.ui.thumb.style.opacity = '0'
  }

  /** This frame's input; the one-shots are cleared as they are read. */
  read(): Input {
    let { sx, sz } = this
    if (this.stickId === null) {
      const k = this.keys
      sx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
      sz = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0)
      const l = Math.hypot(sx, sz)
      if (l > 1) {
        sx /= l
        sz /= l
      }
    }
    // A kick points the way it was swiped, even if the thumb has already lifted.
    if (this.kick && Math.hypot(sx, sz) < 0.3) {
      sx = this.kx
      sz = this.kz
    }
    const out = { sx, sz, hold: this.hold, flick: this.flicks.shift() ?? null, release: this.release, kick: this.kick }
    this.release = false
    this.kick = false
    return out
  }

  private local(e: PointerEvent) {
    const b = this.el.getBoundingClientRect()
    return { x: e.clientX - b.left, y: e.clientY - b.top, w: b.width }
  }

  private down(e: PointerEvent) {
    if (!this.enabled) return
    e.preventDefault()
    const p = this.local(e)
    if (this.hand) {
      if (!this.hand.down(e.pointerId, p.x, p.y, e.timeStamp)) return
      try {
        this.el.setPointerCapture(e.pointerId)
      } catch {
        // A pointer that is already gone.
      }
      return
    }
    try {
      this.el.setPointerCapture(e.pointerId)
    } catch {
      // A pointer that is already gone.
    }
    if (p.x < p.w * 0.5 && this.stickId === null) {
      this.stickId = e.pointerId
      this.ox = p.x
      this.oy = p.y
      this.sx = this.sz = 0
      this.reach = [{ t: e.timeStamp, m: 0 }]
      this.kickArmed = true
      this.stickDown = e.timeStamp
      this.drawStick(p.x, p.y)
      this.ui.stick.style.opacity = '1'
    } else if (this.trickId === null) {
      this.trickId = e.pointerId
      this.hold = true
      this.armed = true
      this.trail = [{ t: e.timeStamp, x: p.x, y: p.y }]
      this.pressed = this.trail[0]
      this.fired = false
      this.corner = null
      this.ui.thumb.style.transform = `translate(${p.x}px, ${p.y}px)`
      this.ui.thumb.style.opacity = '1'
    }
  }

  private move(e: PointerEvent) {
    if (!this.enabled) return
    const p = this.local(e)
    if (this.hand) {
      this.hand.move(e.pointerId, p.x, p.y, e.timeStamp)
      return
    }
    if (e.pointerId === this.stickId) {
      let dx = p.x - this.ox
      let dy = p.y - this.oy
      const l = Math.hypot(dx, dy)
      if (l > R) {
        // The stick's base follows a thumb that has wandered.
        this.ox += (dx / l) * (l - R)
        this.oy += (dy / l) * (l - R)
        dx = (dx / l) * R
        dy = (dy / l) * R
      }
      this.sx = dx / R
      this.sz = dy / R
      // Out from the middle to the edge in a flash is a kick; back near the middle, the next one can be.
      const m = Math.hypot(this.sx, this.sz)
      const now = e.timeStamp
      this.reach.push({ t: now, m })
      while (this.reach.length > 2 && now - this.reach[0].t > KICK_MS) this.reach.shift()
      if (this.kickArmed && m > 0.85 && Math.min(...this.reach.map((r) => r.m)) < 0.35) this.fireKick(this.sx, this.sz)
      else if (m < 0.3) this.kickArmed = true
      this.drawStick(p.x, p.y)
    } else if (e.pointerId === this.trickId) {
      const now = e.timeStamp
      this.trail.push({ t: now, x: p.x, y: p.y })
      while (this.trail.length > 2 && now - this.trail[1].t > 130) this.trail.shift()
      const from = this.trail[0]
      const dx = p.x - from.x
      const dy = p.y - from.y
      const dist = Math.hypot(dx, dy)
      const turned = this.corner && now - this.corner.t < TWO_STEP * 1000 ? turnedTo(this.trail, this.corner.angle) : null
      // Only a corner that makes a special: any other hook in a swipe was not meant, and a second trick would be a bail.
      if (turned !== null && specialFor(flickAt(this.corner!.angle), flickAt(turned))) {
        this.fire(turned)
        this.corner = null
      } else if (this.armed && dist > 30) {
        const angle = Math.atan2(dy, dx)
        this.fire(angle)
        this.armed = false
        this.corner = this.corners ? { angle, t: now } : null
      } else if (!this.armed && dist < 7 && now - from.t > 70) {
        // The thumb has come to rest: the next swipe is a new flick.
        this.armed = true
        this.trail = [{ t: now, x: p.x, y: p.y }]
        this.corner = null
      }
      this.ui.thumb.style.transform = `translate(${p.x}px, ${p.y}px)`
    }
  }

  private up(e: PointerEvent, clean: boolean) {
    if (this.hand) {
      // A cancelled touch (the system took it) lets go without popping anything.
      if (clean) this.hand.up(e.pointerId, e.timeStamp)
      else this.hand.clear()
      return
    }
    if (e.pointerId === this.stickId) {
      // A short quick swipe that lifted before it reached the stick's edge is a kick too.
      const m = Math.hypot(this.sx, this.sz)
      if (clean && this.enabled && this.kickArmed && m > 0.4 && e.timeStamp - this.stickDown < 260) this.fireKick(this.sx, this.sz)
      this.stickId = null
      this.sx = this.sz = 0
      this.ui.stick.style.opacity = '0'
    } else if (e.pointerId === this.trickId) {
      this.trickId = null
      this.hold = false
      // A quick swipe that ended before it was seen as a flick (a slow frame) still is one.
      const p = this.local(e)
      const dx = p.x - this.pressed.x
      const dy = p.y - this.pressed.y
      if (clean && this.enabled && !this.fired && Math.hypot(dx, dy) > 30 && e.timeStamp - this.pressed.t < 320) this.fire(Math.atan2(dy, dx))
      else if (clean && this.enabled) this.release = true
      this.ui.thumb.style.opacity = '0'
    }
  }

  private fireKick(x: number, z: number) {
    const l = Math.hypot(x, z) || 1
    this.kick = true
    this.kx = x / l
    this.kz = z / l
    this.kickArmed = false
  }

  private queue(f: Flick) {
    this.flicks = [...this.flicks, f].slice(-2)
  }

  private fire(angle: number) {
    this.queue(flickAt(angle))
    this.fired = true
    const a = this.ui.arrow
    a.style.transition = 'none'
    a.style.opacity = '1'
    a.style.transform = `rotate(${angle}rad) translateX(18px)`
    void a.offsetWidth
    a.style.transition = 'opacity 0.35s, transform 0.35s'
    a.style.opacity = '0'
    a.style.transform = `rotate(${angle}rad) translateX(64px)`
  }

  private drawStick(px: number, py: number) {
    this.ui.stick.style.transform = `translate(${this.ox}px, ${this.oy}px)`
    this.ui.knob.style.transform = `translate(${px - this.ox}px, ${py - this.oy}px)`
  }

  private key(e: KeyboardEvent, down: boolean) {
    if (!this.enabled || e.metaKey || e.ctrlKey || e.altKey) return
    const k = e.key.toLowerCase()
    if (k === ' ') {
      e.preventDefault()
      if (down && !e.repeat) this.hold = true
      if (!down) {
        this.hold = false
        this.release = true
      }
      return
    }
    if (down && !e.repeat && KEY_FLICKS[k]) this.queue(KEY_FLICKS[k])
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      e.preventDefault()
      if (down) this.keys.add(k)
      else this.keys.delete(k)
      // Each fresh press kicks the way the keys now point.
      if (down && !e.repeat) {
        const ks = this.keys
        this.fireKick((ks.has('d') || ks.has('arrowright') ? 1 : 0) - (ks.has('a') || ks.has('arrowleft') ? 1 : 0), (ks.has('s') || ks.has('arrowdown') ? 1 : 0) - (ks.has('w') || ks.has('arrowup') ? 1 : 0))
      }
    }
  }
}
