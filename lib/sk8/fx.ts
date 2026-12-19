// Particles: sparks off a grind, dust off a landing. A fixed pool of points,
// moved on the CPU (there are only a few hundred) and drawn in one call.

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
