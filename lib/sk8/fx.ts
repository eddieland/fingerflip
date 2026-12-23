// Particles: sparks off a grind, dust off a landing. Fixed pools, moved on the
// CPU (there are only a few hundred) and drawn in one call each: dust as soft
// points, sparks as streaks.

import * as THREE from 'three'

export class Particles {
  readonly points: THREE.Points
  private pos: Float32Array
  private col: Float32Array
  private size: Float32Array
  private vel: Float32Array
  private life: Float32Array
  private span: Float32Array
  private base: Float32Array
  private next = 0
  private live = 0
  private uniforms = { uPx: { value: 100 } }

  constructor(
    private n: number,
    additive: boolean,
    private gravity: number,
    private drag: number,
  ) {
    this.pos = new Float32Array(n * 3)
    this.col = new Float32Array(n * 4)
    this.size = new Float32Array(n)
    this.vel = new Float32Array(n * 3)
    this.life = new Float32Array(n)
    this.span = new Float32Array(n)
    this.base = new Float32Array(n * 2)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage))
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        vertexShader: /* glsl */ `
          uniform float uPx;
          attribute vec4 aColor;
          attribute float aSize;
          varying vec4 vColor;
          void main() {
            vColor = aColor;
            gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize * uPx;
          }`,
        fragmentShader: /* glsl */ `
          varying vec4 vColor;
          void main() {
            float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
            gl_FragColor = vec4(vColor.rgb, vColor.a * a);
          }`,
      }),
    )
    this.points.frustumCulled = false
    this.points.visible = false
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, r: number, g: number, b: number, a = 1) {
    const i = this.next
    this.next = (i + 1) % this.n
    this.pos.set([x, y, z], i * 3)
    this.vel.set([vx, vy, vz], i * 3)
    this.col.set([r, g, b, a], i * 4)
    this.life[i] = this.span[i] = life
    this.base[i * 2] = size
    this.base[i * 2 + 1] = a
    this.live = Math.max(this.live, life)
  }

  update(dt: number, pxPerUnit: number, grow = 0) {
    this.live -= dt
    this.points.visible = this.live > 0
    if (this.live <= 0) return
    this.uniforms.uPx.value = pxPerUnit
    const k = Math.exp(-this.drag * dt)
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      const t = Math.max(0, this.life[i] / this.span[i])
      const j = i * 3
      this.vel[j + 1] -= this.gravity * dt
      this.vel[j] *= k
      this.vel[j + 2] *= k
      this.pos[j] += this.vel[j] * dt
      this.pos[j + 1] += this.vel[j + 1] * dt
      this.pos[j + 2] += this.vel[j + 2] * dt
      if (this.pos[j + 1] < 0.01 && this.gravity > 0) {
        this.pos[j + 1] = 0.01
        this.vel[j + 1] *= -0.35
      }
      this.col[i * 4 + 3] = this.base[i * 2 + 1] * t
      this.size[i] = this.life[i] > 0 ? this.base[i * 2] * (1 + grow * (1 - t)) : 0
    }
    const g = this.points.geometry
    g.attributes.position.needsUpdate = true
    g.attributes.aColor.needsUpdate = true
    g.attributes.aSize.needsUpdate = true
  }
}

/** How far back along its path a spark's streak reaches, in seconds of its flight. */
const STREAK = 0.04

/**
 * Sparks off a grind. Each is drawn as a streak from where it is back along the way it is going, white hot at the
 * head and cooling through orange to red as it dies, bright enough to bloom. A spark that is not moving is a dot,
 * which is how the glowing scrape left along a rail is drawn. One instanced draw of only the live sparks.
 */
export class Sparks {
  readonly mesh: THREE.Mesh
  private pos: Float32Array
  private vel: Float32Array
  private rgba: Float32Array
  private wide: Float32Array
  private life: Float32Array
  private span: Float32Array
  /** How much gravity pulls each one (0 for the glow left on a rail), and the floor it bounces off. */
  private fall: Float32Array
  private floor: Float32Array
  private head: Float32Array
  private tail: Float32Array
  private col: Float32Array
  private width: Float32Array
  private geo = new THREE.InstancedBufferGeometry()
  private next = 0
  private live = 0
  private uniforms = { uPx: { value: 100 }, uRes: { value: new THREE.Vector2(1, 1) } }

