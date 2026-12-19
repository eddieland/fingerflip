// The lens. The scene is drawn into a multisampled half-float target, then one
// pass makes it look like a skate video shot on a fisheye: a little barrel
// distortion, colour fringing toward the corners, the top and bottom of the
// frame thrown out of focus (which is also what makes the room read as a
// miniature), bloom off the chrome, filmic tone mapping, vignette and grain.

import * as THREE from 'three'

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

const BRIGHT = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 c = vec3(0.0);
  c += texture2D(tMap, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture2D(tMap, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture2D(tMap, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
  c += texture2D(tMap, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  c *= 0.25;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor = vec4(c * smoothstep(0.9, 2.2, l), 1.0);
}`

const BLUR = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 0.227027;
  c += (texture2D(tMap, vUv + uDir * 1.384615).rgb + texture2D(tMap, vUv - uDir * 1.384615).rgb) * 0.316216;
  c += (texture2D(tMap, vUv + uDir * 3.230769).rgb + texture2D(tMap, vUv - uDir * 3.230769).rgb) * 0.070270;
  gl_FragColor = vec4(c, 1.0);
}`

const FINAL = /* glsl */ `
uniform sampler2D tMap;
uniform sampler2D tBloom;
uniform vec2 uTexel;
uniform float uAspect;
uniform float uTime;
uniform float uBloom;
uniform float uBlur;
uniform float uExposure;
uniform float uPunch;
varying vec2 vUv;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
void main() {
  vec2 d = vUv - 0.5;
  vec2 q = d * vec2(uAspect, 1.0);
  float r2 = dot(q, q) / (0.25 * (uAspect * uAspect + 1.0));
  const float K = 0.085;
  vec2 uv = 0.5 + d * (1.0 + K * r2) / (1.0 + K);
  vec2 fringe = d * r2 * (0.006 + uPunch * 0.02);
  float blur = smoothstep(0.26, 0.5, abs(d.y)) * uBlur;
  vec2 b = uTexel * blur;
  vec3 c;
  if (blur > 0.05) {
    vec3 s = texture2D(tMap, uv).rgb * 0.28;
    s += texture2D(tMap, uv + b * vec2(0.92, 0.38)).rgb * 0.18;
    s += texture2D(tMap, uv + b * vec2(-0.38, 0.92)).rgb * 0.18;
    s += texture2D(tMap, uv + b * vec2(-0.92, -0.38)).rgb * 0.18;
    s += texture2D(tMap, uv + b * vec2(0.38, -0.92)).rgb * 0.18;
    c = s;
    c.r = mix(c.r, texture2D(tMap, uv + fringe).r, 0.6);
    c.b = mix(c.b, texture2D(tMap, uv - fringe).b, 0.6);
  } else {
    c = vec3(texture2D(tMap, uv + fringe).r, texture2D(tMap, uv).g, texture2D(tMap, uv - fringe).b);
  }
  c += texture2D(tBloom, uv).rgb * uBloom;
  c = aces(c * uExposure);
  c = pow(c, vec3(1.0 / 2.2));
  // A touch of cross-processing: warm highlights, teal shadows.
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(c, c * vec3(1.06, 1.0, 0.9) + vec3(0.0, 0.012, 0.03) * (1.0 - l), 0.6);
  c = mix(vec3(l), c, 1.12);
  c *= 1.0 - 0.42 * smoothstep(0.35, 1.25, r2);
  c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.035;
  gl_FragColor = vec4(c, 1.0);
}`

export class Post {
  private scene = new THREE.Scene()
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private quad: THREE.Mesh
  private main: THREE.WebGLRenderTarget
  private a: THREE.WebGLRenderTarget
  private b: THREE.WebGLRenderTarget
  private bright: THREE.ShaderMaterial
  private blur: THREE.ShaderMaterial
  private final: THREE.ShaderMaterial
  bloom = true
  /** 0 to 1: a kick of extra fringing after a slam. */
  punch = 0

  constructor(private renderer: THREE.WebGLRenderer) {
    const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')
    const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType
    this.main = new THREE.WebGLRenderTarget(4, 4, { type, samples: 4, depthBuffer: true })
    this.a = new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false })
    this.b = new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false })
    const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false })
    this.bright = mat(BRIGHT, { tMap: { value: this.main.texture }, uTexel: { value: new THREE.Vector2() } })
    this.blur = mat(BLUR, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } })
    this.final = mat(FINAL, {
      tMap: { value: this.main.texture },
      tBloom: { value: this.a.texture },
      uTexel: { value: new THREE.Vector2() },
      uAspect: { value: 1 },
      uTime: { value: 0 },
      uBloom: { value: 0.5 },
      uBlur: { value: 5 },
      uExposure: { value: 1.05 },
      uPunch: { value: 0 },
    })
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.final)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  setSize(w: number, h: number) {
    this.main.setSize(w, h)
    const bw = Math.max(2, Math.round(w / 4))
    const bh = Math.max(2, Math.round(h / 4))
    this.a.setSize(bw, bh)
    this.b.setSize(bw, bh)
    this.bright.uniforms.uTexel.value.set(1 / w, 1 / h)
    this.final.uniforms.uTexel.value.set(1 / w, 1 / h)
    this.final.uniforms.uAspect.value = w / h
    this.final.uniforms.uBlur.value = Math.max(2, h / 300)
  }

  private pass(m: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = m
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.scene, this.cam)
  }

  render(scene: THREE.Scene, camera: THREE.Camera, time: number) {
    const r = this.renderer
    r.setRenderTarget(this.main)
    r.render(scene, camera)
    if (this.bloom) {
      this.pass(this.bright, this.a)
      for (let i = 0; i < 2; i++) {
        const s = i + 1
        this.blur.uniforms.tMap.value = this.a.texture
        this.blur.uniforms.uDir.value.set(s / this.a.width, 0)
        this.pass(this.blur, this.b)
        this.blur.uniforms.tMap.value = this.b.texture
        this.blur.uniforms.uDir.value.set(0, s / this.a.height)
        this.pass(this.blur, this.a)
      }
    }
    const u = this.final.uniforms
    u.uTime.value = time
    u.uBloom.value = this.bloom ? 0.55 : 0
    u.uPunch.value = this.punch
    this.pass(this.final, null)
  }

  dispose() {
    this.main.dispose()
    this.a.dispose()
    this.b.dispose()
  }
}
