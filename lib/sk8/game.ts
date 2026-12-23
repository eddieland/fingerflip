// The game itself: owns the renderer, the room, the board, the two thumbs and
// the clock, steps the physics and draws a frame. The React shell around it
// only shows screens and writes the numbers this hands it.

import * as THREE from 'three'
import { Audio } from './audio'
import { Board } from './board'
import { Controls, type ControlsUi } from './controls'
import { Fingers, type Tip } from './fingers'
import { Hand, type Project } from './hand'
import { Particles, Sparks } from './fx'
import { Goals, type Goal } from './goals'
import { relight } from './light'
import { buildPark, type Park } from './park'
import type { Place } from './places'
import { Post } from './post'
import { statsFor, type Slot } from './progress'
import { BAIL, Sim, TUMBLE, wrap } from './sim'
import type { Fonts } from './textures'
import { scenes } from './scenes'
import { buildEnvironment, buildWorld, disposeTree, type World } from './world'

export const SESSION_SECONDS = 120

export type Hud = {
  score: number
  time: number
  /** The combo so far, as "Kickflip + 50-50", and what it is worth before the multiplier. */
  combo: string
  comboPts: number
  mult: number
  /** 0 to 1 while a manual is held (1 is the fall), else -1. */
  meter: number
  /** The grind being ridden and what it has earned so far, as "50-50 +240", or empty. */
  grind: string
  /** In the air over a rail with the trick thumb up: tell them to hold it. */
  hold: boolean
  /** The stoke meter, 0 to 1, and whether it has filled (specials are on until it runs out). */
  stoke: number
  stoked: boolean
  overtime: boolean
}

/** `goals` is the ones done for the first time. */
export type SessionResult = { place: string; score: number; bestCombo: number; tricks: number; goals: Goal[] }

export type GameEvents = {
  hud(h: Hud): void
  trick(name: string, pts: number): void
  bank(pts: number, mult: number): void
  stoked(): void
  /** `fell`: off the edge of the place. */
  bail(lost: number, fell: boolean): void
  goal(g: Goal): void
  item(got: number, of: number): void
  secret(name: string): void
  sessionEnd(r: SessionResult): void
}

export type Mode = 'menu' | 'shop' | 'play' | 'paused'

const FOV = 30
const TAN = Math.tan((FOV / 2) * (Math.PI / 180))
const TILT = 0.25
/** How far above a rail the sparks start: clear of its top in the depth buffer, still under the board. */
const LIFT = 0.025
/** The "hold to grind" prompt stops once this many grinds have been locked on to since the page loaded. */
const HOLD_HINTS = 3

