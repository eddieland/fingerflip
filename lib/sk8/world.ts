// Builds a place: its light, everything standing in it (one model for each solid of its park, by `look`), whatever its
// scene adds, the things to pick up, and the dust hanging in the beams. All of it goes when the place does.

import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { makeKit } from './kit'
import { cookieGlsl, lightUniforms, setLight } from './light'
import type { Park } from './park'
import type { Place } from './places'
import { looks, scenes, type Living } from './scenes'
import { setAnisotropy, type Fonts } from './textures'

export type World = {
  sun: THREE.DirectionalLight
  /** Per frame: where the camera is looking, and the clock. */
  update: (focus: THREE.Vector3, time: number, pxPerUnit: number, dt: number) => void
  setShadowSize: (n: number) => void
  living: Living
  /** Show the items again, all but the ones that have been picked up. */
  setItems: (got: boolean[]) => void
  dispose: () => void
}

/** Free everything under `root` on the GPU. */
export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return
    o.geometry.dispose()
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose()
      m.dispose()
    }
  })
}

/** The reflections every place shares. */
export function buildEnvironment(renderer: THREE.WebGLRenderer) {
  setAnisotropy(renderer.capabilities.getMaxAnisotropy())
  const pmrem = new THREE.PMREMGenerator(renderer)
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  pmrem.dispose()
  return env
}

/** Build `place` into the scene, lit. What is already in the scene and stays needs `relight` after. */
export function buildWorld(scene: THREE.Scene, renderer: THREE.WebGLRenderer, F: Fonts, place: Place, park: Park): World {
  const def = scenes[place.id]
  if (!def) throw new Error(`sk8: no scene draws the place "${place.id}"`)
  const l = def.light
  const root = new THREE.Group()
  scene.add(root)

  // ---- light ----
  setLight(l)
  scene.environmentIntensity = l.env
  scene.background = new THREE.Color(l.back)
  root.add(new THREE.HemisphereLight(l.sky, l.ground, l.fill))
  const sun = new THREE.DirectionalLight(l.color, l.power)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  const sc = sun.shadow.camera
  sc.left = -8
  sc.right = 8
  sc.top = 11
  sc.bottom = -11
  sc.near = 4
  sc.far = 60
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.012
  root.add(sun, sun.target)

  // ---- what is in it ----
  const kit = makeKit(root, park, F)
  const living = def.build(kit, place) ?? {}
  for (const s of park.solids) {
    // A rail low enough to be ground is drawn as the rail it is.
    if (s.id.startsWith('rail:')) continue
    const draw = looks[s.look]
    if (!draw) throw new Error(`sk8: nothing draws a solid that looks like "${s.look}"`)
    draw(s, kit)
  }

  // ---- dust in the sunbeams ----
  const N = 340
  const seeds = new Float32Array(N * 3)
  const sizes = new Float32Array(N)
  for (let i = 0; i < N; i++) {
    seeds[i * 3] = Math.random() * 16
    seeds[i * 3 + 1] = Math.random() * 5
    seeds[i * 3 + 2] = Math.random() * 22
    sizes[i] = 0.5 + Math.random()
  }
  const dustGeo = new THREE.BufferGeometry()
  dustGeo.setAttribute('position', new THREE.BufferAttribute(seeds, 3))
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  const dustU = { uTint: { value: new THREE.Color().setStyle(l.dust.color, THREE.LinearSRGBColorSpace).multiplyScalar(l.dust.amount) }, uCenter: { value: new THREE.Vector3() }, uPx: { value: 100 }, uSkTime: lightUniforms.uSkTime }
  const dust = new THREE.Points(
    dustGeo,
    new THREE.ShaderMaterial({
      uniforms: dustU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform vec3 uCenter;
        uniform float uPx;
        uniform float uSkTime;
        attribute float aSize;
        varying vec3 vW;
        varying float vTw;
        void main() {
          vec3 box = vec3(16.0, 5.0, 22.0);
          vec3 p = position;
          p.x += sin(uSkTime * 0.21 + position.z * 3.0) * 0.5;
          p.y += uSkTime * 0.05 * (0.4 + fract(position.x * 7.0));
          p.z += cos(uSkTime * 0.17 + position.x * 3.0) * 0.5;
          p = mod(p - uCenter + box * 0.5, box) - box * 0.5 + uCenter;
          p.y = mod(p.y, 5.0) + 0.15;
          vW = p;
          vTw = 0.6 + 0.4 * sin(uSkTime * 1.3 + position.x * 40.0);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * 0.05 * uPx;
        }`,
      fragmentShader: /* glsl */ `
        ${cookieGlsl()}
        uniform vec3 uTint;
        varying vec3 vW;
        varying float vTw;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.0, length(d));
          float sunlit = skCookie(vW);
          gl_FragColor = vec4(uTint * a * a * sunlit * vTw, 1.0);
        }`,
    }),
  )
  dust.frustumCulled = false
  if (l.dust.amount > 0) root.add(dust)

  // ---- what there is to pick up ----
  const items = place.items.map((it, i) => {
    const o = def.item(kit, i)
    o.traverse((m) => (m.castShadow = true))
    o.position.set(it.x, it.y, it.z)
    root.add(o)
    return o
  })

  // Send every texture to the GPU now, so nothing hitches the first time it scrolls into view.
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture && v.image) renderer.initTexture(v)
    }
  })

  const focusSnap = new THREE.Vector3()
  return {
    sun,
    living,
    setItems(got) {
      items.forEach((o, i) => (o.visible = !got[i]))
    },
    update(focus, time, pxPerUnit, dt) {
      lightUniforms.uSkTime.value = time
      living.update?.(dt, time)
      for (let i = 0; i < items.length; i++) {
        items[i].position.y = place.items[i].y + Math.sin(time * 2.2 + i * 1.7) * 0.05
        items[i].rotation.set(0.35, time * 1.6 + i, 0)
      }
      // Keep the shadow map over what the camera sees, moving it in whole texels so shadows don't swim.
      const texel = 22 / sun.shadow.mapSize.y
      focusSnap.set(Math.round(focus.x / texel) * texel, 0, Math.round(focus.z / texel) * texel)
      sun.target.position.copy(focusSnap)
      sun.position.copy(focusSnap).addScaledVector(l.sun, 30)
      sun.target.updateMatrixWorld()
      dustU.uCenter.value.copy(focus)
      dustU.uPx.value = pxPerUnit
    },
    setShadowSize(n) {
      if (sun.shadow.mapSize.x === n) return
      sun.shadow.mapSize.set(n, n)
      sun.shadow.map?.dispose()
      sun.shadow.map = null
    },
    dispose() {
      scene.remove(root)
      sun.shadow.map?.dispose()
      disposeTree(root)
    },
  }
}