  constructor(
    private n: number,
    private gravity: number,
  ) {
    this.pos = new Float32Array(n * 3)
    this.vel = new Float32Array(n * 3)
    this.rgba = new Float32Array(n * 4)
    this.wide = new Float32Array(n)
    this.life = new Float32Array(n)
    this.span = new Float32Array(n)
    this.fall = new Float32Array(n)
    this.floor = new Float32Array(n)
    this.head = new Float32Array(n * 3)
    this.tail = new Float32Array(n * 3)
    this.col = new Float32Array(n * 4)
    this.width = new Float32Array(n)
    const g = this.geo
    // One quad: x runs from the tail (0) to the head (1), y across.
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3))
    g.setIndex([0, 2, 1, 1, 2, 3])
    g.setAttribute('aHead', new THREE.InstancedBufferAttribute(this.head, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aTail', new THREE.InstancedBufferAttribute(this.tail, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aColor', new THREE.InstancedBufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aWidth', new THREE.InstancedBufferAttribute(this.width, 1).setUsage(THREE.DynamicDrawUsage))
    g.instanceCount = 0
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          uniform float uPx;
          uniform vec2 uRes;
          attribute vec3 aHead;
          attribute vec3 aTail;
          attribute vec4 aColor;
          attribute float aWidth;
          varying vec4 vColor;
          varying vec2 vAt;
          void main() {
            vec4 h = projectionMatrix * viewMatrix * vec4(aHead, 1.0);
            vec4 t = projectionMatrix * viewMatrix * vec4(aTail, 1.0);
            // The streak's direction on screen, in pixels, and a half width that never thins below a pixel.
            vec2 d = (h.xy / h.w - t.xy / t.w) * uRes;
            float l = length(d);
            vec2 along = l > 1e-4 ? d / l : vec2(1.0, 0.0);
            vec2 across = vec2(-along.y, along.x);
            float hw = max(aWidth * uPx * 0.5, 0.8);
            vec4 p = mix(t, h, position.x);
            p.xy += (across * position.y + along * (position.x * 2.0 - 1.0)) * hw * 2.0 / uRes * p.w;
            gl_Position = p;
            vColor = aColor;
            vAt = position.xy;
          }`,
        fragmentShader: /* glsl */ `
          varying vec4 vColor;
          varying vec2 vAt;
          void main() {
            float a = smoothstep(1.0, 0.1, abs(vAt.y)) * mix(0.2, 1.0, vAt.x);
            gl_FragColor = vec4(vColor.rgb, vColor.a * a);
          }`,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  /** A spark. `width` is in world units; the colour is its hottest (above 1 blooms); `fall` scales gravity. */
  /** Put every one of them out. */
  clear() {
    this.life.fill(0)
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, width: number, r: number, g: number, b: number, a = 1, fall = 1, floor = 0) {
    const i = this.next
    this.next = (i + 1) % this.n
    this.pos.set([x, y, z], i * 3)
    this.vel.set([vx, vy, vz], i * 3)
    this.rgba.set([r, g, b, a], i * 4)
    this.wide[i] = width
    this.life[i] = this.span[i] = life
    this.fall[i] = fall
    this.floor[i] = floor
    this.live = Math.max(this.live, life)
  }

  /** Move them, and pack the live ones at the front of what is drawn. `w` and `h` are the canvas's size in pixels. */
  update(dt: number, pxPerUnit: number, w: number, h: number) {
    this.live -= dt
    this.mesh.visible = this.live > 0
    if (this.live <= 0) {
      this.geo.instanceCount = 0
      return
    }
    this.uniforms.uPx.value = pxPerUnit
    this.uniforms.uRes.value.set(w, h)
    let k = 0
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      if (this.life[i] <= 0) continue
      const t = this.life[i] / this.span[i]
      const j = i * 3
      const v = this.vel
      const p = this.pos
      v[j + 1] -= this.gravity * this.fall[i] * dt
      p[j] += v[j] * dt
      p[j + 1] += v[j + 1] * dt
      p[j + 2] += v[j + 2] * dt
      if (p[j + 1] < this.floor[i] + 0.01 && v[j + 1] < 0) {
        // Skitter along the floor rather than through it.
        p[j + 1] = this.floor[i] + 0.01
        v[j + 1] *= -0.3
        v[j] *= 0.6
        v[j + 2] *= 0.6
      }
      const o = k * 3
      this.head[o] = p[j]
      this.head[o + 1] = p[j + 1]
      this.head[o + 2] = p[j + 2]
      this.tail[o] = p[j] - v[j] * STREAK
      this.tail[o + 1] = p[j + 1] - v[j + 1] * STREAK
      this.tail[o + 2] = p[j + 2] - v[j + 2] * STREAK
      // Cooling: blue goes first, then green, leaving red.
      const c = i * 4
      const q = k * 4
      this.col[q] = this.rgba[c] * (0.45 + 0.55 * t)
      this.col[q + 1] = this.rgba[c + 1] * t * Math.sqrt(t)
      this.col[q + 2] = this.rgba[c + 2] * t * t * t
      this.col[q + 3] = this.rgba[c + 3] * Math.min(1, t * 4)
      this.width[k] = this.wide[i] * (0.5 + 0.5 * t)
      k++
    }
    const g = this.geo
    g.instanceCount = k
    for (const name of ['aHead', 'aTail', 'aColor', 'aWidth']) {
      const a = g.attributes[name] as THREE.InstancedBufferAttribute
      a.clearUpdateRanges()
      a.addUpdateRange(0, k * a.itemSize)
      a.needsUpdate = true
    }
  }
}