export class Game {
  readonly audio = new Audio()
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120)
  private post: Post
  private world!: World
  private park!: Park
  private goals!: Goals
  /** The ids of the goals already done here, and the ones this session has added. */
  private done: string[] = []
  private fresh: Goal[] = []
  private board: Board
  private pivot = new THREE.Group()
  private fingers = new Fingers()
  /** The `?hand` pilot: fingers on the board itself instead of two thumbs, with the camera in close. */
  private hand: Hand | null
  private ray = new THREE.Raycaster()
  private floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private hit = new THREE.Vector3()
  /** Seconds since the last kick, for the fingers' shove. */
  private kickT = 1
  private sparks = new Sparks(900, 9)
  private dust = new Particles(120, false, -0.3, 2.5)
  private controls: Controls
  private sim!: Sim
  private mode: Mode = 'menu'
  private showSlot: Slot | null = null
  private raf = 0
  /** The last frame's time, or -1 before the first. */
  private last = -1
  private clock = 0
  private time = SESSION_SECONDS
  private ended = false
  private wheel = 0
  private shake = 0
  private camPos = new THREE.Vector3()
  private camAim = new THREE.Vector3()
  private focus = new THREE.Vector3()
  private wantPos = new THREE.Vector3()
  private wantAim = new THREE.Vector3()
  private cssW = 1
  private cssH = 1
  private scale = 1
  private maxDpr = 1
  private frameMs = 16.7
  private sinceTune = 0
  private steady = 0
  private low = false
  private still: boolean
  private fixed = false
  private hud: Hud = { score: 0, time: SESSION_SECONDS, combo: '', comboPts: 0, mult: 0, meter: -1, grind: '', hold: false, stoke: 0, stoked: false, overtime: false }
  /** Where each place the board bears on the rail was last frame (for the line it scorches along it), and how many grinds there have been. */
  private scraped: { x: number; y: number; z: number }[] = []
  private grinds = 0
  private comboSeen = -1
  private resizeObs: ResizeObserver
  private onVis = () => {
    if (document.hidden && this.mode === 'play') this.pauseRequested?.()
  }
  /** Set by the shell: called when the tab is hidden mid-session. */
  pauseRequested: (() => void) | null = null

  constructor(
    private canvas: HTMLCanvasElement,
    touch: HTMLElement,
    ui: ControlsUi,
    private fonts: Fonts,
    private equipped: Record<Slot, string>,
    private spot: Place,
    done: string[],
    private events: GameEvents,
  ) {
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.NoToneMapping
    // Count the whole frame (shadows, scene, post), not just its last pass: `frame` resets the tally.
    this.renderer.info.autoReset = false
    this.post = new Post(this.renderer)
    this.scene.environment = buildEnvironment(this.renderer)
    this.enter(spot, done)

    this.board = new Board(1, 0.29, 1, fonts)
    this.board.equip(equipped)
    const inner = new THREE.Group()
    inner.rotation.y = Math.PI / 2
    inner.position.y = -0.11
    inner.add(this.board.root)
    this.pivot.rotation.order = 'YXZ'
    this.pivot.add(inner)
    this.scene.add(this.pivot, this.fingers.root, this.sparks.mesh, this.dust.points)

    this.hand = new URLSearchParams(location.search).has('hand') ? new Hand() : null
    this.controls = new Controls(touch, ui, this.hand)

    this.maxDpr = Math.min(window.devicePixelRatio || 1, 2)
    // ?hq holds full quality whatever the frame rate (for screenshots).
    this.fixed = new URLSearchParams(location.search).has('hq')
    if (this.fixed) (window as unknown as { sk8: Game }).sk8 = this
    this.resizeObs = new ResizeObserver(() => this.resize())
    this.resizeObs.observe(canvas)
    this.resize()
    document.addEventListener('visibilitychange', this.onVis)
    this.compile()
    this.raf = requestAnimationFrame(this.frame)
  }

  /** Build a place and put a new sim in it. What was there before is freed first: a phone holds one place at a time. */
  private enter(place: Place, done: string[]) {
    this.world?.dispose()
    this.spot = place
    this.done = [...done]
    this.park = buildPark(place)
    this.world = buildWorld(this.scene, this.renderer, this.fonts, place, this.park)
    if (this.low) this.world.setShadowSize(1024)
    this.sim = new Sim(statsFor(this.equipped), undefined, this.park)
    this.goals = new Goals(place, this.done)
    this.audio.at(scenes[place.id].sound)
    this.camPos.set(place.show.x, 9, place.show.z + 5)
    this.camAim.set(place.show.x, 0, place.show.z)
  }

  /** Compile every shader before a frame is asked for, so the first push isn't a hitch (the first grind's sparks included: hidden things are skipped). */
  private compile() {
    this.sparks.mesh.visible = this.dust.points.visible = true
    this.renderer.compile(this.scene, this.camera)
    this.sparks.mesh.visible = this.dust.points.visible = false
  }

  /** Go and skate somewhere else, from the menus. It takes as long as drawing every texture in it does. */
  setPlace(place: Place, done: string[]) {
    if (place === this.spot) return
    this.enter(place, done)
    this.sparks.clear()
    this.ended = false
    for (const o of [this.pivot, this.fingers.root]) relight(o)
    this.compile()
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.resizeObs.disconnect()
    document.removeEventListener('visibilitychange', this.onVis)
    this.controls.dispose()
    this.audio.dispose()
    this.post.dispose()
    this.world.dispose()
    disposeTree(this.scene)
    this.scene.environment?.dispose()
    this.renderer.dispose()
  }

  /** What the last frame cost, and what is held on the GPU. `pnpm capture` reads this and fails on a ceiling passed. */
  counters() {
    const { render, memory } = this.renderer.info
    return { calls: render.calls, triangles: render.triangles, points: render.points, geometries: memory.geometries, textures: memory.textures }
  }

  /** A point on the screen (CSS pixels on the canvas) to where it is on the floor, at the height of the board's grip. */
  private project: Project = (px, py) => {
    const sim = this.sim
    this.ray.setFromCamera(new THREE.Vector2((px / this.cssW) * 2 - 1, 1 - (py / this.cssH) * 2), this.camera)
    this.floor.constant = -(sim.y + 0.15)
    return this.ray.ray.intersectPlane(this.floor, this.hit) ? { x: this.hit.x, z: this.hit.z } : { x: sim.x, z: sim.z }
  }

  /** Where the board's middle is on the screen, in CSS pixels on the canvas, for a script that puts fingers on it. */
  boardOnScreen() {
    const v = new THREE.Vector3(this.sim.x, this.sim.y + 0.15, this.sim.z).project(this.camera)
    return { x: ((v.x + 1) / 2) * this.cssW, y: ((1 - v.y) / 2) * this.cssH }
  }

  /** Where the board is and what it has scored, for a script driving a session. */
  state() {
    const { x, z, y, mode, speed, score, grindPts, stoked } = this.sim
    return { place: this.spot.id, x, z, y, mode, speed, score, stoked, grind: this.sim.grind?.name ?? null, grindPts, items: this.goals.got.filter(Boolean).length, goals: this.fresh.map((g) => g.id) }
  }

  /** Stand the board somewhere, still, for a script driving a session to start from. */
  place(x: number, z: number, heading: number) {
    Object.assign(this.sim, { x, z, heading, y: this.park.heightAt(x, z), s: 0 })
  }

  /** Fill the stoke meter, for a script that wants a special. */
  hype() {
    this.sim.hype(1)
  }

  // ---- what the shell asks for ----

  equip(equipped: Record<Slot, string>) {
    this.equipped = equipped
    this.board.equip(equipped)
    this.sim.stats = statsFor(equipped)
  }

  /** Start a fresh session. */
  startSession() {
    this.sim.reset()
    this.goals = new Goals(this.spot, this.done)
    this.fresh = []
    this.world.setItems(this.goals.got)
    this.scraped.length = 0
    this.time = SESSION_SECONDS
    this.ended = false
    this.comboSeen = -1
    this.controls.clear()
    this.setMode('play')
  }

  /** Back to the title (or into the shop) after a session's results. */
  leaveSession() {
    this.ended = false
  }

  setMode(mode: Mode, slot: Slot | null = null) {
    this.mode = mode
    this.showSlot = slot
    this.controls.enabled = mode === 'play'
    if (mode !== 'play') this.controls.clear()
    this.audio.play(mode === 'play')
    if (mode !== 'play') {
      this.audio.roll(0, false, false)
      this.audio.grind(false)
    }
  }

  private resize() {
    const b = this.canvas.getBoundingClientRect()
    this.cssW = Math.max(1, b.width)
    this.cssH = Math.max(1, b.height)
    const dpr = this.maxDpr * this.scale
    const w = Math.round(this.cssW * dpr)
    const h = Math.round(this.cssH * dpr)
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(w, h, false)
    this.post.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  // ---- a frame ----

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    // The first frame has no frame before it. Its time is not compared with a clock read while the game was being
    // built: a frame's time is when the browser began it, which on a slow phone is seconds before all that work was
    // done, and a step of minus several seconds throws the camera out of the room.
    const raw = this.last < 0 ? 16.7 : now - this.last
    this.last = now
    // Never zero or less, whatever a browser hands over: the physics divides by it.
    const dt = Math.min(0.05, Math.max(0.001, raw / 1000))
    this.clock += dt
    this.renderer.info.reset()
    if (this.mode === 'play') this.play(dt)
    else this.controls.read()
    this.pose(dt)
    this.aim(dt)
    const pxPerUnit = this.renderer.domElement.height / (2 * this.camPos.distanceTo(this.camAim) * TAN)
    this.sparks.update(dt, pxPerUnit, this.renderer.domElement.width, this.renderer.domElement.height)
    this.dust.update(dt, pxPerUnit, 2.2)
    this.world.update(this.focus, this.clock, pxPerUnit, dt)
    this.post.punch = Math.max(0, this.post.punch - dt * 2.5)
    this.post.render(this.scene, this.camera, this.clock)
    if (raw < 200 && !this.fixed) this.tune(raw, dt)
  }

  private play(dt: number) {
    const sim = this.sim
    this.controls.corners = sim.stoked
    const keys = this.controls.read()
    // The keyboard still drives the board in the `?hand` pilot, when it is being used.
    const typed = keys.sx || keys.sz || keys.hold || keys.flick || keys.release || keys.kick
    const inp = this.hand && !typed ? this.hand.read(this.project, { x: sim.x, z: sim.z, heading: sim.heading, mode: sim.mode }) : keys
    sim.step(dt / 2, inp)
    sim.step(dt / 2, { ...inp, flick: null, release: false })
    this.track()

    for (const e of sim.events) {
      switch (e.t) {
        case 'pop':
          this.audio.pop()
          this.puff(3, 0.5)
          break
        case 'land':
          this.audio.land(e.hard)
          this.puff(e.sketchy ? 12 : 7, 0.6 + e.hard * 0.08)
          this.shake = Math.max(this.shake, Math.min(0.1, e.hard * 0.012))
          this.buzz(8)
          break
        case 'bail':
          this.audio.bail()
          this.audio.grind(false)
          this.shake = 0.22
          this.post.punch = 1
          this.buzz(70)
          this.events.bail(e.lost, !!e.fell)
          break
        case 'trick':
          this.audio.tick(sim.combo.length - 1)
          // A second flip renames the first ("Double Kickflip"): the list has to be written again.
          this.comboSeen = -1
          this.events.trick(e.name, e.pts)
          break
        case 'bank':
          this.audio.bank(e.mult)
          this.events.bank(e.pts, e.mult)
          break
        case 'grind':
          this.audio.grind(e.on)
          if (e.on) {
            // Lock on with a bang: a burst off the rail, a kick of the camera and the lens.
            this.grinds++
            this.scraped.length = 0
            this.burst(this.contacts(), 26, 1)
            this.shake = Math.max(this.shake, 0.06)
            this.post.punch = Math.max(this.post.punch, 0.35)
            this.buzz(18)
          } else {
            this.burst(this.scraped, 10, 0.7)
            this.scraped.length = 0
          }
          break
        case 'stoked':
          this.audio.stoked()
          this.burst([{ x: sim.x, y: sim.y + 0.1, z: sim.z }], 40, 1)
          this.shake = Math.max(this.shake, 0.08)
          this.post.punch = Math.max(this.post.punch, 0.6)
          this.buzz(60)
          this.events.stoked()
          break
        case 'special':
          this.audio.special()
          this.burst([{ x: sim.x, y: sim.y + 0.1, z: sim.z }], 18, 0.8)
          this.shake = Math.max(this.shake, 0.05)
          this.post.punch = Math.max(this.post.punch, 0.5)
          this.buzz(25)
          break
        case 'swivel':
          this.audio.swivel()
          this.puff(8, 0.8)
          this.buzz(12)
          break
        case 'kick':
          this.audio.kick()
          this.puff(3, 0.4)
          this.kickT = 0
          break
        case 'bonk':
          if (e.speed > 1.5) this.audio.bonk()
          break
      }
    }
    sim.events.length = 0

    if (sim.mode === 'grind') {
      this.grindSparks(dt)
      this.audio.scrape(sim.speed)
    }
    this.audio.roll(sim.speed, this.park.isSoft(sim.x, sim.z), sim.mode === 'ride')

    // The clock: when it runs out you still get to land what you're on.
    this.time -= dt
    if (this.time <= 0 && !this.ended) {
      if (!sim.combo.length || (sim.mode === 'ride' && !sim.manual)) {
        sim.settle()
        this.track()
        for (const e of sim.events) if (e.t === 'bank') this.events.bank(e.pts, e.mult)
        sim.events.length = 0
        this.ended = true
        this.audio.bell()
        this.setMode('menu')
        this.events.sessionEnd({ place: this.spot.id, score: sim.score, bestCombo: sim.bestCombo, tricks: sim.tricksLanded, goals: this.fresh })
      }
    }

    const h = this.hud
    h.score = sim.score
    h.time = Math.max(0, this.time)
    h.overtime = this.time <= 0
    h.mult = sim.combo.length
    if (sim.combo.length !== this.comboSeen) {
      this.comboSeen = sim.combo.length
      h.combo = sim.combo.map((c) => c.name).join(' + ')
    }
    let pts = 0
    for (const c of sim.combo) pts += Math.round(c.pts)
    h.comboPts = pts
    h.meter = sim.manual ? sim.manualT / sim.manualLimit : -1
    h.grind = sim.mode === 'grind' && sim.grind ? `${sim.grind.name} +${sim.grindPts}` : ''
    h.stoke = sim.stoke
    h.stoked = sim.stoked
    h.hold = sim.railNear && this.grinds < HOLD_HINTS
    this.events.hud(h)
  }

  /** See what the sim's news (still in `sim.events`) means for the goals, and make a noise about it. */
  private track() {
    for (const e of this.goals.step(this.sim, this.sim.events)) {
      if (e.t === 'goal') {
        this.done.push(e.goal.id)
        this.fresh.push(e.goal)
        this.audio.goal()
        this.buzz(40)
        this.events.goal(e.goal)
      } else if (e.t === 'item') {
        const it = this.spot.items[e.i]
        this.world.setItems(this.goals.got)
        this.burst([it], 16, 0.6)
        this.audio.item(e.got)
        this.events.item(e.got, e.of)
      } else {
        this.world.living.secret?.()
        this.audio.secret()
        this.events.secret(e.name)
      }
    }
  }

  /** Where the board bears on the rail it is grinding, one point for each of the grind's contacts. */
  private contacts() {
    const sim = this.sim
    const out: { x: number; y: number; z: number }[] = []
    if (!sim.grind) return out
    const sp = Math.hypot(sim.vx, sim.vz) || 1
    const ux = sim.vx / sp
    const uz = sim.vz / sp
    const rise = sim.vy / sp
    for (const at of sim.grind.at) out.push({ x: sim.x + ux * at, y: sim.y + rise * at, z: sim.z + uz * at })
    return out
  }

  /**
   * The sparks off a grind, every frame it lasts: a spray off each place the board bears on the rail, thrown back
   * and out and falling, more the faster it goes; a white-hot flicker right at the contact; and a glowing line
   * scorched along the rail behind it that cools as the board moves on.
   */
  private grindSparks(dt: number) {
    const sim = this.sim
    const at = this.contacts()
    const sp = Math.hypot(sim.vx, sim.vz) || 1
    const ux = sim.vx / sp
    const uz = sim.vz / sp
    const each = ((200 + 70 * sp) * dt) / at.length
    for (let i = 0; i < at.length; i++) {
      const c = at[i]
      // What they fall to: the floor either side of the rail (a ledge's top hides those that land on it).
      const floor = Math.min(this.park.heightAt(c.x, c.z), this.park.heightAt(c.x - uz * 0.5, c.z + ux * 0.5), this.park.heightAt(c.x + uz * 0.5, c.z - ux * 0.5))
      for (let n = Math.floor(each + Math.random()); n > 0; n--) {
        const back = 0.4 + Math.random() * 2.8
        const side = (Math.random() - 0.5) * 4
        const hot = Math.random()
        this.sparks.emit(c.x, c.y + LIFT, c.z, -ux * back - uz * side, 0.8 + Math.random() * 3, -uz * back + ux * side, 0.2 + Math.random() * 0.4, 0.025 + Math.random() * 0.025, 3.2, 1.8 + hot * 1.0, 0.6 + hot * 0.8, 1, 1, floor)
      }
      this.sparks.emit(c.x, c.y + LIFT, c.z, 0, 0, 0, 0.05, 0.1 + Math.random() * 0.08, 4, 2.6, 1.5, 0.5, 0)
      const last = this.scraped[i]
      if (last) {
        const d = Math.hypot(c.x - last.x, c.z - last.z)
        const m = Math.min(16, Math.floor(d / 0.03))
        for (let k = 1; k <= m; k++) {
          const f = k / m
          this.sparks.emit(last.x + (c.x - last.x) * f, last.y + (c.y - last.y) * f + LIFT, last.z + (c.z - last.z) * f, 0, 0, 0, 0.65 + Math.random() * 0.25, 0.065, 7, 3.4, 1.4, 0.8, 0)
        }
      }
      this.scraped[i] = c
    }
  }

  /** Sparks thrown every way at once, off each of these points. */
  private burst(at: { x: number; y: number; z: number }[], n: number, power: number) {
    for (const c of at) {
      const floor = this.park.heightAt(c.x, c.z)
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283
        const v = (1.2 + Math.random() * 3.6) * power
        const hot = Math.random()
        this.sparks.emit(c.x, c.y + LIFT, c.z, Math.cos(a) * v, (1.2 + Math.random() * 3.2) * power, Math.sin(a) * v, 0.25 + Math.random() * 0.35, 0.025 + Math.random() * 0.02, 3.4, 2.2 + hot * 0.8, 0.9 + hot * 0.6, 1, 1, Math.min(floor, c.y))
      }
    }
  }

  private puff(n: number, power: number) {
    const sim = this.sim
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283
      const v = (0.3 + Math.random() * 0.9) * power
      const c = 0.75 + Math.random() * 0.2
      this.dust.emit(sim.x + Math.cos(a) * 0.15, sim.y + 0.04, sim.z + Math.sin(a) * 0.15, Math.cos(a) * v, 0.2 + Math.random() * 0.3, Math.sin(a) * v, 0.45 + Math.random() * 0.35, 0.1 + Math.random() * 0.1, c, c * 0.93, c * 0.8, 0.22)
    }
  }

  private buzz(ms: number) {
    try {
      navigator.vibrate?.(ms)
    } catch {
      // Not every phone buzzes.
    }
  }

  /** Put the board where the physics says it is (or on show, in the menus). */
  private pose(dt: number) {
    const sim = this.sim
    const p = this.pivot
    this.kickT += dt
    // In the `?hand` pilot the player's own fingers are on the board.
    this.fingers.root.visible = !this.hand && !(this.mode === 'shop' || (this.mode === 'menu' && !this.ended))
    if (this.mode === 'shop' || (this.mode === 'menu' && !this.ended)) {
      // On display: turning slowly, showing whichever side the shop is selling.
      const t = this.still ? 0.6 : this.clock
      const lift = this.mode === 'shop' ? 0.55 : 0.11
      const roll = this.showSlot === 'deck' ? Math.PI + Math.sin(t * 0.9) * 0.25 : this.showSlot === 'grip' ? Math.sin(t * 0.9) * 0.3 : this.showSlot ? 2.2 + Math.sin(t * 0.9) * 0.3 : 0
      p.position.set(this.spot.show.x, lift + (this.mode === 'shop' && !this.still ? Math.sin(t * 1.7) * 0.03 : 0), this.spot.show.z)
      p.rotation.set(this.mode === 'shop' ? 0.15 : 0, this.mode === 'shop' ? t * 0.7 : 0.5, roll)
      if (this.mode === 'shop' && !this.still) this.wheel += dt * 14
      this.board.spin(this.wheel)
      return
    }
    const lead = sim.lead
    let pitch = sim.pitch + sim.wrapA + sim.tumble.z
    let lift = 0
    if (sim.mode === 'air') pitch += lead * 0.42 * Math.max(0, 1 - sim.airT / 0.24) * (sim.vy > -1 ? 1 : 0)
    if (sim.manual) {
      const wob = Math.pow(sim.manualT / sim.manualLimit, 2)
      pitch += lead * 0.3 + Math.sin(this.clock * 17) * 0.09 * wob
      lift = 0.07
    }
    if (sim.mode === 'grind') {
      pitch += sim.grindTilt
      lift = Math.abs(sim.grindTilt) * 0.2 - 0.03
    }
    // After a bail the hand rights the board, lifts it and puts it back down.
    let tx = sim.tumble.x
    let ty = sim.tumble.y
    let tz = sim.tumble.z
    if (sim.mode === 'bail' && sim.bailT > TUMBLE) {
      const k = THREE.MathUtils.smoothstep(sim.bailT, TUMBLE, BAIL)
      tx = wrap(tx) * (1 - k)
      ty = wrap(ty) * (1 - k)
      tz = wrap(tz) * (1 - k)
      pitch = sim.pitch + tz
      lift = Math.sin(Math.min(1, (sim.bailT - TUMBLE) / (BAIL - TUMBLE)) * Math.PI) * 0.35
    }
    p.position.set(sim.x, sim.y + 0.11 + lift, sim.z)
    p.rotation.set(pitch, -(sim.heading + sim.turnA + sim.shuvA + ty), -(sim.roll + sim.lean) + sim.flipA + tx)
    this.fingers.pose(sim.x, p.position.y, sim.z, sim.heading + sim.turnA, sim.pitch, -(sim.roll + sim.lean), this.fingerTips(), dt, sim.mode === 'bail' ? 12 : 28)
    if (sim.mode === 'ride') this.wheel += (sim.s / 0.045) * dt
    else if (sim.mode === 'air') this.wheel += sim.lead * (sim.speed / 0.045) * dt * 0.6
    this.board.spin(this.wheel)
  }

  /**
   * Where the fingertips want to be, index finger first: resting on the grip, shoving it off, snapping the tail and
   * sliding up the board on an ollie, flicking it out from under them in a flip, whisked away from a bail and back
   * down to pick the board up.
   */
  private fingerTips(): [Tip, Tip] {
    const sim = this.sim
    const lead = sim.lead
    const index: Tip = { a: 0.2, c: 0.02, h: 0 }
    const middle: Tip = { a: -0.3, c: 0.04, h: 0 }
    // The finger on the end that trails pops; the other one leads.
    const [back, front] = lead > 0 ? [middle, index] : [index, middle]
    if (sim.mode === 'bail') {
      if (sim.bailT < TUMBLE) for (const f of [index, middle]) Object.assign(f, { h: 0.75, c: 0.35 })
    } else if (sim.mode === 'air') {
      if (sim.airT < 0.1) {
        Object.assign(back, { a: -lead * 0.44, h: -0.01 })
        Object.assign(front, { a: lead * 0.34 })
      } else if (sim.trick) {
        // Off the toe edge for a kickflip, the heel edge for a heelflip; a shove-it sweeps the tail round.
        const t = sim.trick
        if (t.flip) Object.assign(front, { c: t.flip > 0 ? -0.32 : 0.32, h: 0.22 })
        else front.h = 0.2
        back.h = 0.16
        if (t.shuv) back.c = Math.sign(t.shuv) * 0.25
      } else {
        index.h = middle.h = 0.07
      }
    } else if (sim.manual) {
      Object.assign(back, { a: -lead * 0.42, h: -0.005 })
      front.h = 0.14
    } else if (this.kickT < 0.2) {
      // The board shoots off from under the fingers.
      const k = 1 - this.kickT / 0.2
      index.a -= lead * 0.16 * k
      middle.a -= lead * 0.16 * k
      index.h = middle.h = -0.004
    }
    return [index, middle]
  }

  /** Move the camera. In play it hangs over the board looking almost straight down; in the menus it comes in close. */
  private aim(dt: number) {
    const sim = this.sim
    const aspect = this.cssW / this.cssH
    if (this.mode === 'play' || this.mode === 'paused' || this.ended) {
      const sp = sim.speed
      const vx = sim.mode === 'ride' ? Math.sin(sim.heading) * sim.s : sim.vx
      const vz = sim.mode === 'ride' ? -Math.cos(sim.heading) * sim.s : sim.vz
      // Wide enough to see what's coming, on a phone held upright or a monitor; in close for fingers on the board.
      const wide = this.hand ? 2.9 + sp * 0.12 + Math.max(0, sim.y) * 0.4 : 5.3 + sp * 0.2 + Math.max(0, sim.y) * 0.5
      const ahead = this.hand ? 0.12 : 0.34
      const dist = Math.max(wide / (2 * TAN * aspect), (wide * 1.7) / (2 * TAN))
      const mx = this.park.room.x + 0.6 - (dist * TAN * aspect) * 0.8
      const mz = this.park.room.z + 0.6 - dist * TAN * 0.8
      const ax = THREE.MathUtils.clamp(sim.x + vx * ahead, -Math.max(0, mx), Math.max(0, mx))
      const az = THREE.MathUtils.clamp(sim.z + vz * ahead - (this.hand ? 0.15 : 0.5), -Math.max(0, mz), Math.max(0, mz))
      this.wantAim.set(ax, Math.max(-0.5, sim.y * 0.5), az)
      this.wantPos.set(ax, dist * Math.cos(TILT), az + dist * Math.sin(TILT))
    } else {
      const shop = this.mode === 'shop'
      const dist = (shop ? 1.5 : 1.75) / (2 * TAN * Math.min(aspect, 1.3))
      const orbit = this.still ? 0.4 : Math.sin(this.clock * 0.11) * 0.7
      const el = shop ? 1.0 : 0.62
      this.wantAim.set(this.spot.show.x, shop ? 0.5 : 0.1, this.spot.show.z)
      this.wantPos.set(this.spot.show.x + Math.sin(orbit) * Math.cos(el) * dist, this.wantAim.y + Math.sin(el) * dist, this.spot.show.z + Math.cos(orbit) * Math.cos(el) * dist)
    }
    // A finger on a rolling board holds the camera still, so the board moves under it as it would on a table (and a
    // finger resting on the glass is not carried along the floor by the camera).
    const held = !!this.hand && this.hand.count > 0 && this.mode === 'play' && sim.mode === 'ride'
    const k = held ? 0 : this.mode === 'play' ? 1 - Math.exp(-(this.hand ? 4 : 7) * dt) : 1 - Math.exp(-2.6 * dt)
    this.camPos.lerp(this.wantPos, k)
    this.camAim.lerp(this.wantAim, k)
    this.camera.position.copy(this.camPos)
    this.camera.lookAt(this.camAim)
    if (this.mode === 'shop' || (this.mode === 'menu' && !this.ended)) {
      // The menus fill the bottom of the screen: lift the board into the top of it.
      this.camera.translateY(-this.camPos.distanceTo(this.camAim) * TAN * (this.mode === 'shop' ? 0.46 : 0.12))
    }
    if (this.shake > 0.001 && !this.still) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake
      this.camera.position.z += (Math.random() - 0.5) * this.shake
      this.shake *= Math.exp(-9 * dt)
    }
    this.focus.copy(this.camAim)
  }

  /** Keep the frame rate: trade resolution first, then bloom and shadow detail. */
  private tune(ms: number, dt: number) {
    this.frameMs += (ms - this.frameMs) * 0.06
    this.sinceTune += dt
    if (this.sinceTune < 1.2) return
    this.sinceTune = 0
    if (this.frameMs > 20.5) {
      this.steady = 0
      if (this.scale > 0.56) {
        this.scale = Math.max(0.55, this.scale - 0.12)
        this.resize()
      } else if (!this.low) {
        this.low = true
        this.post.bloom = false
        this.world.setShadowSize(1024)
      }
    } else if (this.frameMs < 17.6 && this.scale < 1 && ++this.steady > 6) {
      this.steady = 0
      this.scale = Math.min(1, this.scale + 0.06)
      this.resize()
    }
  }
}
